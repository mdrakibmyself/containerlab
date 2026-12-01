export interface CommandExplanation {
  title: string;
  en: string;
  bn: string;
  flags: { flag: string; en: string; bn: string }[];
}

const EXPLANATIONS: Record<string, CommandExplanation> = {
  'docker run': {
    title: 'docker run',
    en: 'Creates and starts a new isolated container from an image. Pulls the image automatically if missing locally.',
    bn: 'একটি ইমেজ থেকে নতুন আইসোলেটেড কন্টেইনার তৈরি করে এবং চালু করে। লোকালি না থাকলে স্বয়ংক্রিয়ভাবে ইমেজ ডাউনলোড করে।',
    flags: [
      { flag: '-d', en: 'Detached mode: runs container in the background', bn: 'ডিটাচড মোড: ব্যাকগ্রাউন্ডে কন্টেইনার চালায়' },
      { flag: '-p 8080:80', en: 'Publishes host port 8080 to container port 80', bn: 'হোস্ট পোর্ট 8080-কে কন্টেইনার পোর্ট 80-এর সাথে যুক্ত করে' },
      { flag: '--name', en: 'Assigns a human-readable DNS name to the container', bn: 'কন্টেইনারের জন্য একটি সহজ নাম নির্ধারণ করে' },
    ],
  },
  'docker build': {
    title: 'docker build',
    en: 'Reads a Dockerfile instruction by instruction, creating immutable filesystem layers and caching unchanged steps.',
    bn: 'Dockerfile-এর প্রতিটি নির্দেশ পড়ে অপরিবর্তনীয় লেয়ার তৈরি করে এবং অপরিবর্তিত ধাপগুলো ক্যাশ করে রাখে।',
    flags: [
      { flag: '-t name:tag', en: 'Tags the resulting image with a repository name and version', bn: 'তৈরি হওয়া ইমেজটির নাম ও ট্যাগ নির্ধারণ করে' },
    ],
  },
  'kubectl apply': {
    title: 'kubectl apply',
    en: 'Declaratively creates or updates Kubernetes resources defined in a YAML manifest.',
    bn: 'YAML ফাইলে সংজ্ঞায়িত কুবারনেটিস রিসোর্সগুলো তৈরি বা আপডেট করে।',
    flags: [
      { flag: '-f file.yaml', en: 'Specifies the manifest file path to apply', bn: 'অ্যাপ্লাই করার জন্য YAML ফাইলের নাম নির্দেশ করে' },
    ],
  },
  'kubectl scale': {
    title: 'kubectl scale',
    en: 'Updates the desired replica count on a Deployment, triggering the controller to schedule or terminate Pods.',
    bn: 'Deployment-এর কাঙ্ক্ষিত পড সংখ্যা পরিবর্তন করে, ফলে কন্ট্রোলার নতুন পড তৈরি বা অপসারণ করে।',
    flags: [
      { flag: '--replicas=N', en: 'Target number of identical Pod instances', bn: 'কাঙ্ক্ষিত পডের সংখ্যা' },
    ],
  },
};

export function explainCommand(rawCmd: string): CommandExplanation {
  const parts = rawCmd.trim().split(/\s+/);
  const key = `${parts[0] ?? ''} ${parts[1] ?? ''}`.trim();
  return (
    EXPLANATIONS[key] ?? {
      title: rawCmd || 'CLI Command',
      en: 'Executes a container or cluster control operation against the simulated daemon/API server.',
      bn: 'সিমুলেটেড ডকার ডেমন বা কুবারনেটিস API সার্ভারের সাথে কমান্ডটি পরিচালনা করে।',
      flags: [],
    }
  );
}
