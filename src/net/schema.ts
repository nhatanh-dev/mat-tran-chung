import { z } from 'zod';
import { PHASES, ROLES } from '../engine/types';
import type { PosMsg, PState, PublicState } from './types';

// Kiểm dữ liệu đọc từ Firebase (dữ liệu ngoài). RTDB bỏ khóa có giá trị null, {} và [],
// nên các trường đó có mặc định để dựng lại đúng kiểu.

const role = z.enum(ROLES);
const num = z.number().finite();

export const namesSchema = z.record(z.string(), z.string());

export const rosterSchema = z.object({ name: z.string(), joinedAt: num, session: z.string() });

export const posSchema = z.object({
  x: num,
  z: num,
  ry: num,
  a: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  ts: num,
  r: role.optional(),
}) satisfies z.ZodType<PosMsg>;

const where = { ts: num, x: num.optional(), z: num.optional() };
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('answer'), round: num, qid: z.string(), choice: num, ...where }),
  z.object({ type: z.literal('deliver'), round: num, pillar: role, ...where }),
  z.object({ type: z.literal('close_card'), round: num, ...where }),
]);

const hintKey = z.enum([
  'hint.closer',
  'hint.onlyDanToc',
  'hint.wrongPillar',
  'hint.atCap',
  'hint.full',
  'hint.pendingFull',
]);
export const pstateSchema = z.object({
  name: z.string().default(''),
  role: role.nullable().default(null),
  carrying: z.boolean().default(false),
  answered: z.record(z.string(), num).default({}),
  lockUntil: num.default(0),
  lastSeq: num.default(0),
  toast: z.object({ key: hintKey, n: num }).nullable().default(null),
  rejected: z.enum(['full', 'name']).optional(),
}) satisfies z.ZodType<PState, unknown>;

const pillar = z.object({ h: num, pending: num.default(0), cap: num, members: num.default(0) });
export const stateSchema = z.object({
  phase: z.enum(PHASES),
  round: num,
  phaseStartAt: num,
  pausedAt: num.nullable().default(null),
  pauseReason: z.enum(['mc', 'host_offline']).nullable().default(null),
  pausedTotal: num.default(0),
  hostBeat: num,
  pillars: z.object({ dan_toc: pillar, dong_duong: pillar, a_phi: pillar, the_gioi: pillar }),
  wave: z
    .object({
      index: num,
      targets: z.array(role),
      focus: role.nullable().default(null),
      status: z.array(
        z.object({
          target: role,
          inRing: num,
          counted: num.default(0),
          support: num.default(0),
          shield: num,
          required: num,
          need: num,
          closed: z.boolean(),
          roles: z
            .partialRecord(role, z.tuple([num, num]))
            .nullable()
            .default(null),
        }),
      ),
    })
    .nullable()
    .default(null),
  lastImpact: z
    .object({
      wave: num,
      t: num,
      dmg: z.partialRecord(role, num).default({}),
      miss: z.partialRecord(role, z.array(role)).default({}),
    })
    .nullable()
    .default(null),
  N: num.default(0),
  endedEarly: z.boolean().default(false),
  countdownT: num.nullable().default(null),
  step: num.default(0),
  hideNames: z.boolean().default(false),
}) satisfies z.ZodType<PublicState, unknown>;

/** Bỏ khóa undefined (Firebase từ chối giá trị undefined). */
export const clean = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
