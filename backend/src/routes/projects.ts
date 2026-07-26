import { Router, Request, Response } from 'express'
import { randomBytes } from 'crypto'
import { prisma } from '../lib/prisma'

const router = Router()

function getRouteParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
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

/** GET /api/projects — список проектов текущего пользователя */
router.get('/', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  }

  try {
    const [projects, unreadComments, unreadDecisions] = await Promise.all([
      prisma.project.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          updatedAt: true,
          shareViews: true,
          shareLastViewedAt: true,
          _count: { select: { comments: true, decisions: true } },
        },
      }),
      prisma.projectComment.groupBy({
        by: ['projectId'],
        where: { readAt: null, project: { userId } },
        _count: { _all: true },
      }),
      prisma.projectDecision.groupBy({
        by: ['projectId'],
        where: { readAt: null, project: { userId } },
        _count: { _all: true },
      }),
    ])
    const unreadByProject = new Map<string, number>()
    for (const row of [...unreadComments, ...unreadDecisions]) {
      unreadByProject.set(row.projectId, (unreadByProject.get(row.projectId) || 0) + row._count._all)
    }
    res.json(projects.map(({ _count, ...project }) => ({
      ...project,
      commentsCount: _count.comments,
      decisionsCount: _count.decisions,
      unreadFeedbackCount: unreadByProject.get(project.id) || 0,
    })))
  } catch (err) {
    console.error('GET /api/projects', err)
    res.status(500).json({ error: 'Failed to list projects', code: 'LIST_ERROR' })
  }
})

/** GET /api/projects/:id — один проект (проверка владельца) */
router.get('/:id', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  }

  const id = getRouteParam(req.params.id)
  if (!id) {
    return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })
  }
  try {
    const project = await prisma.project.findFirst({
      where: { id, userId },
    })
    if (!project) {
      return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    }
    const [commentsCount, decisionsCount, unreadCommentsCount, unreadDecisionsCount] = await Promise.all([
      prisma.projectComment.count({ where: { projectId: project.id } }),
      prisma.projectDecision.count({ where: { projectId: project.id } }),
      prisma.projectComment.count({ where: { projectId: project.id, readAt: null } }),
      prisma.projectDecision.count({ where: { projectId: project.id, readAt: null } }),
    ])
    res.json({
      id: project.id,
      name: project.name,
      payload: JSON.parse(project.payload),
      shareToken: project.shareToken,
      sharedRevisionIds: parseSharedRevisionIds(project.sharedRevisionIds),
      shareViews: project.shareViews,
      shareLastViewedAt: project.shareLastViewedAt,
      commentsCount,
      decisionsCount,
      unreadFeedbackCount: unreadCommentsCount + unreadDecisionsCount,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })
  } catch (err) {
    console.error('GET /api/projects/:id', err)
    res.status(500).json({ error: 'Failed to load project', code: 'LOAD_ERROR' })
  }
})

/** GET /api/projects/:id/feedback — structured decisions and comments remain after a link is revoked. */
router.get('/:id/feedback', async (req: Request, res: Response) => {
  const userId = req.userId
  const id = getRouteParam(req.params.id)
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  if (!id) return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })

  try {
    const project = await prisma.project.findFirst({ where: { id, userId }, select: { id: true } })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    // Mark before loading: feedback posted after this point stays unread for the next owner visit.
    const viewedAt = new Date()
    const [markedComments, markedDecisions] = await prisma.$transaction([
      prisma.projectComment.updateMany({ where: { projectId: id, readAt: null }, data: { readAt: viewedAt } }),
      prisma.projectDecision.updateMany({ where: { projectId: id, readAt: null }, data: { readAt: viewedAt } }),
    ])
    const [comments, decisions] = await Promise.all([
      prisma.projectComment.findMany({ where: { projectId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, authorName: true, body: true, createdAt: true, planX: true, planY: true, revisionId: true, revisionLabel: true } }),
      prisma.projectDecision.findMany({ where: { projectId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, decision: true, authorName: true, note: true, createdAt: true, revisionId: true, revisionLabel: true } }),
    ])
    res.json({
      comments: comments.map(({ planX, planY, ...comment }) => ({
        ...comment,
        planPoint: planX === null || planY === null ? null : { x: planX, y: planY },
      })),
      decisions,
      newlyReadCount: markedComments.count + markedDecisions.count,
    })
  } catch (err) {
    console.error('GET /api/projects/:id/feedback', err)
    res.status(500).json({ error: 'Failed to load feedback', code: 'FEEDBACK_LIST_ERROR' })
  }
})

