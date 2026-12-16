import fs from 'fs';
import {Config} from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
// WebGL in headless Chrome needs a real GL backend.
Config.setChromiumOpenGlRenderer('angle');
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
// bt709 + limited range so players and platforms read the colours right (plain yuv420p, not yuvj420p).
Config.setColorSpace('bt709');
// Use a Chrome you name in REMOTION_BROWSER, or an installed Google Chrome; otherwise Remotion uses
// (and on first run downloads) its own headless shell.
const candidates = [
  process.env.REMOTION_BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter((p): p is string => Boolean(p));
const browser = candidates.find((p) => fs.existsSync(p));
if (browser) Config.setBrowserExecutable(browser);
