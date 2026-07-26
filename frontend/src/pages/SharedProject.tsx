import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createSharedProjectComment, createSharedProjectDecision, getSharedProject, type ProjectFull } from '../api/client'
import { computePlan, formatMeters, getScale, type Offsets } from '../lib/planCalculations'
import { assessProjectReadiness, normalizeSiteReadiness, type FacadeOrientation, type SiteProfile } from '../lib/projectReadiness'

const fallbackOffsets: Offsets = { front: 3, back: 3, left: 3, right: 3 }

function numberValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function offsetsValue(value: unknown): Offsets {
  if (!value || typeof value !== 'object') return fallbackOffsets
  const raw = value as Record<string, unknown>
  return {
    front: numberValue(raw.front, fallbackOffsets.front),
    back: numberValue(raw.back, fallbackOffsets.back),
    left: numberValue(raw.left, fallbackOffsets.left),
    right: numberValue(raw.right, fallbackOffsets.right),
  }
}

function buildProjectDetails(payload: Record<string, unknown>) {
  const plotW = numberValue(payload.plotW, 29)
  const plotH = numberValue(payload.plotH, 16)
  const houseW = numberValue(payload.houseW, 16)
  const houseH = numberValue(payload.houseH, 10)
  const floors = numberValue(payload.floors, 1)
  const offs = offsetsValue(payload.offs)
  const poolEnabled = typeof payload.poolEnabled === 'boolean' ? payload.poolEnabled : true
  const parkingEnabled = typeof payload.parkingEnabled === 'boolean' ? payload.parkingEnabled : false
  const siteProfile: SiteProfile = payload.siteProfile === 'foothills' ? 'foothills' : 'coast'
  const facadeOrientation: FacadeOrientation = ['north', 'east', 'south', 'west'].includes(String(payload.facadeOrientation))
    ? (payload.facadeOrientation as FacadeOrientation)
    : 'south'
  const siteReadiness = normalizeSiteReadiness(payload.siteReadiness)
  const plan = computePlan(plotW, plotH, houseW, houseH, offs, poolEnabled, parkingEnabled)
  const readiness = assessProjectReadiness({ plotW, plotH, houseW, houseH, floors, poolEnabled, parkingEnabled, siteProfile, facadeOrientation, plan, siteReadiness })
  return {
    plotW,
    plotH,
    houseW,
    houseH,
    floors,
    plan,
    readiness,
    poolEnabled: poolEnabled && plan.poolFits,
    parkingEnabled: parkingEnabled && plan.parkingFits,
    location: typeof payload.location === 'string' ? payload.location : 'Сочи, Россия',
    style: typeof payload.style === 'string' ? payload.style : 'Концепция дома',
  }
}

