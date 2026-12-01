import yaml from 'js-yaml';
import { ParsedCommand } from '../core/parser.js';
import { CommandResult } from '../core/registry.js';
import {
  deterministicHex,
  DockerContainer,
  DockerImage,
  PortMapping,
  SimulationState,
  VolumeMount,
} from '../core/state.js';
import { simulateDockerBuild } from './dockerfile.js';

const IMAGE_CATALOG: Record<string, { sizeMB: number; defaultCmd: string[]; exposedPorts: number[] }> = {
  'nginx:latest': { sizeMB: 187, defaultCmd: ['nginx', '-g', 'daemon off;'], exposedPorts: [80] },
  'nginx:alpine': { sizeMB: 43, defaultCmd: ['nginx', '-g', 'daemon off;'], exposedPorts: [80] },
  'nginx:1.25-alpine': { sizeMB: 43, defaultCmd: ['nginx', '-g', 'daemon off;'], exposedPorts: [80] },
  'redis:latest': { sizeMB: 116, defaultCmd: ['redis-server'], exposedPorts: [6379] },
  'redis:7-alpine': { sizeMB: 32, defaultCmd: ['redis-server'], exposedPorts: [6379] },
  'node:20-alpine': { sizeMB: 135, defaultCmd: ['node'], exposedPorts: [] },
  'alpine:latest': { sizeMB: 7, defaultCmd: ['/bin/sh'], exposedPorts: [] },
  'ubuntu:22.04': { sizeMB: 77, defaultCmd: ['/bin/bash'], exposedPorts: [] },
  'postgres:16-alpine': { sizeMB: 238, defaultCmd: ['postgres'], exposedPorts: [5432] },
};

function normalizeImageRef(ref: string): { fullRef: string; repo: string; tag: string } {
  const [repo, tag = 'latest'] = ref.split(':');
  return { fullRef: `${repo}:${tag}`, repo, tag };
}

function ensureImage(
  state: SimulationState,
  rawRef: string,
): { state: SimulationState; image: DockerImage; pulledOutput: string[] } {
  const { fullRef, repo, tag } = normalizeImageRef(rawRef);
  const existing = state.docker.images[fullRef];
  if (existing) {
    return { state, image: existing, pulledOutput: [] };
  }

  const meta = IMAGE_CATALOG[fullRef] ?? {
    sizeMB: 64,
    defaultCmd: ['/bin/sh'],
    exposedPorts: [],
  };

  const nextCounter = state.idCounter + 1;
  const image: DockerImage = {
    id: `sha256:${deterministicHex(nextCounter * 31, 64)}`,
    repository: repo,
    tag,
    sizeMB: meta.sizeMB,
    createdAt: state.virtualTime,
    layers: [
      {
        id: `sha256:${deterministicHex(nextCounter * 37, 12)}`,
        instruction: `FROM ${fullRef}`,
        sizeMB: meta.sizeMB,
        cached: false,
      },
    ],
    defaultCmd: meta.defaultCmd,
    exposedPorts: meta.exposedPorts,
  };

  const pulledOutput = [
    `Unable to find image '${fullRef}' locally`,
    `${tag}: Pulling from library/${repo}`,
    `Digest: ${image.id}`,
    `Status: Downloaded newer image for ${fullRef}`,
  ];

  return {
    state: {
      ...state,
      idCounter: nextCounter,
      docker: {
        ...state.docker,
        images: {
          ...state.docker.images,
          [fullRef]: image,
        },
      },
    },
    image,
    pulledOutput,
  };
}

function findContainer(state: SimulationState, query: string): DockerContainer | undefined {
  const containers = Object.values(state.docker.containers);
  return containers.find(
    (c) => c.name === query || c.id === query || c.id.startsWith(query),
  );
}

