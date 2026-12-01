import { deterministicHex, DockerImage, ImageLayer } from '../core/state.js';

export interface BuildResult {
  success: boolean;
  output: string[];
  image?: DockerImage;
}

export function simulateDockerBuild(
  dockerfileContent: string,
  tagArg: string,
  virtualTime: number,
  seed: number,
  existingImages: Record<string, DockerImage>,
  noCache = false,
): BuildResult {
  const lines = dockerfileContent
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    return {
      success: false,
      output: ['ERROR: failed to solve: Dockerfile cannot be empty'],
    };
  }

  const firstParts = lines[0].split(/\s+/);
  if (firstParts[0].toUpperCase() !== 'FROM' || !firstParts[1]) {
    return {
      success: false,
      output: ['ERROR: failed to solve: dockerfile parse error: first instruction must be FROM'],
    };
  }

  const [repo, tag = 'latest'] = tagArg.split(':');
  const fullRef = `${repo}:${tag}`;
  const prevImage = existingImages[fullRef];

  const layers: ImageLayer[] = [];
  const output: string[] = [];
  let exposedPorts: number[] = [];
  let defaultCmd: string[] = ['/bin/sh'];
  let totalSize = 15;

  lines.forEach((line, idx) => {
    const stepNum = `[${idx + 1}/${lines.length}]`;
    const [instrRaw, ...restParts] = line.split(/\s+/);
    const instr = instrRaw.toUpperCase();
    const arg = restParts.join(' ');

    const validInstr = ['FROM', 'WORKDIR', 'COPY', 'ADD', 'RUN', 'ENV', 'EXPOSE', 'CMD', 'ENTRYPOINT'];
    if (!validInstr.includes(instr)) {
      return;
    }

    const prevLayer = prevImage?.layers[idx];
    const isCached = !noCache && prevLayer !== undefined && prevLayer.instruction === line;
    const layerSize = instr === 'FROM' ? 28 : instr === 'RUN' ? 42 : instr === 'COPY' ? 4 : 0;
    totalSize += layerSize;

    const layerId = isCached
      ? prevLayer.id
      : `sha256:${deterministicHex(seed + idx * 17, 12)}`;

    layers.push({
      id: layerId,
      instruction: line,
      sizeMB: layerSize,
      cached: isCached,
    });

    output.push(`${stepNum} ${line}`);
    if (isCached) {
      output.push(` ---> Using cache (${layerId.slice(7, 19)})`);
    } else {
      output.push(` ---> ${layerId.slice(7, 19)}`);
    }

    if (instr === 'EXPOSE') {
      const port = parseInt(arg, 10);
      if (!isNaN(port)) exposedPorts.push(port);
    } else if (instr === 'CMD') {
      try {
        const parsed = JSON.parse(arg);
        if (Array.isArray(parsed)) defaultCmd = parsed;
      } catch {
        defaultCmd = ['/bin/sh', '-c', arg];
      }
    }
  });

  const imageId = `sha256:${deterministicHex(seed + 999, 64)}`;
  output.push(`Successfully built ${imageId.slice(7, 19)}`);
  output.push(`Successfully tagged ${fullRef}`);

  return {
    success: true,
    output,
    image: {
      id: imageId,
      repository: repo,
      tag,
      sizeMB: totalSize,
      createdAt: virtualTime,
      layers,
      defaultCmd,
      exposedPorts,
    },
  };
}
