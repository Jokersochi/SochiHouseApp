import React, { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

interface HeaderProps {
  user?: { email: string } | null
  onLogout?: () => void
}

export function Header({ user, onLogout }: HeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = () => {
    onLogout?.()
    setDropdownOpen(false)
    navigate('/')
  }

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 40,
        background: 'var(--bg-card)',
        borderBottom: '1px solid var(--border-light)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 24,
        }}
      >
        <Link
          to="/"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            textDecoration: 'none',
            color: 'var(--text-primary)',
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'var(--accent-teal)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
              fontSize: 18,
            }}
          >
            S
          </div>
          <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 600, fontSize: 18 }}>
            Sochi House
          </span>
        </Link>

        <nav style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <NavLink
            to="/quick"
            style={({ isActive }) => ({
              padding: '8px 16px',
              borderRadius: 8,
              textDecoration: 'none',
              color: isActive ? 'var(--accent-teal)' : 'var(--text-secondary)',
              fontSize: 14,
              fontWeight: isActive ? 600 : 500,
              background: isActive ? 'rgba(13,148,136,.08)' : 'transparent',
            })}
          >
            Быстрый PDF
          </NavLink>
          <NavLink
            to="/studio"
            style={({ isActive }) => ({
              padding: '8px 16px',
              borderRadius: 8,
              textDecoration: 'none',
              color: isActive ? 'var(--accent-teal)' : 'var(--text-secondary)',
              fontSize: 14,
              fontWeight: isActive ? 600 : 500,
              background: isActive ? 'rgba(13,148,136,.08)' : 'transparent',
            })}
          >
            Студия
          </NavLink>
          <NavLink
            to="/projects"
            style={({ isActive }) => ({
              padding: '8px 16px',
              borderRadius: 8,
              textDecoration: 'none',
              color: isActive ? 'var(--accent-teal)' : 'var(--text-secondary)',
              fontSize: 14,
              fontWeight: isActive ? 600 : 500,
              background: isActive ? 'rgba(13,148,136,.08)' : 'transparent',
            })}
          >
            Мои проекты
          </NavLink>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-light)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 14,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{user.email}</span>
                <span style={{ fontSize: 10 }}>▼</span>
              </button>
              {dropdownOpen && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 1 }}
                    onClick={() => setDropdownOpen(false)}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      right: 0,
                      marginTop: 4,
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-light)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-md)',
                      zIndex: 2,
                      minWidth: 160,
                    }}
                  >
                    <button
                      type="button"
                      onClick={handleLogout}
                      style={{
                        display: 'block',
                        width: '100%',
                        padding: '12px 16px',
                        textAlign: 'left',
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        fontSize: 14,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Выйти
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <Link
              to="/login"
              className="ds-btn ds-btn-primary"
              style={{ textDecoration: 'none', display: 'inline-block' }}
            >
              Войти
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
