import 'dotenv/config';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AuthRequest, requireAuth, signToken } from './middleware/auth.js';

const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT ?? 4000);

app.use(cors({ origin: process.env.FRONTEND_URL ?? '*' }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'containerlab-api' });
});

// Auth: Register
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  displayName: z.string().min(2).max(50),
});

app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { email, password, displayName } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, displayName },
  });

  res.status(201).json({
    token: signToken(user.id),
    user: { id: user.id, email: user.email, displayName: user.displayName, xp: user.xp, currentStreak: user.currentStreak },
  });
});

// Auth: Login
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials' });
    return;
  }
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !user.passwordHash || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  res.json({
    token: signToken(user.id),
    user: { id: user.id, email: user.email, displayName: user.displayName, xp: user.xp, currentStreak: user.currentStreak },
  });
});

// Progress & XP Sync
const completeLessonSchema = z.object({
  lessonSlug: z.string(),
  track: z.enum(['docker', 'kubernetes', 'challenges']),
  hintsUsed: z.number().int().min(0).default(0),
  baseXp: z.number().int().min(10).default(100),
});

app.post('/api/progress/complete', requireAuth, async (req: AuthRequest, res) => {
  const parsed = completeLessonSchema.safeParse(req.body);
  if (!parsed.success || !req.userId) {
    res.status(400).json({ error: 'Invalid payload' });
    return;
  }

  const { lessonSlug, track, hintsUsed, baseXp } = parsed.data;
  const xpEarned = Math.max(25, baseXp - hintsUsed * 15);

  const existing = await prisma.lessonProgress.findUnique({
    where: { userId_lessonSlug: { userId: req.userId, lessonSlug } },
  });

  await prisma.lessonProgress.upsert({
    where: { userId_lessonSlug: { userId: req.userId, lessonSlug } },
    create: {
      userId: req.userId,
      lessonSlug,
      track,
      completed: true,
      hintsUsed,
      xpEarned,
      completedAt: new Date(),
    },
    update: {
      completed: true,
      hintsUsed: Math.min(existing?.hintsUsed ?? hintsUsed, hintsUsed),
      xpEarned: Math.max(existing?.xpEarned ?? 0, xpEarned),
    },
  });

  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (user && !existing?.completed) {
    const now = new Date();
    const last = user.lastActiveAt;
    const isConsecutiveDay =
      last && now.getTime() - last.getTime() < 48 * 3600 * 1000 && now.getDate() !== last.getDate();
    const nextStreak = isConsecutiveDay ? user.currentStreak + 1 : Math.max(1, user.currentStreak);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        xp: { increment: xpEarned },
        currentStreak: nextStreak,
        longestStreak: Math.max(user.longestStreak, nextStreak),
        lastActiveAt: now,
      },
    });
  }

  const updatedUser = await prisma.user.findUnique({
    where: { id: req.userId },
    include: { progress: true },
  });
  res.json({ user: updatedUser });
});

// Shareable Scenarios
app.post('/api/scenarios', async (req, res) => {
  const { title, description, snapshot } = req.body;
  if (!title || !snapshot) {
    res.status(400).json({ error: 'title and snapshot are required' });
    return;
  }
  const slug = `lab-${Math.random().toString(36).slice(2, 8)}`;
  const saved = await prisma.savedScenario.create({
    data: { slug, title, description, snapshot },
  });
  res.status(201).json({ slug: saved.slug });
});

app.get('/api/scenarios/:slug', async (req, res) => {
  const scenario = await prisma.savedScenario.findUnique({ where: { slug: req.params.slug } });
  if (!scenario) {
    res.status(404).json({ error: 'Scenario not found' });
    return;
  }
  res.json(scenario);
});

app.listen(PORT, () => {
  console.log(`ContainerLab API running on http://localhost:${PORT}`);
});
