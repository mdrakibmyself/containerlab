import { SimulationState } from '../core/state.js';

export type ValidationRule =
  | { type: 'DOCKER_IMAGE_EXISTS'; repository: string; tag?: string }
  | { type: 'DOCKER_CONTAINER_RUNNING'; name?: string; imageContains?: string; hostPort?: number }
  | { type: 'DOCKER_NETWORK_EXISTS'; name: string }
  | { type: 'DOCKER_VOLUME_EXISTS'; name: string }
  | { type: 'K8S_DEPLOYMENT_READY'; name: string; minReplicas: number; namespace?: string }
  | { type: 'K8S_SERVICE_EXISTS'; name: string; serviceType?: string; nodePort?: number; namespace?: string }
  | { type: 'K8S_NO_FAILING_PODS'; namespace?: string };

export interface ValidationReport {
  passed: boolean;
  results: { rule: ValidationRule; passed: boolean; message: string }[];
}

export function evaluateRules(state: SimulationState, rules: ValidationRule[]): ValidationReport {
  const results = rules.map((rule) => {
    switch (rule.type) {
      case 'DOCKER_IMAGE_EXISTS': {
        const found = Object.values(state.docker.images).some(
          (img) => img.repository === rule.repository && (!rule.tag || img.tag === rule.tag),
        );
        return {
          rule,
          passed: found,
          message: found
            ? `Image ${rule.repository}${rule.tag ? `:${rule.tag}` : ''} is present`
            : `Missing image ${rule.repository}${rule.tag ? `:${rule.tag}` : ''}`,
        };
      }

      case 'DOCKER_CONTAINER_RUNNING': {
        const found = Object.values(state.docker.containers).some((c) => {
          if (c.status !== 'running') return false;
          if (rule.name && c.name !== rule.name) return false;
          if (rule.imageContains && !c.imageRef.includes(rule.imageContains)) return false;
          if (rule.hostPort && !c.ports.some((p) => p.hostPort === rule.hostPort)) return false;
          return true;
        });
        return {
          rule,
          passed: found,
          message: found ? 'Matching container is running' : 'Expected running container not found',
        };
      }

      case 'DOCKER_NETWORK_EXISTS': {
        const found = Boolean(state.docker.networks[rule.name]);
        return {
          rule,
          passed: found,
          message: found ? `Network ${rule.name} exists` : `Network ${rule.name} not found`,
        };
      }

      case 'DOCKER_VOLUME_EXISTS': {
        const found = Boolean(state.docker.volumes[rule.name]);
        return {
          rule,
          passed: found,
          message: found ? `Volume ${rule.name} exists` : `Volume ${rule.name} not found`,
        };
      }

      case 'K8S_DEPLOYMENT_READY': {
        const ns = rule.namespace ?? 'default';
        const dep = state.kubernetes.deployments[`${ns}/${rule.name}`];
        const passed = Boolean(dep && dep.readyReplicas >= rule.minReplicas);
        return {
          rule,
          passed,
          message: passed
            ? `Deployment ${rule.name} has ${dep.readyReplicas}/${rule.minReplicas} ready replicas`
            : `Deployment ${rule.name} does not have ${rule.minReplicas} ready replicas yet`,
        };
      }

      case 'K8S_SERVICE_EXISTS': {
        const ns = rule.namespace ?? 'default';
        const svc = state.kubernetes.services[`${ns}/${rule.name}`];
        const passed = Boolean(
          svc &&
            (!rule.serviceType || svc.type === rule.serviceType) &&
            (!rule.nodePort || svc.ports.some((p) => p.nodePort === rule.nodePort)),
        );
        return {
          rule,
          passed,
          message: passed ? `Service ${rule.name} configured properly` : `Service ${rule.name} check failed`,
        };
      }

      case 'K8S_NO_FAILING_PODS': {
        const ns = rule.namespace ?? 'default';
        const pods = Object.values(state.kubernetes.pods).filter((p) => p.namespace === ns);
        const passed = pods.length > 0 && pods.every((p) => p.phase === 'Running');
        return {
          rule,
          passed,
          message: passed ? 'All pods are healthy and Running' : 'One or more pods are not in Running state',
        };
      }
    }
  });

  return {
    passed: results.every((r) => r.passed),
    results,
  };
}
