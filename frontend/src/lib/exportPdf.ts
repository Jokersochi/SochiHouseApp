import type { jsPDF } from 'jspdf'
import type { BoundaryImport } from './geoJsonBoundary'
import type { ProjectReadiness } from './projectReadiness'

export interface PromptItem {
  goal: string
  prompt: string
  params: Record<string, string>
}

export interface ExportPdfParams {
  location: string
  plotW: number
  plotH: number
  houseW: number
  houseH: number
  floors: number
  floorH: number
  style: string
  materials: string
  version: string
  notes: string
  author: string
  prompts: PromptItem[]
  svgElement: SVGElement | null
  canvasDataUrl: string | null
  readiness: ProjectReadiness
  boundaryImport: BoundaryImport | null
}

function writeWrapped(doc: jsPDF, text: string, x: number, y: number, width: number, lineHeight = 12): number {
  const lines = doc.splitTextToSize(text, width)
  doc.text(lines, x, y)
  return y + lines.length * lineHeight
}

export async function exportPdf(params: ExportPdfParams): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' }) as jsPDF
  doc.setFontSize(18)
  doc.text('SOCHI_HOUSE_PROJECT', 40, 40)
  doc.setFontSize(11)
  doc.text(`Локация: ${params.location}`, 40, 60)
  doc.text(
    `Участок: ${params.plotW}×${params.plotH} м | Дом: ${params.houseH}×${params.houseW} м | Этажей: ${params.floors} × ${params.floorH} м`,
    40,
    76
  )
  doc.text(`Стиль: ${params.style} | Материалы: ${params.materials}`, 40, 92)

  if (params.svgElement) {
    const svgStr = new XMLSerializer().serializeToString(params.svgElement)
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()
    await new Promise<void>((res) => {
      img.onload = () => res()
      img.src = url
    })
    const w = 560
    const h = (img.height / img.width) * w
    doc.text('2D‑План участка', 40, 130)
    doc.addImage(img, 'PNG', 40, 140, w, h)
    URL.revokeObjectURL(url)
  }

  if (params.canvasDataUrl) {
    doc.text('3D‑Предпросмотр', 620, 130)
    doc.addImage(params.canvasDataUrl, 'PNG', 620, 140, 560, 315)
  }

  doc.addPage()
  let y = 48
  doc.setFontSize(18)
  doc.text('Паспорт эскиза · Сочи', 40, y)
  y += 24
  doc.setFontSize(11)
  doc.text(`Готовность к следующему шагу: ${params.readiness.score}/100 · исходные данные: ${params.readiness.sourceProgress.available}/${params.readiness.sourceProgress.total} отмечено полученным`, 40, y)
  y += 20
  y = writeWrapped(doc, params.readiness.summary, 40, y, 1100, 14) + 12

  if (params.boundaryImport) {
    const boundary = params.boundaryImport
    const mismatch = Math.max(0, (1 - boundary.areaSqM / boundary.envelopeAreaSqM) * 100).toFixed(0)
    doc.setFontSize(10)
    y = writeWrapped(doc, `GeoJSON: ${boundary.label}; площадь контура ${boundary.areaSqM.toFixed(0)} м²; планировочный конверт ${boundary.widthM} × ${boundary.heightM} м; разница площади ${mismatch}%.`, 40, y, 1100) + 10
  }

  doc.setFontSize(12)
  doc.text('Проверки и ограничения', 40, y)
  y += 18
  doc.setFontSize(10)
  params.readiness.checks.forEach((check) => {
    const prefix = check.state === 'ready' ? 'Готово' : 'Внимание'
    doc.setFont('helvetica', 'bold')
    doc.text(`${prefix} · ${check.label}`, 40, y)
    doc.setFont('helvetica', 'normal')
    y = writeWrapped(doc, check.detail, 180, y, 960) + 8
  })

  y += 4
  doc.setFontSize(12)
  doc.text('Следующие шаги', 40, y)
  y += 18
  doc.setFontSize(10)
  params.readiness.nextSteps.forEach((step, index) => {
    y = writeWrapped(doc, `${index + 1}. ${step}`, 40, y, 1100) + 5
  })
  doc.setFontSize(9)
  writeWrapped(doc, 'Этот документ — концептуальный пакет. Он не подтверждает соответствие нормам, границам, ГПЗУ, инженерным условиям или строительную готовность без проверки профильным специалистом.', 40, Math.min(y + 14, 790), 1100, 11)

  doc.addPage()
  y = 48
  doc.setFontSize(12)
  doc.text('Промты для ИИ‑рендеров (1–5):', 40, y)
  y += 16
  doc.setFontSize(9)
  params.prompts.forEach((p, i) => {
    if (y > 740) {
      doc.addPage()
      y = 48
      doc.setFontSize(12)
      doc.text('Промты для ИИ‑рендеров (продолжение):', 40, y)
      y += 16
      doc.setFontSize(9)
    }
    const lines = doc.splitTextToSize(`${i + 1}) ${p.goal}: ${p.prompt}`, 1120)
    doc.text(lines, 40, y)
    y += lines.length * 11 + 8
  })
  if (y > 740) {
    doc.addPage()
    y = 48
  }
  doc.setFontSize(11)
  doc.text('Версионирование:', 40, y + 10)
  const table = [
    ['Версия', 'Дата', 'Изменения', 'Автор'],
    [params.version, new Date().toLocaleDateString(), params.notes, params.author],
  ]
  let ty = y + 26
  for (const row of table) {
    row.forEach((cell, c) => doc.text(String(cell), 40 + c * 220, ty))
    ty += 18
  }
  doc.save(`SOCHI_HOUSE_PROJECT_${params.version.replace(/\./g, '_')}.pdf`)
}