export function handleDockerCommand(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const sub = cmd.args[0];
  if (!sub) {
    return {
      exitCode: 0,
      stdout: 'Usage:  docker [OPTIONS] COMMAND\n\nCommands: pull, images, run, ps, stop, start, rm, rmi, logs, exec, inspect, build, network, volume',
      stderr: '',
      state,
    };
  }

  switch (sub) {
    case 'pull':
      return dockerPull(cmd, state);
    case 'images':
      return dockerImages(cmd, state);
    case 'run':
      return dockerRun(cmd, state);
    case 'ps':
      return dockerPs(cmd, state);
    case 'stop':
      return dockerStop(cmd, state);
    case 'start':
      return dockerStart(cmd, state);
    case 'rm':
      return dockerRm(cmd, state);
    case 'rmi':
      return dockerRmi(cmd, state);
    case 'logs':
      return dockerLogs(cmd, state);
    case 'exec':
      return dockerExec(cmd, state);
    case 'inspect':
      return dockerInspect(cmd, state);
    case 'build':
      return dockerBuild(cmd, state);
    case 'network':
      return dockerNetwork(cmd, state);
    case 'volume':
      return dockerVolume(cmd, state);
    default:
      return {
        exitCode: 1,
        stdout: '',
        stderr: `docker: '${sub}' is not a docker command.\nSee 'docker --help'`,
        state,
      };
  }
}

