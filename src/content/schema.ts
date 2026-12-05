import { z } from 'zod';

/** שכבת אמינות המקור — CONTENT_MAP.md §8.2 */
export const SourceTier = z.enum(['official', 'official_derived', 'academy', 'reference', 'draft']);
export type SourceTier = z.infer<typeof SourceTier>;

export const Source = z.object({
  tier: SourceTier,
  name: z.string().min(1),
  url: z.string().url().nullable().optional(),
  locator: z.string().nullable().optional(),
  accessed: z.string().nullable().optional(),
});
export type Source = z.infer<typeof Source>;

/**
 * סטטוס אימות:
 * - verified        — נבדק ואושר ע"י אדם
 * - source_verified — נבדק מול מקור מתועד (מחקר), טרם אושר ע"י אדם
 * - needs_review    — דורש בדיקה; מוצג עם תג "טרם אומת"
 * - draft           — טיוטה; לא מוצג כשמופעל "רק תוכן מאומת"
 * - rejected        — נפסל; לא מוצג
 */
export const VerificationStatus = z.enum(['verified', 'source_verified', 'needs_review', 'draft', 'rejected']);
export type VerificationStatus = z.infer<typeof VerificationStatus>;

export const Verification = z.object({
  status: VerificationStatus,
  /** יומן הבדיקה המלא (מה נבדק, איפה, מה נמצא) */
  note: z.string().nullable().optional(),
  /** משפט קצר ללומד: למה הפריט עדיין לא אומת סופית. מוצג בממשק במקום ההערה הכללית */
  reason: z.string().nullable().optional(),
  by: z.string().nullable().optional(),
  at: z.string().nullable().optional(),
  /** סבב אימות (למשל 'B1'). פריט עם batch נכנס לבאנדל רק כשהוא verified (שער ב-content-build) */
  batch: z.string().nullable().optional(),
});
export type Verification = z.infer<typeof Verification>;

export const Topic = z.enum(['shibbushim', 'idioms', 'spelling', 'punctuation', 'essay']);
export type Topic = z.infer<typeof Topic>;

export const Idiom = z.object({
  id: z.string(),
  officialNo: z.number().int().min(1).max(149).nullable(),
  text: z.string().min(2),
  meaning: z.string().nullable().optional(),
  meaningShort: z.string().nullable().optional(),
  literal: z.string().nullable().optional(),
  example: z.string().nullable().optional(),
  mnemonic: z.string().nullable().optional(),
  origin: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  /** מסיחים בסגנון המבחן: פירושים שגויים מתקבלים על הדעת */
  trapMeanings: z.array(z.string()).optional(),
  /** מסיחים בסגנון המבחן: צורות שגויות של הביטוי ("מהי הצורה הנכונה?") */
  wrongForms: z.array(z.string()).optional(),
  sources: z.array(Source),
  verification: Verification,
});
export type Idiom = z.infer<typeof Idiom>;

export const Rule = z.object({
  id: z.string(),
  topic: Topic,
  subtopic: z.string(),
  title: z.string(),
  body: z.string(),
  correctExamples: z.array(z.string()).default([]),
  wrongExamples: z.array(z.string()).default([]),
  source: Source,
  /** מקורות נוספים (למשל האקדמיה לצד ספר הקורס) */
  alsoSources: z.array(Source).optional(),
  /** הערה ללומד (למשל היתר האקדמיה כשמלמדים את הנוסח המחמיר) */
  note: z.string().nullable().optional(),
  /** הוצא משימוש — נשאר בבאנדל כדי לא לשבור מזהים, לא מוצג */
  retired: z.boolean().optional(),
  verification: Verification,
});
export type Rule = z.infer<typeof Rule>;

export const Option = z.object({ id: z.string(), text: z.string().min(1) });

const QuestionBase = z.object({
  id: z.string(),
  topic: Topic,
  subtopic: z.string(),
  ruleId: z.string().nullable().optional(),
  difficulty: z.number().int().min(1).max(3).default(2),
  prompt: z.string(),
  explanation: z.string().nullable().optional(),
  origin: z.enum(['original', 'official']).default('original'),
  /** הוצאה משימוש — נשארת בבאנדל (SRS לפי q.id), לא מוגשת */
  retired: z.boolean().optional(),
  source: Source,
  verification: Verification,
});

export const ChoiceQuestion = QuestionBase.extend({
  type: z.enum(['choose_correct', 'spelling_choice']),
  stem: z.string().nullable().optional(),
  options: z.array(Option).min(2).max(5),
  correct: z.string(),
});
export const SpotErrorQuestion = QuestionBase.extend({
  type: z.literal('spot_error'),
  sentence: z.string(),
  errorText: z.string(),
  fixText: z.string(),
});
export const Question = z.discriminatedUnion('type', [ChoiceQuestion, SpotErrorQuestion]);
export type Question = z.infer<typeof Question>;
export type ChoiceQuestion = z.infer<typeof ChoiceQuestion>;
export type SpotErrorQuestion = z.infer<typeof SpotErrorQuestion>;

