import { SimulationState } from '../core/state.js';

export type ChaosAction =
  | { type: 'CRASH_POD'; podKey: string }
  | { type: 'KILL_NODE'; nodeName: string }
  | { type: 'RECOVER_NODE'; nodeName: string }
  | { type: 'INJECT_BAD_IMAGE'; deploymentKey: string };

export function injectChaos(state: SimulationState, action: ChaosAction): SimulationState {
  switch (action.type) {
    case 'CRASH_POD': {
      const pod = state.kubernetes.pods[action.podKey];
      if (!pod) return state;
      return {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          pods: {
            ...state.kubernetes.pods,
            [action.podKey]: {
              ...pod,
              phase: 'Pending',
              waitingReason: 'CrashLoopBackOff',
              restarts: pod.restarts + 1,
              logs: [...pod.logs, 'FATAL: Segmentation fault / OOMKilled (Exit Code 137)'],
              events: [
                ...pod.events,
                {
                  time: state.virtualTime,
                  type: 'Warning',
                  reason: 'BackOff',
                  message: 'Back-off restarting failed container',
                },
              ],
            },
          },
        },
      };
    }

    case 'KILL_NODE': {
      const node = state.kubernetes.nodes[action.nodeName];
      if (!node) return state;
      return {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          nodes: {
            ...state.kubernetes.nodes,
            [action.nodeName]: { ...node, status: 'NotReady' },
          },
        },
      };
    }

    case 'RECOVER_NODE': {
      const node = state.kubernetes.nodes[action.nodeName];
      if (!node) return state;
      return {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          nodes: {
            ...state.kubernetes.nodes,
            [action.nodeName]: { ...node, status: 'Ready' },
          },
        },
      };
    }

    case 'INJECT_BAD_IMAGE': {
      const dep = state.kubernetes.deployments[action.deploymentKey];
      if (!dep) return state;
      const nextPods = { ...state.kubernetes.pods };
      for (const [k, p] of Object.entries(nextPods)) {
        if (p.namespace === dep.namespace && p.labels.app === dep.selector.app) {
          nextPods[k] = {
            ...p,
            image: 'nginx:broken',
            phase: 'Pending',
            waitingReason: 'ImagePullBackOff',
          };
        }
      }
      return {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          deployments: {
            ...state.kubernetes.deployments,
            [action.deploymentKey]: {
              ...dep,
              template: { ...dep.template, image: 'nginx:broken' },
            },
          },
          pods: nextPods,
        },
      };
    }
  }
}
