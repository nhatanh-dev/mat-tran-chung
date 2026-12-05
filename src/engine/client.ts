import type { Balance } from './balance';
import { rngFrom } from './rng';
import type { Role } from './types';

type LampPlayer = { role: Role | null; carrying: boolean; lockUntil: number; allDone: boolean };
export function lampCheck(p: LampPlayer, lamp: { pool: Role | 'shared' }, t: number) {
  if (lamp.pool !== 'shared' && lamp.pool !== p.role) return 'otherLamp';
  if (p.carrying) return 'carryFirst';
  if (p.lockUntil > t) return 'locked';
  return p.allDone ? 'allDone' : 'open';
}
export function cardKey(cardOpen: boolean, key: string, optionCount: number) {
  if (!cardOpen) return null;
  if (key === 'Escape') return { type: 'close' } as const;
  if (!/^[123]$/.test(key) || Number(key) > optionCount) return null;
  return { type: 'choose', index: Number(key) - 1 } as const;
}

/** Điểm xuất hiện đầu PLAY: ngẫu nhiên có hạt giống theo uid quanh trụ mình (docs/03 mục 2). */
export function spawnPoint(role: Role, uid: string, round: number, b: Balance) {
  const rand = rngFrom(`spawn:${round}:${uid}`),
    c = b.map.pillars[role];
  const a = rand() * Math.PI * 2,
    r = b.map.pillarBodyRadius + 1 + rand() * (b.map.spawnRadiusAroundOwnPillar - b.map.pillarBodyRadius - 1);
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, ry: a + Math.PI / 2 };
}