export const TopicBank = z.object({
  topic: Topic,
  rules: z.array(Rule),
  questions: z.array(Question),
});
export type TopicBank = z.infer<typeof TopicBank>;

/* ===== חיבור ===== */
export const Connective = z.object({
  id: z.string(),
  word: z.string(),
  relation: z.string(),
  /** קשרים קרובים שאפשר להגן עליהם — לא יוצעו כמסיח במשחק */
  notDistractors: z.array(z.string()).optional(),
  example: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  source: Source,
  verification: Verification,
});
export const EssayPrompt = z.object({
  id: z.string(),
  taskType: z.enum(['argument', 'expository', 'quote_response']),
  text: z.string(),
  taskWords: z.array(z.string()),
  demand: z.string().nullable().optional(),
  outline: z
    .object({ opening: z.string(), body: z.array(z.string()), conclusion: z.string() })
    .nullable()
    .optional(),
  source: Source,
  verification: Verification,
});
export const OutlineExercise = z.object({
  id: z.string(),
  promptId: z.string(),
  cards: z.array(
    z.object({ id: z.string(), text: z.string(), role: z.enum(['opening', 'body', 'conclusion']), reason: z.string().nullable().optional() }),
  ),
  correctOrder: z.array(z.string()),
  source: Source.optional(),
  verification: Verification.optional(),
});
export const SelfCheckItem = z.object({
  id: z.string(),
  text: z.string(),
  category: z.enum(['structure', 'content', 'language']),
  /** ארבעת תחומי הבדיקה: תוכן / מבנה / מבע / תקינות */
  domain: z.enum(['content', 'structure', 'expression', 'correctness']).optional(),
  retired: z.boolean().optional(),
  source: Source,
  verification: Verification.optional(),
});
export const ParagraphTemplate = z.object({
  id: z.string(),
  title: z.string(),
  steps: z.array(z.string()),
  exampleText: z.string().nullable().optional(),
  source: Source,
  verification: Verification,
});
/** שיעור חיבור קצר + שאלת שליפה (תשובה לפני חשיפה) */
export const EssayLesson = z.object({
  id: z.string(),
  title: z.string(),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
  examples: z
    .array(z.object({ good: z.string().optional(), bad: z.string().optional(), note: z.string().optional() }))
    .optional(),
  recall: z.object({
    prompt: z.string(),
    options: z.array(Option).min(2).max(4),
    correct: z.string(),
    explanation: z.string(),
  }),
  sources: z.array(Source),
  verification: Verification,
});
/** זוג דגם: חיבור חזק מול חלש באותו נושא; הלומד מסמן פגמים לפני שרואה הערות */
export const ModelPair = z.object({
  id: z.string(),
  promptText: z.string(),
  taskType: z.enum(['argument', 'expository', 'quote_response']),
  strongText: z.string(),
  weakText: z.string(),
  flawOptions: z.array(z.object({ id: z.string(), label: z.string() })),
  weakFlaws: z.array(z.string()),
  annotations: z.array(
    z.object({
      id: z.string(),
      target: z.enum(['strong', 'weak']),
      excerpt: z.string(),
      comment: z.string(),
      flawId: z.string().optional(),
    }),
  ),
  sources: z.array(Source),
  verification: Verification,
});
export const EssayBank = z.object({
  connectives: z.array(Connective),
  prompts: z.array(EssayPrompt),
  outlineExercises: z.array(OutlineExercise),
  selfCheck: z.array(SelfCheckItem),
  paragraphTemplates: z.array(ParagraphTemplate),
  lessons: z.array(EssayLesson).default([]),
  modelPairs: z.array(ModelPair).default([]),
});
export type EssayBank = z.infer<typeof EssayBank>;
export type EssayPrompt = z.infer<typeof EssayPrompt>;
export type Connective = z.infer<typeof Connective>;
export type OutlineExercise = z.infer<typeof OutlineExercise>;
export type SelfCheckItem = z.infer<typeof SelfCheckItem>;
export type ParagraphTemplate = z.infer<typeof ParagraphTemplate>;
export type EssayLesson = z.infer<typeof EssayLesson>;
export type ModelPair = z.infer<typeof ModelPair>;

/** תכנית המבחן — משקלות רשמיים (דפי ההדרכה, עמ' 1, 9) */
export const Blueprint = z.object({
  examId: z.string(),
  examDate: z.string(),
  passScore: z.number(),
  durationMinutes: z.number(),
  sections: z.array(
    z.object({ topic: Topic, weight: z.number(), sampleCount: z.number(), label: z.string() }),
  ),
});
export type Blueprint = z.infer<typeof Blueprint>;
