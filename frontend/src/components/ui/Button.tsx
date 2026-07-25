import React from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'teal' | 'cyan'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  children: React.ReactNode
}

const variantClass: Record<ButtonVariant, string> = {
  primary: 'ds-btn-primary',
  secondary: 'ds-btn-secondary',
  ghost: 'ds-btn-ghost',
  danger: 'ds-btn-rose',
  success: 'ds-btn-success',
  teal: 'ds-btn-teal',
  cyan: 'ds-btn-cyan',
}

export function Button({ variant = 'primary', children, className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`ds-btn ${variantClass[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  )
}
