/**
 * Headless balance check: npm run sim [battles per matchup]
 * Each unit fills the same slot in a mixed squad, so support units are judged fairly.
 */
import { loadContent } from '../src/core/content';
import { duel } from '../src/core/duel';
import strings from '../src/theme/strings.json'; // not the theme itself: Node cannot load its images

const nameOf = (id: string): string => (strings.names as Record<string, string>)[id] ?? id;

const runs = Number(process.argv[2] ?? 30);
const content = loadContent();
const CORE = { guard: 2, blade: 2, bow: 2 };
const FOES: [string, Record<string, number>][] = [
  ['swarm', { runner: 60, grunt: 26 }],
  ['ranged', { spitter: 26, grunt: 14 }],
  ['bruisers', { brute: 8, grunt: 16 }],
];

type Row = { name: string; cells: { win: number; hp: number }[]; score: number };
const test = (name: string, squad: Record<string, number>): Row => {
  const cells = FOES.map(([label, foes]) => {
    let win = 0, hp = 0;
    for (let i = 0; i < runs; i++) {
      const r = duel(content, squad, foes, `sim/${label}/${i}`);
      win += r.win ? 1 : 0;
      hp += r.hpLeft;
    }
    return { win: win / runs, hp: hp / runs };
  });
  return { name, cells, score: cells.reduce((s, c) => s + c.win * 0.5 + c.hp * 0.5, 0) / cells.length };
};

const start = performance.now();
const rows = content.units.filter((u) => !u.summonOnly).map((u) => {
  const squad: Record<string, number> = { ...CORE };
  squad[u.id] = (squad[u.id] ?? 0) + 4;
  return test(`${nameOf(u.id)} x4 + core`, squad);
});
const mean = rows.reduce((s, r) => s + r.score, 0) / rows.length;
const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
console.log(`${runs} battles per cell. Each cell: wins / squad health left.\n`);
console.log('squad'.padEnd(20), ...FOES.map(([l]) => l.padEnd(14)), 'score');
for (const r of rows) {
  const flag = r.score > mean * 1.3 ? '  <-- strong' : r.score < mean * 0.7 ? '  <-- weak' : '';
  console.log(r.name.padEnd(20), ...r.cells.map((c) => `${pct(c.win)} / ${pct(c.hp)}`.padEnd(14)), r.score.toFixed(2) + flag);
}
console.log(`\n${runs * rows.length * FOES.length} battles in ${((performance.now() - start) / 1000).toFixed(1)} s`);
