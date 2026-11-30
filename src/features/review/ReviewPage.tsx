import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Printer, Sparkles, TriangleAlert, X } from 'lucide-react';
import { blueprint } from '@/content';
import { TOPICS } from '@/content/topics';
import { useG } from '@/lib/gender';
import { daysUntil } from '@/lib/date';
import { useProgress } from '@/store/useProgress';
import { buildReviewSheet, WHY_LABEL, type MistakeWhy, type ReviewEntry } from '@/engine/review';
import { SourceBadge } from '@/components/SourceBadge';
import { Button } from '@/components/ui';

const UNVERIFIED = new Set(['needs_review', 'draft']);

function Unverified({ status }: { status: string }) {
  if (status === 'rejected') return <span className="ms-1 rounded-full bg-wrong-soft px-2 py-0.5 text-[0.75rem] font-semibold text-wrong">נפסל בבדיקה</span>;
  return UNVERIFIED.has(status) ? <span className="ms-1 rounded-full bg-warning-soft px-2 py-0.5 text-[0.75rem] font-semibold text-warning">טרם אומת</span> : null;
}

/** דף חזרה אחרון — רק מה שאתה טועה בו, מרוכז לקריאה לפני המבחן */
export function ReviewPage() {
  const g = useG();
  const nav = useNavigate();
  const items = useProgress((s) => s.items);
  const why = useProgress((s) => s.mistakeWhy);
  const sheet = useMemo(() => buildReviewSheet(items, why ?? {}), [items, why]);
  const left = daysUntil(blueprint.examDate);
  const total = sheet.confident.length + sheet.rules.reduce((n, r) => n + r.entries.length, 0) + sheet.noRule.length + sheet.idioms.length;
  const topWhy = (Object.entries(sheet.whyCounts) as [MistakeWhy, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

  return (
    <div className="review-print mx-auto min-h-dvh max-w-3xl px-4 pb-12">
      <header className="no-print flex h-14 items-center justify-between">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        {total > 0 && (
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer size={18} /> הדפסה / PDF
          </Button>
        )}
      </header>

      <h1 className="mt-2 font-display text-[2rem] font-bold leading-tight">דף חזרה אחרון</h1>
      <p className="mt-1 text-muted">
        {g(['רק מה שאתה טועה בו', 'רק מה שאת טועה בו', 'רק מה שאתם טועים בו'])} — מסודר לפי מה שהכי כדאי לחזור עליו.
        {left >= 0 && (
          <>
            {' '}
            {left === 0 ? 'המבחן היום.' : (
              <>
                עוד <bdi>{left}</bdi> {left === 1 ? 'יום' : 'ימים'} למבחן.
              </>
            )}
          </>
        )}
      </p>

      {total === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <Sparkles className="mx-auto" size={40} style={{ color: 'var(--warning)' }} />
          <p className="mt-3 font-display text-[1.2rem] font-semibold">אין כרגע טעויות פתוחות</p>
          <p className="mt-1 text-muted">הדף נבנה מהטעויות בתרגול ובסימולציות. כדאי לעשות סימולציה כדי לגלות מה עוד לא יושב.</p>
          <Link to="/sim?kind=a" className="mt-5 inline-flex min-h-11 items-center gap-1 font-semibold text-primary">
            לסימולציה <ArrowLeft size={18} />
          </Link>
        </div>
      ) : (
        <>
          {topWhy.length > 0 && (
            <p className="card print-avoid mt-4 p-4">
              <span className="font-semibold">{g(['מה שסימנת על הטעויות שלך: ', 'מה שסימנת על הטעויות שלך: ', 'מה שסימנתם על הטעויות שלכם: '])}</span>
              {topWhy.map(([w, n], i) => (
                <span key={w}>
                  {i > 0 ? ' · ' : ''}
                  {WHY_LABEL[w]} (<bdi>{n}</bdi>)
                </span>
              ))}
              {topWhy[0]![0] === 'misread' && <span className="block mt-1 text-[0.9rem] text-muted">רוב הטעויות מקריאה — במבחן כדאי לקרוא כל אפשרות עד הסוף לפני שבוחרים.</span>}
            </p>
          )}

          {sheet.confident.length > 0 && (
            <Section title="טעויות בביטחון" sub={g(['טעית כשהיית בטוח — אלה הכי מסוכנות במבחן', 'טעית כשהיית בטוחה — אלה הכי מסוכנות במבחן', 'טעיתם כשהייתם בטוחים — אלה הכי מסוכנות במבחן'])} icon={<TriangleAlert size={20} className="text-wrong" />}>
              {sheet.confident.map((e) => (
                <Entry key={e.id} e={e} />
              ))}
            </Section>
          )}

          {sheet.rules.length > 0 && (
            <Section title="כללים לחזור עליהם" sub="מסודר לפי מספר הטעויות">
              {sheet.rules.map(({ rule, entries }) => (
                <li key={rule.id} className="card print-avoid p-4">
                  <p className="font-display text-[1.1rem] font-bold">
                    {rule.title}
                    <Unverified status={rule.verification.status} />
                  </p>
                  <p className="text-[0.85rem] text-muted">
                    {TOPICS[rule.topic].short} · <bdi>{entries.length}</bdi> {entries.length === 1 ? 'טעות' : 'טעויות'}
                  </p>
                  <p className="mt-2 leading-relaxed">{rule.body}</p>
                  {rule.correctExamples.length > 0 && <p className="mt-1 text-correct">✓ {rule.correctExamples.join(' · ')}</p>}
                  {rule.wrongExamples.length > 0 && <p className="mt-0.5 text-wrong">✗ {rule.wrongExamples.join(' · ')}</p>}
                  <ul className="mt-3 space-y-2 border-t border-line pt-3">
                    {entries.map((e) => (
                      <li key={e.id} className="text-[0.95rem]">
                        {e.stem && <p className="text-muted">{e.stem}</p>}
                        <p>
                          <span className="font-semibold text-correct">✓ </span>
                          {e.correct}
                          {e.why && <WhyTag w={e.why} />}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="no-print mt-2">
                    <SourceBadge source={rule.source} verification={rule.verification} />
                  </div>
                </li>
              ))}
            </Section>
          )}

          {sheet.noRule.length > 0 && (
            <Section title="עוד שאלות שטעית בהן" sub="בלי כלל משויך — התשובה הנכונה">
              {sheet.noRule.map((e) => (
                <Entry key={e.id} e={e} />
              ))}
            </Section>
          )}

          {sheet.idioms.length > 0 && (
            <Section title="ניבים" sub={sheet.idioms.length === 1 ? 'ניב אחד שעוד לא יושב' : `${sheet.idioms.length} ניבים שעוד לא יושבים`}>
              {sheet.idioms.map((i) => (
                <li key={i.id} className="card print-avoid p-3">
                  <p className="font-display font-semibold">
                    <span className="marker">{i.text}</span>
                    <Unverified status={i.verification.status} />
                    {i.why && <WhyTag w={i.why} />}
                  </p>
                  {i.meaning ? <p className="mt-1">{i.meaning}</p> : <p className="mt-1 text-muted">הפירוש בבדיקה.</p>}
                </li>
              ))}
            </Section>
          )}

          <div className="no-print mt-8 grid gap-3 sm:grid-cols-2">
            <Button onClick={() => nav('/session?mode=mistakes')}>
              {g(['לתרגל את כל הטעויות', 'לתרגל את כל הטעויות', 'לתרגל את כל הטעויות'])} <ArrowLeft size={20} />
            </Button>
            <Button variant="secondary" onClick={() => nav('/mistakes')}>
              למחברת הטעויות
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, sub, icon, children }: { title: string; sub: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="flex items-center gap-2 font-display text-[1.3rem] font-bold">
        {icon}
        {title}
      </h2>
      <p className="text-[0.9rem] text-muted">{sub}</p>
      <ul className="mt-3 space-y-3">{children}</ul>
    </section>
  );
}

function Entry({ e }: { e: ReviewEntry }) {
  return (
    <li className="card print-avoid p-4">
      <p className="text-[0.8rem] font-semibold text-muted">
        {TOPICS[e.topic].short}
        <Unverified status={e.verification.status} />
      </p>
      <p className="mt-1 font-semibold leading-snug">{e.prompt}</p>
      {e.stem && <p className="mt-1 leading-relaxed">{e.stem}</p>}
      <p className="mt-2">
        <span className="font-semibold text-correct">✓ </span>
        {e.correct}
        {e.why && <WhyTag w={e.why} />}
      </p>
    </li>
  );
}

function WhyTag({ w }: { w: MistakeWhy }) {
  return <span className="ms-2 rounded-full bg-surface-2 px-2 py-0.5 text-[0.75rem] font-semibold text-muted">{WHY_LABEL[w]}</span>;
}