function dockerPull(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) {
    return { exitCode: 1, stdout: '', stderr: '"docker pull" requires exactly 1 argument.', state };
  }
  if (target.includes('invalid') || target.includes('nonexistent')) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error response from daemon: pull access denied for ${target}, repository does not exist or may require 'docker login'`,
      state,
    };
  }
  const { fullRef, repo, tag } = normalizeImageRef(target);
  const res = ensureImage(state, fullRef);
  const out =
    res.pulledOutput.length > 0
      ? res.pulledOutput.slice(1).join('\n')
      : `${tag}: Pulling from library/${repo}\nDigest: ${res.image.id}\nStatus: Image is up to date for ${fullRef}`;

  return { exitCode: 0, stdout: out, stderr: '', state: res.state };
}

function dockerImages(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const images = Object.values(state.docker.images);
  if (cmd.flags['-q']) {
    return {
      exitCode: 0,
      stdout: images.map((img) => img.id.slice(7, 19)).join('\n'),
      stderr: '',
      state,
    };
  }
  const header = 'REPOSITORY          TAG                 IMAGE ID            SIZE';
  const rows = images.map(
    (img) =>
      `${img.repository.padEnd(20)}${img.tag.padEnd(20)}${img.id.slice(7, 19).padEnd(20)}${img.sizeMB}MB`,
  );
  return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
}

function dockerRun(cmd: ParsedCommand, initialState: SimulationState): CommandResult {
  const imageArg = cmd.args[1];
  if (!imageArg) {
    return { exitCode: 125, stdout: '', stderr: '"docker run" requires at least 1 argument.', state: initialState };
  }

  let state = initialState;
  const pulled = ensureImage(state, imageArg);
  state = pulled.state;
  const image = pulled.image;

  // Parse port mappings
  const rawPorts = Array.isArray(cmd.flags['-p'])
    ? (cmd.flags['-p'] as string[])
    : typeof cmd.flags['-p'] === 'string'
      ? [cmd.flags['-p']]
      : [];

  const ports: PortMapping[] = [];
  for (const p of rawPorts) {
    const [hostStr, contStr] = p.split(':');
    const hostPort = parseInt(hostStr, 10);
    const containerPort = parseInt(contStr ?? hostStr, 10);
    if (isNaN(hostPort) || isNaN(containerPort)) {
      return {
        exitCode: 125,
        stdout: '',
        stderr: `docker: invalid publish opts format: ${p}`,
        state,
      };
    }

    // Check host port conflicts against running containers
    const conflict = Object.values(state.docker.containers).find(
      (c) => c.status === 'running' && c.ports.some((cp) => cp.hostPort === hostPort),
    );
    if (conflict) {
      return {
        exitCode: 125,
        stdout: '',
        stderr: `docker: Error response from daemon: driver failed programming external connectivity on endpoint: Bind for 0.0.0.0:${hostPort} failed: port is already allocated.`,
        state,
      };
    }
    ports.push({ hostPort, containerPort, protocol: 'tcp' });
  }

  // Network validation
  const networkName = typeof cmd.flags['--network'] === 'string' ? cmd.flags['--network'] : 'bridge';
  if (!state.docker.networks[networkName]) {
    return {
      exitCode: 125,
      stdout: '',
      stderr: `docker: Error response from daemon: network ${networkName} not found.`,
      state,
    };
  }

  // Name validation
  const nextCounter = state.idCounter + 1;
  const containerId = deterministicHex(nextCounter * 53, 12);
  const customName = typeof cmd.flags['--name'] === 'string' ? cmd.flags['--name'] : undefined;
  const name = customName ?? `${image.repository.replace(/[^a-z0-9]/gi, '_')}_${nextCounter}`;

  if (Object.values(state.docker.containers).some((c) => c.name === name)) {
    return {
      exitCode: 125,
      stdout: '',
      stderr: `docker: Error response from daemon: Conflict. The container name "/${name}" is already in use.`,
      state,
    };
  }

  // Parse environment variables
  const rawEnvs = Array.isArray(cmd.flags['-e'])
    ? (cmd.flags['-e'] as string[])
    : typeof cmd.flags['-e'] === 'string'
      ? [cmd.flags['-e']]
      : [];
  const env: Record<string, string> = {};
  for (const e of rawEnvs) {
    const idx = e.indexOf('=');
    if (idx > 0) {
      env[e.slice(0, idx)] = e.slice(idx + 1);
    }
  }

  // Parse volumes
  const rawVols = Array.isArray(cmd.flags['-v'])
    ? (cmd.flags['-v'] as string[])
    : typeof cmd.flags['-v'] === 'string'
      ? [cmd.flags['-v']]
      : [];
  const mounts: VolumeMount[] = [];
  const nextVolumes = { ...state.docker.volumes };
  for (const v of rawVols) {
    const [source, target, mode = 'rw'] = v.split(':');
    if (source && target) {
      mounts.push({ source, target, mode: mode === 'ro' ? 'ro' : 'rw' });
      if (!source.startsWith('/') && !nextVolumes[source]) {
        nextVolumes[source] = {
          name: source,
          driver: 'local',
          mountpoint: `/var/lib/docker/volumes/${source}/_data`,
          createdAt: state.virtualTime,
        };
      }
    }
  }

  const overrideCmd = cmd.args.slice(2);
  const finalCmd = overrideCmd.length > 0 ? overrideCmd : image.defaultCmd;
  const detached = Boolean(cmd.flags['-d']);
  const ipOctet = (nextCounter % 250) + 2;

  const container: DockerContainer = {
    id: containerId,
    name,
    imageRef: `${image.repository}:${image.tag}`,
    imageId: image.id,
    status: 'running',
    exitCode: null,
    createdAt: state.virtualTime,
    startedAt: state.virtualTime,
    ports,
    env,
    mounts,
    networks: [networkName],
    ipAddresses: { [networkName]: `172.17.0.${ipOctet}` },
    cmd: finalCmd,
    logs: [
      {
        timestamp: state.virtualTime,
        stream: 'stdout',
        message: `[entrypoint] Starting ${image.repository}:${image.tag} (${finalCmd.join(' ')})`,
      },
      {
        timestamp: state.virtualTime + 10,
        stream: 'stdout',
        message: `Server ready and listening on ${ports.map((p) => p.containerPort).join(', ') || 'internal socket'}`,
      },
    ],
  };

  const nextState: SimulationState = {
    ...state,
    idCounter: nextCounter,
    docker: {
      ...state.docker,
      volumes: nextVolumes,
      containers: {
        ...state.docker.containers,
        [containerId]: container,
      },
    },
  };

  const prefix = pulled.pulledOutput.length > 0 ? `${pulled.pulledOutput.join('\n')}\n` : '';
  return {
    exitCode: 0,
    stdout: detached ? `${prefix}${containerId}` : `${prefix}${container.logs.map((l) => l.message).join('\n')}`,
    stderr: '',
    state: nextState,
  };
}

function dockerPs(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const showAll = Boolean(cmd.flags['-a']);
  const quiet = Boolean(cmd.flags['-q']);
  const containers = Object.values(state.docker.containers).filter(
    (c) => showAll || c.status === 'running',
  );

  if (quiet) {
    return { exitCode: 0, stdout: containers.map((c) => c.id).join('\n'), stderr: '', state };
  }

  const header = 'CONTAINER ID   IMAGE                 COMMAND             STATUS          PORTS                    NAMES';
  const rows = containers.map((c) => {
    const portStr =
      c.ports.map((p) => `0.0.0.0:${p.hostPort}->${p.containerPort}/${p.protocol}`).join(', ') || '-';
    const statusStr = c.status === 'running' ? 'Up 12 seconds' : `Exited (${c.exitCode ?? 0})`;
    return `${c.id.padEnd(15)}${c.imageRef.padEnd(22)}${c.cmd.join(' ').slice(0, 18).padEnd(20)}${statusStr.padEnd(16)}${portStr.padEnd(25)}${c.name}`;
  });

  return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
}

function dockerStop(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker stop" requires at least 1 argument.', state };
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such container: ${target}`, state };
  }
  return {
    exitCode: 0,
    stdout: target,
    stderr: '',
    state: {
      ...state,
      docker: {
        ...state.docker,
        containers: {
          ...state.docker.containers,
          [container.id]: { ...container, status: 'exited', exitCode: 0 },
        },
      },
    },
  };
}