/** GET /api/projects/:id/comments — feedback is visible to the owner even after a link is revoked. */
router.get('/:id/comments', async (req: Request, res: Response) => {
  const userId = req.userId
  const id = getRouteParam(req.params.id)
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  if (!id) return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })

  try {
    const project = await prisma.project.findFirst({ where: { id, userId }, select: { id: true } })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    await prisma.projectComment.updateMany({ where: { projectId: id, readAt: null }, data: { readAt: new Date() } })
    const comments = await prisma.projectComment.findMany({
      where: { projectId: id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, authorName: true, body: true, createdAt: true, planX: true, planY: true, revisionId: true, revisionLabel: true },
    })
    res.json(comments.map(({ planX, planY, ...comment }) => ({
      ...comment,
      planPoint: planX === null || planY === null ? null : { x: planX, y: planY },
    })))
  } catch (err) {
    console.error('GET /api/projects/:id/comments', err)
    res.status(500).json({ error: 'Failed to load comments', code: 'COMMENT_LIST_ERROR' })
  }
})

/** GET /api/projects/:id/revisions — immutable decision history for the owner. */
router.get('/:id/revisions', async (req: Request, res: Response) => {
  const userId = req.userId
  const id = getRouteParam(req.params.id)
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  if (!id) return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })

  try {
    const project = await prisma.project.findFirst({ where: { id, userId }, select: { id: true } })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    const revisions = await prisma.projectRevision.findMany({
      where: { projectId: id },
      orderBy: { revisionNumber: 'desc' },
      select: { id: true, revisionNumber: true, label: true, createdAt: true },
    })
    res.json(revisions)
  } catch (err) {
    console.error('GET /api/projects/:id/revisions', err)
    res.status(500).json({ error: 'Failed to load revisions', code: 'REVISION_LIST_ERROR' })
  }
})

/** POST /api/projects/:id/revisions/:revisionId/restore — restore a prior payload without deleting current work. */
router.post('/:id/revisions/:revisionId/restore', async (req: Request, res: Response) => {
  const userId = req.userId
  const id = getRouteParam(req.params.id)
  const revisionId = getRouteParam(req.params.revisionId)
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  if (!id || !revisionId) return res.status(400).json({ error: 'Project and revision ids are required', code: 'VALIDATION_ERROR' })

  try {
    const project = await prisma.project.findFirst({ where: { id, userId } })
    if (!project) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    const revision = await prisma.projectRevision.findFirst({ where: { id: revisionId, projectId: id } })
    if (!revision) return res.status(404).json({ error: 'Revision not found', code: 'REVISION_NOT_FOUND' })

    const restored = await prisma.$transaction(async (tx) => {
      const latestRevision = await tx.projectRevision.aggregate({
        where: { projectId: id },
        _max: { revisionNumber: true },
      })
      await tx.projectRevision.create({
        data: {
          projectId: id,
          revisionNumber: (latestRevision._max.revisionNumber || 0) + 1,
          label: `Контрольная точка перед восстановлением версии ${revision.revisionNumber}`,
          payload: project.payload,
        },
      })
      return tx.project.update({ where: { id }, data: { payload: revision.payload } })
    })

    res.json({
      id: restored.id,
      name: restored.name,
      payload: JSON.parse(restored.payload),
      shareToken: restored.shareToken,
      sharedRevisionIds: parseSharedRevisionIds(restored.sharedRevisionIds),
      shareViews: restored.shareViews,
      shareLastViewedAt: restored.shareLastViewedAt,
      commentsCount: await prisma.projectComment.count({ where: { projectId: id } }),
      createdAt: restored.createdAt,
      updatedAt: restored.updatedAt,
      restoredRevisionNumber: revision.revisionNumber,
    })
  } catch (err) {
    console.error('POST /api/projects/:id/revisions/:revisionId/restore', err)
    res.status(500).json({ error: 'Failed to restore revision', code: 'REVISION_RESTORE_ERROR' })
  }
})

/** POST /api/projects — создание (body: name, payload) */
router.post('/', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  }

  const { name, payload } = req.body || {}
  const payloadObj = payload ?? {}
  const nameStr = typeof name === 'string' ? name.trim() || 'Новый проект' : 'Новый проект'

  try {
    const project = await prisma.project.create({
      data: {
        userId,
        name: nameStr,
        payload: JSON.stringify(payloadObj),
        revisions: {
          create: {
            revisionNumber: 1,
            label: 'Первая версия',
            payload: JSON.stringify(payloadObj),
          },
        },
      },
    })
    res.status(201).json({
      id: project.id,
      name: project.name,
      payload: payloadObj,
      sharedRevisionIds: [],
      shareViews: project.shareViews,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })
  } catch (err) {
    console.error('POST /api/projects', err)
    res.status(500).json({ error: 'Failed to create project', code: 'CREATE_ERROR' })
  }
})

