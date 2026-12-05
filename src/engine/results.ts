import { balance, type Balance } from './balance';
import type { Counts } from './pillars';
import type { GameEvent } from './types';
import { activityRates, simulate } from './simulate';

export function computeStars(h: Counts, b = balance) {
  const lowest = b.targetTieBreakOrder.reduce((best, r) => (h[r] < h[best] ? r : best));
  const avg = b.roles.order.reduce((s, r) => s + h[r], 0) / b.roles.order.length;
  const stars = b.stars.find((s) => avg >= s.minAvg && h[lowest] >= s.minLowest)!.stars;
  return { stars, avg, lowest, lowestH: h[lowest], key: `end.${stars}` };
}

export function mostWrong(log: readonly GameEvent[], b: Balance) {
  const counts = new Map<string, { qid: string; attempts: number; wrong: number }>();
  for (const e of log)
    if (e.type === 'answer') {
      const row = counts.get(e.qid) ?? { qid: e.qid, attempts: 0, wrong: 0 };
      row.attempts++;
      if (!e.correct) row.wrong++;
      counts.set(e.qid, row);
    }
  const ranked = [...counts.values()]
    .filter((q) => q.wrong)
    .map((q) => ({ ...q, rate: q.wrong / q.attempts }))
    .sort((a, b) => b.rate - a.rate || b.attempts - a.attempts || a.qid.localeCompare(b.qid));
  const { mostWrongCount: count, mostWrongMinAttempts, mostWrongFallbackMinAttempts } = b.results;
  let rows = ranked.filter((q) => q.attempts >= mostWrongMinAttempts);
  if (rows.length < count) rows = ranked.filter((q) => q.attempts >= mostWrongFallbackMinAttempts);
  return { rows: rows.slice(0, count), key: rows.length ? 'wrong.title' : 'wrong.none' };
}

type Participant = { role: string | null; joinOrder: number; carrying: boolean };
function summaries(log: readonly GameEvent[], players: Record<string, Participant>, stars: number) {
  const times = activityRates(log);
  const person = (uid: string, p: Participant) => ({
    uid,
    stars,
    builds: 0,
    supports: 0,
    defenses: 0,
    crossDefenses: 0,
    correct: 0,
    attempts: 0,
    wrong: [] as string[],
    carryingAtEnd: p.carrying,
    seconds: times.get(uid)?.seconds ?? 0,
    joinOrder: p.joinOrder,
    accuracy: 0,
  });
  const people = Object.fromEntries(
    Object.entries(players)
      .filter(([, p]) => p.role)
      .map(([uid, p]) => [uid, person(uid, p)] as const),
  );
  for (const e of log) {
    if (e.type === 'deliver') people[e.uid]![e.kind === 'build' ? 'builds' : 'supports']++;
    if (e.type === 'answer') {
      const p = people[e.uid]!;
      p.attempts++;
      if (e.correct) p.correct++;
      else if (!p.wrong.includes(e.qid)) p.wrong.push(e.qid);
      p.accuracy = p.correct / p.attempts;
    }
    if (e.type === 'wave_impact')
      for (const [r, hit] of Object.entries(e.hits)) {
        for (const uid of hit.defenders) {
          people[uid]!.defenses++;
          if (players[uid]!.role !== r) people[uid]!.crossDefenses++;
        }
      }
  }
  return people;
}
type People = ReturnType<typeof summaries>;
export const personalSummary = (uid: string, people: People) => people[uid];
export function awardTitles(people: People) {
  const available = Object.values(people);
  const awards: { key: string; uid: string }[] = [];
  type Person = People[string];
  function award(key: string, score: (p: Person) => number, tie: (p: Person) => number) {
    available.sort((a, b) => score(b) - score(a) || tie(b) - tie(a) || a.joinOrder - b.joinOrder);
    if (available[0] && score(available[0]) > 0) awards.push({ key, uid: available.shift()!.uid });
  }
  award(
    'title.builder',
    (p) => p.builds,
    (p) => p.accuracy,
  );
  award(
    'title.guard',
    (p) => p.defenses,
    (p) => p.seconds,
  );
  award(
    'title.ally',
    (p) => p.supports + p.crossDefenses,
    (p) => p.seconds,
  );
  return awards;
}
export function counterfactualComments(
  real: number,
  k1: number,
  k2: number,
  log: readonly GameEvent[],
  b: Balance,
) {
  const band = b.results.counterfactualTieBand;
  const blocked = log.every(
    (e) => e.type !== 'wave_impact' || Object.values(e.hits).every((h) => h.dmg === 0),
  );
  return {
    k1:
      real - k1 >= band
        ? { key: 'cf.k1.better', d: Math.round(real - k1) }
        : k1 - real >= band
          ? { key: 'cf.k1.worse' }
          : { key: 'cf.k1.tie', reason: blocked ? 'cf.reason.blocked' : 'cf.reason.fewDefenders' },
    k2: { key: real - k2 >= band ? 'cf.k2.better' : 'cf.k2.tie' },
  };
}
export function computeResults(
  log: readonly GameEvent[],
  players: Record<string, Participant>,
  endedEarly: boolean,
  b: Balance,
) {
  function line(mode: 'identity' | 'k1' | 'k2') {
    const replay = simulate(log, b, mode);
    return { ...replay, ...computeStars(replay.final, b) };
  }
  const samples = log.filter((e) => e.type === 'pillars');
  const final = samples.at(-1)!.h;
  const real = { samples, final, ...computeStars(final, b) },
    k1 = line('k1'),
    k2 = line('k2');
  const people = summaries(log, players, real.stars);
  return {
    real,
    k1,
    k2,
    endedEarly,
    people,
    titles: awardTitles(people),
    mostWrong: mostWrong(log, b),
    comments: counterfactualComments(real.avg, k1.avg, k2.avg, log, b),
  };
}
