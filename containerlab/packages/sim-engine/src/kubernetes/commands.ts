import yaml from 'js-yaml';
import { ParsedCommand } from '../core/parser.js';
import { CommandResult } from '../core/registry.js';
import { deterministicHex, K8sDeployment, K8sPod, K8sService, SimulationState } from '../core/state.js';
import { labelsMatch, reconcileKubernetes } from './controllers.js';

export function handleKubectlCommand(cmd: ParsedCommand, initialState: SimulationState): CommandResult {
  const sub = cmd.args[0];
  const ns =
    typeof cmd.flags['-n'] === 'string'
      ? cmd.flags['-n']
      : typeof cmd.flags['--namespace'] === 'string'
        ? cmd.flags['--namespace']
        : initialState.kubernetes.currentNamespace;

  if (!sub) {
    return {
      exitCode: 0,
      stdout: 'kubectl controls the Kubernetes cluster manager.\nCommands: get, describe, apply, delete, scale, logs, exec, rollout',
      stderr: '',
      state: initialState,
    };
  }

  switch (sub) {
    case 'get':
      return kubectlGet(cmd, initialState, ns);
    case 'describe':
      return kubectlDescribe(cmd, initialState, ns);
    case 'apply':
      return kubectlApply(cmd, initialState, ns);
    case 'delete':
      return kubectlDelete(cmd, initialState, ns);
    case 'scale':
      return kubectlScale(cmd, initialState, ns);
    case 'logs':
      return kubectlLogs(cmd, initialState, ns);
    case 'exec':
      return kubectlExec(cmd, initialState, ns);
    case 'rollout':
      return kubectlRollout(cmd, initialState, ns);
    default:
      return {
        exitCode: 1,
        stdout: '',
        stderr: `error: unknown command "${sub}" for "kubectl"`,
        state: initialState,
      };
  }
}

function normalizeResource(raw?: string): string {
  if (!raw) return '';
  const r = raw.toLowerCase();
  if (r === 'po' || r === 'pod' || r === 'pods') return 'pods';
  if (r === 'deploy' || r === 'deployment' || r === 'deployments') return 'deployments';
  if (r === 'svc' || r === 'service' || r === 'services') return 'services';
  if (r === 'ns' || r === 'namespace' || r === 'namespaces') return 'namespaces';
  if (r === 'cm' || r === 'configmap' || r === 'configmaps') return 'configmaps';
  if (r === 'secret' || r === 'secrets') return 'secrets';
  if (r === 'no' || r === 'node' || r === 'nodes') return 'nodes';
  if (r === 'all') return 'all';
  return r;
}