/** PUT /api/projects/:id/share — генерация ссылки для шаринга */
router.put('/:id/share', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })

  const id = getRouteParam(req.params.id)
  if (!id) {
    return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })
  }
  try {
    const existing = await prisma.project.findFirst({ where: { id, userId } })
    if (!existing) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })

    const revisionIdsValue: unknown = req.body?.revisionIds
    if (revisionIdsValue !== undefined && !Array.isArray(revisionIdsValue)) {
      return res.status(400).json({ error: 'revisionIds must be an array', code: 'VALIDATION_ERROR' })
    }
    const revisionIds = revisionIdsValue === undefined
      ? parseSharedRevisionIds(existing.sharedRevisionIds)
      : [...new Set(revisionIdsValue)]
    if (revisionIds.length > 2 || revisionIds.some((revisionId) => typeof revisionId !== 'string' || revisionId.length === 0 || revisionId.length > 100)) {
      return res.status(400).json({ error: 'Choose up to two valid revision ids', code: 'VALIDATION_ERROR' })
    }
    if (revisionIds.length > 0) {
      const matchingRevisionCount = await prisma.projectRevision.count({
        where: { projectId: id, id: { in: revisionIds as string[] } },
      })
      if (matchingRevisionCount !== revisionIds.length) {
        return res.status(400).json({ error: 'A selected revision does not belong to this project', code: 'REVISION_NOT_FOUND' })
      }
    }

    const shareToken = existing.shareToken || randomBytes(32).toString('base64url')
    await prisma.project.update({
      where: { id },
      data: {
        shareToken,
        shareCreatedAt: existing.shareCreatedAt || new Date(),
        sharedRevisionIds: JSON.stringify(revisionIds),
      },
    })
    res.json({ shareToken, url: `/share/${shareToken}`, revisionIds })
  } catch (err) {
    console.error('PUT /api/projects/:id/share', err)
    res.status(500).json({ error: 'Failed to create share link', code: 'SHARE_ERROR' })
  }
})

/** DELETE /api/projects/:id/share — immediately revoke public access. */
router.delete('/:id/share', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })

  const id = getRouteParam(req.params.id)
  if (!id) return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })

  try {
    const existing = await prisma.project.findFirst({ where: { id, userId } })
    if (!existing) return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    await prisma.project.update({ where: { id }, data: { shareToken: null } })
    res.status(204).send()
  } catch (err) {
    console.error('DELETE /api/projects/:id/share', err)
    res.status(500).json({ error: 'Failed to revoke share link', code: 'SHARE_REVOKE_ERROR' })
  }
})

/** PUT /api/projects/:id — обновление (name, payload) */
router.put('/:id', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  }

  const id = getRouteParam(req.params.id)
  if (!id) {
    return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })
  }
  const { name, payload, revisionLabel } = req.body || {}

  try {
    const existing = await prisma.project.findFirst({ where: { id, userId } })
    if (!existing) {
      return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    }

    const data: { name?: string; payload?: string } = {}
    if (typeof name === 'string' && name.trim()) data.name = name.trim()
    if (payload !== undefined) data.payload = JSON.stringify(payload)

    const safeRevisionLabel = typeof revisionLabel === 'string' && revisionLabel.trim()
      ? revisionLabel.trim().slice(0, 120)
      : null
    const project = await prisma.$transaction(async (tx) => {
      const updated = await tx.project.update({ where: { id }, data })
      if (payload !== undefined) {
        const latestRevision = await tx.projectRevision.aggregate({
          where: { projectId: id },
          _max: { revisionNumber: true },
        })
        await tx.projectRevision.create({
          data: {
            projectId: id,
            revisionNumber: (latestRevision._max.revisionNumber || 0) + 1,
            label: safeRevisionLabel,
            payload: updated.payload,
          },
        })
      }
      return updated
    })
    res.json({
      id: project.id,
      name: project.name,
      payload: JSON.parse(project.payload),
      sharedRevisionIds: parseSharedRevisionIds(project.sharedRevisionIds),
      shareViews: project.shareViews,
      shareLastViewedAt: project.shareLastViewedAt,
      commentsCount: await prisma.projectComment.count({ where: { projectId: project.id } }),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })
  } catch (err) {
    console.error('PUT /api/projects/:id', err)
    res.status(500).json({ error: 'Failed to update project', code: 'UPDATE_ERROR' })
  }
})

/** DELETE /api/projects/:id — удаление */
router.delete('/:id', async (req: Request, res: Response) => {
  const userId = req.userId
  if (!userId) {
    return res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
  }

  const id = getRouteParam(req.params.id)
  if (!id) {
    return res.status(400).json({ error: 'Project id is required', code: 'VALIDATION_ERROR' })
  }
  try {
    const existing = await prisma.project.findFirst({ where: { id, userId } })
    if (!existing) {
      return res.status(404).json({ error: 'Project not found', code: 'NOT_FOUND' })
    }
    await prisma.project.delete({ where: { id } })
    res.status(204).send()
  } catch (err) {
    console.error('DELETE /api/projects/:id', err)
    res.status(500).json({ error: 'Failed to delete project', code: 'DELETE_ERROR' })
  }
})

export default router
