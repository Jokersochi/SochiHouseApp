/**
 * Base URL бэкенда. При dev с Vite proxy используем относительный путь;
 * иначе — из переменной VITE_API_URL или fallback на localhost:4000.
 */
export function getApiUrl(): string {
  const env = import.meta.env.VITE_API_URL
  if (env && typeof env === 'string' && env.trim() !== '') {
    return env.trim().replace(/\/$/, '')
  }
  return ''
}

/** Полный URL для API (если base пустой — относительный путь для proxy) */
export function apiPath(path: string): string {
  const base = getApiUrl()
  if (!base) return path
  return `${base}${path.startsWith('/') ? path : '/' + path}`
}
