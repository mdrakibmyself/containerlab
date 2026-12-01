# ContainerLab

Interactive, browser-based Docker & Kubernetes visual simulator built for beginners transitioning from networking and system administration into DevOps.

## Features
- **Deterministic Simulation Engine (`@containerlab/sim-engine`)**: Pure TypeScript command parser, state machine, and virtual clock. Zero real containers required.
- **Docker Simulator**: Interactive xterm.js terminal (`pull`, `run`, `ps`, `stop`, `start`, `rm`, `rmi`, `logs`, `exec`, `inspect`, `build`, `network`, `volume`, `docker-compose`), live visual resource board, and Dockerfile layer builder.
- **Kubernetes Simulator**: `kubectl` CLI (`get`, `describe`, `apply`, `delete`, `scale`, `logs`, `exec`, `rollout`), YAML manifest editor with validation hints, React Flow cluster graph, self-healing ReplicaSets, rolling updates, and **Break It** chaos injection (`ImagePullBackOff`, `CrashLoopBackOff`, node failure).
- **Bilingual Learning Mode**: Step-by-step lessons with English UI and optional **Bangla (বাংলা)** explanations, 3-level hints, auto-check validation, XP, and streaks.

## Quick Start (Local Development)

```bash
# 1. Install dependencies
pnpm install

# 2. Build simulation engine
pnpm --filter @containerlab/sim-engine build

# 3. Run unit tests
pnpm test

# 4. Start frontend & backend in dev mode
pnpm dev
```

## Docker Compose Deployment

```bash
docker-compose up --build -d
# Apply Prisma schema
docker-compose exec api npx prisma db push
```
- Frontend: http://localhost:5173
- Backend API: http://localhost:4000
