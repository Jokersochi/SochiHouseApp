import express, { Request, Response } from 'express'
import cors from 'cors'
import path from 'path'
import fs from 'fs'
import { prisma } from './lib/prisma'

import { generateSamplePDF } from './pdfGenerator'
import { authMiddleware } from './middleware/auth'
import projectsRouter from './routes/projects'
import authRouter from './routes/auth'
import templatesRouter from './routes/templates'
import { optionalAuthMiddleware } from './middleware/auth'
import { imageGenerationSchema, shareCommentSchema, shareDecisionSchema } from './lib/validation'
import { createFixedWindowRateLimiter } from './lib/rateLimit'

const app = express()
const imageRateLimit = createFixedWindowRateLimiter(8, 10 * 60 * 1000)
const commentRateLimit = createFixedWindowRateLimiter(5, 10 * 60 * 1000)
const decisionRateLimit = createFixedWindowRateLimiter(3, 10 * 60 * 1000)
const publicShareViewRateLimit = createFixedWindowRateLimiter(1, 60 * 60 * 1000)
const isProduction = process.env.NODE_ENV === 'production'
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim()).filter(Boolean)

// The app sits behind one trusted reverse proxy in the supplied deployment.
// This makes req.ip useful for rate limits without trusting an arbitrary chain.
app.set('trust proxy', 1)
if (isProduction) {
  // Same-origin web/API traffic needs no CORS header. Cross-origin access is opt-in.
  app.use(cors({ origin: corsOrigins.length > 0 ? corsOrigins : false }))
} else {
  app.use(cors())
}
app.use(express.json({ limit: '1mb' }))

/** Liveness plus database readiness for container orchestration. */
app.get('/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ok: true })
  } catch (error) {
    console.error('Healthcheck database query failed', error)
    res.status(503).json({ ok: false })
  }
})

const sharedPayloadKeys = [
  'plotW',
  'plotH',
  'houseW',
  'houseH',
  'floors',
  'floorH',
  'offs',
  'style',
  'location',
  'siteProfile',
  'facadeOrientation',
  'poolEnabled',
  'parkingEnabled',
] as const

function publicSiteReadiness(value: unknown): Record<string, 'unknown' | 'requested' | 'available'> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const publicStatuses: Record<string, 'unknown' | 'requested' | 'available'> = {}
  for (const key of ['boundaries', 'gpzu', 'topoSurvey', 'geology', 'utilities']) {
    if (raw[key] === 'unknown' || raw[key] === 'requested' || raw[key] === 'available') {
      publicStatuses[key] = raw[key]
    }
  }
  return Object.keys(publicStatuses).length > 0 ? publicStatuses : undefined
}

/** A public link is a presentation, not a dump of the owner's project payload. */
function publicProjectPayload(serializedPayload: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(serializedPayload)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

  const payload = parsed as Record<string, unknown>
  const shared: Record<string, unknown> = {}
  for (const key of sharedPayloadKeys) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) shared[key] = payload[key]
  }
  const siteReadiness = publicSiteReadiness(payload.siteReadiness)
  if (siteReadiness) shared.siteReadiness = siteReadiness
  return shared
}

function parseSharedRevisionIds(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0))].slice(0, 2)
  } catch {
    return []
  }
}

async function resolveSharedRevision(
  projectId: string,
  serializedRevisionIds: string,
  requestedRevisionId: string | undefined,
): Promise<{ revisionId: string | null; revisionLabel: string } | null> {
  if (!requestedRevisionId) {
    return { revisionId: null, revisionLabel: 'Текущий вариант' }
  }
  if (!parseSharedRevisionIds(serializedRevisionIds).includes(requestedRevisionId)) return null
  const revision = await prisma.projectRevision.findFirst({
    where: { id: requestedRevisionId, projectId },
    select: { id: true, revisionNumber: true, label: true },
  })
  if (!revision) return null
  return {
    revisionId: revision.id,
    revisionLabel: `Версия ${revision.revisionNumber}${revision.label ? ` · ${revision.label}` : ''}`,
  }
}

// Auth API (register/login public, /me requires auth)
app.use('/api/auth', authRouter)

