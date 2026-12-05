import { z } from 'zod';
import raw from '../../content/questions.json' with { type: 'json' };
import { graphemeLength } from './text';
import { ROLES } from './types';
import type { Role } from './types';
import { rngFrom, shuffle } from './rng';

const text = (max: number) =>
  z
    .string()
    .min(1)
    .refine((s) => graphemeLength(s) <= max, `dài quá ${max} ký tự`);

const base = z.object({
  id: z.string().regex(/^[SDEAT]\d{2}$/),
  pool: z.enum(['shared', ...ROLES]),
  kind: z.enum(['tinh_huong', 'khai_niem', 'moc_su_kien']),
  topic: z.enum(['forces', 'people_vs_aggressor', 'tiers', 'principle', 'history', 'today']),
  hypothetical: z.boolean(),
  prompt: text(160),
  explain: text(110),
  source: z.string().min(1),
  review: z.enum(['verified', 'team']),
});

const question = z
  .discriminatedUnion('type', [
    base.extend({ type: z.literal('forces'), answer: z.number().int().min(0).max(2) }),
    base.extend({ type: z.literal('truefalse'), answer: z.number().int().min(0).max(1) }),
    base.extend({
      type: z.literal('single'),
      options: z.array(text(48)).min(2).max(3),
      answer: z.number().int().min(0),
    }),
  ])
  .refine((q) => q.type !== 'single' || q.answer < q.options.length, 'answer ngoài phạm vi options')
  .refine(
    (q) => q.hypothetical === q.prompt.startsWith('Giả định:'),
    'prompt "Giả định:" <=> hypothetical: true',
  )
  .refine(
    (q) =>
      q.pool === 'shared' || q.id[0] === { dan_toc: 'D', dong_duong: 'E', a_phi: 'A', the_gioi: 'T' }[q.pool],
    'tiền tố id không khớp pool',
  )
  .refine((q) => q.pool !== 'shared' || q.id[0] === 'S', 'câu chung phải có id S..');

export const questionBankSchema = z
  .object({
    version: z.number().int(),
    forceOptions: z.array(z.string().min(1)).length(3),
    forceShort: z.array(z.string().min(1)).length(3),
    forceIcons: z.array(z.string().min(1)).length(3),
    questions: z.array(question).min(1),
  })
  .refine((b) => new Set(b.questions.map((q) => q.id)).size === b.questions.length, 'id câu hỏi bị trùng');

export type QuestionBank = z.infer<typeof questionBankSchema>;
export type Question = QuestionBank['questions'][number];

export function parseQuestionBank(data: unknown): QuestionBank {
  return questionBankSchema.parse(data);
}

export const questionBank: QuestionBank = parseQuestionBank(raw);

export type Queue = { order: string[]; wrong: string[]; review: boolean };
export const queueSeed = (room: string, round: number, uid: string) => `${room}:${round}:${uid}`;

function refill(queue: Queue) {
  if (!queue.order.length && queue.wrong.length) {
    queue.order = queue.wrong;
    queue.wrong = [];
    queue.review = true;
  }
}

export function createQueue(
  bank: QuestionBank,
  role: Role,
  seed: string,
  answered: Record<string, number> = {},
): Queue {
  const random = rngFrom(seed);
  const pool = (p: Question['pool']) =>
    shuffle(
      bank.questions.filter((q) => q.pool === p),
      random,
    );
  const own = pool(role),
    shared = pool('shared');
  const queue: Queue = { order: [], wrong: [], review: false };
  for (let i = 0; i < Math.max(own.length, shared.length); i++) {
    for (const q of [own[i], shared[i]]) {
      if (!q || answered[q.id] === 1) continue;
      (answered[q.id] === 0 ? queue.wrong : queue.order).push(q.id);
    }
  }
  refill(queue);
  return queue;
}

export function nextQuestion(queue: Queue, bank: QuestionBank, topic: Question['topic'] | 'mixed' | null) {
  const find = (id: string) => bank.questions.find((q) => q.id === id);
  const id = topic && topic !== 'mixed' ? queue.order.find((id) => find(id)?.topic === topic) : undefined;
  return find(id ?? queue.order[0]!) ?? null;
}

export function onAnswered(queue: Queue, qid: string, correct: boolean) {
  const i = queue.order.indexOf(qid);
  if (i < 0) return;
  queue.order.splice(i, 1);
  if (!correct) queue.wrong.push(qid);
  refill(queue);
}

export function onClosed(queue: Queue, qid: string) {
  const i = queue.order.indexOf(qid);
  if (i >= 0) queue.order.push(...queue.order.splice(i, 1));
}

export function optionOrder(q: Question, seed: string) {
  if (q.type === 'truefalse') return [0, 1];
  if (q.type === 'forces') return [0, 1, 2];
  return shuffle(
    q.options.map((_, i) => i),
    rngFrom(seed + ':' + q.id),
  );
}
