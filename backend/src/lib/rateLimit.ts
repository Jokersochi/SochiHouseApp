interface RateLimitEntry {
  count: number
  resetAt: number
}

export function createFixedWindowRateLimiter(limit: number, windowMs: number) {
  const entries = new Map<string, RateLimitEntry>()

  return (key: string): { allowed: boolean; retryAfterSeconds: number } => {
    const now = Date.now()
    const current = entries.get(key)
    if (!current || current.resetAt <= now) {
      entries.set(key, { count: 1, resetAt: now + windowMs })
      return { allowed: true, retryAfterSeconds: 0 }
    }

    if (current.count >= limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
    }

    current.count += 1
    return { allowed: true, retryAfterSeconds: 0 }
  }
}
