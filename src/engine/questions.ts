import { z } from 'zod';
import raw from '../../content/questions.json';
import { graphemeLength } from './text';
import { ROLES } from './types';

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
