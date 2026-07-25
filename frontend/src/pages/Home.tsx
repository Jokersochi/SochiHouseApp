import React, { useState } from 'react'
import axios from 'axios'
import { apiPath } from '../lib/apiUrl'

export function Home() {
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
    <div className="app">
      <header>
        <h1>Sochi House Project</h1>
        <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>
          Быстрый черновик PDF с бэкенда · для полной студии откройте «Студия проектирования»
        </p>
      </header>
      <main>
        <section className="form">
          <label>
            Участок, ширина (м)
            <input type="number" value={siteWidth} onChange={(e) => setSiteWidth(Number(e.target.value))} />
          </label>
          <label>
            Участок, глубина (м)
            <input type="number" value={siteDepth} onChange={(e) => setSiteDepth(Number(e.target.value))} />
          </label>
          <label>
            Дом, ширина (м)
            <input type="number" value={houseW} onChange={(e) => setHouseW(Number(e.target.value))} />
          </label>
          <label>
            Дом, глубина (м)
            <input type="number" value={houseD} onChange={(e) => setHouseD(Number(e.target.value))} />
          </label>
          <div className="actions">
            <button onClick={handleGenerate}>Сгенерировать PDF (черновик)</button>
          </div>
          <p className="message">{message}</p>
          {message.startsWith('Готово') && (
            <div style={{ gridColumn: '1 / -1' }}>
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="ds-link">
                Скачать PDF
              </a>
              <div style={{ marginTop: 12 }}>
                <h3>Предпросмотр генплана</h3>
                <iframe
                  src={svgUrl}
                  style={{ width: '100%', height: 300, border: '1px solid #ddd', borderRadius: 8 }}
                  title="site-plan"
                />
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
