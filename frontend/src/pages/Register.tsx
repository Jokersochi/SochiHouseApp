import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

interface RegisterPageProps {
  onRegister: (email: string, password?: string, name?: string) => Promise<void>
}

export function Register({ onRegister }: RegisterPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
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
    if (password.length < 6) {
      setError('Пароль должен быть не менее 6 символов')
      return
    }
    setLoading(true)
    try {
      await onRegister(email.trim(), password, name.trim() || undefined)
      navigate('/studio')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '80px auto', padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Регистрация</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 32 }}>
        Создайте аккаунт для сохранения проектов.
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
          <span style={{ color: 'var(--text-secondary)' }}>Имя (опционально)</span>
          <input
            type="text"
            className="ds-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Иван"
          />
        </label>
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
          <span style={{ color: 'var(--text-secondary)' }}>Пароль (мин. 6 символов)</span>
          <input
            type="password"
            className="ds-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>
        <button type="submit" className="ds-btn ds-btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Регистрация…' : 'Зарегистрироваться'}
        </button>
        <p style={{ marginTop: 16, fontSize: 13, color: 'var(--text-muted)' }}>
          Уже есть аккаунт? <Link to="/login" className="ds-link">Войти</Link>
        </p>
      </form>
    </div>
  )
}
