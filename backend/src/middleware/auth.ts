import { Request, Response, NextFunction } from 'express'
import { verifyToken } from '../lib/jwt'

declare global {
  namespace Express {
    interface Request {
      userId?: string
    }
  }
}

/** Require a valid JWT for every authenticated API route. */
export async function jwtAuthMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization
  const bearer = auth?.startsWith('Bearer ')
  const token = bearer ? auth!.slice(7) : null

  if (token) {
    const decoded = verifyToken(token)
    if (decoded) {
      req.userId = decoded.userId
      return next()
    }
  }

  res.status(401).json({ error: 'Authorization required', code: 'AUTH_REQUIRED' })
}

/** Optional auth: sets req.userId when a valid JWT is supplied, never trusts client-provided identity headers. */
export async function optionalAuthMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization
  const bearer = auth?.startsWith('Bearer ')
  const token = bearer ? auth!.slice(7) : null

  if (token) {
    const decoded = verifyToken(token)
    if (decoded) {
      req.userId = decoded.userId
      return next()
    }
  }

  next()
}

/** Backward-compatible route middleware alias. */
export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  return jwtAuthMiddleware(req, res, next)
}
