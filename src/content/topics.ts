import type { Topic } from './schema';

export interface TopicMeta {
  id: Topic;
  label: string;
  short: string;
  blurb: string;
  colorVar: string; // CSS var
  weight: number; // משקל במבחן (%)
}

export const TOPICS: Record<Topic, TopicMeta> = {
  idioms: { id: 'idioms', label: 'ניבים וביטויים', short: 'ניבים', blurb: '149 ניבים — כרטיסיות, התאמות ושאלות כמו במבחן', colorVar: 'var(--t-idiom)', weight: 15 },
  shibbushim: { id: 'shibbushim', label: 'שיבושי לשון', short: 'שיבושים', blurb: 'התאם, מספרים, מילות יחס וקישור', colorVar: 'var(--t-shib)', weight: 15 },
  spelling: { id: 'spelling', label: 'כתיב חסר ניקוד', short: 'כתיב', blurb: 'יו"ד או לא? וי"ו אחת או שתיים?', colorVar: 'var(--t-spell)', weight: 10 },
  punctuation: { id: 'punctuation', label: 'פיסוק', short: 'פיסוק', blurb: 'פסיק, נקודתיים, קו ומירכאות', colorVar: 'var(--t-punct)', weight: 10 },
  essay: { id: 'essay', label: 'כתיבת חיבור', short: 'חיבור', blurb: 'פענוח משימה, שלד, מילות קישור וכתיבה', colorVar: 'var(--t-essay)', weight: 50 },
};

export const TOPIC_ORDER: Topic[] = ['idioms', 'shibbushim', 'spelling', 'punctuation', 'essay'];
export const MCQ_TOPICS: Topic[] = ['idioms', 'shibbushim', 'spelling', 'punctuation'];

export const SUBTOPIC_LABELS: Record<string, string> = {
  agreement: 'התאם',
  numbers: 'שם המספר',
  prepositions: 'מילות יחס',
  connectives: 'מילות קישור',
  conditionals: 'משפטי תנאי',
  word_order: 'סדר מילים',
  forms: 'צורות',
  ambiguity: 'דו-משמעות',
  other: 'שונות',
  comma: 'פסיק',
  colon: 'נקודתיים',
  dash: 'קו מפריד',
  quotes: 'מירכאות',
  period: 'נקודה',
  question: 'סימן שאלה',
  gershayim: 'גרש וגרשיים',
  parentheses: 'סוגריים',
  vowel_u: 'תנועת u',
  vowel_o: 'תנועת o',
  vowel_i: 'תנועת i',
  vowel_e: 'תנועת e',
  cons_vav: 'וי"ו עיצורית',
  cons_yod: 'יו"ד עיצורית',
  special: 'מקרים מיוחדים',
  sentence: 'משפטים',
  meaning: 'פירוש',
  form: 'צורה נכונה',
};
