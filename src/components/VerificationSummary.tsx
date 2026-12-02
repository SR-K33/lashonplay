import { useMemo, useState } from 'react';
import { ChevronDown, Landmark, PenLine, ShieldCheck, TriangleAlert } from 'lucide-react';
import clsx from 'clsx';
import { essayBank, idioms, rulesFor, questionsFor } from '@/content';
import { summarizeVerification, type VerificationKind } from '@/content/verification';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { he } from '@/copy/he';

const KINDS: { kind: VerificationKind; Icon: typeof ShieldCheck }[] = [
  { kind: 'official', Icon: Landmark },
  { kind: 'checked', Icon: ShieldCheck },
  { kind: 'pending', Icon: TriangleAlert },
  { kind: 'original', Icon: PenLine },
];

/** "על התוכן": כמה מהתוכן מגיע מהחוברת, כמה נבדק מול מקור, מה עוד לא אומת ולמה */
export function VerificationSummary() {
  const [open, setOpen] = useState(false);
  const s = useMemo(
    () =>
      summarizeVerification({
        idioms,
        banks: TOPIC_ORDER.filter((t) => t !== 'idioms' && t !== 'essay').map((topic) => ({ topic, rules: rulesFor(topic), questions: questionsFor(topic) })),
        essay: essayBank,
      }),
    [],
  );
  const all = s.total.official + s.total.checked + s.total.pending + s.total.original;
  const sure = s.total.official + s.total.checked;

  return (
    <div>
      <p>
        <bdi>{sure}</bdi> מתוך <bdi>{all}</bdi> פריטי תוכן לקוחים מהחוברת או נבדקו מול מקור מתועד.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {KINDS.map(({ kind, Icon }) => (
          <li
            key={kind}
            className={clsx('flex items-center gap-2 rounded-[12px] p-3', kind === 'pending' ? 'bg-warning-soft text-warning' : 'bg-surface-2')}
          >
            <Icon size={18} aria-hidden className="shrink-0" />
            <span className="min-w-0">
              <b className="block font-display text-[1.2rem] leading-tight">
                <bdi>{s.total[kind]}</bdi>
              </b>
              <span className="text-[0.8rem]">{he.verification.kind[kind].label}</span>
            </span>
          </li>
        ))}
      </ul>

      <table className="mt-3 w-full text-[0.85rem]">
        <caption className="sr-only">מצב האימות לפי נושא</caption>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-1 text-start font-normal">
              נושא
            </th>
            <th scope="col" className="py-1 text-center font-normal">
              רשמי / נבדק
            </th>
            <th scope="col" className="py-1 text-center font-normal">
              טרם אומת
            </th>
          </tr>
        </thead>
        <tbody>
          {TOPIC_ORDER.map((t) => {
            const x = s.byTopic[t];
            return (
              <tr key={t} className="border-t border-line">
                <th scope="row" className="py-1.5 text-start font-semibold">
                  {TOPICS[t].short}
                </th>
                <td className="py-1.5 text-center">
                  <bdi>{x.official + x.checked}</bdi>
                </td>
                <td className={clsx('py-1.5 text-center', x.pending > 0 && 'font-semibold text-warning')}>
                  <bdi>{x.pending}</bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {s.pending.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex min-h-11 w-full items-center gap-2 text-start font-semibold text-primary"
          >
            <span className="flex-1">מה עוד לא אומת סופית, ולמה</span>
            <ChevronDown size={18} aria-hidden className={clsx('transition-transform', open && 'rotate-180')} />
          </button>
          {open && (
            <ul className="mt-1 space-y-2">
              {s.pending.map((p) => (
                <li key={p.id} className="rounded-[12px] bg-surface-2 p-3">
                  <p className="font-semibold">
                    <span className="text-muted font-normal">{TOPICS[p.topic].short} · </span>
                    {p.title}
                  </p>
                  {p.reason && <p className="mt-0.5 text-[0.85rem] text-muted">{p.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