function dockerStart(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker start" requires at least 1 argument.', state };
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such container: ${target}`, state };
  }
  return {
    exitCode: 0,
    stdout: target,
    stderr: '',
    state: {
      ...state,
      docker: {
        ...state.docker,
        containers: {
          ...state.docker.containers,
          [container.id]: { ...container, status: 'running', exitCode: null, startedAt: state.virtualTime },
        },
      },
    },
  };
}

function dockerRm(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker rm" requires at least 1 argument.', state };
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such container: ${target}`, state };
  }
  if (container.status === 'running' && !cmd.flags['-f']) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error response from daemon: You cannot remove a running container ${container.id}. Stop the container before attempting removal or force remove`,
      state,
    };
  }
  const rest = { ...state.docker.containers };
  delete rest[container.id];
  return {
    exitCode: 0,
    stdout: target,
    stderr: '',
    state: { ...state, docker: { ...state.docker, containers: rest } },
  };
}

function dockerRmi(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker rmi" requires at least 1 argument.', state };
  const { fullRef } = normalizeImageRef(target);
  const image = state.docker.images[fullRef];
  if (!image) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such image: ${target}`, state };
  }
  const inUse = Object.values(state.docker.containers).find((c) => c.imageId === image.id);
  if (inUse && !cmd.flags['-f']) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error response from daemon: conflict: unable to remove repository reference "${target}" - container ${inUse.id} is using its referenced image`,
      state,
    };
  }
  const rest = { ...state.docker.images };
  delete rest[fullRef];
  return {
    exitCode: 0,
    stdout: `Untagged: ${fullRef}\nDeleted: ${image.id}`,
    stderr: '',
    state: { ...state, docker: { ...state.docker, images: rest } },
  };
}

function dockerLogs(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker logs" requires exactly 1 argument.', state };
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such container: ${target}`, state };
  }
  return {
    exitCode: 0,
    stdout: container.logs.map((l) => l.message).join('\n'),
    stderr: '',
    state,
  };
}

