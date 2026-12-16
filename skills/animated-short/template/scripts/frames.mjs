#!/usr/bin/env node
// Pull evenly spaced frames out of a video to look at:   npm run frames -- out/work/e000/e000.mp4 3
//   -> out/work/frames/<video name>-1.png ... -N.png (at 1/(N+1), 2/(N+1)... of the length), and their frame numbers.
// The same with plain ffmpeg, for one frame at second S:  ffmpeg -ss S -i video.mp4 -frames:v 1 out.png
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {ROOT, rel} from './lib/common.mjs';

const [video, nArg] = process.argv.slice(2);
if (!video) {
  console.error('Usage: npm run frames -- <video.mp4> [count, default 3]');
  process.exit(1);
}
const n = Math.max(1, Number(nArg ?? 3));
const src = path.isAbsolute(video) ? video : path.join(ROOT, video);
const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,r_frame_rate', '-of', 'json', src], {encoding: 'utf8'});
if (probe.status !== 0) {
  console.error(`ffprobe could not read ${video}: ${probe.stderr.trim()}`);
  process.exit(1);
}
const st = JSON.parse(probe.stdout).streams[0];
const total = Number(st.nb_read_packets);
const [a, b] = st.r_frame_rate.split('/').map(Number);
const fps = a / (b || 1);
const outDir = rel('out/work/frames');
fs.mkdirSync(outDir, {recursive: true});
const base = path.basename(src).replace(/\.[^.]+$/, '');
for (let i = 1; i <= n; i++) {
  const f = Math.min(total - 1, Math.round((i * total) / (n + 1)));
  const out = path.join(outDir, `${base}-${i}.png`);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', (f / fps).toFixed(3), '-i', src, '-frames:v', '1', out], {encoding: 'utf8'});
  if (r.status !== 0) {
    console.error(r.stderr);
    process.exit(1);
  }
  console.log(`wrote ${path.relative(ROOT, out)}  (frame ${f} of ${total})`);
}
