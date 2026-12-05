import type { Balance } from './balance';
import { build, byRole, EPS, initialPillars } from './pillars';
import type { EventOf, GameEvent, Role } from './types';
import { applyImpact, divideCheck, requiredFor, selectTargets, shieldValue, surgeNeed, uniformNeed, type Need } from './waves';

type Visit = { pillar: Role; since: number };
export function activityRates(log: readonly GameEvent[]) {
  const stats = new Map<string, { joined: number; threads: number; seconds: number; rate: number }>();
  const open = new Map<string, Visit>();
  const end = log.at(-1)?.t ?? 0;
  for (const e of log) {
    if (e.type === 'join') stats.set(e.uid, { joined: e.t, threads: 0, seconds: 0, rate: 0 });
    if (e.type === 'answer' && e.firstCorrect) stats.get(e.uid)!.threads++;
    if (e.type === 'ring_enter') open.set(e.uid, { pillar: e.pillar, since: e.t });
    if (e.type === 'ring_exit') {
      const visit = open.get(e.uid);
      if (visit) stats.get(e.uid)!.seconds += e.t - visit.since;
      open.delete(e.uid);
    }
  }
  for (const [uid, s] of stats) {
    const visit = open.get(uid);
    if (visit) s.seconds += end - visit.since;
    s.rate = s.threads / Math.max(EPS, end - s.joined - s.seconds);
  }
  return stats;
}

export function simulate(log: readonly GameEvent[], b: Balance, transform: 'identity' | 'k1' | 'k2') {
  const p = initialPillars(b),
    members = byRole(() => 0);
  const roles = new Map<string, Role>(),
    rings = new Map<string, Visit>();
  const foreignSeconds = new Map<string, number>();
  const rates = transform === 'k1' ? activityRates(log) : null;
  const samples: EventOf<'pillars'>[] = [];
  let support = byRole(() => 0),
    targets: Role[] = [],
    required: Need = {},
    N = 0,
    rotation = 0;
  const intl = b.roles.order.filter((r) => r !== 'dan_toc');
  /** Người trong vòng còn được tính ở kịch bản này: k1 = ai về trụ nấy, bỏ người vai khác. */
  function inRings() {
    const ids = byRole<string[]>(() => []);
    for (const [uid, visit] of rings) if (!rates || visit.pillar === roles.get(uid)) ids[visit.pillar].push(uid);
    return ids;
  }
  function countVisit(uid: string, visit: Visit, t: number) {
    if (rates && visit.pillar !== roles.get(uid))
      foreignSeconds.set(uid, (foreignSeconds.get(uid) ?? 0) + t - visit.since);
  }
  for (const e of log) {
    switch (e.type) {
      case 'join':
        roles.set(e.uid, e.role);
        members[e.role]++;
        break;
      case 'move':
        roles.set(e.uid, e.to);
        members[e.from]--;
        members[e.to]++;
        break;
      case 'active':
        members[e.role]++;
        break;
      case 'inactive':
        members[e.role]--;
        break;
      case 'deliver': {
        if (e.kind === 'support' && transform !== 'k1') support[e.pillar]++;
        else {
          let r = e.role;
          if (transform === 'k2' && r === 'dan_toc') r = intl[rotation++ % intl.length]!;
          build(p, r, members, b);
        }
        break;
      }
      case 'wave_warn': {
        const wave = b.waves.find((w) => w.id === e.wave)!;
        targets = selectTargets(p, wave, b);
        N = e.N;
        required = uniformNeed(targets, requiredFor(N, wave, targets.length, b));
        support = byRole(() => 0);
        foreignSeconds.clear();
        break;
      }
      case 'ring_enter':
        rings.set(e.uid, { pillar: e.pillar, since: e.t });
        break;
      case 'ring_exit': {
        const visit = rings.get(e.uid);
        if (visit) countVisit(e.uid, visit, e.t);
        rings.delete(e.uid);
        break;
      }
      case 'wave_surge': {
        // Trụ dồn đòn tính lại theo lá chắn của chính kịch bản này.
        const ids = inRings(),
          ratio = Object.fromEntries(
            targets.map((r) => [r, shieldValue(ids[r].length, support[r], b) / (required[r] ?? 1)]),
          );
        required = surgeNeed(targets, ratio, N, b).required;
        break;
      }
      case 'wave_impact': {
        const wave = b.waves.find((w) => w.id === e.wave)!;
        for (const [uid, visit] of rings) countVisit(uid, visit, e.t);
        let defenders = inRings();
        // "Gieo thù hằn": không có vị trí trong log → dùng người được tính thật; k1 không còn ai
        // khác vai trong vòng nên không còn cặp nào.
        if (wave.rule === 'pairs')
          defenders = byRole((r) => (rates ? [] : defenders[r].filter((u) => e.hits[r]?.defenders.includes(u))));
        const unity = Object.fromEntries(
          targets.map((r) => [r, wave.rule === 'divide' ? divideCheck(defenders[r].map((u) => roles.get(u)!), members, b).unity : 1]),
        );
        if (rates)
          for (const [uid, sec] of foreignSeconds) {
            const count = Math.floor(rates.get(uid)!.rate * sec);
            for (let i = 0; i < count; i++) {
              if (build(p, roles.get(uid)!, members, b) === 'none') break;
            }
          }
        applyImpact(p, targets, wave, required, defenders, support, members, b, unity);
        rings.clear();
        break;
      }
      case 'pillars':
        samples.push({ ...e, h: byRole((r) => p[r].h), pending: byRole((r) => p[r].pending) });
        break;
    }
  }
  return { samples, final: byRole((r) => p[r].h) };
}
