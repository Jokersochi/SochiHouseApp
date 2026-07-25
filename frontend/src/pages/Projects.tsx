import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { deleteProject, getProjects, type ProjectSummary, type AuthCredentials } from '../api/client'

interface ProjectsPageProps {
  user: { email: string } | null
  auth: AuthCredentials
}

export function Projects({ user, auth }: ProjectsPageProps) {
  const [projects, setProjects] = React.useState<ProjectSummary[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  useEffect(() => {
    if (!user?.email) return
    setLoading(true)
    setError(null)
    getProjects(auth)
      .then(setProjects)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [user?.email])

  const handleDelete = async (project: ProjectSummary) => {
    if (!window.confirm(`Удалить «${project.name}» вместе с комментариями и историей версий? Это действие нельзя отменить.`)) return
    setDeletingId(project.id)
    setError(null)
    try {
      await deleteProject(project.id, auth)
      setProjects((current) => current.filter((item) => item.id !== project.id))
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить проект')
    } finally {
      setDeletingId(null)
    }
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 48, textAlign: 'center' }}>
        <p>Войдите, чтобы просматривать проекты.</p>
        <Link to="/login" className="ds-btn ds-btn-primary" style={{ marginTop: 16, textDecoration: 'none', display: 'inline-block' }}>
          Войти
        </Link>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 1024, margin: '0 auto', padding: 48 }}>
      <h1 style={{ marginBottom: 8 }}>Мои проекты</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 32 }}>
        Выберите проект или создайте новый в Студии.
      </p>
      {error && (
        <div style={{ padding: 16, background: '#fef2f2', borderRadius: 8, color: '#991b1b', marginBottom: 24 }}>
          {error}
        </div>
      )}
      {loading ? (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>Загрузка…</div>
      ) : projects.length === 0 ? (
        <div
          style={{
            padding: 48,
            textAlign: 'center',
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>Нет проектов. Создайте первый в Студии.</p>
          <Link to="/studio" className="ds-btn ds-btn-primary" style={{ textDecoration: 'none', display: 'inline-block' }}>
            Создать проект
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 24 }}>
          {projects.map((p) => (
            <div
              key={p.id}
              style={{
                padding: 24,
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-sm)',
                transition: 'box-shadow 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = 'var(--shadow-md)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)'
              }}
            >
              <Link to={`/studio?project=${p.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>{p.name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {new Date(p.updatedAt).toLocaleDateString('ru-RU')}
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 14, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>Просмотры ссылки: {p.shareViews || 0}</span>
                  <span>Комментарии: {p.commentsCount || 0}</span>
                  <span>Решения: {p.decisionsCount || 0}</span>
                  {(p.unreadFeedbackCount || 0) > 0 && <span style={{ color: '#b45309', fontWeight: 700 }}>Новых отзывов: {p.unreadFeedbackCount}</span>}
                </div>
              </Link>
              <button type="button" className="ds-btn ds-btn-rose" style={{ marginTop: 16 }} onClick={() => handleDelete(p)} disabled={deletingId !== null}>{deletingId === p.id ? 'Удаляем…' : 'Удалить проект'}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
