import { ParsedCommand } from './parser.js';
import { SimulationState } from './state.js';

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  state: SimulationState;
}

export type CommandHandler = (cmd: ParsedCommand, state: SimulationState) => CommandResult;

export class CommandRegistry {
  private handlers = new Map<string, CommandHandler>();

  register(executable: string, handler: CommandHandler): void {
    this.handlers.set(executable, handler);
  }

  has(executable: string): boolean {
    return this.handlers.has(executable);
  }

  execute(cmd: ParsedCommand, state: SimulationState): CommandResult {
    const handler = this.handlers.get(cmd.executable);
    if (!handler) {
      return {
        exitCode: 127,
        stdout: '',
        stderr: `bash: ${cmd.executable}: command not found`,
        state,
      };
    }
    return handler(cmd, state);
  }

  listExecutables(): string[] {
    return Array.from(this.handlers.keys());
  }
}
