import type { PlanGeometry } from './planCalculations'

function lwpoly(x: number, y: number, w: number, h: number, layer = '0'): string {
  return `0\nLWPOLYLINE\n8\n${layer}\n90\n4\n70\n1\n10\n${x}\n20\n${y}\n10\n${x + w}\n20\n${y}\n10\n${x + w}\n20\n${y + h}\n10\n${x}\n20\n${y + h}\n`
}

const header = `0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n`
const footer = `0\nENDSEC\n0\nSECTION\n2\nOBJECTS\n0\nENDSEC\n0\nEOF\n`

export function buildDxf(
  plotW: number,
  plotH: number,
  houseW: number,
  houseH: number,
  plan: PlanGeometry,
  poolEnabled: boolean,
  parkingEnabled: boolean,
  version: string
): { blob: Blob; filename: string } {
  const yFlip = (y: number, h = 0) => plotH - y - h
  const R: string[] = []
  R.push(lwpoly(0, 0, plotW, plotH, 'PLOT'))
  R.push(lwpoly(plan.houseX, yFlip(plan.houseY, houseH), houseW, houseH, 'HOUSE'))
  if (poolEnabled) R.push(lwpoly(plan.poolX, yFlip(plan.poolY, plan.poolHm), 4, 8, 'POOL'))
  if (parkingEnabled) R.push(lwpoly(plan.parkX, yFlip(plan.parkY, plan.parkH), plan.parkW, plan.parkH, 'PARKING'))
  const dxf = header + R.join('') + footer
  const blob = new Blob([dxf], { type: 'application/dxf' })
  const filename = `SOCHI_HOUSE_${version.replace(/\./g, '_')}.dxf`
  return { blob, filename }
}
