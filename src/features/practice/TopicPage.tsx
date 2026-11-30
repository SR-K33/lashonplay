import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import { questionsFor, rulesFor } from '@/content';
import { Topic } from '@/content/schema';
import { SUBTOPIC_LABELS, TOPICS } from '@/content/topics';
import { useProgress } from '@/store/useProgress';
import { isVisible } from '@/engine/session';
import { masteryOf } from '@/engine/srs';
import { topicProgress } from '@/engine/progress';
import { SourceBadge } from '@/components/SourceBadge';
import { Button, ProgressBar, SectionTitle, TopicIcon } from '@/components/ui';
import { MasteryBar } from '@/components/Mastery';

export function TopicPage() {
  const { topic: raw } = useParams();
  const parsed = Topic.safeParse(raw);
  const nav = useNavigate();
  const items = useProgress((s) => s.items);
  const attempts = useProgress((s) => s.attempts);
  const essayStats = useProgress((s) => s.essayStats);
  const settings = useProgress((s) => s.settings);
  const [openRule, setOpenRule] = useState<string | null>(null);

  const topic = parsed.success ? parsed.data : null;
  const subs = useMemo(() => {
    if (!topic) return [];
    const qs = questionsFor(topic, { includeOfficial: settings.includeOfficial }).filter((q) => isVisible(q.verification, settings.showUnverified));
    const map = new Map<string, { total: number; mastered: number }>();
    for (const q of qs) {
      const m = map.get(q.subtopic) ?? { total: 0, mastered: 0 };
      m.total++;
      if (masteryOf(items[q.id]) === 'mastered') m.mastered++;
      map.set(q.subtopic, m);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [topic, items, settings]);

  if (!topic) return <Navigate to="/practice" replace />;
  if (topic === 'idioms') return <Navigate to="/idioms" replace />;
  if (topic === 'essay') return <Navigate to="/essay" replace />;
  const meta = TOPICS[topic];
  const prog = topicProgress(topic, items, attempts, essayStats);
  const rules = rulesFor(topic);

  return (
    <div>
      <Link to="/practice" className="mb-3 inline-flex min-h-10 items-center gap-1 text-[0.95rem] font-semibold text-muted">
        <ArrowRight size={18} /> תרגול
      </Link>
      <div className="card overflow-hidden">
        <div className="flex items-center gap-4 p-5" style={{ background: `color-mix(in srgb, ${meta.colorVar} 10%, transparent)` }}>
          <TopicIcon topic={topic} size={60} />
          <div className="flex-1">
            <h1 className="font-display text-[1.6rem] font-bold leading-tight">{meta.label}</h1>
            <p className="text-muted">{meta.weight}% מהציון · {meta.blurb}</p>
          </div>
        </div>
        <div className="p-5">
          <div className="flex justify-between text-[0.9rem] text-muted">
            <span>
              שולט ב-<bdi>{prog.mastered}</bdi> מתוך <bdi>{prog.total}</bdi>
            </span>
            {prog.accuracy != null && <span>דיוק אחרון {Math.round(prog.accuracy * 100)}%</span>}
          </div>
          <MasteryBar counts={prog.counts} label={meta.label} className="mt-2" />
          <Button className="mt-4 w-full" onClick={() => nav(`/session?mode=topic&topic=${topic}`)}>
            תרגול מעורב <ArrowLeft size={20} />
          </Button>
        </div>
      </div>

      {subs.length > 0 && (
        <>
          <SectionTitle>לפי תת-נושא</SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {subs.map(([sub, s]) => (
              <Link key={sub} to={`/session?mode=topic&topic=${topic}&sub=${sub}`} className="card p-4 transition-transform active:scale-[0.98]">
                <p className="font-display font-semibold">{SUBTOPIC_LABELS[sub] ?? sub}</p>
                <p className="text-[0.85rem] text-muted">
                  <bdi>{s.total}</bdi> שאלות
                </p>
                <ProgressBar value={s.mastered / s.total} color={meta.colorVar} className="mt-2 h-1.5" />
              </Link>
            ))}
          </div>
        </>
      )}

      {rules.length > 0 && (
        <>
          <SectionTitle>כרטיסי כללים</SectionTitle>
          <div className="space-y-2">
            {rules
              .filter((r) => isVisible(r.verification, settings.showUnverified))
              .map((r) => {
                const open = openRule === r.id;
                return (
                  <div key={r.id} className="card">
                    <button type="button" onClick={() => setOpenRule(open ? null : r.id)} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start">
                      <BookOpen size={18} className="shrink-0" style={{ color: meta.colorVar }} />
                      <span className="flex-1 font-display font-semibold">{r.title}</span>
                      <ChevronDown size={18} className={clsx('text-muted transition-transform', open && 'rotate-180')} />
                    </button>
                    {open && (
                      <div className="space-y-2 px-4 pb-4 text-[0.98rem]">
                        <p>{r.body}</p>
                        {r.correctExamples.length > 0 && <p className="text-correct">✓ {r.correctExamples.join(' · ')}</p>}
                        {r.wrongExamples.length > 0 && <p className="text-wrong">✗ {r.wrongExamples.join(' · ')}</p>}
                        <SourceBadge source={r.source} verification={r.verification} />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </>
      )}
    </div>
  );
}
