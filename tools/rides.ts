// Lets bots ride down many mountains and prints the tables for
// docs/decisions.md: `npm run rides`, or `npm run rides -- 60 alps 1` for
// fewer mountains, one land, one level. Uses several processor cores.

import { fork } from 'node:child_process';
import { makeHill } from '../src/core/hill.ts';
import { BENCH, LAND_IDS, LANDS, type Land } from '../src/core/lands.ts';
import { LEVELS, rulesOf, type LevelId } from '../src/core/levels.ts';
import { measure } from '../src/core/limits.ts';
import { clamp, noise } from '../src/core/math.ts';
import { pilot, type Manner } from '../src/core/pilot.ts';
import { chooseWay, descend, LONGEST, mannerOf, rideOf, RIVALS } from '../src/core/rivals.ts';
import { ski, skier } from '../src/core/ski.ts';

interface Job { kind: 'rides' | 'falls'; land: string; level: LevelId; from: number; to: number }
type Row = Record<string, number>;

const landOf = (id: string): Land => (id === 'bench' ? BENCH : LANDS[id as keyof typeof LANDS]);

function rides({ land, level, from, to }: Job): Row[] {
  const out: Row[] = [];
  for (let seed = from; seed < to; seed++) {
    const L = landOf(land);
    const rules = rulesOf(level, L);
    const hill = measure(makeHill(seed, L), rules);
    const row: Row = {};
    for (const [i, id] of RIVALS.entries()) {
      const { tape } = rideOf(hill, rules, level, id, i % 3, 0);
      row[id] = tape.t;
      row[`${id}!`] = tape.falls.length;
    }
    // The same hands take the nearest pass every time, and a thought-out way.
    const hands: Manner = { eyes: true, dare: 0.94, tuck: true };
    const near = descend(hill, rules, hill.plan.greedy, hands, 3);
    const planned = hill.plan.routes.slice(0, 3).map((r) => descend(hill, rules, r, hands, 3)).sort((a, b) => a.t - b.t)[0]!;
    row.near = near.t;
    row.planned = planned.t;
    row.gain = near.t - planned.t;
    // A good descent of a person: a way of the same kind as Дзвінка's, ridden closer to the limits.
    const good = descend(hill, rules, chooseWay(hill, rules, 'dzvinka', mannerOf('dzvinka', 1)), { eyes: true, dare: 1, tuck: true }, 3, { seed, jerk: 0.15, slack: 0.03 });
    row.good = good.t;
    row['good!'] = good.falls;
    row.beats = good.t < row.dzvinka! ? 1 : 0;
    const careful = hill.plan.routes.slice(0, 5).map((r) => descend(hill, rules, r, { eyes: true, dare: 0.8, top: 21, wood: 11 }, 3)).sort((a, b) => a.falls - b.falls)[0]!;
    row['careful!'] = careful.falls;
    for (const p of hill.plan.passes) if (p.type === 'cliff') row[`h${p.h}`] = p.max * 3.6;
    out.push(row);
  }
  return out;
}

/** Bots 12% over the limit with a shaking hand: how much the new flight saves. */
function falls({ from, to }: Job): Row[] {
  const out: Row[] = [];
  const rules = rulesOf(1, BENCH);
  for (let seed = from; seed < to; seed++) {
    const hill = measure(makeHill(seed, BENCH), rules);
    for (let s = 0; s < 3; s++) {
      const row: Row = {};
      for (const [name, loose, knees] of [['turns', true, false], ['straightens', false, false], ['straightens and bends', false, true]] as const) {
        const b = skier(hill, s * 6 - 6);
        const way = hill.way(s ? hill.plan.routes[s]! : hill.plan.greedy);
        while (!b.done && b.t < 150) {
          const c = pilot(b, hill, way, { dare: 1.12, tuck: knees, loose });
          if (!b.air) c.e = clamp(c.e + 0.8 * noise(b.t * 1.5, s * 7 + seed, 5), -1, 1);
          ski(b, c, hill, rules);
        }
        row[name] = b.falls;
      }
      out.push(row);
    }
  }
  return out;
}