// Projects shared (public, no auth)
app.get('/api/projects/shared/:token', async (req: Request, res: Response) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token
  if (!token) return res.status(400).json({ error: 'Share token is required', code: 'VALIDATION_ERROR' })
  try {
    const project = await prisma.project.findFirst({
      where: { shareToken: token },
    })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    const sharedRevisionIds = parseSharedRevisionIds(project.sharedRevisionIds)
    const revisionRows = sharedRevisionIds.length > 0
      ? await prisma.projectRevision.findMany({
        where: { projectId: project.id, id: { in: sharedRevisionIds } },
        select: { id: true, revisionNumber: true, label: true, payload: true, createdAt: true },
      })
      : []
    const revisionsById = new Map(revisionRows.map((revision) => [revision.id, revision]))
    const sharedOptions = sharedRevisionIds.flatMap((revisionId) => {
      const revision = revisionsById.get(revisionId)
      if (!revision) return []
      return [{
        revisionId: revision.id,
        revisionNumber: revision.revisionNumber,
        label: revision.label,
        payload: publicProjectPayload(revision.payload),
        createdAt: revision.createdAt,
      }]
    })
    if (publicShareViewRateLimit(`${token}:${req.ip}`).allowed) {
      // A short-lived in-memory key prevents reloads from inflating metrics; no IP is persisted.
      prisma.project.update({
        where: { id: project.id },
        data: { shareViews: { increment: 1 }, shareLastViewedAt: new Date() },
      }).catch((analyticsError) => console.error('Shared-project view metric failed', analyticsError))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      id: project.id,
      name: project.name,
      payload: publicProjectPayload(project.payload),
      sharedOptions,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })
  } catch (err) {
    console.error('GET /api/projects/shared/:token', err)
    res.status(500).json({ error: 'Internal error', code: 'SERVER_ERROR' })
  }
})

/** Post feedback from a holder of a public share link. Comments are plain text and rate-limited. */
app.post('/api/projects/shared/:token/comments', async (req: Request, res: Response) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token
  if (!token) return res.status(400).json({ error: 'Share token is required', code: 'VALIDATION_ERROR' })

  const parsed = shareCommentSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid comment', code: 'VALIDATION_ERROR' })

  const quota = commentRateLimit(`${token}:${req.ip}`)
  if (!quota.allowed) {
    res.setHeader('Retry-After', String(quota.retryAfterSeconds))
    return res.status(429).json({ error: 'Too many comments. Try again later.', code: 'RATE_LIMITED' })
  }

  try {
    const project = await prisma.project.findFirst({
      where: { shareToken: token },
      select: { id: true, sharedRevisionIds: true },
    })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    const revision = await resolveSharedRevision(project.id, project.sharedRevisionIds, parsed.data.revisionId)
    if (!revision) {
      return res.status(400).json({ error: 'This concept option is not shared', code: 'REVISION_NOT_SHARED' })
    }

    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.projectComment.create({
        data: {
          projectId: project.id,
          authorName: parsed.data.authorName || null,
          body: parsed.data.body,
          privacyAcceptedAt: new Date(),
          planX: parsed.data.planPoint?.x ?? null,
          planY: parsed.data.planPoint?.y ?? null,
          revisionId: revision.revisionId,
          revisionLabel: revision.revisionLabel,
        },
      })
      await tx.project.updateMany({
        where: { id: project.id, firstFeedbackAt: null },
        data: { firstFeedbackAt: created.createdAt },
      })
      return created
    })
    res.setHeader('Cache-Control', 'no-store')
    res.status(201).json({
      id: comment.id,
      authorName: comment.authorName,
      body: comment.body,
      createdAt: comment.createdAt,
      planPoint: comment.planX === null || comment.planY === null ? null : { x: comment.planX, y: comment.planY },
      revisionId: comment.revisionId,
      revisionLabel: comment.revisionLabel,
    })
  } catch (err) {
    console.error('POST /api/projects/shared/:token/comments', err)
    res.status(500).json({ error: 'Could not save comment', code: 'COMMENT_CREATE_ERROR' })
  }
})

