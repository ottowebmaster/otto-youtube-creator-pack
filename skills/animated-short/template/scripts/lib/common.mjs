// Shared helpers for the node scripts (previews, commit-theme, doctor). No imports from src/ except the
// dependency-free theme schema, compiled on the fly with esbuild.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const rel = (...p) => path.join(ROOT, ...p);

/** Load src/theme/schema.ts (types stripped by esbuild) as a module. */
export const loadSchema = async () => {
  const {transformSync} = await import('esbuild');
  const src = fs.readFileSync(rel('src/theme/schema.ts'), 'utf8');
  const {code} = transformSync(src, {loader: 'ts', format: 'esm', target: 'es2022'});
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
};

export const readJson = (file) => {
  const text = fs.readFileSync(file, 'utf8');
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${path.relative(ROOT, file)} is not valid JSON: ${e.message}`);
  }
};

/** Built-in presets by name. */
export const loadPresets = () => {
  const dir = rel('theme/presets');
  const out = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) out[path.basename(f, '.json')] = readJson(path.join(dir, f));
  return out;
};

/** Candidate ids found in theme/candidates/. */
export const candidateIds = () => {
  const dir = rel('theme/candidates');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.basename(f, '.json'))
    .sort();
};

/** Read and check a candidate; returns {id, candidate, theme} or throws with readable problems. */
export const loadCandidate = (schema, presets, id) => {
  const file = rel('theme/candidates', `${id}.json`);
  if (!fs.existsSync(file)) throw new Error(`No candidate "${id}" (expected theme/candidates/${id}.json)`);
  const c = readJson(file);
  if (!c || typeof c !== 'object' || !c.theme) throw new Error(`theme/candidates/${id}.json: expected {"theme": {...}, "preview": {...}}`);
  const theme = schema.resolveTheme(c.theme, presets, `theme/candidates/${id}.json`);
  const preview = {...schema.DEFAULT_PREVIEW, ...(c.preview ?? {})};
  const problems = schema.validatePreview(preview);
  if (problems.length) throw new Error(`theme/candidates/${id}.json:\n  - ${problems.join('\n  - ')}`);
  return {id, candidate: {theme: c.theme, preview}, theme};
};

/** A Chrome for rendering: REMOTION_BROWSER, an installed Google Chrome, or undefined (Remotion's own). */
export const browserExecutable = () =>
  [process.env.REMOTION_BROWSER, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(
    (p) => p && fs.existsSync(p),
  ) ?? null;

export const has = (cmd, args = ['-version']) => {
  const r = spawnSync(cmd, args, {encoding: 'utf8'});
  return r.status === 0;
};

export const run = (cmd, args) => {
  const r = spawnSync(cmd, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  if (r.status !== 0) throw new Error(`${cmd} failed:\n${(r.stderr || r.stdout || '').slice(-2000)}`);
  return r.stdout;
};

/** Bundle the project once (webpack) for the renderer. */
export const bundleProject = async (outDir) => {
  const {bundle} = await import('@remotion/bundler');
  fs.rmSync(outDir, {recursive: true, force: true});
  process.stdout.write('Bundling the project... ');
  const url = await bundle({entryPoint: rel('src/index.ts'), outDir, onProgress: () => undefined});
  process.stdout.write('done\n');
  return url;
};

/** Renderer options shared by every script: one tab (concurrency 1), ANGLE GL like remotion.config.ts. */
export const renderOpts = () => ({
  browserExecutable: browserExecutable(),
  chromiumOptions: {gl: 'angle'},
  logLevel: 'error',
});

/** Retry when headless Chrome fails to launch (it happens now and then, more on a busy machine). */
export const withRetry = async (label, fn, tries = 6) => {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const msg = String(e && e.message ? e.message : e);
      if (i < tries - 1 && /Failed to launch|Target closed|Protocol error|SIGTRAP|browser has disconnected/i.test(msg)) {
        console.warn(`  ${label}: the browser failed to start, retrying...`);
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw e;
    }
  }
};

/**
 * One headless browser for a whole script run (launching one per still fails more often and is slower).
 * Returns the options to spread into selectComposition / renderStill / renderMedia, and close().
 */
export const openRenderer = async () => {
  const {openBrowser} = await import('@remotion/renderer');
  const base = renderOpts();
  const browser = await withRetry('browser', () => openBrowser('chrome', {browserExecutable: base.browserExecutable, chromiumOptions: base.chromiumOptions, logLevel: 'error'}));
  return {opts: {...base, puppeteerInstance: browser}, close: () => browser.close({silent: true}).catch(() => undefined)};
};
