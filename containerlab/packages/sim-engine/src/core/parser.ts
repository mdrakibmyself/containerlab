export interface ParsedCommand {
  raw: string;
  executable: string;
  args: string[];
  flags: Record<string, string | boolean | string[]>;
}

export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

const VALUE_FLAGS = new Set([
  '-p', '--publish',
  '-e', '--env',
  '-v', '--volume',
  '--name',
  '--network',
  '-t', '--tag',
  '-f', '--file',
  '-n', '--namespace',
  '-o', '--output',
  '-l', '--selector',
  '--tail',
  '--replicas',
  '--driver',
  '--subnet',
]);

const MULTI_VALUE_FLAGS = new Set(['-p', '--publish', '-e', '--env', '-v', '--volume']);

export function parseCommand(rawInput: string): ParsedCommand | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const tokens = tokenize(trimmed);
  const executable = tokens[0];
  const args: string[] = [];
  const flags: Record<string, string | boolean | string[]> = {};

  let stopFlags = false;

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];

    if (token === '--') {
      stopFlags = true;
      continue;
    }

    if (stopFlags || !token.startsWith('-') || token === '-') {
      args.push(token);
      continue;
    }

    // Handle --key=value
    if (token.startsWith('--') && token.includes('=')) {
      const eqIdx = token.indexOf('=');
      const key = token.slice(0, eqIdx);
      const val = token.slice(eqIdx + 1);
      if (MULTI_VALUE_FLAGS.has(key)) {
        const prev = Array.isArray(flags[key]) ? (flags[key] as string[]) : [];
        flags[key] = [...prev, val];
      } else {
        flags[key] = val;
      }
      continue;
    }

    // Handle combined short flags like -it or -d
    if (token.startsWith('-') && !token.startsWith('--') && token.length > 2 && !VALUE_FLAGS.has(token)) {
      for (let j = 1; j < token.length; j++) {
        flags[`-${token[j]}`] = true;
      }
      continue;
    }

    if (VALUE_FLAGS.has(token)) {
      const next = tokens[i + 1];
      if (next !== undefined) {
        if (MULTI_VALUE_FLAGS.has(token)) {
          const prev = Array.isArray(flags[token]) ? (flags[token] as string[]) : [];
          flags[token] = [...prev, next];
        } else {
          flags[token] = next;
        }
        i++;
      } else {
        flags[token] = true;
      }
    } else {
      flags[token] = true;
    }
  }

  return { raw: trimmed, executable, args, flags };
}
