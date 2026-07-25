export interface BoundaryImport {
  source: 'geojson'
  label: string
  coordinateMode: 'wgs84' | 'local-meters'
  areaSqM: number
  envelopeAreaSqM: number
  widthM: number
  heightM: number
}

export function normalizeBoundaryImport(value: unknown): BoundaryImport | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const validNumber = (field: string) => typeof raw[field] === 'number' && Number.isFinite(raw[field]) && raw[field] > 0 ? raw[field] : null
  const areaSqM = validNumber('areaSqM')
  const envelopeAreaSqM = validNumber('envelopeAreaSqM')
  const widthM = validNumber('widthM')
  const heightM = validNumber('heightM')
  if (raw.source !== 'geojson' || typeof raw.label !== 'string' || (raw.coordinateMode !== 'wgs84' && raw.coordinateMode !== 'local-meters') || !areaSqM || !envelopeAreaSqM || !widthM || !heightM) return null
  return { source: 'geojson', label: raw.label.slice(0, 160), coordinateMode: raw.coordinateMode, areaSqM, envelopeAreaSqM, widthM, heightM }
}

type Position = [number, number]
type PolygonCandidate = { ring: Position[]; label?: string; coordinateMode?: 'local-meters' }

function isPosition(value: unknown): value is Position {
  return Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number' && Number.isFinite(value[0]) && typeof value[1] === 'number' && Number.isFinite(value[1])
}

function ringFrom(value: unknown): Position[] | null {
  if (!Array.isArray(value)) return null
  const points = value.filter(isPosition).map(([x, y]) => [x, y] as Position)
  return points.length >= 3 ? points : null
}

function readGeometry(value: unknown, label?: string, coordinateMode?: 'local-meters'): PolygonCandidate[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const geometry = value as { type?: unknown; coordinates?: unknown; geometries?: unknown }
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const ring = ringFrom(geometry.coordinates[0])
    return ring ? [{ ring, label, coordinateMode }] : []
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates.flatMap((polygon) => {
      const ring = Array.isArray(polygon) ? ringFrom(polygon[0]) : null
      return ring ? [{ ring, label, coordinateMode }] : []
    })
  }
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    return geometry.geometries.flatMap((item) => readGeometry(item, label, coordinateMode))
  }
  return []
}

function candidatesFrom(value: unknown): PolygonCandidate[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const root = value as { type?: unknown; geometry?: unknown; features?: unknown; properties?: unknown }
  if (root.type === 'Feature') {
    const properties = root.properties && typeof root.properties === 'object' && !Array.isArray(root.properties)
      ? root.properties as Record<string, unknown>
      : {}
    const label = String(properties.name || properties.title || '')
    const coordinateMode = properties.coordinateMode === 'local-meters' ? 'local-meters' : undefined
    return readGeometry(root.geometry, label || undefined, coordinateMode)
  }
  if (root.type === 'FeatureCollection' && Array.isArray(root.features)) {
    return root.features.flatMap((feature) => candidatesFrom(feature))
  }
  return readGeometry(root)
}

function polygonArea(points: Position[]): number {
  let area = 0
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index]
    const [x2, y2] = points[(index + 1) % points.length]
    area += x1 * y2 - x2 * y1
  }
  return Math.abs(area) / 2
}

function toMeters(points: Position[], forcedMode?: 'local-meters'): { points: Position[]; mode: BoundaryImport['coordinateMode'] } {
  if (forcedMode === 'local-meters') return { points, mode: 'local-meters' }
  const wgs84 = points.every(([longitude, latitude]) => Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)
  if (!wgs84) return { points, mode: 'local-meters' }

  const originLongitude = points.reduce((sum, [longitude]) => sum + longitude, 0) / points.length
  const originLatitude = points.reduce((sum, [, latitude]) => sum + latitude, 0) / points.length
  const metersPerDegreeLatitude = 111_320
  const metersPerDegreeLongitude = Math.cos(originLatitude * Math.PI / 180) * metersPerDegreeLatitude
  return {
    mode: 'wgs84',
    points: points.map(([longitude, latitude]) => [
      (longitude - originLongitude) * metersPerDegreeLongitude,
      (latitude - originLatitude) * metersPerDegreeLatitude,
    ]),
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Reads the largest outer polygon. This deliberately returns only the planning envelope;
 * the main studio still uses a rectangular placement model and must not claim exact parcel fit.
 */
export function parseGeoJsonBoundary(raw: string): BoundaryImport {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Не удалось прочитать JSON-файл контура.')
  }

  const candidates = candidatesFrom(parsed)
  if (candidates.length === 0) throw new Error('В GeoJSON не найден Polygon или MultiPolygon.')

  const measured = candidates.map((candidate) => ({ ...candidate, meters: toMeters(candidate.ring, candidate.coordinateMode) }))
  const largest = measured.reduce((current, candidate) => polygonArea(candidate.meters.points) > polygonArea(current.meters.points) ? candidate : current)
  const xs = largest.meters.points.map(([x]) => x)
  const ys = largest.meters.points.map(([, y]) => y)
  const widthM = Math.max(...xs) - Math.min(...xs)
  const heightM = Math.max(...ys) - Math.min(...ys)
  const areaSqM = polygonArea(largest.meters.points)
  if (!Number.isFinite(widthM) || !Number.isFinite(heightM) || widthM <= 0 || heightM <= 0 || areaSqM <= 0) {
    throw new Error('Контур не содержит измеримой площади.')
  }

  return {
    source: 'geojson',
    label: largest.label || 'Контур из GeoJSON',
    coordinateMode: largest.meters.mode,
    areaSqM: round(areaSqM),
    envelopeAreaSqM: round(widthM * heightM),
    widthM: round(widthM),
    heightM: round(heightM),
  }
}
