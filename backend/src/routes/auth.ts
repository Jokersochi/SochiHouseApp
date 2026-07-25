import { Router, Request, Response } from 'express'
import bcrypt from 'bcrypt'
import { prisma } from '../lib/prisma'
import { signToken } from '../lib/jwt'
import { authMiddleware } from '../middleware/auth'
import { registerSchema, loginSchema } from '../lib/validation'

const router = Router()

/** POST /api/auth/register */
router.post('/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || 'Validation failed'
    return res.status(400).json({ error: msg, code: 'VALIDATION_ERROR' })
  }
  const { email: emailStr, password: passwordStr, name } = parsed.data
  const nameStr = name?.trim() || null

  try {
    const existing = await prisma.user.findUnique({ where: { email: emailStr } })
    if (existing) {
      return res.status(409).json({ error: 'Email already registered', code: 'EMAIL_EXISTS' })
    }

    const passwordHash = await bcrypt.hash(passwordStr, 10)
    const user = await prisma.user.create({
      data: {
        email: emailStr,
        passwordHash,
        name: nameStr,
      },
    })

    const token = signToken(user.id)
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    })
  } catch (err) {
    console.error('auth/register', err)
    res.status(500).json({ error: 'Registration failed', code: 'SERVER_ERROR' })
  }
})

/** POST /api/auth/login */
router.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || 'Validation failed'
    return res.status(400).json({ error: msg, code: 'VALIDATION_ERROR' })
  }
  const { email: emailStr, password: passwordStr } = parsed.data

  try {
    const user = await prisma.user.findUnique({ where: { email: emailStr } })
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password', code: 'AUTH_FAILED' })
    }

    // Users created before password authentication must be migrated or reset;
    // accepting an arbitrary password here would allow account takeover.
    if (!user.passwordHash) {
      return res.status(401).json({ error: 'Password reset required for this account', code: 'PASSWORD_RESET_REQUIRED' })
    }

    const valid = await bcrypt.compare(passwordStr, user.passwordHash)
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password', code: 'AUTH_FAILED' })
    }

    const token = signToken(user.id)
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    })
  } catch (err) {
    console.error('auth/login', err)
    res.status(500).json({ error: 'Login failed', code: 'SERVER_ERROR' })
  }
})

/** GET /api/auth/me (requires auth) */
router.get('/me', authMiddleware, async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'AUTH_REQUIRED' })
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    })
    if (!user) {
      return res.status(401).json({ error: 'User not found', code: 'AUTH_REQUIRED' })
    }
    res.json(user)
  } catch (err) {
    console.error('auth/me', err)
    res.status(500).json({ error: 'Internal error', code: 'SERVER_ERROR' })
  }
})

export default router
