import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

interface LoginPageProps {
  onLogin: (email: string, password?: string) => Promise<void>
}

export function Login({ onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Введите email')
      return
    }
    setLoading(true)
    try {
      await onLogin(email.trim(), password)
      navigate('/studio')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '80px auto', padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Вход</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 32 }}>
        Войдите для сохранения и загрузки проектов.
      </p>
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--bg-card)',
          padding: 32,
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {error && (
          <div style={{ padding: 12, background: '#fef2f2', borderRadius: 8, color: '#991b1b', marginBottom: 16, fontSize: 14 }}>
            {error}
          </div>
        )}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, marginBottom: 20 }}>
          <span style={{ color: 'var(--text-secondary)' }}>Email</span>
          <input
            type="email"
            className="ds-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@domain.com"
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, marginBottom: 24 }}>
          <span style={{ color: 'var(--text-secondary)' }}>Пароль</span>
          <input
            type="password"
            className="ds-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>
        <button type="submit" className="ds-btn ds-btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Вход…' : 'Войти'}
        </button>
        <p style={{ marginTop: 16, fontSize: 13, color: 'var(--text-muted)' }}>
          Нет аккаунта? <Link to="/register" className="ds-link">Зарегистрироваться</Link>
        </p>
      </form>
    </div>
  )
}
