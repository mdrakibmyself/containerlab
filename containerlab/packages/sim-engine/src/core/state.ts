export type ContainerStatus = 'created' | 'running' | 'paused' | 'exited' | 'dead';

export interface ImageLayer {
  id: string;
  instruction: string;
  sizeMB: number;
  cached: boolean;
}

export interface DockerImage {
  id: string;
  repository: string;
  tag: string;
  sizeMB: number;
  createdAt: number;
  layers: ImageLayer[];
  defaultCmd: string[];
  exposedPorts: number[];
}

export interface PortMapping {
  hostPort: number;
  containerPort: number;
  protocol: 'tcp' | 'udp';
}

export interface VolumeMount {
  source: string;
  target: string;
  mode: 'rw' | 'ro';
}

export interface ContainerLogEntry {
  timestamp: number;
  stream: 'stdout' | 'stderr';
  message: string;
}

export interface DockerContainer {
  id: string;
  name: string;
  imageRef: string;
  imageId: string;
  status: ContainerStatus;
  exitCode: number | null;
  createdAt: number;
  startedAt: number | null;
  ports: PortMapping[];
  env: Record<string, string>;
  mounts: VolumeMount[];
  networks: string[];
  ipAddresses: Record<string, string>;
  cmd: string[];
  logs: ContainerLogEntry[];
}

export interface DockerNetwork {
  id: string;
  name: string;
  driver: 'bridge' | 'host' | 'null';
  subnet: string;
  gateway: string;
}

export interface DockerVolume {
  name: string;
  driver: 'local';
  mountpoint: string;
  createdAt: number;
}

export type PodPhase = 'Pending' | 'Running' | 'Succeeded' | 'Failed' | 'Terminating';
export type WaitingReason = 'ContainerCreating' | 'ImagePullBackOff' | 'ErrImagePull' | 'CrashLoopBackOff';

export interface K8sNode {
  name: string;
  role: 'control-plane' | 'worker';
  status: 'Ready' | 'NotReady';
  ip: string;
  cpuCapacity: number;
  memoryCapacityMB: number;
  taints: string[];
}

export interface K8sEvent {
  time: number;
  type: 'Normal' | 'Warning';
  reason: string;
  message: string;
}

export interface K8sPod {
  uid: string;
  name: string;
  namespace: string;
  labels: Record<string, string>;
  ownerRef?: { kind: 'ReplicaSet'; name: string };
  nodeName: string | null;
  podIP: string | null;
  phase: PodPhase;
  waitingReason?: WaitingReason;
  restarts: number;
  image: string;
  ports: number[];
  env: Record<string, string>;
  createdAt: number;
  readyAt?: number;
  terminatingAt?: number;
  events: K8sEvent[];
  logs: string[];
}

export interface K8sDeployment {
  uid: string;
  name: string;
  namespace: string;
  replicas: number;
  readyReplicas: number;
  updatedReplicas: number;
  selector: Record<string, string>;
  template: {
    labels: Record<string, string>;
    image: string;
    ports: number[];
    env: Record<string, string>;
  };
  strategy: 'RollingUpdate' | 'Recreate';
  revision: number;
}

export interface K8sServicePort {
  port: number;
  targetPort: number;
  nodePort?: number;
  protocol: 'TCP' | 'UDP';
}

export interface K8sService {
  uid: string;
  name: string;
  namespace: string;
  type: 'ClusterIP' | 'NodePort' | 'LoadBalancer';
  clusterIP: string;
  selector: Record<string, string>;
  ports: K8sServicePort[];
}

export interface K8sConfigMap {
  name: string;
  namespace: string;
  data: Record<string, string>;
}

export interface K8sSecret {
  name: string;
  namespace: string;
  type: 'Opaque' | 'kubernetes.io/tls';
  data: Record<string, string>;
}

export interface ScheduledTask {
  id: string;
  executeAt: number;
  type: string;
  payload: Record<string, unknown>;
}

