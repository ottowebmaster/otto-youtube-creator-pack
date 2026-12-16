#!/usr/bin/env node
// Is anything rendering right now?   npm run busy
// Prints the running Remotion render / still / studio / bundle processes and this kit's preview, cast and
// commit scripts. Exit 0 = nothing running (safe to start a render), 1 = something is running, 2 = cannot tell.
// One render at a time: two at once on a small machine swap, slow down and can capture broken frames.
import {busyProcesses} from './lib/busy.mjs';

const procs = busyProcesses();
if (procs === null) {
  console.log('Cannot read the process list on this system: check your task manager for remotion / node processes.');
  process.exit(2);
}
if (!procs.length) {
  console.log('Nothing is rendering.');
  process.exit(0);
}
console.log(`${procs.length} render process(es) running:`);
for (const p of procs) console.log(`  ${String(p.pid).padStart(7)}  ${p.cmd.length > 160 ? p.cmd.slice(0, 157) + '...' : p.cmd}`);
console.log('Wait for them to finish (or stop them if they are yours and stuck) before starting another render.');
process.exit(1);
