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