function kubectlGet(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const resType = normalizeResource(cmd.args[1]);
  const allNs = Boolean(cmd.flags['-A']);
  if (!resType) {
    return { exitCode: 1, stdout: '', stderr: 'You must specify the type of resource to get.', state };
  }

  if (resType === 'nodes') {
    const header = 'NAME            STATUS     ROLES           AGE   VERSION';
    const rows = Object.values(state.kubernetes.nodes).map(
      (n) => `${n.name.padEnd(16)}${n.status.padEnd(11)}${n.role.padEnd(16)}10m   v1.30.0`,
    );
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'namespaces') {
    const header = 'NAME              STATUS   AGE';
    const rows = state.kubernetes.namespaces.map((n) => `${n.padEnd(18)}Active   10m`);
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'pods') {
    const pods = Object.values(state.kubernetes.pods).filter((p) => allNs || p.namespace === ns);
    if (pods.length === 0) {
      return { exitCode: 0, stdout: `No resources found in ${ns} namespace.`, stderr: '', state };
    }
    const header = 'NAME                              READY   STATUS              RESTARTS   AGE';
    const rows = pods.map((p) => {
      const ready = p.phase === 'Running' ? '1/1' : '0/1';
      const status = p.waitingReason ?? p.phase;
      return `${p.name.padEnd(34)}${ready.padEnd(8)}${status.padEnd(20)}${String(p.restarts).padEnd(11)}2m`;
    });
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'deployments') {
    const deps = Object.values(state.kubernetes.deployments).filter((d) => allNs || d.namespace === ns);
    if (deps.length === 0) {
      return { exitCode: 0, stdout: `No resources found in ${ns} namespace.`, stderr: '', state };
    }
    const header = 'NAME                 READY   UP-TO-DATE   AVAILABLE   AGE';
    const rows = deps.map(
      (d) =>
        `${d.name.padEnd(21)}${`${d.readyReplicas}/${d.replicas}`.padEnd(8)}${String(d.updatedReplicas).padEnd(13)}${String(d.readyReplicas).padEnd(12)}2m`,
    );
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'services') {
    const svcs = Object.values(state.kubernetes.services).filter((s) => allNs || s.namespace === ns);
    const header = 'NAME              TYPE           CLUSTER-IP      EXTERNAL-IP   PORT(S)          AGE';
    const rows = svcs.map((s) => {
      const ports = s.ports
        .map((p) => `${p.port}${p.nodePort ? `:${p.nodePort}` : ''}/${p.protocol}`)
        .join(',');
      return `${s.name.padEnd(18)}${s.type.padEnd(15)}${s.clusterIP.padEnd(16)}${'<none>'.padEnd(14)}${ports.padEnd(17)}5m`;
    });
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'configmaps') {
    const cms = Object.values(state.kubernetes.configMaps).filter((c) => allNs || c.namespace === ns);
    const header = 'NAME               DATA   AGE';
    const rows = cms.map((c) => `${c.name.padEnd(19)}${String(Object.keys(c.data).length).padEnd(7)}2m`);
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'secrets') {
    const secs = Object.values(state.kubernetes.secrets).filter((s) => allNs || s.namespace === ns);
    const header = 'NAME               TYPE     DATA   AGE';
    const rows = secs.map((s) => `${s.name.padEnd(19)}${s.type.padEnd(9)}${String(Object.keys(s.data).length).padEnd(7)}2m`);
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }

  if (resType === 'all') {
    const pOut = kubectlGet({ ...cmd, args: ['get', 'pods'] }, state, ns).stdout;
    const dOut = kubectlGet({ ...cmd, args: ['get', 'deployments'] }, state, ns).stdout;
    const sOut = kubectlGet({ ...cmd, args: ['get', 'services'] }, state, ns).stdout;
    return { exitCode: 0, stdout: `${pOut}\n\n${dOut}\n\n${sOut}`, stderr: '', state };
  }

  return { exitCode: 1, stdout: '', stderr: `error: the server doesn't have a resource type "${resType}"`, state };
}

