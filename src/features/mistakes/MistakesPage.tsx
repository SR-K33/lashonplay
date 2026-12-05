import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, FileText, Sparkles, TriangleAlert } from 'lucide-react';
import { WHY_LABEL } from '@/engine/review';
import { idiomById, questionsFor, useOfficialPack } from '@/content';
import type { Question, Topic } from '@/content/schema';
import { TOPICS } from '@/content/topics';
import { useProgress } from '@/store/useProgress';
import { mistakeIds } from '@/engine/progress';
import { Button, PageHeader, TopicIcon } from '@/components/ui';

function indexQuestions(official: Question[]): Map<string, Question> {
  return new Map([...(['shibbushim', 'spelling', 'punctuation'] as Topic[]).flatMap((t) => questionsFor(t)), ...official].map((q) => [q.id, q]));
}

function describe(id: string, allQuestions: Map<string, Question>): { topic: Topic; title: string; detail: string } | null {
  const idiom = idiomById.get(id);
  if (idiom) return { topic: 'idioms', title: idiom.text, detail: idiom.meaningShort ?? '' };
  const q = allQuestions.get(id);
  if (!q) return null;
  if (q.type === 'spot_error') return { topic: q.topic, title: q.sentence, detail: `${q.errorText} ← ${q.fixText}` };
  const correct = q.options.find((o) => o.id === q.correct)?.text ?? '';
  return { topic: q.topic, title: q.stem ?? q.prompt, detail: `✓ ${correct}` };
}

export function MistakesPage() {
  const nav = useNavigate();
  const items = useProgress((s) => s.items);
  const why = useProgress((s) => s.mistakeWhy);
  const official = useOfficialPack((s) => s.questions);
  const list = useMemo(() => {
    const all = indexQuestions(official);
    return mistakeIds(items)
      .map((id) => ({ id, d: describe(id, all), s: items[id]! }))
      .filter((x) => x.d);
  }, [items, official]);

  return (
    <div>
      <PageHeader title="מחברת הטעויות" subtitle="כל מה שטעית בו נשמר כאן — עד שתענה נכון בביטחון" />
      {list.length === 0 ? (
        <div className="card p-8 text-center">
          <Sparkles className="mx-auto text-marker-ink" size={40} style={{ color: 'var(--warning)' }} />
          <p className="mt-3 font-display text-[1.2rem] font-semibold">המחברת נקייה</p>
          <p className="mt-1 text-muted">טעויות מהתרגול יופיעו כאן אוטומטית.</p>
          <Link to="/session?mode=continue" className="mt-5 inline-block font-semibold text-primary">
            לתרגול ←
          </Link>
        </div>
      ) : (
        <>
          <Button className="w-full" onClick={() => nav('/session?mode=mistakes')}>
            תרגול כל הטעויות ({list.length}) <ArrowLeft size={20} />
          </Button>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => nav('/review')}>
            <FileText size={19} /> דף חזרה אחרון — הכול בעמוד אחד
          </Button>
          <ul className="mt-5 space-y-2">
            {list.map(({ id, d, s }) => (
              <li key={id} className="card flex items-start gap-3 p-4">
                <TopicIcon topic={d!.topic} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{d!.title}</p>
                  <p className="mt-0.5 text-[0.9rem] text-muted">{d!.detail}</p>
                  <p className="mt-1 flex flex-wrap gap-2 text-[0.8rem]">
                    <span className="text-muted">{TOPICS[d!.topic].short}</span>
                    {s.misconception && (
                      <span className="inline-flex items-center gap-1 font-semibold text-wrong">
                        <TriangleAlert size={13} /> טעות בביטחון
                      </span>
                    )}
                    {s.lapses > 1 && <span className="text-muted">טעית {s.lapses} פעמים</span>}
                    {why?.[id] && <span className="rounded-full bg-surface-2 px-2 font-semibold text-muted">{WHY_LABEL[why[id]]}</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
