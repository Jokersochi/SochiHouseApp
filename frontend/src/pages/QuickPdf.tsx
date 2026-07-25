import React, { useState } from 'react'
import axios from 'axios'
import { apiPath } from '../lib/apiUrl'

export function QuickPdf() {
  const [siteWidth, setSiteWidth] = useState(29)
  const [siteDepth, setSiteDepth] = useState(16)
  const [houseW, setHouseW] = useState(10)
  const [houseD, setHouseD] = useState(16)
  const [message, setMessage] = useState('')

  const handleGenerate = async () => {
    setMessage('Запрос на генерацию отправлен...')
    try {
      const base = apiPath('')
      const url = base ? `${base}/api/generate-pdf` : '/api/generate-pdf'
      const res = await axios.post(url, {
        site: { width: siteWidth, depth: siteDepth },
        house: { width: houseW, depth: houseD },
      })
      setMessage('Готово: ' + (res.data?.file || 'OK'))
    } catch (e: unknown) {
      const err = e as { message?: string }
      setMessage('Ошибка: ' + (err.message || String(e)))
    }
  }

  const releasesBase = apiPath('') || ''
  const pdfUrl = releasesBase ? `${releasesBase}/releases/SOCHI_HOUSE_PROJECT_v1.0.pdf` : '/releases/SOCHI_HOUSE_PROJECT_v1.0.pdf'
  const svgUrl = releasesBase ? `${releasesBase}/releases/site_plan.svg` : '/releases/site_plan.svg'

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 48 }}>
      <h1 style={{ marginBottom: 8 }}>Быстрый PDF</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 32 }}>
        Черновик PDF с бэкенда. Для полной студии откройте «Студия».
      </p>
      <div
        className="ds-section"
        style={{ background: 'var(--bg-card)', padding: 32, borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Участок, ширина (м)</span>
            <input
              type="number"
              className="ds-input"
              value={siteWidth}
              onChange={(e) => setSiteWidth(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Участок, глубина (м)</span>
            <input
              type="number"
              className="ds-input"
              value={siteDepth}
              onChange={(e) => setSiteDepth(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Дом, ширина (м)</span>
            <input
              type="number"
              className="ds-input"
              value={houseW}
              onChange={(e) => setHouseW(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Дом, глубина (м)</span>
            <input
              type="number"
              className="ds-input"
              value={houseD}
              onChange={(e) => setHouseD(Number(e.target.value))}
            />
          </label>
        </div>
        <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
          <button type="button" className="ds-btn ds-btn-primary" onClick={handleGenerate}>
            Сгенерировать PDF (черновик)
          </button>
        </div>
        <p style={{ marginTop: 16, color: 'var(--text-secondary)' }}>{message}</p>
        {message.startsWith('Готово') && (
          <div style={{ marginTop: 24 }}>
            <a href={pdfUrl} target="_blank" rel="noreferrer" className="ds-link">
              Скачать PDF
            </a>
            <div style={{ marginTop: 16 }}>
              <h3 style={{ marginBottom: 12 }}>Предпросмотр генплана</h3>
              <iframe
                src={svgUrl}
                style={{ width: '100%', height: 300, border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)' }}
                title="site-plan"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