/** Record a client's explicit concept decision. Decisions are visible only to the project owner. */
app.post('/api/projects/shared/:token/decisions', async (req: Request, res: Response) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token
  if (!token) return res.status(400).json({ error: 'Share token is required', code: 'VALIDATION_ERROR' })

  const parsed = shareDecisionSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid decision', code: 'VALIDATION_ERROR' })

  const quota = decisionRateLimit(`${token}:${req.ip}`)
  if (!quota.allowed) {
    res.setHeader('Retry-After', String(quota.retryAfterSeconds))
    return res.status(429).json({ error: 'Too many decisions. Try again later.', code: 'RATE_LIMITED' })
  }

  try {
    const project = await prisma.project.findFirst({
      where: { shareToken: token },
      select: { id: true, sharedRevisionIds: true },
    })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    const revision = await resolveSharedRevision(project.id, project.sharedRevisionIds, parsed.data.revisionId)
    if (!revision) {
      return res.status(400).json({ error: 'This concept option is not shared', code: 'REVISION_NOT_SHARED' })
    }
    const decision = await prisma.$transaction(async (tx) => {
      const created = await tx.projectDecision.create({
        data: {
          projectId: project.id,
          decision: parsed.data.decision,
          authorName: parsed.data.authorName || null,
          note: parsed.data.note || null,
          privacyAcceptedAt: new Date(),
          revisionId: revision.revisionId,
          revisionLabel: revision.revisionLabel,
        },
      })
      await tx.project.updateMany({
        where: { id: project.id, firstFeedbackAt: null },
        data: { firstFeedbackAt: created.createdAt },
      })
      return created
    })
    res.setHeader('Cache-Control', 'no-store')
    res.status(201).json({
      id: decision.id,
      decision: decision.decision,
      authorName: decision.authorName,
      note: decision.note,
      createdAt: decision.createdAt,
      revisionId: decision.revisionId,
      revisionLabel: decision.revisionLabel,
    })
  } catch (err) {
    console.error('POST /api/projects/shared/:token/decisions', err)
    res.status(500).json({ error: 'Could not save decision', code: 'DECISION_CREATE_ERROR' })
  }
})

// Projects API (JWT required)
app.use('/api/projects', authMiddleware, projectsRouter)

// Templates API (optional auth for GET)
app.use('/api/templates', optionalAuthMiddleware, templatesRouter)

app.post('/api/generate-pdf', async (req: Request, res: Response) => {
  const { site, house } = req.body || {}
  console.log('Generate PDF request', { site, house })

  try {
    const releasesDir = path.join(__dirname, '..', 'releases')
    if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true })
    const fileName = `SOCHI_HOUSE_PROJECT_v1.0.pdf`
    const filePath = path.join(releasesDir, fileName)
    await generateSamplePDF(filePath, { site, house })
    res.json({ ok: true, file: `/releases/${fileName}` })
  } catch (err) {
    console.error(err)
    res.status(500).json({ ok: false, error: 'generation_failed' })
  }
})

/** AI generation requires an account and is rate-limited to protect customer credits. */
app.post('/api/gen-image', authMiddleware, async (req: Request, res: Response) => {
  const parsed = imageGenerationSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid image request', code: 'VALIDATION_ERROR' })
  }

  const userId = req.userId
  if (!userId) return res.status(401).json({ ok: false, error: 'Authorization required', code: 'AUTH_REQUIRED' })

  const quota = imageRateLimit(userId)
  if (!quota.allowed) {
    res.setHeader('Retry-After', String(quota.retryAfterSeconds))
    return res.status(429).json({ ok: false, error: 'Image generation limit reached. Try again later.', code: 'RATE_LIMITED' })
  }

  const { generateImage } = await import('./services/genImage')
  const result = await generateImage(parsed.data.prompt)
  if (result.status === 'unavailable') {
    return res.status(503).json({ ok: false, error: 'AI renderer is not configured.', code: 'IMAGE_PROVIDER_NOT_CONFIGURED' })
  }
  if (result.status === 'failed') {
    return res.status(502).json({ ok: false, error: 'AI renderer failed to create an image. Try again.', code: 'IMAGE_GENERATION_FAILED' })
  }

  try {
    const { persistGeneratedImage } = await import('./services/imageStorage')
    const url = await persistGeneratedImage(result.sourceUrl)
    res.status(201).json({ ok: true, url, provider: 'replicate' })
  } catch (err) {
    console.error('Generated image persistence failed', err)
    res.status(502).json({ ok: false, error: 'Generated image could not be saved. Try again.', code: 'IMAGE_STORAGE_FAILED' })
  }
})

