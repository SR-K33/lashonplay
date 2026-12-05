import { Fragment, useMemo, useState } from 'react';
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
import { he } from '@/copy/he';
import { useG } from '@/lib/gender';
import { RuleCard } from './RuleCard';
import { Button, ProgressBar, SectionTitle, TopicIcon } from '@/components/ui';
import { MasteryBar } from '@/components/Mastery';

export function TopicPage() {
  const { topic: raw } = useParams();
  const parsed = Topic.safeParse(raw);
  const nav = useNavigate();
  const g = useG();
  const items = useProgress((s) => s.items);
  const attempts = useProgress((s) => s.attempts);
  const essayStats = useProgress((s) => s.essayStats);
  const settings = useProgress((s) => s.settings);
  const markRuleSeen = useProgress((s) => s.markRuleSeen);
  const [openSub, setOpenSub] = useState<string | null>(null);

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
  // כרטיסי הכללים לפי תת-נושא ("ללמוד קודם" באריח); כלל שאין לו אריח — ב"כללים נוספים"
  const rules = rulesFor(topic).filter((r) => isVisible(r.verification, settings.showUnverified));
  const rulesBySub = new Map<string, typeof rules>();
  for (const r of rules) rulesBySub.set(r.subtopic, [...(rulesBySub.get(r.subtopic) ?? []), r]);
  const tileSubs = new Set(subs.map(([sub]) => sub));
  const otherRules = rules.filter((r) => !tileSubs.has(r.subtopic));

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
              {g(he.plan2.masters)}<bdi>{prog.mastered}</bdi> מתוך <bdi>{prog.total}</bdi>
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
          <div className="grid grid-flow-row-dense grid-cols-2 gap-3 sm:grid-cols-3">
            {subs.map(([sub, s]) => {
              const subRules = rulesBySub.get(sub) ?? [];
              const open = openSub === sub;
              const practiceTo = `/session?mode=topic&topic=${topic}&sub=${sub}`;
              return (
                <Fragment key={sub}>
                  <div className={clsx('card flex flex-col overflow-hidden', open && 'ring-2 ring-primary')}>
                    <Link to={practiceTo} className="block flex-1 p-4 transition-transform active:scale-[0.98]">
                      <p className="font-display font-semibold">{SUBTOPIC_LABELS[sub] ?? sub}</p>
                      <p className="text-[0.85rem] text-muted">
                        <bdi>{s.total}</bdi> שאלות
                      </p>
                      <ProgressBar value={s.mastered / s.total} color={meta.colorVar} className="mt-2 h-1.5" />
                    </Link>
                    {subRules.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpenSub(open ? null : sub)}
                        aria-expanded={open}
                        aria-controls={`rules-${sub}`}
                        className="flex min-h-11 items-center gap-1.5 border-t border-line px-4 text-start text-[0.9rem] font-semibold text-primary hover:bg-surface-2"
                      >
                        <BookOpen size={16} aria-hidden />
                        <span className="flex-1">{open ? he.learn.hideRules : he.learn.learnFirst}</span>
                        <ChevronDown size={16} className={clsx('transition-transform', open && 'rotate-180')} aria-hidden />
                      </button>
                    )}
                  </div>
                  {open && (
                    <div id={`rules-${sub}`} className="col-span-full space-y-3">
                      {subRules.map((r) => (
                        <RuleCard key={r.id} rule={r} />
                      ))}
                      <Button
                        className="w-full"
                        onClick={() => {
                          for (const r of subRules) markRuleSeen(r.id);
                          nav(practiceTo);
                        }}
                      >
                        {he.learn.practiceNow} <ArrowLeft size={20} />
                      </Button>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </>
      )}

      {otherRules.length > 0 && (
        <>
          <SectionTitle>{he.learn.otherRules}</SectionTitle>
          <div className="space-y-3">
            {otherRules.map((r) => (
              <RuleCard key={r.id} rule={r} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
