import PDFDocument from 'pdfkit'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { generateSiteSVG, SiteParams } from './svgGenerator'

function resolveUnicodeFontPath() {
  const windowsDir = process.env.WINDIR ?? 'C:\\Windows'
  const candidates = [
    path.join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans.ttf'),
    path.join(__dirname, '..', 'assets', 'fonts', 'NotoSans-Regular.ttf'),
    path.join(windowsDir, 'Fonts', 'arial.ttf'),
    path.join(windowsDir, 'Fonts', 'segoeui.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
    '/usr/share/fonts/opentype/noto/NotoSans-Regular.ttf',
    '/System/Library/Fonts/Supplemental/Arial Unicode.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
  ]

  return candidates.find((candidate) => fs.existsSync(candidate))
}

export async function generateSamplePDF(filePath: string, data: SiteParams) {
  return new Promise<string>(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A3', layout: 'landscape' })
      const stream = fs.createWriteStream(filePath)
      const unicodeFontPath = resolveUnicodeFontPath()
      doc.pipe(stream)

      if (unicodeFontPath) doc.font(unicodeFontPath)
      doc.fontSize(24).text('SOCHI HOUSE PROJECT — Concept', { align: 'center' })
      doc.moveDown()
      doc.fontSize(12).text('Auto-generated sample PDF for project. Parameters:')
      doc.moveDown()
      doc.fontSize(10).text(JSON.stringify(data, null, 2))

      // generate SVG, rasterize to PNG via sharp and embed image in PDF
      const releasesDir = path.join(__dirname, '..', 'releases')
      if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true })
      const tmpSvg = path.join(releasesDir, 'site_plan.svg')
      const tmpPng = path.join(releasesDir, 'site_plan.png')
      generateSiteSVG(tmpSvg, data)
      // rasterize svg -> png at 300 DPI equivalent by scaling
      await sharp(Buffer.from(fs.readFileSync(tmpSvg, 'utf8')))
        .resize({ width: 3500 })
        .png({ quality: 90 })
        .toFile(tmpPng)

      doc.addPage()
      if (unicodeFontPath) doc.font(unicodeFontPath)
      doc.fontSize(14).text(unicodeFontPath ? 'Генплан (изображение):' : 'Site plan (image):')
      doc.image(tmpPng, { fit: [700, 400], align: 'center' })

      doc.end()
      stream.on('finish', () => resolve(filePath))
      stream.on('error', reject)
    } catch (err) {
      reject(err)
    }
  })
}