/** Экспорт IFC. Генерирует минимальный IFC2X3 файл. */
async function handleExportIfc(body: Record<string, unknown>, res: Response) {
  const plotW = Number(body.plotW ?? 29)
  const plotH = Number(body.plotH ?? 16)
  const houseW = Number(body.houseW ?? 16)
  const houseH = Number(body.houseH ?? 10)
  const floors = Number(body.floors ?? 3)
  const floorH = Number(body.floorH ?? 3.5)
  const rawOffsets = (body.offs as { front?: number; back?: number; left?: number; right?: number }) ?? {}
  const offs = {
    front: Number(rawOffsets.front ?? 3),
    back: Number(rawOffsets.back ?? 10),
    left: Number(rawOffsets.left ?? 3),
    right: Number(rawOffsets.right ?? 3),
  }
  const version = String(body.version ?? 'v1')

  const { generateIfc } = await import('./services/exportIfc')
  const ifc = generateIfc({ plotW, plotH, houseW, houseH, floors, floorH, offs, version })
  const filename = `SOCHI_HOUSE_${version.replace(/\./g, '_')}.ifc`
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(Buffer.from(ifc, 'utf-8'))
}

app.post('/api/export-ifc', async (req: Request, res: Response) => {
  const body = req.body || {}
  console.log('export-ifc', Object.keys(body))
  try {
    await handleExportIfc(body, res)
  } catch (err) {
    console.error('export-ifc error', err)
    res.status(500).json({ ok: false, error: 'IFC export failed' })
  }
})

app.get('/api/export-ifc', async (req: Request, res: Response) => {
  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(decodeURIComponent(String(req.query.payload || '{}')))
  } catch {
    return res.status(400).json({ error: 'Invalid payload' })
  }
  try {
    await handleExportIfc(payload, res)
  } catch (err) {
    console.error('export-ifc GET error', err)
    res.status(500).json({ ok: false, error: 'IFC export failed' })
  }
})

// expose releases as static files for download
const releasesPath = path.join(__dirname, '..', 'releases')
app.use('/releases', express.static(releasesPath))

// Optional non-Docker deployment mode: serve the already-built SPA from this API process.
// Keeping it opt-in preserves the Nginx setup while making a plain Node host viable.
const frontendDistDir = process.env.FRONTEND_DIST_DIR ? path.resolve(process.env.FRONTEND_DIST_DIR) : null
const frontendIndexFile = frontendDistDir ? path.join(frontendDistDir, 'index.html') : null
if (frontendDistDir && frontendIndexFile && fs.existsSync(frontendIndexFile)) {
  app.use(express.static(frontendDistDir))
  app.get('/{*splat}', (req: Request, res: Response, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/') || req.path === '/health' || req.path.startsWith('/releases/')) return next()
    res.sendFile(frontendIndexFile)
  })
}

const requestedPort = Number(process.env.PORT || 4000)
const port = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536 ? requestedPort : 4000
const host = process.env.HOST
const server = host
  ? app.listen(port, host, () => console.log(`Backend running on http://${host}:${port}`))
  : app.listen(port, () => console.log(`Backend running on http://localhost:${port}`))

let isShuttingDown = false
function shutdown(signal: string) {
  if (isShuttingDown) return
  isShuttingDown = true
  console.log(`Received ${signal}; closing HTTP server and database connection.`)

  const forceShutdown = setTimeout(() => {
    console.error('Graceful shutdown timed out.')
    process.exit(1)
  }, 10_000)
  forceShutdown.unref()

  server.close((serverError) => {
    clearTimeout(forceShutdown)
    prisma.$disconnect()
      .catch((databaseError) => console.error('Failed to disconnect Prisma', databaseError))
      .finally(() => {
        // Let Node drain its remaining handles naturally; forcing process.exit here can
        // interrupt an in-flight socket shutdown on Windows.
        process.exitCode = serverError ? 1 : 0
      })
  })
}

process.once('SIGTERM', () => shutdown('SIGTERM'))
process.once('SIGINT', () => shutdown('SIGINT'))
