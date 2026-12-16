#!/usr/bin/env node
// Render an episode's cast sheet in the committed theme.
//
//   npm run cast -- episodes/NNN-slug          -> out/work/eNNN/cast.png
//
// Reads the top-level `cast` of episodes/NNN-slug/shots.json: {"LEAD": {"name": "Mia", "outfit": {...}, "holds": "mug"}, ...}
// (references/engine.md, shots.json). Members given only as text are listed and skipped.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, bundleProject, openRenderer, readJson, rel, withRetry} from './lib/common.mjs';

const main = async () => {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: npm run cast -- episodes/NNN-slug');
    process.exit(1);
  }
  const dir = path.isAbsolute(arg) ? arg : path.join(ROOT, arg);
  const shots = readJson(path.join(dir, 'shots.json'));
  const nnn = path.basename(dir).slice(0, 3);
  const entries = Object.entries(shots.cast ?? {});
  const cast = [];
  for (const [id, c] of entries) {
    if (c && typeof c === 'object' && c.outfit && c.outfit.top) cast.push({id, name: c.name, outfit: c.outfit, holds: c.holds, note: c.note});
    else console.warn(`cast.${id}: no outfit ({"outfit": {"top": {...}}}), skipped`);
  }
  if (!cast.length) {
    console.error(`No cast with outfits in ${path.relative(ROOT, dir)}/shots.json (add a top-level "cast"; see references/engine.md).`);
    process.exit(1);
  }
  const outDir = rel('out/work', `e${nnn}`);
  fs.mkdirSync(outDir, {recursive: true});
  const output = path.join(outDir, 'cast.png');
  const {renderStill, selectComposition} = await import('@remotion/renderer');
  const serveUrl = await bundleProject(rel('out/work/cast-bundle'));
  const r = await openRenderer();
  try {
    const inputProps = {title: shots.title ? `${nnn} ${shots.title}` : `Episode ${nnn}`, cast};
    await withRetry('cast sheet', async () => {
      const composition = await selectComposition({serveUrl, id: 'CastSheet', inputProps, ...r.opts});
      await renderStill({serveUrl, composition, output, frame: 0, inputProps, imageFormat: 'png', ...r.opts});
    });
  } finally {
    await r.close();
  }
  console.log(`wrote ${path.relative(ROOT, output)} (${cast.length} cast)`);
};

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
