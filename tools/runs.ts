/** Bot plays whole runs: npm run sim:runs [runs per row] [--builds | --loot | --synergies | --perks | --tunes | --welds | --parts | --meter] [--world=dance] */
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { TICK_RATE } from '../src/core/constants';
import { loadContent } from '../src/core/content';
import { Rng } from '../src/core/rng';
import { Run, perkList } from '../src/core/run';
import { worldList } from '../src/core/tunes';
import { playRun, type Bot } from './bot';

type Opts = ConstructorParameters<typeof Bot>[1];
const n = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 30);
const content = loadContent();
const worldId = process.argv.find((a) => a.startsWith('--world='))?.slice(8) ?? (process.argv.includes('--tunes') ? 'dance' : process.argv.includes('--welds') || process.argv.includes('--parts') ? 'salvage' : process.argv.includes('--meter') ? 'fare' : 'plain');

/** Two perks, varied but repeatable. */
const randomPerks = (i: number) => {
  const rng = new Rng(`perks${i}`);
  const a = rng.pick(perkList).id;
  return [a, rng.pick(perkList.filter((p) => p.id !== a)).id];
};

function row(name: string, opts: Opts, lootId?: string, perkIds?: string[], partId?: string): void {
  let welds = 0, fares = 0;
  let won = 0, min = 0, merges = 0, gold = 0, top = 0, stuck = 0;
  const lostOn: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const run = new Run(content, `runs/${i}`, worldId, undefined, perkIds ?? randomPerks(i));
    if (lootId) run.equip(content.loot.find((l) => l.id === lootId)!);
    if (partId) for (let k = 0; k < 4; k++) run.hold.push(content.parts.find((p) => p.id === partId)!);
    playRun(run, opts);
    if (run.state === 'won') won++;
    else if (run.state === 'lost') {
      const where = run.bossAwake ? 'boss' : `floor ${run.floorIndex + 1}`;
      lostOn[where] = (lostOn[where] ?? 0) + 1;
    } else stuck++;
    min += run.stats.ticks / TICK_RATE / 60;
    merges += run.stats.merges;
    gold += run.stats.gold;
    welds += run.stats.welds;
    fares += run.stats.fares;
    top += run.squad.filter((m) => m.tier === 3).length;
  }
  const a = (v: number) => (v / n).toFixed(1).padStart(6);
  console.log(`${name.padEnd(22)} win ${String(Math.round((won / n) * 100)).padStart(3)}%  min${a(min)}  merges${a(merges)}  gold${a(gold)}  tier3${a(top)}${welds ? `  welds${a(welds)}` : ''}${fares ? `  fares${a(fares)}` : ''}  lost: ${JSON.stringify(lostOn)}${stuck ? `  STUCK ${stuck}` : ''}`);
}

type Row = [name: string, opts: Opts, lootId?: string, perkIds?: string[], partId?: string];
const forSale = content.units.filter((x) => x.cost).map((x) => x.id);
const only = (...ids: string[]): Row => [`only ${ids.join('+')}`, { only: ids }];
const rows: Row[] = process.argv.includes('--tunes')
  ? [['changes tunes', {}], ...worldList.find((w) => w.id === worldId)!.tunes!.list.map((x): Row => [`only ${x.id}`, { tune: x.id }])]
  : process.argv.includes('--meter')
  ? [...[1, 3, 99].map((p): Row => [p > 90 ? 'clears every street' : `drives off at ${p}`, { patience: p }]), ...[8, 11, 15].map((p): Row => [`stays until ${p}`, { patience: p, linger: true }])]
  : process.argv.includes('--parts')
  ? [['no free parts', {}], ...content.parts.map((p): Row => [`4 free ${p.id}`, {}, undefined, undefined, p.id])]
  : process.argv.includes('--welds')
  ? [['welds as suggested', {}], ['welds at random', { weld: 'random' }], ['never welds', { weld: 'never' }]]
  : process.argv.includes('--synergies')
  ? [['no plan', {}], ...content.synergies.map((s): Row => [`focus ${s.id}`, { focus: [s.id] }]),
    ...[['fighter', 'swift'], ['marksman', 'ember'], ['mystic', 'spirit'], ['warden', 'steady']].map((f): Row => [`focus ${f.join('+')}`, { focus: f }])]
  : process.argv.includes('--perks')
  ? [['no perks', {}, undefined, []], ...perkList.map((p): Row => [`only ${p.id}`, {}, undefined, [p.id]])]
  : process.argv.includes('--loot')
  ? [['no free item', {}], ...content.loot.map((l): Row => [`free ${l.id}`, {}, l.id])]
  : process.argv.includes('--builds')
    ? [['buys anything', {}], ...forSale.map((u): Row => [`no ${u}`, { only: forSale.filter((x) => x !== u) }]),
      only('guard', 'mender'), only('guard', 'bow'), only('blade', 'mender'), only('guard', 'lobber'), only('caller', 'mender'), only('bow', 'lobber')]
    : [['explores everything', {}], ['leaves at danger 4', { patience: 4 }], ['leaves at danger 2', { patience: 2 }]];

const part = process.argv.find((a) => a.startsWith('--row='));
if (part) {
  row(...rows[Number(part.slice(6))]!);
} else {
  // one process per row, a few at a time, leaving a core free
  const t = performance.now();
  const out: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    for (let i = next++; i < rows.length; i = next++) {
      const { stdout } = await promisify(execFile)(process.execPath, [...process.execArgv, ...process.argv.slice(1), `--row=${i}`]);
      out[i] = stdout.trimEnd();
    }
  }));
  console.log(out.join('\n'));
  console.log(`${((performance.now() - t) / 1000).toFixed(1)} s`);
}
