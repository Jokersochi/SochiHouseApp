import fs from 'fs'
import path from 'path'

export interface SiteParams {
  site: { width: number; depth: number }
  house: { width: number; depth: number }
}

function rect(x: number, y: number, w: number, h: number, stroke = '#222', fill = 'none') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${fill}" stroke-width="1"/>`
}

export function generateSiteSVG(outPath: string, params: SiteParams) {
  const margin = 20
  const scale = 10 // pixels per meter
  const sw = params.site.width * scale
  const sd = params.site.depth * scale
  const hw = params.house.width * scale
  const hd = params.house.depth * scale
  const poolW = Math.min(hw, 10) * scale
  const poolH = 4 * scale
  const rawSiteY = margin
  const rawHouseY = rawSiteY + (sd - hd) / 2
  const rawPoolY = rawHouseY - poolH - 10
  const rawPoolLabelY = rawPoolY - 4
  const topShift = Math.max(0, 18 - rawPoolLabelY)

  const width = sw + margin * 2
  const height = sd + margin * 2 + topShift

  const houseX = margin + (sw - hw) / 2
  const siteY = rawSiteY + topShift
  const houseY = rawHouseY + topShift

  const svg = []
  svg.push(`<?xml version="1.0" encoding="UTF-8"?>`)
  svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`)
  svg.push(`<style>text{font-family: Arial, sans-serif; font-size:12px}</style>`)
  svg.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`)
  svg.push(rect(margin, siteY, sw, sd, '#666'))
  svg.push(`<text x="${margin+4}" y="${siteY+14}">Участок ${params.site.width}×${params.site.depth} м</text>`)
  svg.push(rect(houseX, houseY, hw, hd, '#111', '#f7f7f7'))
  svg.push(`<text x="${houseX+6}" y="${houseY+14}">Дом ${params.house.width}×${params.house.depth} м</text>`)

  // Shift the whole diagram down if the pool label would otherwise fall outside the viewBox.
  const poolX = houseX + (hw - poolW) / 2
  const poolY = rawPoolY + topShift
  svg.push(rect(poolX, poolY, poolW, poolH, '#1e90ff', '#ccecff'))
  svg.push(`<text x="${poolX}" y="${poolY-4}">Бассейн</text>`)

  svg.push(`</svg>`)

  fs.writeFileSync(outPath, svg.join('\n'), 'utf8')
  return outPath
}
