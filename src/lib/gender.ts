import { useProgress } from '@/store/useProgress';

/** פנייה: זכר / נקבה (פנייה ברבים הוסרה לפי החלטת בעל המוצר, 30.11) */
export type AddressForm = 'm' | 'f';

/** צורה מגדרית: [זכר, נקבה] — איבר שלישי (רבים) ישן ואינו בשימוש */
export type G = readonly [m: string, f: string, p?: string];

export function pick(form: AddressForm, forms: G): string {
  return form === 'f' ? forms[1] : forms[0];
}

/** hook: מחזיר פונקציה שבוחרת צורה לפי הגדרת הפנייה של המשתמש */
export function useG() {
  const form = useProgress((s) => s.profile.addressForm);
  return (forms: G) => pick(form, forms);
}
