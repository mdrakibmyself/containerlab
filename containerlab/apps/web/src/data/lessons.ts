import { ValidationRule } from '@containerlab/sim-engine';

export interface LessonDefinition {
  slug: string;
  track: 'docker' | 'kubernetes' | 'challenges';
  title: string;
  xp: number;
  goal: { en: string; bn: string };
  theory: { en: string; bn: string };
  task: { en: string; bn: string };
  hints: { en: string; bn: string }[];
  rules: ValidationRule[];
}

export const LESSONS: LessonDefinition[] = [
  {
    slug: 'docker-01-first-container',
    track: 'docker',
    title: '1. Running Your First Web Container',
    xp: 100,
    goal: {
      en: 'Pull and run an Nginx web server container in detached mode mapped to host port 8080.',
      bn: 'হোস্ট পোর্ট ৮০৮০-এ ম্যাপ করে ডিটাচড মোডে একটি Nginx ওয়েব সার্ভার কন্টেইনার রান করুন।',
    },
    theory: {
      en: 'Think of a Docker Image like a VM template or ISO, and a Container like a lightweight running process isolated with its own network namespace. Unlike VMs, containers share the host kernel and boot in milliseconds. Port mapping (-p host:container) acts like NAT port forwarding on a router.',
      bn: 'ডকার ইমেজকে একটি VM টেমপ্লেটের মতো ভাবুন, আর কন্টেইনার হলো নিজস্ব নেটওয়ার্ক নেমস্পেসসহ একটি হালকা চলমান প্রসেস। পোর্ট ম্যাপিং (-p host:container) রাউটারের NAT পোর্ট ফরওয়ার্ডিংয়ের মতো কাজ করে।',
    },
    task: {
      en: 'Run nginx:alpine in the background (-d), named "web-proxy", mapping host port 8080 to container port 80.',
      bn: '"web-proxy" নামে ব্যাকগ্রাউন্ডে (-d) nginx:alpine চালান এবং হোস্ট পোর্ট 8080-কে কন্টেইনার পোর্ট 80-এর সাথে ম্যাপ করুন।',
    },
    hints: [
      {
        en: 'Use the `docker run` command with `-d` for detached mode.',
        bn: 'ডিটাচড মোডের জন্য `-d` ফ্ল্যাগসহ `docker run` কমান্ড ব্যবহার করুন।',
      },
      {
        en: 'Map ports with `-p 8080:80` and name the container with `--name web-proxy`.',
        bn: '`-p 8080:80` দিয়ে পোর্ট ম্যাপ করুন এবং `--name web-proxy` দিয়ে নাম দিন।',
      },
      {
        en: 'Exact command: docker run -d -p 8080:80 --name web-proxy nginx:alpine',
        bn: 'সঠিক কমান্ড: docker run -d -p 8080:80 --name web-proxy nginx:alpine',
      },
    ],
    rules: [
      { type: 'DOCKER_CONTAINER_RUNNING', name: 'web-proxy', imageContains: 'nginx', hostPort: 8080 },
    ],
  },
  {
    slug: 'docker-02-custom-network-volume',
    track: 'docker',
    title: '2. Bridge Networks & Persistent Volumes',
    xp: 120,
    goal: {
      en: 'Create an isolated bridge network and a named volume for persistent storage.',
      bn: 'স্থায়ী স্টোরেজের জন্য একটি আইসোলেটেড ব্রিজ নেটওয়ার্ক এবং একটি নেমড ভলিউম তৈরি করুন।',
    },
    theory: {
      en: 'Containers are ephemeral—when deleted, their filesystem vanishes. Named volumes persist data outside the container lifecycle. Custom bridge networks provide built-in DNS resolution so containers can ping each other by container name instead of fragile IP addresses.',
      bn: 'কন্টেইনার অস্থায়ী—মুছে ফেললে এর ডেটা হারিয়ে যায়। নেমড ভলিউম ডেটা স্থায়ীভাবে সংরক্ষণ করে। কাস্টম ব্রিজ নেটওয়ার্কে বিল্ট-ইন DNS থাকে, ফলে কন্টেইনারগুলো নাম দিয়েই একে অপরকে খুঁজে পায়।',
    },
    task: {
      en: 'Create a bridge network named "backend-net" and a volume named "db-storage".',
      bn: '"backend-net" নামে একটি ব্রিজ নেটওয়ার্ক এবং "db-storage" নামে একটি ভলিউম তৈরি করুন।',
    },
    hints: [
      {
        en: 'Use `docker network create <name>` to create a user-defined bridge network.',
        bn: 'ব্রিজ নেটওয়ার্ক তৈরি করতে `docker network create <name>` ব্যবহার করুন।',
      },
      {
        en: 'Use `docker volume create <name>` to provision persistent storage.',
        bn: 'ভলিউম তৈরি করতে `docker volume create <name>` ব্যবহার করুন।',
      },
      {
        en: 'Run: docker network create backend-net && docker volume create db-storage',
        bn: 'রান করুন: docker network create backend-net && docker volume create db-storage',
      },
    ],
    rules: [
      { type: 'DOCKER_NETWORK_EXISTS', name: 'backend-net' },
      { type: 'DOCKER_VOLUME_EXISTS', name: 'db-storage' },
    ],
  },
  {
    slug: 'k8s-01-deploy-and-expose',
    track: 'kubernetes',
    title: '3. Deploying & Exposing on Kubernetes',
    xp: 150,
    goal: {
      en: 'Apply a Deployment and NodePort Service manifest and scale the workload to 3 replicas.',
      bn: 'একটি Deployment এবং NodePort Service ম্যানিফেস্ট অ্যাপ্লাই করুন এবং ৩টি রেপ্লিকায় স্কেল করুন।',
    },
    theory: {
      en: 'In Kubernetes, you declare desired state in YAML. A Deployment manages a ReplicaSet that continuously reconciles actual Pods against your desired count—if a Pod dies, Kubernetes self-heals by scheduling a replacement. A NodePort Service exposes those Pods externally across cluster nodes.',
      bn: 'কুবারনেটিসে আপনি YAML-এ কাঙ্ক্ষিত অবস্থা ঘোষণা করেন। কোনো পড ক্র্যাশ করলে Deployment স্বয়ংক্রিয়ভাবে নতুন পড তৈরি করে (Self-healing)। NodePort সার্ভিস ক্লাস্টারের বাইরে থেকে পডগুলোতে ট্রাফিক পাঠায়।',
    },
    task: {
      en: 'Run `kubectl apply -f deployment.yaml`, then scale `nginx-deployment` to 3 replicas.',
      bn: '`kubectl apply -f deployment.yaml` চালান, এবং তারপর `nginx-deployment`-কে ৩টি রেপ্লিকায় স্কেল করুন।',
    },
    hints: [
      {
        en: 'Inspect deployment.yaml in the Editor tab, then apply it using `kubectl apply -f deployment.yaml`.',
        bn: 'Editor ট্যাবে deployment.yaml দেখুন এবং `kubectl apply -f deployment.yaml` দিয়ে অ্যাপ্লাই করুন।',
      },
      {
        en: 'Use `kubectl scale deployment nginx-deployment --replicas=3` to add a third replica.',
        bn: 'তৃতীয় রেপ্লিকা যোগ করতে `kubectl scale deployment nginx-deployment --replicas=3` ব্যবহার করুন।',
      },
      {
        en: 'Wait 1-2 seconds for pods to transition from ContainerCreating to Running, then click Check Solution.',
        bn: 'পডগুলো ContainerCreating থেকে Running অবস্থায় আসা পর্যন্ত ১-২ সেকেন্ড অপেক্ষা করে Check Solution চাপুন।',
      },
    ],
    rules: [
      { type: 'K8S_DEPLOYMENT_READY', name: 'nginx-deployment', minReplicas: 3 },
      { type: 'K8S_SERVICE_EXISTS', name: 'nginx-service', serviceType: 'NodePort', nodePort: 30080 },
    ],
  },
];
