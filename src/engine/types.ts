import type { Idiom, Source, Topic, Verification } from '@/content/schema';

export type Confidence = 1 | 2 | 3; // 3=בטוח 2=מתלבט 1=מנחש

/** פריט תרגול אחיד שמוצג במנוע הסשן */
export type PracticeItem = {
  key: string; // ייחודי לסשן
  conceptId: string; // מזהה למעקב SRS (ניב/שאלה)
  topic: Topic;
  subtopic: string;
  prompt: string;
  explanation?: string | null;
  ruleId?: string | null;
  source: Source;
  verification: Verification;
  idiom?: Idiom;
  official?: boolean;
} & (
  | { kind: 'choice'; stem?: string | null; options: { id: string; text: string }[]; correctId: string }
  | { kind: 'spot'; sentence: string; errorText: string; fixText: string }
);

export type SessionMode = 'continue' | 'topic' | 'mistakes' | 'diagnostic' | 'official' | 'sprint' | 'connectives';

export interface AnswerRecord {
  key: string;
  conceptId: string;
  topic: Topic;
  correct: boolean;
  confidence: Confidence;
  xp: number;
}
