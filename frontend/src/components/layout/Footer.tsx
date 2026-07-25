import React from 'react'
import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer
      style={{
        marginTop: 'auto',
        padding: '24px',
        borderTop: '1px solid var(--border-light)',
        background: 'var(--bg-secondary)',
        fontSize: 13,
        color: 'var(--text-muted)',
      }}
    >
      <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <span>© {new Date().getFullYear()} Sochi House Project</span>
        <div style={{ display: 'flex', gap: 24 }}>
          <Link to="/quick" className="ds-link">Быстрый PDF</Link>
          <Link to="/studio" className="ds-link">Студия</Link>
          <Link to="/projects" className="ds-link">Мои проекты</Link>
          <Link to="/privacy" className="ds-link">Данные</Link>
        </div>
      </div>
    </footer>
  )
}
