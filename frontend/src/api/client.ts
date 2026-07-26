import { apiPath } from '../lib/apiUrl'
import type { SiteReadiness } from '../lib/projectReadiness'
import type { BoundaryImport } from '../lib/geoJsonBoundary'

export interface ProjectSummary {
  id: string
  name: string
  updatedAt: string
  shareViews?: number
  shareLastViewedAt?: string | null
  commentsCount?: number
  decisionsCount?: number
  unreadFeedbackCount?: number
}

export interface SharedProjectComment {
  id: string
  authorName: string | null
  body: string
  createdAt: string
  planPoint?: { x: number; y: number } | null
  revisionId?: string | null
  revisionLabel?: string | null
}

export interface ProjectDecision {
  id: string
  decision: 'approved' | 'needs_revision'
  authorName: string | null
  note: string | null
  createdAt: string
  revisionId?: string | null
  revisionLabel?: string | null
}

export interface ProjectFeedback {
  comments: SharedProjectComment[]
  decisions: ProjectDecision[]
  newlyReadCount?: number
}

export interface ProjectRevisionSummary {
  id: string
  revisionNumber: number
  label: string | null
  createdAt: string
}

export interface SharedProjectOption {
  revisionId: string
  revisionNumber: number
  label: string | null
  payload: Record<string, unknown>
  createdAt: string
}

export interface ProjectTemplate {
  id: string
  name: string
  payload: Record<string, unknown>
  isPublic: boolean
}

export interface ProjectFull {
  id: string
  name: string
  payload: Record<string, unknown>
  comments?: SharedProjectComment[]
  shareToken?: string | null
  sharedRevisionIds?: string[]
  sharedOptions?: SharedProjectOption[]
  shareViews?: number
  shareLastViewedAt?: string | null
  commentsCount?: number
  decisionsCount?: number
  unreadFeedbackCount?: number
  createdAt: string
  updatedAt: string
}

export interface ProjectPayload {
  plotW?: number
  plotH?: number
  houseW?: number
  houseH?: number
  floors?: number
  floorH?: number
  offs?: { front: number; back: number; left: number; right: number }
  style?: string
  materials?: string
  location?: string
  siteProfile?: 'coast' | 'foothills'
  facadeOrientation?: 'north' | 'east' | 'south' | 'west'
  poolEnabled?: boolean
  parkingEnabled?: boolean
  siteReadiness?: SiteReadiness
  boundaryImport?: BoundaryImport
  version?: string
  notes?: string
  images?: { goal: string; url: string }[]
}

export interface AuthCredentials {
  token?: string | null
  email?: string | null
}

function getBaseUrl(): string {
  const base = apiPath('')
  return base || ''
}

function fetchWithAuth(url: string, options: RequestInit, auth: AuthCredentials): Promise<Response> {
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')
  if (auth.token) {
    headers.set('Authorization', `Bearer ${auth.token}`)
  }
  return fetch(url, { ...options, headers })
}

export async function getProjects(auth: AuthCredentials): Promise<ProjectSummary[]> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects` : '/api/projects'
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (!res.ok) throw new Error(`Failed to load projects: ${res.status}`)
  return res.json()
}

export async function getProject(id: string, auth: AuthCredentials): Promise<ProjectFull | null> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}` : `/api/projects/${id}`
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Failed to load project: ${res.status}`)
  return res.json()
}

export async function createProject(
  name: string,
  payload: ProjectPayload,
  auth: AuthCredentials
): Promise<ProjectFull> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects` : '/api/projects'
  const res = await fetchWithAuth(
    url,
    { method: 'POST', body: JSON.stringify({ name, payload }) },
    auth
  )
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (!res.ok) throw new Error(`Failed to create project: ${res.status}`)
  return res.json()
}

export async function updateProject(
  id: string,
  name: string,
  payload: ProjectPayload,
  auth: AuthCredentials,
  revisionLabel?: string,
): Promise<ProjectFull> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}` : `/api/projects/${id}`
  const res = await fetchWithAuth(
    url,
    { method: 'PUT', body: JSON.stringify({ name, payload, revisionLabel }) },
    auth
  )
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to update project: ${res.status}`)
  return res.json()
}

export async function deleteProject(id: string, auth: AuthCredentials): Promise<void> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}` : `/api/projects/${id}`
  const res = await fetchWithAuth(url, { method: 'DELETE' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to delete project: ${res.status}`)
}

