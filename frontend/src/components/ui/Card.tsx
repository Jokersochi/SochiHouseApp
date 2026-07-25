import React from 'react'

interface CardProps {
  children: React.ReactNode
  className?: string
  hover?: boolean
  style?: React.CSSProperties
}

export function Card({ children, className = '', hover = true, style }: CardProps) {
  return (
    <div
      className={`card ${hover ? 'card-hover' : ''} ${className}`.trim()}
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-light)',
        borderRadius: 'var(--radius-lg)',
        padding: 'var(--space-xl)',
        boxShadow: 'var(--shadow-sm)',
        transition: 'box-shadow 0.2s, transform 0.2s',
        ...style,
      }}
    >
      {children}
    </div>
  )
}
