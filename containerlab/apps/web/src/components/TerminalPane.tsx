import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Sparkles, Terminal as TerminalIcon } from 'lucide-react';
import { explainCommand } from '../data/commandExplainer';
import { useLabStore } from '../store/useLabStore';

const AUTOCOMPLETE_SUGGESTIONS = [
  'docker pull nginx:alpine',
  'docker images',
  'docker run -d -p 8080:80 --name web-proxy nginx:alpine',
  'docker ps -a',
  'docker stop web-proxy',
  'docker rm -f web-proxy',
  'docker build -t myapp:1.0 .',
  'docker network create backend-net',
  'docker volume create db-storage',
  'docker-compose up -d',
  'kubectl get pods',
  'kubectl get deployments',
  'kubectl get services',
  'kubectl apply -f deployment.yaml',
  'kubectl scale deployment nginx-deployment --replicas=3',
  'kubectl describe pod ',
  'kubectl rollout status deployment/nginx-deployment',
];

export const TerminalPane: React.FC = () => {
  const { lines, history, runCommand, simState, lastCommand, lang } = useLabStore();
  const [input, setInput] = useState('');
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const [showExplain, setShowExplain] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  const suggestion = input.trim()
    ? AUTOCOMPLETE_SUGGESTIONS.find((s) => s.startsWith(input) && s !== input)
    : undefined;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      runCommand(input);
      setInput('');
      setHistIdx(null);
    } else if (e.key === 'Tab' && suggestion) {
      e.preventDefault();
      setInput(suggestion);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = histIdx === null ? history.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === null) return;
      if (histIdx >= history.length - 1) {
        setHistIdx(null);
        setInput('');
      } else {
        const nextIdx = histIdx + 1;
        setHistIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    }
  };

  const explanation = explainCommand(input.trim() || lastCommand);

  return (
    <div
      className="flex flex-col h-full bg-slate-950 text-slate-100 border-r border-slate-800"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-slate-300">
          <TerminalIcon className="w-4 h-4 text-emerald-400" />
          <span>Interactive Shell</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowExplain(!showExplain);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-600/30 transition"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Explain Command</span>
        </button>
      </div>

      {/* Explain Drawer */}
      {showExplain && (
        <div className="p-3 bg-indigo-950/60 border-b border-indigo-800/60 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-indigo-200">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              {explanation.title}
            </span>
            <button onClick={() => setShowExplain(false)} className="text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
          <p className="text-slate-200 leading-relaxed">{explanation[lang]}</p>
          {explanation.flags.length > 0 && (
            <ul className="space-y-1 pt-1 border-t border-indigo-800/40">
              {explanation.flags.map((f) => (
                <li key={f.flag} className="text-slate-300">
                  <code className="text-emerald-300 font-mono mr-1.5">{f.flag}</code>
                  {f[lang]}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Output Stream */}
      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1.5 leading-relaxed">
        {lines.map((line) => (
          <pre
            key={line.id}
            className={`whitespace-pre-wrap break-words ${
              line.type === 'input'
                ? 'text-emerald-400 font-semibold'
                : line.type === 'stderr'
                  ? 'text-rose-400'
                  : line.type === 'system'
                    ? 'text-sky-400 italic'
                    : 'text-slate-200'
            }`}
          >
            {line.text}
          </pre>
        ))}

        {/* Active Prompt */}
        <div className="flex items-center gap-2 pt-1">
          <span className="text-emerald-400 font-semibold shrink-0">
            {simState.activeShell.mode === 'host'
              ? 'learner@containerlab:~$'
              : `root@${simState.activeShell.targetId}:/#`}
          </span>
          <div className="relative flex-1">
            {suggestion && (
              <span className="absolute inset-0 text-slate-600 pointer-events-none select-none">
                {suggestion}
              </span>
            )}
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Terminal command input"
              className="w-full bg-transparent text-slate-100 focus:outline-none relative z-10"
              placeholder="Type docker or kubectl command (Tab to autocomplete)..."
              autoFocus
            />
          </div>
        </div>
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