function kubectlDescribe(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const resType = normalizeResource(cmd.args[1]);
  const name = cmd.args[2];
  if (!resType || !name) {
    return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl describe TYPE NAME', state };
  }

  if (resType === 'pods') {
    const pod = state.kubernetes.pods[`${ns}/${name}`];
    if (!pod) {
      return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): pods "${name}" not found`, state };
    }
    const eventLines = pod.events.map((e) => `  ${e.type.padEnd(9)}${e.reason.padEnd(18)}${e.message}`);
    const out = [
      `Name:         ${pod.name}`,
      `Namespace:    ${pod.namespace}`,
      `Node:         ${pod.nodeName ?? '<none>'}`,
      `Status:       ${pod.waitingReason ?? pod.phase}`,
      `IP:           ${pod.podIP ?? '<none>'}`,
      `Image:        ${pod.image}`,
      `Events:`,
      `  Type     Reason            Message`,
      `  ----     ------            -------`,
      ...eventLines,
    ].join('\n');
    return { exitCode: 0, stdout: out, stderr: '', state };
  }

  return { exitCode: 0, stdout: `Name: ${name}\nNamespace: ${ns}`, stderr: '', state };
}

function kubectlApply(cmd: ParsedCommand, initialState: SimulationState, defaultNs: string): CommandResult {
  const fileFlag = typeof cmd.flags['-f'] === 'string' ? cmd.flags['-f'] : undefined;
  if (!fileFlag) {
    return { exitCode: 1, stdout: '', stderr: 'error: must specify one of -f and -k', state: initialState };
  }
  const content = initialState.files[fileFlag];
  if (!content) {
    return { exitCode: 1, stdout: '', stderr: `error: the path "${fileFlag}" does not exist`, state: initialState };
  }

  let docs: Record<string, unknown>[];
  try {
    docs = yaml.loadAll(content).filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'));
  } catch (err) {
    return { exitCode: 1, stdout: '', stderr: `error: error parsing ${fileFlag}: ${(err as Error).message}`, state: initialState };
  }

  let state = initialState;
  const outputs: string[] = [];

  for (const doc of docs) {
    const kind = doc.kind as string;
    const metadata = (doc.metadata as Record<string, unknown>) ?? {};
    const name = metadata.name as string;
    const ns = (metadata.namespace as string) ?? defaultNs;

    if (!kind || !name) {
      return { exitCode: 1, stdout: '', stderr: 'error: resource missing kind or metadata.name', state };
    }

    state.idCounter++;
    const nextNamespaces = state.kubernetes.namespaces.includes(ns)
      ? state.kubernetes.namespaces
      : [...state.kubernetes.namespaces, ns];

    if (kind === 'Namespace') {
      state = {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          namespaces: state.kubernetes.namespaces.includes(name)
            ? state.kubernetes.namespaces
            : [...state.kubernetes.namespaces, name],
        },
      };
      outputs.push(`namespace/${name} created`);
    } else if (kind === 'Deployment') {
      const spec = (doc.spec as Record<string, unknown>) ?? {};
      const template = (spec.template as Record<string, unknown>) ?? {};
      const podSpec = (template.spec as Record<string, unknown>) ?? {};
      const containers = (podSpec.containers as Array<Record<string, unknown>>) ?? [];
      const primary = containers[0] ?? {};
      const ports = ((primary.ports as Array<{ containerPort: number }>) ?? []).map((p) => p.containerPort);
      const selector = ((spec.selector as Record<string, unknown>)?.matchLabels as Record<string, string>) ?? { app: name };

      const key = `${ns}/${name}`;
      const existing = state.kubernetes.deployments[key];
      const dep: K8sDeployment = {
        uid: existing?.uid ?? `dep-${deterministicHex(state.idCounter * 19, 10)}`,
        name,
        namespace: ns,
        replicas: typeof spec.replicas === 'number' ? spec.replicas : 1,
        readyReplicas: 0,
        updatedReplicas: 0,
        selector,
        template: {
          labels: ((template.metadata as Record<string, unknown>)?.labels as Record<string, string>) ?? selector,
          image: (primary.image as string) ?? 'nginx:alpine',
          ports,
          env: {},
        },
        strategy: 'RollingUpdate',
        revision: (existing?.revision ?? 0) + 1,
      };

      // Update existing pods image if deployment already existed (rolling update)
      const updatedPods = { ...state.kubernetes.pods };
      if (existing && existing.template.image !== dep.template.image) {
        for (const [pk, pv] of Object.entries(updatedPods)) {
          if (pv.namespace === ns && labelsMatch(dep.selector, pv.labels)) {
            updatedPods[pk] = {
              ...pv,
              image: dep.template.image,
              phase: 'Pending',
              waitingReason: 'ContainerCreating',
              createdAt: state.virtualTime,
            };
          }
        }
      }

      state = {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          namespaces: nextNamespaces,
          pods: updatedPods,
          deployments: { ...state.kubernetes.deployments, [key]: dep },
        },
      };
      outputs.push(`deployment.apps/${name} ${existing ? 'configured' : 'created'}`);
    } else if (kind === 'Service') {
      const spec = (doc.spec as Record<string, unknown>) ?? {};
      const rawPorts = (spec.ports as Array<{ port: number; targetPort?: number; nodePort?: number }>) ?? [];
      const key = `${ns}/${name}`;
      const existing = state.kubernetes.services[key];
      const svc: K8sService = {
        uid: existing?.uid ?? `svc-${deterministicHex(state.idCounter * 23, 10)}`,
        name,
        namespace: ns,
        type: (spec.type as K8sService['type']) ?? 'ClusterIP',
        clusterIP: existing?.clusterIP ?? `10.96.${(state.idCounter % 200) + 10}.${(state.idCounter % 200) + 1}`,
        selector: (spec.selector as Record<string, string>) ?? {},
        ports: rawPorts.map((p) => ({
          port: p.port,
          targetPort: p.targetPort ?? p.port,
          nodePort: p.nodePort,
          protocol: 'TCP',
        })),
      };
      state = {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          namespaces: nextNamespaces,
          services: { ...state.kubernetes.services, [key]: svc },
        },
      };
      outputs.push(`service/${name} ${existing ? 'configured' : 'created'}`);
    } else if (kind === 'ConfigMap') {
      const key = `${ns}/${name}`;
      state = {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          namespaces: nextNamespaces,
          configMaps: {
            ...state.kubernetes.configMaps,
            [key]: { name, namespace: ns, data: (doc.data as Record<string, string>) ?? {} },
          },
        },
      };
      outputs.push(`configmap/${name} created`);
    } else if (kind === 'Secret') {
      const key = `${ns}/${name}`;
      state = {
        ...state,
        kubernetes: {
          ...state.kubernetes,
          namespaces: nextNamespaces,
          secrets: {
            ...state.kubernetes.secrets,
            [key]: { name, namespace: ns, type: 'Opaque', data: (doc.data as Record<string, string>) ?? {} },
          },
        },
      };
      outputs.push(`secret/${name} created`);
    }
  }

  state = reconcileKubernetes(state);
  return { exitCode: 0, stdout: outputs.join('\n'), stderr: '', state };
}

function kubectlDelete(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const resType = normalizeResource(cmd.args[1]);
  const name = cmd.args[2];
  if (!resType || !name) {
    return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl delete TYPE NAME', state };
  }

  const key = `${ns}/${name}`;
  if (resType === 'pods') {
    if (!state.kubernetes.pods[key]) {
      return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): pods "${name}" not found`, state };
    }
    const nextPods = { ...state.kubernetes.pods };
    delete nextPods[key];
    // Trigger immediate reconciliation so Deployment self-healing recreates the pod
    const reconciled = reconcileKubernetes({
      ...state,
      kubernetes: { ...state.kubernetes, pods: nextPods },
    });
    return { exitCode: 0, stdout: `pod "${name}" deleted`, stderr: '', state: reconciled };
  }

  if (resType === 'deployments') {
    const dep = state.kubernetes.deployments[key];
    if (!dep) {
      return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): deployments.apps "${name}" not found`, state };
    }
    const nextDeps = { ...state.kubernetes.deployments };
    delete nextDeps[key];
    const nextPods = { ...state.kubernetes.pods };
    for (const [pk, pv] of Object.entries(nextPods)) {
      if (pv.namespace === ns && labelsMatch(dep.selector, pv.labels)) {
        delete nextPods[pk];
      }
    }
    return {
      exitCode: 0,
      stdout: `deployment.apps "${name}" deleted`,
      stderr: '',
      state: { ...state, kubernetes: { ...state.kubernetes, deployments: nextDeps, pods: nextPods } },
    };
  }

  if (resType === 'services') {
    if (!state.kubernetes.services[key]) {
      return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): services "${name}" not found`, state };
    }
    const nextSvcs = { ...state.kubernetes.services };
    delete nextSvcs[key];
    return {
      exitCode: 0,
      stdout: `service "${name}" deleted`,
      stderr: '',
      state: { ...state, kubernetes: { ...state.kubernetes, services: nextSvcs } },
    };
  }

  return { exitCode: 1, stdout: '', stderr: `error: unsupported delete resource "${resType}"`, state };
}

