#!/usr/bin/env node
// One still of an empty set, in the committed theme, from the set's own camera.
//
//   npm run setstill -- room                         -> out/work/sets/room.png (the starter room, default props)
//   npm run setstill -- room desk poster window      -> the room with those props
//   npm run setstill -- episodes/NNN-slug            -> out/work/sets/eNNN-<LABEL>.png for every set in shots.json `sets`
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, bundleProject, openRenderer, readJson, rel, withRetry} from './lib/common.mjs';

const NAMES = ['room', 'street', 'outdoor', 'stage'];
const DEFAULT_PROPS = {
  room: ['desk', 'window', 'board', 'shelf', 'plant', 'lamp', 'rug', 'clock'],
  street: ['bench', 'lamppost', 'sign', 'bush', 'tree', 'car'],
  outdoor: ['tree', 'bush', 'rock', 'fence', 'cloud', 'cloud'],
  stage: ['board', 'counter', 'plant', 'lamp'],
};

const main = async () => {
  const [arg, ...rest] = process.argv.slice(2);
  if (!arg) {
    console.error('Usage: npm run setstill -- <room|street|outdoor|stage> [props...]   or   npm run setstill -- episodes/NNN-slug');
    process.exit(1);
  }
  const jobs = [];
  if (NAMES.includes(arg)) {
    jobs.push({out: `${arg}.png`, props: {set: arg, props: rest.length ? rest : DEFAULT_PROPS[arg], title: arg}});
  } else {
    const dir = path.isAbsolute(arg) ? arg : path.join(ROOT, arg);
    const shots = readJson(path.join(dir, 'shots.json'));
    const nnn = path.basename(dir).slice(0, 3);
    for (const [label, s] of Object.entries(shots.sets ?? {})) {
      if (!s || typeof s !== 'object' || !NAMES.includes(s.set)) {
        console.warn(`sets.${label}: needs {"set": "room|street|outdoor|stage", "props": [...]}, skipped`);
        continue;
      }
      jobs.push({out: `e${nnn}-${label}.png`, props: {set: s.set, props: s.props ?? [], title: label}});
    }
    if (!jobs.length) {
      console.error(`No sets with {"set", "props"} in ${path.relative(ROOT, dir)}/shots.json.`);
      process.exit(1);
    }
  }
  const outDir = rel('out/work/sets');
  fs.mkdirSync(outDir, {recursive: true});
  const {renderStill, selectComposition} = await import('@remotion/renderer');
  const serveUrl = await bundleProject(rel('out/work/sheet-bundle'));
  const r = await openRenderer();
  try {
    for (const j of jobs) {
      const output = path.join(outDir, j.out);
      await withRetry(j.out, async () => {
        const composition = await selectComposition({serveUrl, id: 'SetStill', inputProps: j.props, ...r.opts});
        await renderStill({serveUrl, composition, output, frame: 0, inputProps: j.props, imageFormat: 'png', ...r.opts});
      });
      console.log(`wrote ${path.relative(ROOT, output)}`);
    }
  } finally {
    await r.close();
  }
};

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
