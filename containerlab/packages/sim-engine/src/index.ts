import { advanceClock } from './core/clock.js';
import { parseCommand } from './core/parser.js';
import { CommandRegistry, CommandResult } from './core/registry.js';
import { createInitialState, SimulationState } from './core/state.js';
import { handleDockerCommand, handleDockerComposeCommand } from './docker/commands.js';
import { handleKubectlCommand } from './kubernetes/commands.js';

export * from './core/state.js';
export * from './core/parser.js';
export * from './core/registry.js';
export * from './core/clock.js';
export * from './docker/dockerfile.js';
export * from './kubernetes/controllers.js';
export * from './kubernetes/chaos.js';
export * from './validation/evaluator.js';

export class SimulationEngine {
  private registry: CommandRegistry;

  constructor() {
    this.registry = new CommandRegistry();
    this.registry.register('docker', handleDockerCommand);
    this.registry.register('docker-compose', handleDockerComposeCommand);
    this.registry.register('kubectl', handleKubectlCommand);
    this.registry.register('clear', (_cmd, state) => ({
      exitCode: 0,
      stdout: '\x1b[2J\x1b[H',
      stderr: '',
      state,
    }));
    this.registry.register('help', (_cmd, state) => ({
      exitCode: 0,
      stdout:
        'Available CLIs:\n  docker (pull, images, run, ps, stop, start, rm, rmi, logs, exec, inspect, build, network, volume)\n  docker-compose (up, down)\n  kubectl (get, describe, apply, delete, scale, logs, exec, rollout)\n  clear, help',
      stderr: '',
      state,
    }));
  }

  createInitialState(): SimulationState {
    return createInitialState();
  }

  tick(state: SimulationState, deltaMs: number): SimulationState {
    return advanceClock(state, deltaMs);
  }

  execute(rawInput: string, state: SimulationState): CommandResult {
    // Handle interactive container sub-shell mode
    if (state.activeShell.mode !== 'host') {
      const trimmed = rawInput.trim();
      if (trimmed === 'exit') {
        return {
          exitCode: 0,
          stdout: 'exit',
          stderr: '',
          state: {
            ...state,
            activeShell: { mode: 'host', cwd: '/workspace' },
          },
        };
      }
      if (trimmed === 'ls') {
        return { exitCode: 0, stdout: 'app  bin  etc  home  lib  tmp  usr  var', stderr: '', state };
      }
      if (trimmed === 'pwd') {
        return { exitCode: 0, stdout: state.activeShell.cwd, stderr: '', state };
      }
      if (trimmed === 'whoami') {
        return { exitCode: 0, stdout: 'root', stderr: '', state };
      }
      return {
        exitCode: 0,
        stdout: `[${state.activeShell.targetName}] ran: ${trimmed}`,
        stderr: '',
        state,
      };
    }

    const parsed = parseCommand(rawInput);
    if (!parsed) {
      return { exitCode: 0, stdout: '', stderr: '', state };
    }

    return this.registry.execute(parsed, state);
  }
}