function kubectlScale(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const resType = normalizeResource(cmd.args[1]);
  const name = cmd.args[2];
  const replicasStr = typeof cmd.flags['--replicas'] === 'string' ? cmd.flags['--replicas'] : undefined;
  const replicas = replicasStr ? parseInt(replicasStr, 10) : NaN;

  if (resType !== 'deployments' || !name || isNaN(replicas) || replicas < 0) {
    return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl scale deployment NAME --replicas=COUNT', state };
  }

  const key = `${ns}/${name}`;
  const dep = state.kubernetes.deployments[key];
  if (!dep) {
    return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): deployments.apps "${name}" not found`, state };
  }

  const nextState = reconcileKubernetes({
    ...state,
    kubernetes: {
      ...state.kubernetes,
      deployments: {
        ...state.kubernetes.deployments,
        [key]: { ...dep, replicas },
      },
    },
  });

  return { exitCode: 0, stdout: `deployment.apps/${name} scaled`, stderr: '', state: nextState };
}

function kubectlLogs(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const name = cmd.args[1];
  if (!name) return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl logs POD', state };
  const pod = state.kubernetes.pods[`${ns}/${name}`];
  if (!pod) {
    return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): pods "${name}" not found`, state };
  }
  if (pod.phase !== 'Running' && pod.logs.length === 0) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error from server (BadRequest): container "${pod.name}" in pod "${pod.name}" is waiting to start: ${pod.waitingReason ?? pod.phase}`,
      state,
    };
  }
  return { exitCode: 0, stdout: pod.logs.join('\n'), stderr: '', state };
}

function kubectlExec(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const name = cmd.args[1];
  const execCmd = cmd.args.slice(2);
  if (!name || execCmd.length === 0) {
    return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl exec POD -- COMMAND', state };
  }
  const pod = state.kubernetes.pods[`${ns}/${name}`];
  if (!pod) {
    return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): pods "${name}" not found`, state };
  }
  if (pod.phase !== 'Running') {
    return { exitCode: 1, stdout: '', stderr: `error: unable to upgrade connection: container not found ("${pod.name}")`, state };
  }

  // Simulate service DNS lookup inside cluster
  if (execCmd[0] === 'curl' && execCmd[1]) {
    const host = execCmd[1].replace(/^https?:\/\//, '').split(':')[0].split('/')[0];
    const svc = Object.values(state.kubernetes.services).find(
      (s) => s.namespace === ns && (s.name === host || `${s.name}.${s.namespace}.svc.cluster.local` === host),
    );
    if (svc) {
      const endpoints = Object.values(state.kubernetes.pods).filter(
        (p) => p.namespace === ns && p.phase === 'Running' && labelsMatch(svc.selector, p.labels),
      );
      if (endpoints.length === 0) {
        return { exitCode: 7, stdout: '', stderr: `curl: (7) Failed to connect to ${host}: Connection refused (0 ready endpoints)`, state };
      }
      const chosen = endpoints[state.virtualTime % endpoints.length];
      return {
        exitCode: 0,
        stdout: `HTTP/1.1 200 OK\nServer: ${chosen.image}\nX-Served-By-Pod: ${chosen.name} (${chosen.podIP})`,
        stderr: '',
        state,
      };
    }
  }

  return {
    exitCode: 0,
    stdout: `[${pod.name}] ${execCmd.join(' ')}`,
    stderr: '',
    state,
  };
}

