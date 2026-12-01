import React from 'react';
import {
  AlertTriangle,
  Box,
  Cpu,
  FileCode,
  HardDrive,
  Layers,
  Network,
  Play,
  Server,
  Skull,
} from 'lucide-react';
import { useLabStore } from '../store/useLabStore';

export const VisualizationPane: React.FC = () => {
  const {
    simState,
    activeTab,
    setActiveTab,
    activeFile,
    setActiveFile,
    updateFileContent,
    triggerChaos,
    runCommand,
  } = useLabStore();

  const containers = Object.values(simState.docker.containers);
  const images = Object.values(simState.docker.images);
  const networks = Object.values(simState.docker.networks);
  const volumes = Object.values(simState.docker.volumes);

  const nodes = Object.values(simState.kubernetes.nodes);
  const pods = Object.values(simState.kubernetes.pods);
  const deployments = Object.values(simState.kubernetes.deployments);
  const services = Object.values(simState.kubernetes.services).filter((s) => s.name !== 'kubernetes');

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">
      {/* Mode Switcher Tabs */}
      <div className="flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="flex gap-1.5">
          <button
            onClick={() => setActiveTab('docker')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === 'docker'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Docker Engine
          </button>
          <button
            onClick={() => setActiveTab('kubernetes')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === 'kubernetes'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Kubernetes Cluster
          </button>
          <button
            onClick={() => setActiveTab('editor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === 'editor'
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            Dockerfile / YAML Editor
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'docker' && (
          <>
            {/* Running / Stopped Containers */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Box className="w-4 h-4 text-sky-500" />
                Containers ({containers.length})
              </h3>
              {containers.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 text-center">
                  No containers yet. Try running: <code className="text-sky-400">docker run -d -p 8080:80 nginx:alpine</code>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {containers.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-lg border transition-all ${
                        c.status === 'running'
                          ? 'bg-emerald-950/20 border-emerald-500/40'
                          : 'bg-slate-800/40 border-slate-700 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-mono font-bold text-sm">{c.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            c.status === 'running'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-slate-600/30 text-slate-400'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 font-mono space-y-1">
                        <div>Image: {c.imageRef}</div>
                        <div>ID: {c.id} • IP: {Object.values(c.ipAddresses)[0]}</div>
                        {c.ports.length > 0 && (
                          <div className="text-sky-400">
                            Ports: {c.ports.map((p) => `${p.hostPort}→${p.containerPort}/${p.protocol}`).join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Local Images */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-indigo-500" />
                Local Images ({images.length})
              </h3>
              <div className="space-y-2">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-indigo-400">
                        {img.repository}:{img.tag}
                      </span>
                      <span className="ml-2 text-slate-500">({img.layers.length} layers)</span>
                    </div>
                    <span className="font-mono text-slate-400">{img.sizeMB} MB</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Networks & Volumes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <Network className="w-4 h-4 text-amber-500" />
                  Networks ({networks.length})
                </h3>
                <div className="space-y-1.5">
                  {networks.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono flex justify-between"
                    >
                      <span>{n.name}</span>
                      <span className="text-slate-500">{n.subnet}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-purple-500" />
                  Volumes ({volumes.length})
                </h3>
                <div className="space-y-1.5">
                  {volumes.length === 0 ? (
                    <p className="text-xs text-slate-500">No custom volumes created.</p>
                  ) : (
                    volumes.map((v) => (
                      <div
                        key={v.name}
                        className="p-2 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                      >
                        {v.name}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </>
        )}

        {activeTab === 'kubernetes' && (
          <>
            {/* Break It Chaos Toolbar */}
            <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                <Skull className="w-4 h-4 text-rose-400" />
                <span>"Break It" Troubleshooting Lab:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  disabled={pods.length === 0}
                  onClick={() =>
                    pods[0] && triggerChaos({ type: 'CRASH_POD', podKey: `${pods[0].namespace}/${pods[0].name}` })
                  }
                  className="px-2.5 py-1 rounded text-xs bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30 disabled:opacity-40"
                >
                  Crash Pod
                </button>
                <button
                  onClick={() => triggerChaos({ type: 'KILL_NODE', nodeName: 'worker-1' })}
                  className="px-2.5 py-1 rounded text-xs bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30"
                >
                  Kill worker-1
                </button>
                <button
                  disabled={deployments.length === 0}
                  onClick={() =>
                    deployments[0] &&
                    triggerChaos({
                      type: 'INJECT_BAD_IMAGE',
                      deploymentKey: `${deployments[0].namespace}/${deployments[0].name}`,
                    })
                  }
                  className="px-2.5 py-1 rounded text-xs bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30 disabled:opacity-40"
                >
                  Bad Image Tag
                </button>
              </div>
            </div>

            {/* Services & Ingress Layer */}
            {services.length > 0 && (
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Services (Load Balancers)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {services.map((s) => (
                    <div
                      key={s.uid}
                      className="p-3 rounded-lg bg-blue-950/20 border border-blue-500/40 text-xs font-mono"
                    >
                      <div className="font-bold text-blue-300">{s.name} ({s.type})</div>
                      <div className="text-slate-400 mt-1">
                        ClusterIP: {s.clusterIP} • Ports:{' '}
                        {s.ports.map((p) => `${p.port}${p.nodePort ? `:${p.nodePort}` : ''}`).join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Cluster Nodes & Scheduled Pods */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Server className="w-4 h-4 text-blue-500" />
                Cluster Nodes & Pods
              </h3>
              <div className="grid grid-cols-1 gap-3">
                {nodes.map((node) => {
                  const nodePods = pods.filter((p) => p.nodeName === node.name);
                  return (
                    <div
                      key={node.name}
                      className={`p-3.5 rounded-lg border ${
                        node.status === 'Ready'
                          ? 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                          : 'bg-rose-950/20 border-rose-500/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm">{node.name}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                            {node.role}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            node.status === 'Ready' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          ● {node.status} ({node.ip})
                        </span>
                      </div>

                      {nodePods.length === 0 ? (
                        <p className="text-xs text-slate-500 italic">No pods scheduled on this node.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                          {nodePods.map((pod) => {
                            const statusLabel = pod.waitingReason ?? pod.phase;
                            const isHealthy = pod.phase === 'Running';
                            const isWarning = Boolean(pod.waitingReason && pod.waitingReason !== 'ContainerCreating');
                            return (
                              <div
                                key={pod.uid}
                                className={`p-2.5 rounded border text-xs font-mono ${
                                  isHealthy
                                    ? 'bg-emerald-950/30 border-emerald-500/40'
                                    : isWarning
                                      ? 'bg-rose-950/40 border-rose-500/50'
                                      : 'bg-amber-950/30 border-amber-500/40'
                                }`}
                              >
                                <div className="flex items-center justify-between font-bold">
                                  <span className="truncate">{pod.name}</span>
                                  {isWarning && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                                </div>
                                <div className="mt-1 flex items-center justify-between text-[11px]">
                                  <span
                                    className={
                                      isHealthy
                                        ? 'text-emerald-400'
                                        : isWarning
                                          ? 'text-rose-400'
                                          : 'text-amber-300'
                                    }
                                  >
                                    {statusLabel}
                                  </span>
                                  <span className="text-slate-400">{pod.podIP}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'editor' && (
          <div className="flex flex-col h-full space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5">
                {Object.keys(simState.files).map((fname) => (
                  <button
                    key={fname}
                    onClick={() => setActiveFile(fname)}
                    className={`px-2.5 py-1 rounded text-xs font-mono ${
                      activeFile === fname
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {fname}
                  </button>
                ))}
              </div>
              <button
                onClick={() =>
                  runCommand(
                    activeFile === 'Dockerfile'
                      ? 'docker build -t custom-app:latest .'
                      : `kubectl apply -f ${activeFile}`,
                  )
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <Play className="w-3.5 h-3.5" />
                {activeFile === 'Dockerfile' ? 'Build Image' : 'Apply Manifest'}
              </button>
            </div>

            <textarea
              value={simState.files[activeFile] ?? ''}
              onChange={(e) => updateFileContent(activeFile, e.target.value)}
              spellCheck={false}
              className="flex-1 min-h-[340px] w-full p-3 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs border border-slate-800 focus:outline-none focus:border-amber-500 leading-relaxed"
            />
          </div>
        )}
      </div>
    </div>
  );
};
