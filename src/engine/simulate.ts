import type { Balance } from './balance';
import { build, byRole, EPS, initialPillars } from './pillars';
import type { EventOf, GameEvent, Role } from './types';
import { applyImpact, requiredFor, selectTargets } from './waves';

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
    required = 0,
    rotation = 0;
  const intl = b.roles.order.filter((r) => r !== 'dan_toc');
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
        required = requiredFor(e.N, wave, targets.length, b);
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
      case 'wave_impact': {
        const defenders = byRole<string[]>(() => []);
        for (const [uid, visit] of rings) {
          countVisit(uid, visit, e.t);
          if (!rates || visit.pillar === roles.get(uid)) defenders[visit.pillar].push(uid);
        }
        if (rates)
          for (const [uid, sec] of foreignSeconds) {
            const count = Math.floor(rates.get(uid)!.rate * sec);
            for (let i = 0; i < count; i++) {
              if (build(p, roles.get(uid)!, members, b) === 'none') break;
            }
          }
        applyImpact(
          p,
          targets,
          b.waves.find((w) => w.id === e.wave)!,
          required,
          defenders,
          support,
          members,
          b,
        );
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
