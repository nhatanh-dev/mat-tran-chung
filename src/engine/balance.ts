import { z } from 'zod';
import raw from '../../config/balance.json';
import { ROLES } from './types';

const role = z.enum(ROLES);
const sec = z.number().nonnegative();
const pos = z.number().positive();
const frac = z.number().min(0).max(1);
const point = z.object({ x: z.number(), z: z.number() });

const wave = z
  .object({
    id: z.number().int(),
    name: z.string().min(1),
    warnAt: sec,
    impactAt: sec,
    target: z.enum(['lowest', 'all']),
    topic: z.enum(['forces', 'people_vs_aggressor', 'tiers', 'principle', 'history', 'today', 'mixed']),
    damage: sec,
    requiredFrac: frac,
  })
  .refine((w) => w.warnAt < w.impactAt, 'warnAt phải nhỏ hơn impactAt');

const strategyTarget = z.object({
  minStars: z.number().optional(),
  maxStars: z.number().optional(),
  minShare: frac.optional(),
  maxZeroStarShare: frac.optional(),
});

export const balanceSchema = z
  .object({
    version: z.number().int(),
    timing: z.object({
      lobbySecRecommended: sec,
      rulesSec: sec,
      countdownSec: sec,
      playSec: pos,
      resultsSec: sec,
      debriefSec: sec,
      lateJoinCutoffSec: sec,
    }),
    roles: z.object({
      order: z.array(role).length(4),
      danTocShare: frac,
      minPlayersToStart: z.number().int().positive(),
      maxPlayers: z.number().int().positive(),
      nameMaxGraphemes: z.number().int().positive(),
      nameMaxCodeUnits: z.number().int().positive(),
    }),
    map: z.object({
      unitsPerMeter: pos,
      boundsRadius: pos,
      plazaRadius: pos,
      pillarBodyRadius: pos,
      pillars: z.record(role, point),
      deliverRadius: pos,
      ringInner: pos,
      ringOuter: pos,
      lampRadius: pos,
      lamps: z.array(point.extend({ id: z.string().min(1), pool: z.enum(['shared', ...ROLES]) })).min(1),
      spawnRadiusAroundOwnPillar: pos,
    }),
    movement: z.object({ speed: pos, clickToMoveArriveRadius: pos, collideWithPlayers: z.boolean() }),
    pillars: z.object({
      initial: sec,
      floor: sec,
      max: pos,
      threadsPerMemberToFill: pos,
      minEffectiveMembers: z.number().int().positive(),
      ceilingMargin: sec,
      pendingMax: z.number().int().nonnegative(),
    }),
    answers: z.object({
      wrongRevealMs: sec,
      wrongLockMs: sec,
      threadOnlyOnFirstCorrectPerQuestion: z.boolean(),
      warningTopicPreference: z.boolean(),
    }),
    waves: z.array(wave).min(1),
    targetTieBreakOrder: z.array(role).length(4),
    shield: z.object({
      defenderWeight: sec,
      supportThreadWeight: sec,
      minRequired: z.number().int().positive(),
      maxTotalRequiredFrac: frac,
    }),
    stars: z
      .array(
        z.object({
          stars: z.number().int().min(0).max(3),
          minAvg: sec,
          minLowest: sec,
          title: z.string().min(1),
        }),
      )
      .min(1),
    results: z.object({
      mostWrongCount: z.number().int().positive(),
      mostWrongMinAttempts: z.number().int().positive(),
      mostWrongFallbackMinAttempts: z.number().int().positive(),
      counterfactualSampleEverySec: pos,
      counterfactualTieBand: sec,
    }),
    network: z.object({
      posHz: pos,
      posMinMove: sec,
      posQuantize: pos,
      stateHz: pos,
      snapshotEverySec: pos,
      heartbeatSec: pos,
      playerStaleSec: pos,
      playerGhostRemoveSec: pos,
      hostStaleSec: pos,
      deliverDistanceTolerance: sec,
      interpolationDelayMs: sec,
    }),
    performance: z.object({ maxDpr: pos, lowFpsThreshold: pos, lowFpsWindowSec: pos, lowModeDpr: pos }),
    botTargets: z.object({
      selfish_acc50: strategyTarget,
      balanced_acc65: strategyTarget,
      balanced_acc80: strategyTarget,
      noDanToc_acc80: strategyTarget,
      balanced_any: strategyTarget,
      humanModel: z.object({
        answerSecMin: sec,
        answerSecMax: sec,
        idleChancePerCycle: frac,
        idleSec: sec,
        alarmGuardShare: frac,
      }),
    }),
  })
  .superRefine((b, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (b.pillars.floor > b.pillars.initial) issue('pillars.floor > pillars.initial');
    if (b.map.ringInner >= b.map.ringOuter) issue('ringInner phải nhỏ hơn ringOuter');
    if (new Set(b.roles.order).size !== 4) issue('roles.order phải đủ 4 vai khác nhau');
    if (new Set(b.targetTieBreakOrder).size !== 4) issue('targetTieBreakOrder phải đủ 4 vai khác nhau');
    for (const w of b.waves) if (w.impactAt > b.timing.playSec) issue(`đợt ${w.id}: impactAt vượt playSec`);
    if (b.stars.at(-1)?.minAvg !== 0 || b.stars.at(-1)?.minLowest !== 0)
      issue('mức sao cuối phải có ngưỡng 0');
  });

export type Balance = z.infer<typeof balanceSchema>;

export function parseBalance(data: unknown): Balance {
  return balanceSchema.parse(data);
}

export const balance: Balance = parseBalance(raw);
