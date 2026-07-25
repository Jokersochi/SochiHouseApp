import { Router, Request, Response } from 'express'
import { prisma } from '../lib/prisma'

const router = Router()

/** GET /api/templates — публичные + свои шаблоны */
router.get('/', async (req: Request, res: Response) => {
  const userId = req.userId

  try {
    const templates = await prisma.projectTemplate.findMany({
      where: userId
        ? { OR: [{ isPublic: true }, { userId }] }
        : { isPublic: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, payload: true, isPublic: true },
    })
    res.json(templates.map((t) => ({ ...t, payload: JSON.parse(t.payload) })))
  } catch (err) {
    console.error('GET /api/templates', err)
    res.status(500).json({ error: 'Failed to list templates', code: 'LIST_ERROR' })
  }
})

/** POST /api/templates — создать шаблон (auth optional) */
router.post('/', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  const { name, payload, isPublic } = req.body || {}
  const nameStr = typeof name === 'string' ? (name.trim() || 'Шаблон').slice(0, 120) : 'Шаблон'
  const payloadObj = payload ?? {}
  const isPublicBool = Boolean(isPublic)

  try {
    const t = await prisma.projectTemplate.create({
      data: {
        userId,
        name: nameStr,
        payload: JSON.stringify(payloadObj),
        isPublic: isPublicBool,
      },
    })
    res.status(201).json({
      id: t.id,
      name: t.name,
      payload: JSON.parse(t.payload),
      isPublic: t.isPublic,
    })
  } catch (err) {
    console.error('POST /api/templates', err)
    res.status(500).json({ error: 'Failed to create template', code: 'CREATE_ERROR' })
  }
})

export default router