export interface SimulationState {
  virtualTime: number;
  idCounter: number;
  activeShell: {
    mode: 'host' | 'container' | 'pod';
    targetId?: string;
    targetName?: string;
    cwd: string;
  };
  files: Record<string, string>;
  scheduledTasks: ScheduledTask[];
  docker: {
    images: Record<string, DockerImage>;
    containers: Record<string, DockerContainer>;
    networks: Record<string, DockerNetwork>;
    volumes: Record<string, DockerVolume>;
  };
  kubernetes: {
    currentNamespace: string;
    namespaces: string[];
    nodes: Record<string, K8sNode>;
    pods: Record<string, K8sPod>;
    deployments: Record<string, K8sDeployment>;
    services: Record<string, K8sService>;
    configMaps: Record<string, K8sConfigMap>;
    secrets: Record<string, K8sSecret>;
  };
}

export function deterministicHex(seed: number, length = 12): string {
  let h = (seed * 2654435761) >>> 0;
  let out = '';
  for (let i = 0; i < length; i++) {
    h = ((h ^ (h >>> 13)) * 1597334677) >>> 0;
    out += (h & 0xf).toString(16);
  }
  return out;
}

export function createInitialState(): SimulationState {
  return {
    virtualTime: 1000,
    idCounter: 1,
    activeShell: {
      mode: 'host',
      cwd: '/workspace',
    },
    files: {
      'Dockerfile': `FROM node:20-alpine
WORKDIR /app
COPY package.json .
RUN npm install
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
`,
      'docker-compose.yml': `version: '3.8'
services:
  web:
    image: nginx:alpine
    ports:
      - "8080:80"
  redis:
    image: redis:7-alpine
`,
      'deployment.yaml': `apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx-deployment
  labels:
    app: nginx
spec:
  replicas: 2
  selector:
    matchLabels:
      app: nginx
  template:
    metadata:
      labels:
        app: nginx
    spec:
      containers:
      - name: nginx
        image: nginx:1.25-alpine
        ports:
        - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: nginx-service
spec:
  type: NodePort
  selector:
    app: nginx
  ports:
  - port: 80
    targetPort: 80
    nodePort: 30080
`,
    },
    scheduledTasks: [],
    docker: {
      images: {},
      containers: {},
      networks: {
        bridge: {
          id: '7a1b2c3d4e5f',
          name: 'bridge',
          driver: 'bridge',
          subnet: '172.17.0.0/16',
          gateway: '172.17.0.1',
        },
        host: {
          id: '8b2c3d4e5f6a',
          name: 'host',
          driver: 'host',
          subnet: '0.0.0.0/0',
          gateway: '0.0.0.0',
        },
        none: {
          id: '9c3d4e5f6a7b',
          name: 'none',
          driver: 'null',
          subnet: '0.0.0.0/0',
          gateway: '0.0.0.0',
        },
      },
      volumes: {},
    },
    kubernetes: {
      currentNamespace: 'default',
      namespaces: ['default', 'kube-system'],
      nodes: {
        'control-plane': {
          name: 'control-plane',
          role: 'control-plane',
          status: 'Ready',
          ip: '10.0.0.10',
          cpuCapacity: 4000,
          memoryCapacityMB: 8192,
          taints: ['node-role.kubernetes.io/control-plane:NoSchedule'],
        },
        'worker-1': {
          name: 'worker-1',
          role: 'worker',
          status: 'Ready',
          ip: '10.0.0.11',
          cpuCapacity: 4000,
          memoryCapacityMB: 8192,
          taints: [],
        },
        'worker-2': {
          name: 'worker-2',
          role: 'worker',
          status: 'Ready',
          ip: '10.0.0.12',
          cpuCapacity: 4000,
          memoryCapacityMB: 8192,
          taints: [],
        },
      },
      pods: {},
      deployments: {},
      services: {
        'default/kubernetes': {
          uid: 'k8s-default-svc',
          name: 'kubernetes',
          namespace: 'default',
          type: 'ClusterIP',
          clusterIP: '10.96.0.1',
          selector: {},
          ports: [{ port: 443, targetPort: 6443, protocol: 'TCP' }],
        },
      },
      configMaps: {},
      secrets: {},
    },
  };
}