export async function authLogin(email: string, password: string): Promise<{ token: string; user: { id: string; email: string; name?: string } }> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/auth/login` : '/api/auth/login'
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `Login failed: ${res.status}`)
  }
  return res.json()
}

export async function authRegister(
  email: string,
  password: string,
  name?: string
): Promise<{ token: string; user: { id: string; email: string; name?: string } }> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/auth/register` : '/api/auth/register'
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `Registration failed: ${res.status}`)
  }
  return res.json()
}

export async function getTemplates(auth: AuthCredentials): Promise<ProjectTemplate[]> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/templates` : '/api/templates'
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (!res.ok) throw new Error(`Failed to load templates: ${res.status}`)
  return res.json()
}

export async function createTemplate(
  name: string,
  payload: ProjectPayload,
  auth: AuthCredentials,
  isPublic = false
): Promise<ProjectTemplate> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/templates` : '/api/templates'
  const res = await fetchWithAuth(
    url,
    { method: 'POST', body: JSON.stringify({ name, payload, isPublic }) },
    auth
  )
  if (!res.ok) throw new Error(`Failed to create template: ${res.status}`)
  return res.json()
}

export async function getSharedProject(token: string): Promise<ProjectFull | null> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/shared/${token}` : `/api/projects/shared/${token}`
  const res = await fetch(url, { method: 'GET' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Failed to load shared project: ${res.status}`)
  return res.json()
}

export async function getProjectRevisions(id: string, auth: AuthCredentials): Promise<ProjectRevisionSummary[]> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/revisions` : `/api/projects/${id}/revisions`
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to load revisions: ${res.status}`)
  return res.json()
}

export async function getProjectComments(id: string, auth: AuthCredentials): Promise<SharedProjectComment[]> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/comments` : `/api/projects/${id}/comments`
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to load comments: ${res.status}`)
  return res.json()
}

export async function getProjectFeedback(id: string, auth: AuthCredentials): Promise<ProjectFeedback> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/feedback` : `/api/projects/${id}/feedback`
  const res = await fetchWithAuth(url, { method: 'GET' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to load feedback: ${res.status}`)
  return res.json()
}

export async function restoreProjectRevision(id: string, revisionId: string, auth: AuthCredentials): Promise<ProjectFull> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/revisions/${revisionId}/restore` : `/api/projects/${id}/revisions/${revisionId}/restore`
  const res = await fetchWithAuth(url, { method: 'POST' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Revision not found')
  if (!res.ok) throw new Error(`Failed to restore revision: ${res.status}`)
  return res.json()
}

export async function createSharedProjectComment(
  token: string,
  data: { authorName?: string; body: string; planPoint?: { x: number; y: number }; revisionId?: string; privacyAccepted: true },
): Promise<SharedProjectComment> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/shared/${token}/comments` : `/api/projects/shared/${token}/comments`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

  if (res.status === 404) throw new Error('LINK_NOT_FOUND')
  if (res.status === 429) throw new Error('RATE_LIMITED')
  if (!res.ok) {
    const details = await res.json().catch(() => null)
    throw new Error(details?.error || `Failed to send feedback: ${res.status}`)
  }
  return res.json()
}

export async function createSharedProjectDecision(
  token: string,
  data: { decision: 'approved' | 'needs_revision'; authorName?: string; note?: string; revisionId?: string; privacyAccepted: true },
): Promise<ProjectDecision> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/shared/${token}/decisions` : `/api/projects/shared/${token}/decisions`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (res.status === 404) throw new Error('LINK_NOT_FOUND')
  if (res.status === 429) throw new Error('RATE_LIMITED')
  if (!res.ok) {
    const details = await res.json().catch(() => null)
    throw new Error(details?.error || `Failed to record decision: ${res.status}`)
  }
  return res.json()
}

export async function createShareLink(
  id: string,
  auth: AuthCredentials,
  revisionIds: string[] = [],
): Promise<{ shareToken: string; url: string; revisionIds: string[] }> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/share` : `/api/projects/${id}/share`
  const res = await fetchWithAuth(url, { method: 'PUT', body: JSON.stringify({ revisionIds }) }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to create share link: ${res.status}`)
  return res.json()
}

export async function revokeShareLink(id: string, auth: AuthCredentials): Promise<void> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/projects/${id}/share` : `/api/projects/${id}/share`
  const res = await fetchWithAuth(url, { method: 'DELETE' }, auth)
  if (res.status === 401) throw new Error('AUTH_REQUIRED')
  if (res.status === 404) throw new Error('Project not found')
  if (!res.ok) throw new Error(`Failed to revoke share link: ${res.status}`)
}

export async function authMe(token: string): Promise<{ id: string; email: string; name?: string }> {
  const base = getBaseUrl()
  const url = base ? `${base}/api/auth/me` : '/api/auth/me'
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('AUTH_REQUIRED')
  return res.json()
}
