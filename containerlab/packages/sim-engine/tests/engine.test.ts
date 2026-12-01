import { describe, expect, it } from 'vitest';
import { evaluateRules, injectChaos, SimulationEngine } from '../src/index.js';

describe('ContainerLab SimulationEngine', () => {
  it('pulls and runs a Docker container with port mapping and detects port conflicts', () => {
    const engine = new SimulationEngine();
    let state = engine.createInitialState();

    const r1 = engine.execute('docker run -d -p 8080:80 --name web1 nginx:alpine', state);
    expect(r1.exitCode).toBe(0);
    state = r1.state;
    expect(Object.keys(state.docker.containers)).toHaveLength(1);

    // Port conflict check
    const r2 = engine.execute('docker run -d -p 8080:80 --name web2 nginx:alpine', state);
    expect(r2.exitCode).toBe(125);
    expect(r2.stderr).toContain('port is already allocated');
  });

  it('builds a Dockerfile and uses layer cache on rebuild', () => {
    const engine = new SimulationEngine();
    let state = engine.createInitialState();

    const b1 = engine.execute('docker build -t myapp:1.0 .', state);
    expect(b1.exitCode).toBe(0);
    expect(b1.stdout).toContain('Successfully tagged myapp:1.0');
    state = b1.state;

    const b2 = engine.execute('docker build -t myapp:1.0 .', state);
    expect(b2.exitCode).toBe(0);
    expect(b2.stdout).toContain('Using cache');
  });

  it('applies Kubernetes manifest, transitions pods to Running, and self-heals deleted pods', () => {
    const engine = new SimulationEngine();
    let state = engine.createInitialState();

    const applyRes = engine.execute('kubectl apply -f deployment.yaml', state);
    expect(applyRes.exitCode).toBe(0);
    state = applyRes.state;

    // Advance virtual clock by 1500ms so Pending -> Running
    state = engine.tick(state, 1500);
    const pods = Object.values(state.kubernetes.pods);
    expect(pods).toHaveLength(2);
    expect(pods.every((p) => p.phase === 'Running')).toBe(true);

    // Delete one pod and verify self-healing recreates it
    const targetPod = pods[0].name;
    const delRes = engine.execute(`kubectl delete pod ${targetPod}`, state);
    expect(delRes.exitCode).toBe(0);
    state = engine.tick(delRes.state, 1500);

    const healedPods = Object.values(state.kubernetes.pods);
    expect(healedPods).toHaveLength(2);
    expect(healedPods.some((p) => p.name === targetPod)).toBe(false);
    expect(healedPods.every((p) => p.phase === 'Running')).toBe(true);
  });

  it('supports chaos injection and lesson validation evaluator', () => {
    const engine = new SimulationEngine();
    let state = engine.createInitialState();
    state = engine.execute('kubectl apply -f deployment.yaml', state).state;
    state = engine.tick(state, 1500);

    const checkHealthy = evaluateRules(state, [
      { type: 'K8S_DEPLOYMENT_READY', name: 'nginx-deployment', minReplicas: 2 },
      { type: 'K8S_SERVICE_EXISTS', name: 'nginx-service', nodePort: 30080 },
    ]);
    expect(checkHealthy.passed).toBe(true);

    // Inject bad image chaos
    state = injectChaos(state, {
      type: 'INJECT_BAD_IMAGE',
      deploymentKey: 'default/nginx-deployment',
    });
    const checkBroken = evaluateRules(state, [{ type: 'K8S_NO_FAILING_PODS' }]);
    expect(checkBroken.passed).toBe(false);
  });
});
