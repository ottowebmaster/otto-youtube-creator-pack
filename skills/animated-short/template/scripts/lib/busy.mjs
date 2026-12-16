// List running render work (Remotion render / still / studio / bundle, this kit's preview, cast, set-still and
// commit scripts) on macOS, Linux and Windows. Used by `npm run busy` and the doctor.
//
// Only real node processes count: a shell (sh, bash, zsh, cmd, powershell) or npm wrapper whose command line
// mentions "remotion render" is not a render, and this process and its own ancestors (the npm and shell that
// started it, even when chained as `npm run busy; npm run render ...`) are never listed.
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const WORK = [
  /remotion(\.js|\.cmd)?["']?\s+(render|still|studio|preview|bundle|benchmark)\b/i,
  /@remotion[\\/]+cli[\\/].*\b(render|still|studio|preview|bundle)\b/i,
  /scripts[\\/](render-previews|render-cast|render-set|render-props|commit-theme)\.mjs/,
];

const list = () => {
  if (process.platform === 'win32') {
    const r = spawnSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId)`t$($_.ParentProcessId)`t$($_.CommandLine)" }'], {encoding: 'utf8', maxBuffer: 64 << 20});
    if (r.status !== 0) return null;
    return r.stdout
      .split(/\r?\n/)
      .map((l) => l.split('\t'))
      .filter((a) => a.length >= 3)
      .map(([pid, ppid, ...cmd]) => ({pid: Number(pid), ppid: Number(ppid), cmd: cmd.join('\t')}));
  }
  const r = spawnSync('ps', ['-A', '-o', 'pid=,ppid=,command='], {encoding: 'utf8', maxBuffer: 64 << 20});
  if (r.status !== 0) return null;
  return r.stdout
    .split('\n')
    .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/))
    .filter(Boolean)
    .map((m) => ({pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3]}));
};

/** The executable's base name, lower case, without .exe. */
const exe = (cmd) => {
  const first = cmd.match(/^"([^"]+)"|^(\S+)/);
  const p = first ? first[1] ?? first[2] : cmd;
  return path.basename(p).toLowerCase().replace(/\.exe$/, '');
};

/** Running render work, or null when the process list cannot be read. */
export const busyProcesses = () => {
  const all = list();
  if (!all) return null;
  // this process and every ancestor (npm, the shell that ran a chained line, the terminal)
  const byPid = new Map(all.map((p) => [p.pid, p]));
  const mine = new Set([process.pid]);
  for (let p = byPid.get(process.pid) ?? {ppid: process.ppid}; p && p.ppid && !mine.has(p.ppid); p = byPid.get(p.ppid)) mine.add(p.ppid);
  mine.add(process.ppid);
  return all.filter((p) => {
    if (mine.has(p.pid) || !p.cmd) return false;
    // only node itself does the work; shells, npm/npx wrappers and Chrome helpers are not counted
    if (exe(p.cmd) !== 'node') return false;
    return WORK.some((re) => re.test(p.cmd));
  });
};
