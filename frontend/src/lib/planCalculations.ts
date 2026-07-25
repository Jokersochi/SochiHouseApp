export interface Offsets {
  front: number
  back: number
  left: number
  right: number
}

export interface PlanGeometry {
  houseX: number
  houseY: number
  poolWm: number
  poolHm: number
  poolX: number
  poolY: number
  parkX: number
  parkY: number
  parkW: number
  parkH: number
  houseFits: boolean
  poolFits: boolean
  parkingFits: boolean
  warnings: string[]
}

const POOL_WM = 4
const POOL_HM = 8
const STALL_W = 2.6
const STALL_H = 5
const GAP = 1

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function fitsInUsableArea(rect: Rect, usable: Rect, occupied: Rect[]): boolean {
  const inside =
    rect.x >= usable.x &&
    rect.y >= usable.y &&
    rect.x + rect.w <= usable.x + usable.w &&
    rect.y + rect.h <= usable.y + usable.h
  return inside && !occupied.some((item) => overlaps(rect, item))
}

function findPlacement(itemW: number, itemH: number, house: Rect, usable: Rect, occupied: Rect[]): Rect | null {
  const candidates: Rect[] = [
    { x: house.x + house.w + GAP, y: Math.max(usable.y, house.y + 1), w: itemW, h: itemH },
    { x: house.x + house.w + GAP, y: usable.y + usable.h - itemH, w: itemW, h: itemH },
    { x: house.x - GAP - itemW, y: Math.max(usable.y, house.y + 1), w: itemW, h: itemH },
    { x: house.x - GAP - itemW, y: usable.y + usable.h - itemH, w: itemW, h: itemH },
    { x: Math.max(usable.x, house.x + 1), y: house.y - GAP - itemH, w: itemW, h: itemH },
    { x: Math.max(usable.x, house.x + 1), y: house.y + house.h + GAP, w: itemW, h: itemH },
  ]
  return candidates.find((candidate) => fitsInUsableArea(candidate, usable, occupied)) ?? null
}

export function computePlan(
  plotW: number,
  plotH: number,
  houseW: number,
  houseH: number,
  offs: Offsets,
  poolEnabled: boolean,
  parkingEnabled: boolean
): PlanGeometry {
  const houseX = offs.left
  const houseY = offs.front
  const usable: Rect = {
    x: offs.left,
    y: offs.front,
    w: Math.max(0, plotW - offs.left - offs.right),
    h: Math.max(0, plotH - offs.front - offs.back),
  }
  const house: Rect = { x: houseX, y: houseY, w: houseW, h: houseH }
  const houseFits = fitsInUsableArea(house, usable, [])
  const warnings: string[] = []
  const occupied: Rect[] = houseFits ? [house] : []

  let pool: Rect | null = null
  if (poolEnabled) {
    if (!houseFits) {
      warnings.push('Сначала поместите дом в доступную зону участка — бассейн не размещён.')
    } else {
      pool = findPlacement(POOL_WM, POOL_HM, house, usable, occupied)
      if (pool) occupied.push(pool)
      else warnings.push('Для бассейна 4×8 м не хватает свободной зоны без пересечений.')
    }
  }

  let parking: Rect | null = null
  if (parkingEnabled) {
    if (!houseFits) {
      warnings.push('Сначала поместите дом в доступную зону участка — парковка не размещена.')
    } else {
      parking = findPlacement(STALL_W * 2 + 0.4, STALL_H, house, usable, occupied)
      if (parking) occupied.push(parking)
      else warnings.push('Для парковки на 2 авто не хватает свободной зоны без пересечений.')
    }
  }

  return {
    houseX,
    houseY,
    poolWm: POOL_WM,
    poolHm: POOL_HM,
    poolX: pool?.x ?? 0,
    poolY: pool?.y ?? 0,
    parkX: parking?.x ?? 0,
    parkY: parking?.y ?? 0,
    parkW: parking?.w ?? 0,
    parkH: parking?.h ?? 0,
    houseFits,
    poolFits: Boolean(pool),
    parkingFits: Boolean(parking),
    warnings,
  }
}

export function validateParams(
  plotW: number,
  plotH: number,
  houseW: number,
  houseH: number,
  offs: Offsets,
  floors: number,
  floorH: number
): string[] {
  const errs: string[] = []
  if (houseW > plotW - offs.left - offs.right) errs.push('Дом шире доступной зоны участка')
  if (houseH > plotH - offs.front - offs.back) errs.push('Дом длиннее доступной зоны участка')
  if (floors < 1) errs.push('Минимум 1 этаж')
  if (floorH < 2.5) errs.push('Высота этажа слишком мала для жилого дома')
  return errs
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function formatMeters(n: number): string {
  return `${Number(n).toFixed(2)} м`
}

export function getScale(plotW: number): number {
  const base = 12
  const maxW = 920
  return Math.min(base, maxW / plotW)
}