function dockerExec(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  const execCmd = cmd.args.slice(2);
  if (!target || execCmd.length === 0) {
    return { exitCode: 1, stdout: '', stderr: '"docker exec" requires at least 2 arguments.', state };
  }
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error response from daemon: No such container: ${target}`, state };
  }
  if (container.status !== 'running') {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error response from daemon: Container ${container.id} is not running`,
      state,
    };
  }

  const entry = execCmd[0];
  if (entry === 'sh' || entry === 'bash' || entry === '/bin/sh' || entry === '/bin/bash') {
    return {
      exitCode: 0,
      stdout: `Connected to container ${container.name} (${container.id}). Type 'exit' to return.`,
      stderr: '',
      state: {
        ...state,
        activeShell: {
          mode: 'container',
          targetId: container.id,
          targetName: container.name,
          cwd: '/',
        },
      },
    };
  }

  if (entry === 'env') {
    const envLines = Object.entries({ PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin', HOSTNAME: container.id, ...container.env })
      .map(([k, v]) => `${k}=${v}`);
    return { exitCode: 0, stdout: envLines.join('\n'), stderr: '', state };
  }

  return {
    exitCode: 0,
    stdout: `[${container.name}] executed: ${execCmd.join(' ')}`,
    stderr: '',
    state,
  };
}

function dockerInspect(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const target = cmd.args[1];
  if (!target) return { exitCode: 1, stdout: '', stderr: '"docker inspect" requires at least 1 argument.', state };
  const container = findContainer(state, target);
  if (!container) {
    return { exitCode: 1, stdout: '', stderr: `Error: No such object: ${target}`, state };
  }
  const payload = [
    {
      Id: container.id,
      Name: `/${container.name}`,
      State: { Status: container.status, Running: container.status === 'running', ExitCode: container.exitCode },
      Config: { Image: container.imageRef, Env: Object.entries(container.env).map(([k, v]) => `${k}=${v}`), Cmd: container.cmd },
      Mounts: container.mounts,
      NetworkSettings: { Networks: container.ipAddresses },
    },
  ];
  return { exitCode: 0, stdout: JSON.stringify(payload, null, 2), stderr: '', state };
}

function dockerBuild(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const tagFlag = typeof cmd.flags['-t'] === 'string' ? cmd.flags['-t'] : 'custom-image:latest';
  const fileFlag = typeof cmd.flags['-f'] === 'string' ? cmd.flags['-f'] : 'Dockerfile';
  const dockerfile = state.files[fileFlag];
  if (!dockerfile) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `ERROR: failed to solve: failed to read dockerfile: open ${fileFlag}: no such file or directory`,
      state,
    };
  }

  const nextCounter = state.idCounter + 1;
  const result = simulateDockerBuild(
    dockerfile,
    tagFlag,
    state.virtualTime,
    nextCounter,
    state.docker.images,
    Boolean(cmd.flags['--no-cache']),
  );

  if (!result.success || !result.image) {
    return { exitCode: 1, stdout: '', stderr: result.output.join('\n'), state };
  }

  const fullRef = `${result.image.repository}:${result.image.tag}`;
  return {
    exitCode: 0,
    stdout: result.output.join('\n'),
    stderr: '',
    state: {
      ...state,
      idCounter: nextCounter,
      docker: {
        ...state.docker,
        images: {
          ...state.docker.images,
          [fullRef]: result.image,
        },
      },
    },
  };
}

function dockerNetwork(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const action = cmd.args[1];
  if (action === 'ls') {
    const header = 'NETWORK ID     NAME                DRIVER    SCOPE';
    const rows = Object.values(state.docker.networks).map(
      (n) => `${n.id.padEnd(15)}${n.name.padEnd(20)}${n.driver.padEnd(10)}local`,
    );
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }
  if (action === 'create') {
    const name = cmd.args[2];
    if (!name) return { exitCode: 1, stdout: '', stderr: '"docker network create" requires exactly 1 argument.', state };
    if (state.docker.networks[name]) {
      return { exitCode: 1, stdout: '', stderr: `Error response from daemon: network with name ${name} already exists`, state };
    }
    const nextCounter = state.idCounter + 1;
    const id = deterministicHex(nextCounter * 71, 12);
    const subnetOctet = (Object.keys(state.docker.networks).length + 18);
    return {
      exitCode: 0,
      stdout: id,
      stderr: '',
      state: {
        ...state,
        idCounter: nextCounter,
        docker: {
          ...state.docker,
          networks: {
            ...state.docker.networks,
            [name]: {
              id,
              name,
              driver: 'bridge',
              subnet: `172.${subnetOctet}.0.0/16`,
              gateway: `172.${subnetOctet}.0.1`,
            },
          },
        },
      },
    };
  }
  return { exitCode: 1, stdout: '', stderr: 'Usage: docker network [create|ls]', state };
}

