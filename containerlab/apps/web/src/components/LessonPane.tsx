import React from 'react';
import { Award, BookOpen, CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import { LESSONS } from '../data/lessons';
import { useLabStore } from '../store/useLabStore';

export const LessonPane: React.FC = () => {
  const {
    currentLessonIndex,
    selectLesson,
    lang,
    hintsRevealed,
    revealHint,
    validateCurrentLesson,
    lastValidation,
    completedSlugs,
  } = useLabStore();

  const lesson = LESSONS[currentLessonIndex];
  const isCompleted = completedSlugs.includes(lesson.slug);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Lesson Selector Header */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
          <BookOpen className="w-4 h-4" />
          <span>Guided Curriculum</span>
        </div>
        <select
          value={currentLessonIndex}
          onChange={(e) => selectLesson(Number(e.target.value))}
          aria-label="Select lesson"
          className="text-xs bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 max-w-[200px]"
        >
          {LESSONS.map((l, i) => (
            <option key={l.slug} value={i}>
              {completedSlugs.includes(l.slug) ? '✓ ' : ''}
              {l.title}
            </option>
          ))}
        </select>
      </div>

      {/* Lesson Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-bold text-base leading-snug">{lesson.title}</h2>
          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400">
            <Award className="w-3.5 h-3.5" />+{lesson.xp} XP
          </span>
        </div>

        <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="text-xs font-bold uppercase text-sky-400">Goal</div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{lesson.goal[lang]}</p>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase text-slate-400">Concept</div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{lesson.theory[lang]}</p>
        </div>

        <div className="p-3 rounded-lg bg-indigo-950/30 border border-indigo-500/30 space-y-1.5">
          <div className="text-xs font-bold uppercase text-indigo-300">Hands-on Task</div>
          <p className="text-xs leading-relaxed text-slate-200">{lesson.task[lang]}</p>
        </div>

        {/* Progressive 3-Tier Hints */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400">
              Hints ({hintsRevealed}/3)
            </span>
            {hintsRevealed < 3 && (
              <button
                onClick={revealHint}
                className="flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Reveal Hint
              </button>
            )}
          </div>
          {lesson.hints.slice(0, hintsRevealed).map((h, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200 font-mono"
            >
              Hint {idx + 1}: {h[lang]}
            </div>
          ))}
        </div>

        {/* Validation Result */}
        {lastValidation && (
          <div
            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
              lastValidation.passed
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
            }`}
          >
            <div className="font-bold flex items-center gap-1.5">
              {lastValidation.passed ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Lesson Passed! Badge Unlocked.</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-rose-400" />
                  <span>Not quite yet — check requirements below:</span>
                </>
              )}
            </div>
            <ul className="space-y-1 pl-5 list-disc">
              {lastValidation.results.map((r, i) => (
                <li key={i}>{r.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Footer Check Action */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <button
          onClick={validateCurrentLesson}
          className={`w-full py-2 px-4 rounded-lg font-semibold text-xs transition ${
            isCompleted
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
          }`}
        >
          {isCompleted ? '✓ Completed — Re-verify' : 'Check Solution'}
        </button>
      </div>
    </div>
  );
};
