import { deterministicHex, K8sPod, SimulationState } from '../core/state.js';

export function labelsMatch(selector: Record<string, string>, labels: Record<string, string>): boolean {
  const entries = Object.entries(selector);
  if (entries.length === 0) return false;
  return entries.every(([k, v]) => labels[k] === v);
}

export function reconcileKubernetes(initialState: SimulationState): SimulationState {
  let state = initialState;
  const readyWorkers = Object.values(state.kubernetes.nodes).filter(
    (n) => n.role === 'worker' && n.status === 'Ready',
  );

  // 1. Reconcile Deployments (Self-healing & Scaling)
  const nextPods = { ...state.kubernetes.pods };
  const nextDeployments = { ...state.kubernetes.deployments };
  let idCounter = state.idCounter;

  for (const [depKey, dep] of Object.entries(nextDeployments)) {
    const matchingPods = Object.values(nextPods).filter(
      (p) =>
        p.namespace === dep.namespace &&
        p.phase !== 'Terminating' &&
        labelsMatch(dep.selector, p.labels),
    );

    // Scale up if below desired replicas
    if (matchingPods.length < dep.replicas) {
      const needed = dep.replicas - matchingPods.length;
      for (let i = 0; i < needed; i++) {
        idCounter++;
        const suffix = deterministicHex(idCounter * 97, 5);
        const podName = `${dep.name}-${deterministicHex(dep.revision * 13, 6)}-${suffix}`;
        const podKey = `${dep.namespace}/${podName}`;
        const assignedNode = readyWorkers.length > 0 ? readyWorkers[idCounter % readyWorkers.length] : null;

        nextPods[podKey] = {
          uid: `pod-${deterministicHex(idCounter * 101, 12)}`,
          name: podName,
          namespace: dep.namespace,
          labels: { ...dep.template.labels },
          ownerRef: { kind: 'ReplicaSet', name: `${dep.name}-rs` },
          nodeName: assignedNode ? assignedNode.name : null,
          podIP: assignedNode ? `10.244.${(idCounter % 2) + 1}.${(idCounter % 240) + 10}` : null,
          phase: 'Pending',
          waitingReason: assignedNode ? 'ContainerCreating' : undefined,
          restarts: 0,
          image: dep.template.image,
          ports: [...dep.template.ports],
          env: { ...dep.template.env },
          createdAt: state.virtualTime,
          events: [
            {
              time: state.virtualTime,
              type: assignedNode ? 'Normal' : 'Warning',
              reason: assignedNode ? 'Scheduled' : 'FailedScheduling',
              message: assignedNode
                ? `Successfully assigned ${dep.namespace}/${podName} to ${assignedNode.name}`
                : '0/3 nodes are available: 2 worker nodes NotReady, 1 control-plane taint.',
            },
          ],
          logs: [],
        };
      }
    }

    // Scale down if above desired replicas
    if (matchingPods.length > dep.replicas) {
      const excess = matchingPods.slice(dep.replicas);
      for (const p of excess) {
        const key = `${p.namespace}/${p.name}`;
        nextPods[key] = {
          ...p,
          phase: 'Terminating',
          terminatingAt: state.virtualTime,
        };
      }
    }
  }

  // 2. Advance Pod Lifecycle State Machine
  for (const [podKey, pod] of Object.entries(nextPods)) {
    // Clean up terminated pods after 1000ms
    if (pod.phase === 'Terminating') {
      if (state.virtualTime - (pod.terminatingAt ?? pod.createdAt) >= 1000) {
        delete nextPods[podKey];
      }
      continue;
    }

    // Check if assigned node died
    if (pod.nodeName && state.kubernetes.nodes[pod.nodeName]?.status === 'NotReady' && pod.phase === 'Running') {
      nextPods[podKey] = {
        ...pod,
        phase: 'Pending',
        waitingReason: 'CrashLoopBackOff',
        events: [
          ...pod.events,
          {
            time: state.virtualTime,
            type: 'Warning',
            reason: 'NodeNotReady',
            message: `Node ${pod.nodeName} stopped posting status`,
          },
        ],
      };
      continue;
    }

    // Handle bad image failure simulation
    if (pod.image.includes('bad-image') || pod.image.includes('invalid') || pod.image.endsWith(':broken')) {
      if (pod.waitingReason !== 'ImagePullBackOff' && state.virtualTime - pod.createdAt >= 800) {
        nextPods[podKey] = {
          ...pod,
          phase: 'Pending',
          waitingReason: 'ImagePullBackOff',
          events: [
            ...pod.events,
            {
              time: state.virtualTime,
              type: 'Warning',
              reason: 'Failed',
              message: `Failed to pull image "${pod.image}": rpc error: code = NotFound desc = manifest unknown`,
            },
          ],
        };
      }
      continue;
    }

    // Transition Pending/ContainerCreating -> Running after 1200ms
    if (pod.phase === 'Pending' && pod.nodeName && pod.waitingReason === 'ContainerCreating') {
      if (state.virtualTime - pod.createdAt >= 1200) {
        nextPods[podKey] = {
          ...pod,
          phase: 'Running',
          waitingReason: undefined,
          readyAt: state.virtualTime,
          events: [
            ...pod.events,
            {
              time: state.virtualTime,
              type: 'Normal',
              reason: 'Pulled',
              message: `Successfully pulled image "${pod.image}"`,
            },
            {
              time: state.virtualTime,
              type: 'Normal',
              reason: 'Started',
              message: `Started container ${pod.name}`,
            },
          ],
          logs: [
            `[pod/${pod.name}] Container started with image ${pod.image}`,
            `[pod/${pod.name}] Listening on port ${pod.ports[0] ?? 80}`,
          ],
        };
      }
    }
  }

  // 3. Recompute Deployment Ready/Updated counts
  for (const [depKey, dep] of Object.entries(nextDeployments)) {
    const activePods = Object.values(nextPods).filter(
      (p) => p.namespace === dep.namespace && p.phase !== 'Terminating' && labelsMatch(dep.selector, p.labels),
    );
    const readyCount = activePods.filter((p) => p.phase === 'Running').length;
    const updatedCount = activePods.filter((p) => p.image === dep.template.image).length;
    nextDeployments[depKey] = {
      ...dep,
      readyReplicas: readyCount,
      updatedReplicas: updatedCount,
    };
  }

  return {
    ...state,
    idCounter,
    kubernetes: {
      ...state.kubernetes,
      pods: nextPods,
      deployments: nextDeployments,
    },
  };
}
