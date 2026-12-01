import { create } from 'zustand';
import {
  ChaosAction,
  evaluateRules,
  injectChaos,
  SimulationEngine,
  SimulationState,
  ValidationReport,
} from '@containerlab/sim-engine';
import { LESSONS } from '../data/lessons';

export interface TerminalLine {
  id: string;
  type: 'input' | 'stdout' | 'stderr' | 'system';
  text: string;
}

interface LabStore {
  engine: SimulationEngine;
  simState: SimulationState;
  lines: TerminalLine[];
  history: string[];
  lastCommand: string;
  activeTab: 'docker' | 'kubernetes' | 'editor';
  activeFile: string;
  lang: 'en' | 'bn';
  darkMode: boolean;
  xp: number;
  streak: number;
  completedSlugs: string[];
  currentLessonIndex: number;
  hintsRevealed: number;
  lastValidation: ValidationReport | null;

  runCommand: (raw: string) => void;
  tickClock: (deltaMs: number) => void;
  resetLab: () => void;
  setActiveTab: (tab: 'docker' | 'kubernetes' | 'editor') => void;
  setActiveFile: (fileName: string) => void;
  updateFileContent: (fileName: string, content: string) => void;
  triggerChaos: (action: ChaosAction) => void;
  toggleLang: () => void;
  toggleTheme: () => void;
  selectLesson: (index: number) => void;
  revealHint: () => void;
  validateCurrentLesson: () => void;
  exportScenarioUrl: () => string;
}

const engine = new SimulationEngine();

const WELCOME_LINES: TerminalLine[] = [
  {
    id: 'boot-1',
    type: 'system',
    text: 'ContainerLab Interactive Runtime v1.0 — Type `help` or follow the guided lesson on the right.',
  },
];

export const useLabStore = create<LabStore>((set, get) => ({
  engine,
  simState: engine.createInitialState(),
  lines: WELCOME_LINES,
  history: [],
  lastCommand: 'docker run -d -p 8080:80 --name web-proxy nginx:alpine',
  activeTab: 'docker',
  activeFile: 'Dockerfile',
  lang: 'en',
  darkMode: true,
  xp: 0,
  streak: 1,
  completedSlugs: [],
  currentLessonIndex: 0,
  hintsRevealed: 0,
  lastValidation: null,

  runCommand: (raw) => {
    const trimmed = raw.trim();
    const { engine, simState, lines, history } = get();
    const promptPrefix =
      simState.activeShell.mode === 'host'
        ? 'learner@containerlab:~/workspace$'
        : `root@${simState.activeShell.targetId}:/#`;

    const inputLine: TerminalLine = {
      id: `in-${Date.now()}-${Math.random()}`,
      type: 'input',
      text: `${promptPrefix} ${raw}`,
    };

    if (!trimmed) {
      set({ lines: [...lines, inputLine] });
      return;
    }

    if (trimmed === 'clear') {
      set({
        lines: [],
        history: [...history, trimmed],
        lastCommand: trimmed,
      });
      return;
    }

    const res = engine.execute(trimmed, simState);
    const nextLines = [...lines, inputLine];
    if (res.stdout) {
      nextLines.push({ id: `out-${Date.now()}-1`, type: 'stdout', text: res.stdout });
    }
    if (res.stderr) {
      nextLines.push({ id: `err-${Date.now()}-2`, type: 'stderr', text: res.stderr });
    }

    // Auto-switch visualization tab when running kubectl vs docker
    const nextTab = trimmed.startsWith('kubectl')
      ? 'kubernetes'
      : trimmed.startsWith('docker')
        ? 'docker'
        : get().activeTab;

    set({
      simState: res.state,
      lines: nextLines,
      history: [...history, trimmed],
      lastCommand: trimmed,
      activeTab: nextTab,
    });
  },

  tickClock: (deltaMs) => {
    const { engine, simState } = get();
    set({ simState: engine.tick(simState, deltaMs) });
  },

  resetLab: () => {
    set({
      simState: engine.createInitialState(),
      lines: [
        ...WELCOME_LINES,
        { id: `reset-${Date.now()}`, type: 'system', text: 'Environment reset to clean state.' },
      ],
      lastValidation: null,
    });
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setActiveFile: (activeFile) => set({ activeFile }),

  updateFileContent: (fileName, content) =>
    set((s) => ({
      simState: {
        ...s.simState,
        files: { ...s.simState.files, [fileName]: content },
      },
    })),

  triggerChaos: (action) =>
    set((s) => ({
      simState: injectChaos(s.simState, action),
      lines: [
        ...s.lines,
        {
          id: `chaos-${Date.now()}`,
          type: 'stderr',
          text: `[CHAOS INJECTED] ${action.type} triggered! Inspect cluster and troubleshoot.`,
        },
      ],
    })),

  toggleLang: () => set((s) => ({ lang: s.lang === 'en' ? 'bn' : 'en' })),
  toggleTheme: () => {
    const next = !get().darkMode;
    document.documentElement.classList.toggle('dark', next);
    set({ darkMode: next });
  },

  selectLesson: (index) =>
    set({
      currentLessonIndex: index,
      hintsRevealed: 0,
      lastValidation: null,
    }),

  revealHint: () =>
    set((s) => ({
      hintsRevealed: Math.min(3, s.hintsRevealed + 1),
    })),

  validateCurrentLesson: () => {
    const { simState, currentLessonIndex, completedSlugs, xp, hintsRevealed } = get();
    const lesson = LESSONS[currentLessonIndex];
    if (!lesson) return;

    const report = evaluateRules(simState, lesson.rules);
    if (report.passed && !completedSlugs.includes(lesson.slug)) {
      const earned = Math.max(25, lesson.xp - hintsRevealed * 15);
      set({
        lastValidation: report,
        completedSlugs: [...completedSlugs, lesson.slug],
        xp: xp + earned,
      });
    } else {
      set({ lastValidation: report });
    }
  },

  exportScenarioUrl: () => {
    const encoded = btoa(encodeURIComponent(JSON.stringify(get().simState.files)));
    const url = `${window.location.origin}/?scenario=${encoded}`;
    navigator.clipboard?.writeText(url);
    return url;
  },
}));