if (process.send) {
  process.on('message', (job: Job) => {
    process.send!((job.kind === 'rides' ? rides : falls)(job));
  });
} else {
  const args = process.argv.slice(2);
  const many = Number(args.find((a) => /^\d{2,}$/.test(a)) ?? 200);
  const lands = [...LAND_IDS, 'bench'].filter((l) => args.includes(l));
  const levels = ([0, 1, 2] as LevelId[]).filter((l) => args.includes(String(l)));
  const jobs: Job[] = [];
  const part = 10;
  for (const land of lands.length ? lands : LAND_IDS) {
    for (const level of levels.length ? levels : [0, 1, 2] as LevelId[]) for (let k = 0; k < many; k += part) jobs.push({ kind: 'rides', land, level, from: k + 1, to: Math.min(many, k + part) + 1 });
  }
  if (!lands.length) for (let k = 0; k < 40; k += part) jobs.push({ kind: 'falls', land: 'bench', level: 1, from: k + 1, to: k + part + 1 });
  const got = new Map<string, Row[]>();
  // A few cores are left free: the computer is needed for other things too.
  await Promise.all(Array.from({ length: 6 }, () => new Promise<void>((done) => {
    const child = fork(import.meta.filename, { execArgv: ['--import', 'tsx'] });
    let job: Job | undefined;
    const next = (): void => {
      job = jobs.shift();
      if (job) child.send(job);
      else {
        child.disconnect();
        done();
      }
    };
    child.on('message', (rows: Row[]) => {
      const key = `${job!.kind} ${job!.land} ${job!.level}`;
      got.set(key, [...(got.get(key) ?? []), ...rows]);
      next();
    });
    next();
  })));
  const sorted = (rows: Row[], k: string): number[] => rows.map((r) => r[k]).filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  const at = (rows: Row[], k: string, q = 0.5): number => {
    const v = sorted(rows, k);
    return v[Math.min(v.length - 1, Math.floor(v.length * q))] ?? NaN;
  };
  const mean = (rows: Row[], k: string): number => sorted(rows, k).reduce((a, b) => a + b, 0) / Math.max(1, sorted(rows, k).length);
  for (const [key, rows] of [...got].sort()) {
    const [kind, land, level] = key.split(' ') as [string, string, string];
    if (kind === 'falls') {
      console.log(`\nFalls a descent, 12% over the limit (${rows.length} descents): ${Object.keys(rows[0]!).map((k) => `${k} ${mean(rows, k).toFixed(2)}`).join(', ')}`);
      continue;
    }
    console.log(`\n${land}, level ${level} (legs ${LEVELS[Number(level) as LevelId].legs}), ${rows.length} mountains`);
    console.log(`  ${RIVALS.map((id) => `${id} ${at(rows, id).toFixed(1)} s ${mean(rows, `${id}!`).toFixed(2)} falls`).join(' | ')}`);
    const stuck = rows.filter((r) => RIVALS.some((id) => r[id]! >= LONGEST)).length;
    if (stuck) {
      console.log(`  SOMEBODY IS STUCK on ${stuck} mountains`);
      process.exitCode = 1;
    }
    console.log(`  thinking gives ${at(rows, 'gain').toFixed(1)} s (${at(rows, 'gain', 0.1).toFixed(1)}..${at(rows, 'gain', 0.9).toFixed(1)}), the longest ride ${Math.max(...RIVALS.map((id) => at(rows, id, 1))).toFixed(0)} s`);
    console.log(`  a good descent ${at(rows, 'good').toFixed(1)} s, ${mean(rows, 'good!').toFixed(2)} falls, beats Дзвінка on ${(mean(rows, 'beats') * 100).toFixed(0)}%; a careful one falls ${mean(rows, 'careful!').toFixed(2)}, never on ${((rows.filter((r) => !r['careful!']).length / rows.length) * 100).toFixed(0)}%`);
    console.log(`  signs, km/h: ${[4, 5, 6, 7, 8, 9, 10].map((h) => `${h} m ${at(rows, `h${h}`).toFixed(0)}`).join(', ')}`);
  }
}
