/** Headless speed test of the logic step: npm run bench */
import { loadContent } from '../src/core/content';
import { Sandbox } from '../src/core/sandbox';

const box = new Sandbox(loadContent(), 'BENCH');
box.startStress();
for (let i = 0; i < 300; i++) box.step(); // let the armies collide and the JIT settle
const times: number[] = [];
for (let i = 0; i < 1800; i++) {
  const t = performance.now();
  box.step();
  times.push(performance.now() - t);
}
times.sort((a, b) => a - b);
const avg = times.reduce((a, b) => a + b, 0) / times.length;
const at = (q: number) => times[Math.floor(times.length * q)]!;
const { allyCount, enemyCount, shotCount } = box.world;
console.log(`${allyCount - 1} minions, ${enemyCount} enemies, ${shotCount} shots, 60 s of battle`);
console.log(`logic step: avg ${avg.toFixed(3)} ms, median ${at(0.5).toFixed(3)}, p99 ${at(0.99).toFixed(3)}, max ${at(0.9999).toFixed(3)}`);
console.log(`a 60 fps frame has 16.7 ms; logic runs on every second frame`);
if (avg > 4) {
  console.error('FAIL: average above the 4 ms budget');
  process.exit(1);
}
