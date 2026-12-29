import { BookOpen, Clock, Scale, Sparkles } from 'lucide-react';

const pillars = [
  {
    title: '18-Min PYQ Essays',
    summary: 'Timed 10-mark answer pacing with examiner checklists across Papers I–IV.',
    icon: BookOpen,
  },
  {
    title: '4-Min Practical Stations',
    summary: 'Station-by-station practice sprints built around structured marking sheets.',
    icon: Clock,
  },
  {
    title: 'Medico-Legal & CPG Guides',
    summary: 'Quick lookups comparing updated Indian laws, care pathways, and disability scoring.',
    icon: Scale,
  },
  {
    title: 'Quick Ward Cards',
    summary: 'Bite-sized monitoring tables, scales, and diagnostic comparisons for short breaks.',
    icon: Sparkles,
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-col gap-3">
        <span className="inline-flex w-fit items-center rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold tracking-wide text-primary">
          NBEMS DNB Psychiatry Study Companion
        </span>
        <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">
          Calm, focused exam practice for busy ward schedules.
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-muted">
          Structured for 3-Year Primary, 2-Year Post-Diploma, and Practical-Only candidates—ready
          whenever you have ten quiet minutes between rounds.
        </p>
      </header>

      <section aria-label="Study tools" className="grid gap-4 sm:grid-cols-2">
        {pillars.map(({ title, summary, icon: Icon }) => (
          <article
            key={title}
            className="flex min-h-[120px] flex-col gap-2 rounded-2xl border border-border bg-surface p-5 shadow-sm"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-text">{title}</h2>
            <p className="text-sm leading-relaxed text-muted">{summary}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