function dockerVolume(cmd: ParsedCommand, state: SimulationState): CommandResult {
  const action = cmd.args[1];
  if (action === 'ls') {
    const header = 'DRIVER    VOLUME NAME';
    const rows = Object.values(state.docker.volumes).map((v) => `${v.driver.padEnd(10)}${v.name}`);
    return { exitCode: 0, stdout: [header, ...rows].join('\n'), stderr: '', state };
  }
  if (action === 'create') {
    const name = cmd.args[2];
    if (!name) return { exitCode: 1, stdout: '', stderr: '"docker volume create" requires exactly 1 argument.', state };
    return {
      exitCode: 0,
      stdout: name,
      stderr: '',
      state: {
        ...state,
        docker: {
          ...state.docker,
          volumes: {
            ...state.docker.volumes,
            [name]: {
              name,
              driver: 'local',
              mountpoint: `/var/lib/docker/volumes/${name}/_data`,
              createdAt: state.virtualTime,
            },
          },
        },
      },
    };
  }
  return { exitCode: 1, stdout: '', stderr: 'Usage: docker volume [create|ls]', state };
}

export function handleDockerComposeCommand(cmd: ParsedCommand, initialState: SimulationState): CommandResult {
  const sub = cmd.args[0];
  const composeRaw = initialState.files['docker-compose.yml'];
  if (!composeRaw) {
    return { exitCode: 1, stdout: '', stderr: 'no configuration file provided: not found', state: initialState };
  }

  let parsed: { services?: Record<string, { image?: string; ports?: string[]; environment?: Record<string, string> }> };
  try {
    parsed = yaml.load(composeRaw) as typeof parsed;
  } catch (err) {
    return { exitCode: 1, stdout: '', stderr: `yaml: ${(err as Error).message}`, state: initialState };
  }

  const services = parsed?.services ?? {};
  let state = initialState;

  if (sub === 'up') {
    const lines: string[] = [];
    if (!state.docker.networks['app_default']) {
      const netRes = dockerNetwork({ raw: '', executable: 'docker', args: ['network', 'create', 'app_default'], flags: {} }, state);
      state = netRes.state;
      lines.push(' ✔ Network app_default  Created');
    }

    for (const [svcName, cfg] of Object.entries(services)) {
      const containerName = `app-${svcName}-1`;
      if (!Object.values(state.docker.containers).some((c) => c.name === containerName)) {
        const runFlags: Record<string, string | boolean | string[]> = {
          '-d': true,
          '--name': containerName,
          '--network': 'app_default',
        };
        if (cfg.ports) runFlags['-p'] = cfg.ports;
        const runRes = dockerRun(
          { raw: '', executable: 'docker', args: ['run', cfg.image ?? 'alpine:latest'], flags: runFlags },
          state,
        );
        if (runRes.exitCode !== 0) return runRes;
        state = runRes.state;
      }
      lines.push(` ✔ Container ${containerName}  Started`);
    }
    return { exitCode: 0, stdout: lines.join('\n'), stderr: '', state };
  }

  if (sub === 'down') {
    const lines: string[] = [];
    for (const svcName of Object.keys(services)) {
      const containerName = `app-${svcName}-1`;
      const rmRes = dockerRm({ raw: '', executable: 'docker', args: ['rm', containerName], flags: { '-f': true } }, state);
      if (rmRes.exitCode === 0) {
        state = rmRes.state;
        lines.push(` ✔ Container ${containerName}  Removed`);
      }
    }
    return { exitCode: 0, stdout: lines.join('\n'), stderr: '', state };
  }

  return { exitCode: 1, stdout: '', stderr: 'Usage: docker-compose [up|down]', state };
}
