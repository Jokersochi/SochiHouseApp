import jwt, { type Secret, type SignOptions } from 'jsonwebtoken'

const configuredJwtSecret = process.env.JWT_SECRET
if (process.env.NODE_ENV === 'production' && !configuredJwtSecret) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production')
}

const JWT_SECRET: Secret = configuredJwtSecret || 'local-development-secret-not-for-production'
const JWT_EXPIRES: SignOptions['expiresIn'] = (process.env.JWT_EXPIRES || '7d') as SignOptions['expiresIn']

export function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES })
}

export function verifyToken(token: string): { userId: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string }
    return decoded
  } catch {
    return null
  }
}
