#!/usr/bin/env node
// Render the look previews for every candidate in theme/candidates/ and put them side by side.
//
//   npm run previews                 all candidates: 4 stills each + 4 comparison boards
//   npm run previews -- A C          re-render only candidates A and C (the boards still show every candidate with stills)
//   npm run previews -- --motion     also a 3-second clip per candidate (camera drift, a gesture, a caption pop)
//
// Output (out/previews/):
//   <id>-character.png  <id>-scene.png  <id>-captions.png  <id>-frame.png  [<id>-motion.mp4]
//   board-character.png  board-scene.png  board-captions.png  board-frame.png   (all candidates, labelled)
//
// One render at a time, one browser tab (concurrency 1): safe on an 8 GB machine.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, bundleProject, candidateIds, has, loadCandidate, loadPresets, loadSchema, openRenderer, rel, run, withRetry} from './lib/common.mjs';

const args = process.argv.slice(2);
const motion = args.includes('--motion');
const noBoards = args.includes('--no-boards');
const wanted = args.filter((a) => !a.startsWith('--'));

const KINDS = [
  {kind: 'character', comp: 'Preview-Character', frame: 0},
  {kind: 'scene', comp: 'Preview-Scene', frame: 60},
  {kind: 'captions', comp: 'Preview-Captions', frame: 0},
  {kind: 'frame', comp: 'Preview-Frame', frame: 60},
];

const main = async () => {
  const schema = await loadSchema();
  const presets = loadPresets();
  const ids = wanted.length ? wanted : candidateIds();
  if (!ids.length) {
    console.error('No candidates. Write theme/candidates/<id>.json files first (see references/theme.md).');
    process.exit(1);
  }
  // check every candidate before rendering anything
  const cands = [];
  let bad = false;
  for (const id of ids) {
    try {
      cands.push(loadCandidate(schema, presets, id));
    } catch (e) {
      bad = true;
      console.error(`\n${e.message}`);
    }
  }
  if (bad) {
    console.error('\nFix the candidate files above and run again.');
    process.exit(1);
  }

  const outDir = rel('out/previews');
  fs.mkdirSync(outDir, {recursive: true});
  const {renderStill, renderMedia, selectComposition} = await import('@remotion/renderer');
  const serveUrl = await bundleProject(rel('out/work/previews-bundle'));
  const renderer = await openRenderer();
  const opts = renderer.opts;
  try {
    await renderAll(cands, serveUrl, opts, outDir, renderStill, renderMedia, selectComposition, schema, presets);
  } finally {
    await renderer.close();
  }
};

const renderAll = async (rendered, serveUrl, opts, outDir, renderStill, renderMedia, selectComposition, schema, presets) => {
  let cands = rendered;

  for (const c of cands) {
    for (const k of KINDS) {
      const output = path.join(outDir, `${c.id}-${k.kind}.png`);
      const inputProps = {candidate: c.candidate};
      await withRetry(`${c.id} ${k.kind}`, async () => {
        const composition = await selectComposition({serveUrl, id: k.comp, inputProps, ...opts});
        await renderStill({serveUrl, composition, output, frame: k.frame, inputProps, imageFormat: 'png', ...opts});
      });
      console.log(`  ${path.relative(ROOT, output)}`);
    }
    if (motion) {
      const output = path.join(outDir, `${c.id}-motion.mp4`);
      const inputProps = {candidate: c.candidate};
      await withRetry(`${c.id} motion`, async () => {
        const composition = await selectComposition({serveUrl, id: 'Preview-Frame', inputProps, ...opts});
        await renderMedia({
          serveUrl,
          composition,
          outputLocation: output,
          codec: 'h264',
          pixelFormat: 'yuv420p',
          colorSpace: 'bt709',
          imageFormat: 'jpeg',
          jpegQuality: 92,
          concurrency: 1,
          inputProps,
          ...opts,
        });
      });
      console.log(`  ${path.relative(ROOT, output)}`);
    }
  }

  if (noBoards) return;
  // the boards compare every current candidate that has its four stills, not only the ones just rendered
  cands = candidateIds()
    .filter((id) => KINDS.every((k) => fs.existsSync(path.join(outDir, `${id}-${k.kind}.png`))))
    .map((id) => rendered.find((c) => c.id === id) ?? loadCandidate(schema, presets, id));
  const missing = candidateIds().filter((id) => !cands.some((c) => c.id === id));
  if (missing.length) console.warn(`No stills yet for ${missing.join(', ')}: run \`npm run previews -- ${missing.join(' ')}\` to add them to the boards.`);
  if (!cands.length) return;
  if (!has('ffmpeg')) {
    console.warn('ffmpeg not found: skipping the comparison boards (the per-candidate stills are done). Run `npm run doctor`.');
    return;
  }
  // label strips: a neutral still per candidate, as wide as its frame
  const labels = {};
  for (const c of cands) {
    const output = path.join(rel('out/work'), `label-${c.id}.png`);
    const inputProps = {text: c.id, sub: c.theme.name};
    await withRetry(`label ${c.id}`, async () => {
      const composition = await selectComposition({serveUrl, id: 'Board-Label', inputProps, ...opts});
      await renderStill({serveUrl, composition: {...composition, width: c.theme.format.width}, output, frame: 0, inputProps, imageFormat: 'png', ...opts});
    });
    labels[c.id] = output;
  }
  // one board per kind: each column = label over still, scaled to the same width, padded to the same height
  const COL = 540;
  for (const k of KINDS) {
    const cols = cands.map((c) => {
      const s = COL / c.theme.format.width;
      return {c, h: Math.round((140 + c.theme.format.height) * s)};
    });
    const H = Math.max(...cols.map((x) => x.h)) + (Math.max(...cols.map((x) => x.h)) % 2);
    const inputs = [];
    const parts = [];
    cols.forEach(({c}, i) => {
      inputs.push('-i', labels[c.id], '-i', path.join(outDir, `${c.id}-${k.kind}.png`));
      parts.push(`[${2 * i}:v][${2 * i + 1}:v]vstack=inputs=2,scale=${COL}:-2,pad=${COL}:${H}:0:0:color=0x1b1c1f[c${i}]`);
    });
    const gap = cands.length > 1 ? `${cols.map((_, i) => `[c${i}]`).join('')}hstack=inputs=${cands.length}[out]` : '[c0]copy[out]';
    const output = path.join(outDir, `board-${k.kind}.png`);
    run('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${parts.join(';')};${gap}`, '-map', '[out]', '-frames:v', '1', output]);
    console.log(`  ${path.relative(ROOT, output)}`);
  }
  console.log('\nShow board-frame.png first (one shot, three styles), then board-character.png and board-scene.png. Show board-captions.png only after the character and the world are chosen. Every pass offers A, B, C, and D (three new ones, or the change they name). Commit with the letters they confirm: npm run commit-theme -- --character A --scene C --captions A');
};

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
