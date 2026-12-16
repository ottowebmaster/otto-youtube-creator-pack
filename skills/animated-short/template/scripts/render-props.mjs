#!/usr/bin/env node
// Every hand prop on one sheet, at rest in a hand: npm run props
//   -> out/work/props.png   (look at it: the hand dot is the handle, the red dot the tip, the dashed line +x)
//   -> out/work/props.json  (each prop's extent in su at the default propScale 1.25: x0..x1 along the prop, y0..y1
//      across; divide by 1.25 for the prop units propPoint takes)
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, bundleProject, openRenderer, rel, withRetry} from './lib/common.mjs';

const main = async () => {
  const outDir = rel('out/work');
  fs.mkdirSync(outDir, {recursive: true});
  const output = path.join(outDir, 'props.png');
  const {renderStill, selectComposition} = await import('@remotion/renderer');
  const serveUrl = await bundleProject(rel('out/work/sheet-bundle'));
  const r = await openRenderer();
  let boxes = null;
  const onBrowserLog = (log) => {
    const m = /PROPBOXES (.*)$/.exec(log.text ?? '');
    if (m) boxes = JSON.parse(m[1]);
  };
  try {
    await withRetry('props sheet', async () => {
      const composition = await selectComposition({serveUrl, id: 'PropsSheet', inputProps: {}, ...r.opts});
      await renderStill({serveUrl, composition, output, frame: 0, inputProps: {}, imageFormat: 'png', onBrowserLog, ...r.opts});
    });
  } finally {
    await r.close();
  }
  console.log(`wrote ${path.relative(ROOT, output)}`);
  if (boxes) {
    const json = path.join(outDir, 'props.json');
    fs.writeFileSync(json, JSON.stringify(boxes, null, 1) + '\n');
    console.log(`wrote ${path.relative(ROOT, json)}`);
    console.log('\nprop          along (su)   across (su)   tip for propPoint (prop units = su / 1.25)');
    for (const b of boxes)
      console.log(`${b.name.padEnd(13)} ${`${Math.round(b.x0)}..${Math.round(b.x1)}`.padEnd(12)} ${`${Math.round(b.y0)}..${Math.round(b.y1)}`.padEnd(13)} {x: ${Math.round(b.x1 / 1.25)}, y: 0}`);
  }
};

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
