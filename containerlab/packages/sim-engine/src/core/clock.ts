import { SimulationState } from './state.js';
import { reconcileKubernetes } from '../kubernetes/controllers.js';

export function advanceClock(state: SimulationState, deltaMs: number): SimulationState {
  if (deltaMs <= 0) return state;

  let nextState: SimulationState = {
    ...state,
    virtualTime: state.virtualTime + deltaMs,
  };

  const remainingTasks = [];
  for (const task of nextState.scheduledTasks) {
    if (task.executeAt <= nextState.virtualTime) {
      nextState = applyScheduledTask(nextState, task.type, task.payload);
    } else {
      remainingTasks.push(task);
    }
  }
  nextState.scheduledTasks = remainingTasks;

  // Run Kubernetes control plane reconciliation loop on every tick
  nextState = reconcileKubernetes(nextState);

  return nextState;
}

function applyScheduledTask(
  state: SimulationState,
  type: string,
  payload: Record<string, unknown>,
): SimulationState {
  if (type === 'CONTAINER_EXIT') {
    const id = payload.containerId as string;
    const container = state.docker.containers[id];
    if (container && container.status === 'running') {
      return {
        ...state,
        docker: {
          ...state.docker,
          containers: {
            ...state.docker.containers,
            [id]: {
              ...container,
              status: 'exited',
              exitCode: (payload.exitCode as number) ?? 0,
            },
          },
        },
      };
    }
  }
  return state;
}