export function SharedProject() {
  const { token } = useParams()
  const [project, setProject] = useState<ProjectFull | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [authorName, setAuthorName] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [planPoint, setPlanPoint] = useState<{ x: number; y: number } | null>(null)
  const [commentError, setCommentError] = useState<string | null>(null)
  const [commentNotice, setCommentNotice] = useState<string | null>(null)
  const [isSendingComment, setIsSendingComment] = useState(false)
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const [decision, setDecision] = useState<'approved' | 'needs_revision'>('approved')
  const [decisionNote, setDecisionNote] = useState('')
  const [decisionError, setDecisionError] = useState<string | null>(null)
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null)
  const [isSendingDecision, setIsSendingDecision] = useState(false)
  const [activeRevisionId, setActiveRevisionId] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setError('Ссылка на проект неполная.')
      setLoading(false)
      return
    }
    getSharedProject(token)
      .then((result) => {
        if (!result) setError('Эта ссылка недействительна или доступ к проекту закрыт.')
        else {
          setProject(result)
          setActiveRevisionId(null)
        }
      })
      .catch(() => setError('Не удалось открыть проект. Попробуйте ещё раз позже.'))
      .finally(() => setLoading(false))
  }, [token])

  const handleCommentSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!token || !commentBody.trim()) return
    if (!privacyAccepted) {
      setCommentError('Подтвердите ознакомление с обработкой данных перед отправкой.')
      return
    }

    setIsSendingComment(true)
    setCommentError(null)
    setCommentNotice(null)
    try {
      await createSharedProjectComment(token, {
        authorName: authorName.trim() || undefined,
        body: commentBody.trim(),
        planPoint: planPoint || undefined,
        revisionId: activeRevisionId || undefined,
        privacyAccepted: true,
      })
      setCommentBody('')
      setPlanPoint(null)
      setCommentNotice('Замечание отправлено автору проекта.')
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : ''
      setCommentError(message === 'RATE_LIMITED' ? 'Слишком много сообщений. Попробуйте снова через несколько минут.' : 'Не удалось отправить сообщение. Проверьте ссылку и попробуйте ещё раз.')
    } finally {
      setIsSendingComment(false)
    }
  }

  const handleDecisionSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!token) return
    if (!privacyAccepted) {
      setDecisionError('Подтвердите ознакомление с обработкой данных перед отправкой.')
      return
    }

    setIsSendingDecision(true)
    setDecisionError(null)
    setDecisionNotice(null)
    try {
      await createSharedProjectDecision(token, {
        decision,
        authorName: authorName.trim() || undefined,
        note: decisionNote.trim() || undefined,
        revisionId: activeRevisionId || undefined,
        privacyAccepted: true,
      })
      setDecisionNote('')
      setDecisionNotice(decision === 'approved' ? 'Ваше решение «Подходит» отправлено автору проекта.' : 'Запрос на доработку отправлен автору проекта.')
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : ''
      setDecisionError(message === 'RATE_LIMITED' ? 'Слишком много ответов. Попробуйте снова через несколько минут.' : 'Не удалось отправить решение. Проверьте ссылку и попробуйте ещё раз.')
    } finally {
      setIsSendingDecision(false)
    }
  }

  const conceptOptions = useMemo(() => {
    if (!project) return []
    return [
      {
        revisionId: null,
        label: 'Текущий вариант',
        payload: project.payload,
        details: buildProjectDetails(project.payload),
      },
      ...(project.sharedOptions || []).map((option) => ({
        revisionId: option.revisionId,
        label: `Версия ${option.revisionNumber}${option.label ? ` · ${option.label}` : ''}`,
        payload: option.payload,
        details: buildProjectDetails(option.payload),
      })),
    ]
  }, [project])
  const activeOption = conceptOptions.find((option) => option.revisionId === activeRevisionId) || conceptOptions[0]
  const details = activeOption?.details || null

  if (loading) return <div style={{ maxWidth: 760, margin: '0 auto', padding: 48, textAlign: 'center' }}>Открываем проект…</div>
  if (error || !project || !details) return <div style={{ maxWidth: 760, margin: '0 auto', padding: 48, textAlign: 'center' }}><h1>Проект недоступен</h1><p style={{ color: 'var(--text-secondary)' }}>{error}</p><Link to="/" className="ds-btn ds-btn-primary" style={{ display: 'inline-block', marginTop: 16, textDecoration: 'none' }}>На главную</Link></div>

  const scale = getScale(details.plotW)
  const handlePlanPointSelect = (event: React.MouseEvent<SVGSVGElement>) => {
    const svg = event.currentTarget
    const rect = svg.getBoundingClientRect()
    const svgX = (event.clientX - rect.left) * ((details.plotW * scale + 64) / rect.width)
    const svgY = (event.clientY - rect.top) * ((details.plotH * scale + 64) / rect.height)
    const planX = svgX - 32
    const planY = svgY - 32
    const planWidth = details.plotW * scale
    const planHeight = details.plotH * scale
    if (planX < 0 || planY < 0 || planX > planWidth || planY > planHeight) return
    setPlanPoint({
      x: Math.round((planX / planWidth) * 1000) / 10,
      y: Math.round((planY / planHeight) * 1000) / 10,
    })
    setCommentNotice(null)
  }
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div><div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sochi House · клиентский просмотр</div><h1 style={{ margin: '4px 0' }}>{project.name}</h1><div style={{ color: 'var(--text-secondary)' }}>{details.location} · {details.style}</div></div>
        <div style={{ alignSelf: 'center', padding: '10px 14px', borderRadius: 12, background: details.readiness.score >= 90 ? '#f0fdf4' : '#fffbeb', color: details.readiness.score >= 90 ? '#047857' : '#b45309', fontWeight: 700 }}>Паспорт эскиза: {details.readiness.score}/100</div>
      </div>
      {conceptOptions.length > 1 && (
        <section className="ds-section" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ marginBottom: 5 }}>Сравните варианты</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>Выберите карточку: план, проверка и ваше решение ниже будут относиться именно к этому варианту.</p>
            </div>
            <div style={{ padding: '7px 10px', borderRadius: 999, background: '#ecfeff', color: '#0e7490', fontSize: 12, fontWeight: 700 }}>{conceptOptions.length} варианта</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginTop: 16 }}>
            {conceptOptions.map((option) => {
              const isActive = option.revisionId === activeRevisionId
              return (
                <button
                  key={option.revisionId || 'current'}
                  type="button"
                  onClick={() => {
                    setActiveRevisionId(option.revisionId)
                    setPlanPoint(null)
                    setCommentNotice(null)
                    setDecisionNotice(null)
                  }}
                  aria-pressed={isActive}
                  style={{
                    appearance: 'none',
                    textAlign: 'left',
                    padding: 14,
                    borderRadius: 14,
                    border: `2px solid ${isActive ? '#0f766e' : '#e2e8f0'}`,
                    background: isActive ? '#f0fdfa' : '#fff',
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ display: 'block', color: isActive ? '#0f766e' : '#334155' }}>{option.label}</strong>
                  <span style={{ display: 'block', marginTop: 8, color: '#64748b', fontSize: 13 }}>{option.details.houseW} × {option.details.houseH} м · {option.details.floors} эт.</span>
                  <span style={{ display: 'block', marginTop: 3, color: '#64748b', fontSize: 13 }}>{option.details.readiness.totalFloorArea.toFixed(0)} м² · паспорт {option.details.readiness.score}/100</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 24 }}>
        <div className="ds-section"><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Участок</div><strong>{formatMeters(details.plotW)} × {formatMeters(details.plotH)}</strong></div>
        <div className="ds-section"><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Дом</div><strong>{formatMeters(details.houseW)} × {formatMeters(details.houseH)} · {details.floors} эт.</strong></div>
        <div className="ds-section"><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Суммарная площадь этажей</div><strong>{details.readiness.totalFloorArea.toFixed(0)} м²</strong></div>
      </div>
      <section className="ds-section">
        <h2>План участка · {activeOption?.label || 'Текущий вариант'}</h2>
        <p style={{ margin: '0 0 10px', color: 'var(--text-secondary)', fontSize: 14 }}>Нажмите на участок, чтобы привязать замечание к конкретному месту этого варианта.</p>
        <div style={{ overflow: 'auto', paddingBottom: 8 }}><svg width={details.plotW * scale + 64} height={details.plotH * scale + 64} onClick={handlePlanPointSelect} aria-label="План участка: нажмите, чтобы отметить место для комментария" style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', cursor: 'crosshair' }}><g transform="translate(32,32)"><rect width={details.plotW * scale} height={details.plotH * scale} fill="#f8fafc" stroke="#cbd5e1" /><rect x={details.plan.houseX * scale} y={details.plan.houseY * scale} width={details.houseW * scale} height={details.houseH * scale} fill="#e2e8f0" stroke="#334155" /><text x={(details.plan.houseX + details.houseW / 2) * scale} y={(details.plan.houseY + details.houseH / 2) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={12}>Дом</text>{details.poolEnabled && <g><rect x={details.plan.poolX * scale} y={details.plan.poolY * scale} width={details.plan.poolWm * scale} height={details.plan.poolHm * scale} fill="#bae6fd" stroke="#0284c7" /><text x={(details.plan.poolX + 2) * scale} y={(details.plan.poolY + 4) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#075985">Бассейн</text></g>}{details.parkingEnabled && <g><rect x={details.plan.parkX * scale} y={details.plan.parkY * scale} width={details.plan.parkW * scale} height={details.plan.parkH * scale} fill="#e5e7eb" stroke="#6b7280" /><text x={(details.plan.parkX + details.plan.parkW / 2) * scale} y={(details.plan.parkY + details.plan.parkH / 2) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={11}>Парковка ×2</text></g>}{planPoint && <g pointerEvents="none"><circle cx={(planPoint.x / 100) * details.plotW * scale} cy={(planPoint.y / 100) * details.plotH * scale} r="9" fill="#ea580c" fillOpacity="0.18" stroke="#c2410c" strokeWidth="2" /><path d={`M ${(planPoint.x / 100) * details.plotW * scale - 6} ${(planPoint.y / 100) * details.plotH * scale} h 12 M ${(planPoint.x / 100) * details.plotW * scale} ${(planPoint.y / 100) * details.plotH * scale - 6} v 12`} stroke="#c2410c" strokeWidth="2" /></g>}</g></svg></div>
      </section>
      <section className="ds-section" style={{ marginTop: 20 }}><h2>Что проверено</h2><div style={{ display: 'grid', gap: 8 }}>{details.readiness.checks.map((check) => <div key={check.label} style={{ padding: 10, borderRadius: 10, background: check.state === 'ready' ? '#f0fdf4' : '#fffbeb' }}><strong>{check.label}</strong><div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{check.detail}</div></div>)}</div><p style={{ marginBottom: 0, fontSize: 12, color: 'var(--text-muted)' }}>Концептуальный просмотр: перед строительством необходимы проверка участка, инженерные изыскания и работа с профильным специалистом.</p></section>
      <section className="ds-section" style={{ marginTop: 20 }}>
        <h2>Вопросы и обратная связь</h2>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>Оставьте замечание или вопрос — автор проекта увидит его в своей Студии. История обратной связи не показывается другим получателям ссылки.</p>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, maxWidth: 680, marginBottom: 14, padding: 12, borderRadius: 10, background: '#f8fafc', color: '#475569', fontSize: 13, lineHeight: 1.45 }}>
          <input type="checkbox" checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} style={{ marginTop: 3 }} />
          <span>Я ознакомился(ась) с пилотным описанием обработки данных и понимаю, что имя и текст ответа сохранятся у владельца проекта. <Link to="/privacy" target="_blank" rel="noreferrer">Открыть описание данных</Link>.</span>
        </label>
        <form onSubmit={handleDecisionSubmit} style={{ display: 'grid', gap: 10, maxWidth: 680, padding: 14, marginBottom: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <strong>Решение по варианту «{activeOption?.label || 'Текущий вариант'}»</strong>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="radio" checked={decision === 'approved'} onChange={() => setDecision('approved')} name="decision" />Подходит</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="radio" checked={decision === 'needs_revision'} onChange={() => setDecision('needs_revision')} name="decision" />Нужна доработка</label>
          </div>
          <label style={{ display: 'grid', gap: 4 }}>Ваше имя (необязательно)
            <input value={authorName} onChange={(event) => setAuthorName(event.target.value)} maxLength={80} className="ds-input" autoComplete="name" />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>Краткое пояснение (необязательно)
            <textarea value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} maxLength={1000} rows={2} className="ds-input" />
          </label>
          {decisionError && <div role="alert" style={{ color: '#b91c1c', fontSize: 14 }}>{decisionError}</div>}
          {decisionNotice && <div role="status" style={{ color: '#047857', fontSize: 14 }}>{decisionNotice}</div>}
          <div><button type="submit" className="ds-btn ds-btn-teal" disabled={isSendingDecision || !privacyAccepted}>{isSendingDecision ? 'Отправляем…' : 'Отправить решение'}</button></div>
        </form>
        <form onSubmit={handleCommentSubmit} style={{ display: 'grid', gap: 10, maxWidth: 680 }}>
          <div style={{ padding: 10, borderRadius: 10, background: planPoint ? '#fff7ed' : '#f8fafc', color: '#475569', fontSize: 13 }}>
            {planPoint ? <><strong style={{ color: '#c2410c' }}>Метка на плане:</strong> {planPoint.x}% × {planPoint.y}% <button type="button" className="ds-btn ds-btn-secondary" style={{ marginLeft: 8, padding: '4px 8px', fontSize: 12 }} onClick={() => setPlanPoint(null)}>Сбросить</button></> : 'Комментарий будет общим. Чтобы привязать его к зоне, нажмите на план выше.'}
          </div>
          <label style={{ display: 'grid', gap: 4 }}>Ваше имя (необязательно)
            <input value={authorName} onChange={(event) => setAuthorName(event.target.value)} maxLength={80} className="ds-input" autoComplete="name" />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>Ваш вопрос или замечание
            <textarea value={commentBody} onChange={(event) => setCommentBody(event.target.value)} minLength={2} maxLength={1000} required rows={4} className="ds-input" />
          </label>
          {commentError && <div role="alert" style={{ color: '#b91c1c', fontSize: 14 }}>{commentError}</div>}
          {commentNotice && <div role="status" style={{ color: '#047857', fontSize: 14 }}>{commentNotice}</div>}
          <div><button type="submit" className="ds-btn ds-btn-primary" disabled={isSendingComment || !commentBody.trim() || !privacyAccepted}>{isSendingComment ? 'Отправляем…' : 'Отправить сообщение'}</button></div>
        </form>
      </section>
    </div>
  )
}