function kubectlRollout(cmd: ParsedCommand, state: SimulationState, ns: string): CommandResult {
  const action = cmd.args[1];
  const target = cmd.args[2] ?? '';
  const name = target.includes('/') ? target.split('/')[1] : target;
  const key = `${ns}/${name}`;
  const dep = state.kubernetes.deployments[key];

  if (!dep) {
    return { exitCode: 1, stdout: '', stderr: `Error from server (NotFound): deployments.apps "${name}" not found`, state };
  }

  if (action === 'status') {
    const done = dep.readyReplicas === dep.replicas && dep.updatedReplicas === dep.replicas;
    return {
      exitCode: 0,
      stdout: done
        ? `deployment "${dep.name}" successfully rolled out`
        : `Waiting for deployment "${dep.name}" rollout to finish: ${dep.updatedReplicas} of ${dep.replicas} updated replicas are available...`,
      stderr: '',
      state,
    };
  }

  if (action === 'restart') {
    const nextPods = { ...state.kubernetes.pods };
    for (const [pk, pv] of Object.entries(nextPods)) {
      if (pv.namespace === ns && labelsMatch(dep.selector, pv.labels)) {
        nextPods[pk] = {
          ...pv,
          phase: 'Pending',
          waitingReason: 'ContainerCreating',
          createdAt: state.virtualTime,
          restarts: pv.restarts + 1,
        };
      }
    }
    return {
      exitCode: 0,
      stdout: `deployment.apps/${dep.name} restarted`,
      stderr: '',
      state: reconcileKubernetes({
        ...state,
        kubernetes: {
          ...state.kubernetes,
          deployments: { ...state.kubernetes.deployments, [key]: { ...dep, revision: dep.revision + 1 } },
          pods: nextPods,
        },
      }),
    };
  }

  return { exitCode: 1, stdout: '', stderr: 'Usage: kubectl rollout [status|restart] deployment/NAME', state };
}
