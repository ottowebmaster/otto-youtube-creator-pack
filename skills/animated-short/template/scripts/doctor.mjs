#!/usr/bin/env node
// Check that this machine can make videos, and say how to fix what is missing.
//   npm run doctor
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {browserExecutable, candidateIds, loadCandidate, loadPresets, loadSchema, readJson, rel} from './lib/common.mjs';
import {busyProcesses} from './lib/busy.mjs';


const results = [];
const ok = (what, detail = '') => results.push({ok: true, what, detail});
const bad = (what, fix) => results.push({ok: false, what, fix});
const warn = (what, fix) => results.push({ok: null, what, fix});
const info = (what, detail) => results.push({ok: 'info', what, detail});

const version = (cmd, args) => {
  const r = spawnSync(cmd, args, {encoding: 'utf8'});
  return r.status === 0 ? (r.stdout || r.stderr).split('\n')[0].trim() : null;
};

const main = async () => {
  // node
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 18) ok('Node.js', process.versions.node);
  else bad(`Node.js ${process.versions.node} is too old`, 'Install Node.js 18 or newer (https://nodejs.org), then run `npm install` again.');

  // packages
  if (fs.existsSync(rel('node_modules/remotion')) && fs.existsSync(rel('node_modules/@remotion/renderer')) && fs.existsSync(rel('node_modules/three'))) ok('npm packages', 'installed');
  else bad('npm packages are not installed', 'Run `npm install` in this folder.');

  // ffmpeg
  const ff = version('ffmpeg', ['-version']);
  const fp = version('ffprobe', ['-version']);
  if (ff && fp) ok('ffmpeg + ffprobe', ff.replace(/ Copyright.*/, ''));
  else bad('ffmpeg / ffprobe not found', 'Install ffmpeg: macOS `brew install ffmpeg`; Ubuntu `sudo apt install ffmpeg`; Windows `winget install ffmpeg`. Needed for the comparison boards, motion sheets and checks.');

  // python
  const py = version('python3', ['--version']);
  if (!py) bad('python3 not found', 'Install Python 3 (https://www.python.org or `brew install python`). Needed by the check scripts and gen-shot-data.');
  else {
    const mods = spawnSync('python3', ['-c', 'import PIL, numpy; print(PIL.__version__, numpy.__version__)'], {encoding: 'utf8'});
    if (mods.status === 0) ok('python3 + Pillow + numpy', `${py}, ${mods.stdout.trim()}`);
    else bad(`${py}: Pillow or numpy missing`, 'Run `python3 -m pip install pillow numpy` (they power the motion sheets and the flicker / tiled-frame checks).');
  }

  // browser
  const b = browserExecutable();
  if (b) ok('Chrome for rendering', b);
  else warn('No Chrome found (REMOTION_BROWSER unset, no Google Chrome installed)', 'Fine: Remotion downloads its own headless browser on the first render (needs internet once). To use a Chrome you have, set REMOTION_BROWSER=/path/to/chrome.');

  // theme
  let schema;
  try {
    schema = await loadSchema();
    const presets = loadPresets();
    ok('theme presets', Object.keys(presets).join(', '));
    const t = schema.resolveTheme(readJson(rel('theme/theme.json')), presets, 'theme/theme.json');
    ok('theme/theme.json', `"${t.name}", ${t.format.width} x ${t.format.height} @ ${t.format.fps} fps, captions in ${t.captions.font}`);
    for (const id of candidateIds()) {
      try {
        loadCandidate(schema, presets, id);
        ok(`candidate ${id}`, 'valid');
      } catch (e) {
        bad(`candidate ${id} has problems`, e.message);
      }
    }
  } catch (e) {
    bad('theme is not valid', `${e.message}\nFix the fields above (references/theme.md lists every field and its range), or run \`npm run commit-theme -- --preset clean\` to start from a preset.`);
  }

  // caption fonts (the committed theme and every candidate) need the network while rendering
  try {
    const presets = loadPresets();
    const fonts = new Map();
    if (schema) {
      try {
        fonts.set(schema.resolveTheme(readJson(rel('theme/theme.json')), presets, 'theme').captions.font, ['theme.json']);
      } catch {}
      for (const id of candidateIds()) {
        try {
          const f = loadCandidate(schema, presets, id).theme.captions.font;
          fonts.set(f, [...(fonts.get(f) ?? []), `candidate ${id}`]);
        } catch {}
      }
    }
    for (const [font, users] of fonts) {
      const res = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, '+')}&display=block`);
      if (res.ok) ok(`caption font "${font}"`, `on Google Fonts; used by ${users.join(', ')}`);
      else bad(`caption font "${font}" (${users.join(', ')}) not found on Google Fonts`, 'Use the exact family name from fonts.google.com in captions.font.');
    }
  } catch {
    warn('Google Fonts not reachable', 'Renders need internet to fetch the caption font; offline they fall back to Arial.');
  }

  // speech to text, for word timings from a voiceover (informational: only needed once there is a voiceover)
  if (py) {
    const backends = [
      ['mlx-whisper', 'mlx_whisper'],
      ['faster-whisper', 'faster_whisper'],
      ['openai-whisper', 'whisper'],
    ].filter(([, mod]) => spawnSync('python3', ['-c', `import ${mod}`], {encoding: 'utf8'}).status === 0);
    if (backends.length) info('speech to text', backends.map((b) => b[0]).join(', '));
    else
      info(
        'speech to text: none installed',
        `needed only to time a voiceover. Install one: ${process.platform === 'darwin' && process.arch === 'arm64' ? '`python3 -m pip install mlx-whisper` (fastest on Apple silicon), or ' : ''}\`python3 -m pip install faster-whisper\``,
      );
  }

  // is something rendering already?
  const busy = busyProcesses();
  if (busy === null) info('running renders', 'cannot read the process list here');
  else if (!busy.length) ok('running renders', 'none: free to render');
  else warn(`${busy.length} render process(es) already running`, `Wait for them before starting another (\`npm run busy\` lists them):\n${busy.map((p) => `${p.pid}  ${p.cmd.slice(0, 120)}`).join('\n')}`);

  let failed = 0;
  for (const r of results) {
    const mark = r.ok === true ? 'ok  ' : r.ok === 'info' ? 'info' : r.ok === null ? 'note' : 'FIX ';
    console.log(`${mark}  ${r.what}${r.detail ? `  (${r.detail})` : ''}`);
    if (r.ok !== true && r.ok !== 'info') console.log(`      ${r.fix.split('\n').join('\n      ')}`);
    if (r.ok === false) failed++;
  }
  console.log(failed ? `\n${failed} thing(s) to fix.` : '\nAll set.');
  process.exit(failed ? 1 : 0);
};

main();
