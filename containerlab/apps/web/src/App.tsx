import React, { useEffect, useState } from 'react';
import { Container, Flame, Languages, Moon, RotateCcw, Share2, Sun, Trophy } from 'lucide-react';
import { LessonPane } from './components/LessonPane';
import { TerminalPane } from './components/TerminalPane';
import { VisualizationPane } from './components/VisualizationPane';
import { useLabStore } from './store/useLabStore';

export const App: React.FC = () => {
  const { tickClock, resetLab, lang, toggleLang, darkMode, toggleTheme, xp, streak, exportScenarioUrl } =
    useLabStore();
  const [copied, setCopied] = useState(false);

  // Drive simulation virtual clock at 4Hz for deterministic pod/container lifecycle transitions
  useEffect(() => {
    const timer = window.setInterval(() => {
      tickClock(250);
    }, 250);
    return () => window.clearInterval(timer);
  }, [tickClock]);

  const handleShare = () => {
    exportScenarioUrl();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="h-12 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-sky-500/20 text-sky-400">
            <Container className="w-5 h-5" />
          </div>
          <span className="font-bold tracking-tight text-sm sm:text-base">
            Container<span className="text-sky-400">Lab</span>
          </span>
          <span className="hidden md:inline-block text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
            Docker & K8s Visual Sandbox
          </span>
        </div>

        {/* Gamification & Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            <span>{xp} XP</span>
          </div>

          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-semibold">
            <Flame className="w-3.5 h-3.5" />
            <span>{streak}d</span>
          </div>

          <button
            onClick={toggleLang}
            title="Toggle English / Bangla explanations"
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
          >
            <Languages className="w-3.5 h-3.5 text-sky-400" />
            <span>{lang === 'en' ? 'EN / বাংলা' : 'বাংলা / EN'}</span>
          </button>

          <button
            onClick={handleShare}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700"
          >
            <Share2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{copied ? 'Copied Link!' : 'Share'}</span>
          </button>

          <button
            onClick={resetLab}
            title="Reset Environment"
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-rose-950/50 text-xs font-medium text-slate-200 border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden md:inline">Reset</span>
          </button>

          <button
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Split Workspace */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <div className="lg:col-span-4 h-full overflow-hidden">
          <TerminalPane />
        </div>
        <div className="lg:col-span-5 h-full overflow-hidden">
          <VisualizationPane />
        </div>
        <div className="lg:col-span-3 h-full overflow-hidden">
          <LessonPane />
        </div>
      </main>
    </div>
  );
};

export default App;
