import type { PlanGeometry } from './planCalculations'

export type SiteProfile = 'coast' | 'foothills'
export type FacadeOrientation = 'north' | 'east' | 'south' | 'west'
export type SiteInputStatus = 'unknown' | 'requested' | 'available'

export interface SiteReadiness {
  /** Private owner-only reference. It must never be sent in a public project view. */
  cadastralNumber: string
  boundaries: SiteInputStatus
  gpzu: SiteInputStatus
  topoSurvey: SiteInputStatus
  geology: SiteInputStatus
  utilities: SiteInputStatus
}

export function createSiteReadiness(): SiteReadiness {
  return {
    cadastralNumber: '',
    boundaries: 'unknown',
    gpzu: 'unknown',
    topoSurvey: 'unknown',
    geology: 'unknown',
    utilities: 'unknown',
  }
}

export function normalizeSiteReadiness(value: unknown): SiteReadiness {
  const fallback = createSiteReadiness()
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback
  const raw = value as Record<string, unknown>
  const readStatus = (key: Exclude<keyof SiteReadiness, 'cadastralNumber'>): SiteInputStatus =>
    raw[key] === 'requested' || raw[key] === 'available' ? raw[key] : 'unknown'

  return {
    cadastralNumber: typeof raw.cadastralNumber === 'string' ? raw.cadastralNumber.slice(0, 64) : '',
    boundaries: readStatus('boundaries'),
    gpzu: readStatus('gpzu'),
    topoSurvey: readStatus('topoSurvey'),
    geology: readStatus('geology'),
    utilities: readStatus('utilities'),
  }
}

export interface ProjectReadiness {
  score: number
  plotArea: number
  buildingArea: number
  totalFloorArea: number
  coveragePercent: number
  summary: string
  checks: { label: string; state: 'ready' | 'attention'; detail: string }[]
  nextSteps: string[]
  sourceProgress: { available: number; requested: number; total: number }
}

const orientationAdvice: Record<FacadeOrientation, string> = {
  north: 'Для северного фасада проверьте дневной свет в общих комнатах и утепление глухих зон.',
  east: 'Для восточного фасада заложите утреннее солнцезащитное решение для спален и кухни.',
  south: 'Для южного фасада предусмотрите козырьки, внешние жалюзи или солнцезащитное стекло.',
  west: 'Для западного фасада особенно важны солнцезащита и сценарий охлаждения в вечерние часы.',
}

export function assessProjectReadiness(input: {
  plotW: number
  plotH: number
  houseW: number
  houseH: number
  floors: number
  poolEnabled: boolean
  parkingEnabled: boolean
  siteProfile: SiteProfile
  facadeOrientation: FacadeOrientation
  plan: PlanGeometry
  siteReadiness?: SiteReadiness
}): ProjectReadiness {
  const plotArea = input.plotW * input.plotH
  const buildingArea = input.houseW * input.houseH
  const totalFloorArea = buildingArea * input.floors
  const coveragePercent = plotArea > 0 ? (buildingArea / plotArea) * 100 : 0
  let score = 100
  const checks: ProjectReadiness['checks'] = []
  const nextSteps: string[] = []
  const siteReadiness = normalizeSiteReadiness(input.siteReadiness)
  let availableSources = 0
  let requestedSources = 0

  if (input.plan.houseFits) {
    checks.push({ label: 'Контур дома', state: 'ready', detail: 'Дом помещается в заданную доступную зону участка.' })
  } else {
    score -= 45
    checks.push({ label: 'Контур дома', state: 'attention', detail: 'Габариты дома пересекают заданные отступы или границы участка.' })
    nextSteps.push('Скорректируйте размеры дома, участка или отступы до размещения объектов.')
  }

  if (input.poolEnabled) {
    if (input.plan.poolFits) {
      checks.push({ label: 'Бассейн', state: 'ready', detail: 'Бассейн 4×8 м размещён без пересечения с домом.' })
    } else {
      score -= 15
      checks.push({ label: 'Бассейн', state: 'attention', detail: 'В текущем эскизе для бассейна нет свободного места.' })
      nextSteps.push('Уменьшите бассейн, измените пятно дома или увеличьте участок.')
    }
  }

  if (input.parkingEnabled) {
    if (input.plan.parkingFits) {
      checks.push({ label: 'Парковка', state: 'ready', detail: 'Два машиноместа размещены без пересечений.' })
    } else {
      score -= 15
      checks.push({ label: 'Парковка', state: 'attention', detail: 'Для парковки на 2 авто не остаётся свободной зоны.' })
      nextSteps.push('Пересоберите участок с приоритетом парковки либо отключите её для этой концепции.')
    }
  }

  if (coveragePercent <= 40) {
    checks.push({ label: 'Пятно застройки', state: 'ready', detail: `${coveragePercent.toFixed(1)}% участка занято контуром дома.` })
  } else {
    score -= 10
    checks.push({ label: 'Пятно застройки', state: 'attention', detail: `${coveragePercent.toFixed(1)}% участка занято контуром дома — проверьте сценарии двора и нормы конкретной зоны.` })
    nextSteps.push('Проверьте градостроительный регламент для кадастрового участка и сценарии наружных зон.')
  }

  const profileAdvice = input.siteProfile === 'coast'
    ? 'Для побережья: заложите антикоррозийные материалы, водоотведение и защиту от влажности.'
    : 'Для предгорий: до эскизного решения подтвердите рельеф, геологию, дренаж и потребность в подпорных стенах.'
  checks.push({ label: 'Локальный контекст', state: 'ready', detail: profileAdvice })

  const sourceChecks: Array<{
    key: Exclude<keyof SiteReadiness, 'cadastralNumber'>
    label: string
    unknownDetail: string
    nextStep: string
  }> = [
    {
      key: 'boundaries',
      label: 'Границы участка',
      unknownDetail: 'Контур границ ещё не подтверждён исходными данными.',
      nextStep: 'Запросите выписку/схему с границами и сверьте их с эскизом.',
    },
    {
      key: 'gpzu',
      label: 'ГПЗУ и ограничения',
      unknownDetail: 'ГПЗУ или актуальные ограничения для участка не отмечены.',
      nextStep: 'Получите и проверьте ГПЗУ и действующие ограничения для участка.',
    },
    {
      key: 'topoSurvey',
      label: 'Топосъёмка',
      unknownDetail: 'Нет отмеченной топосъёмки с высотами и существующими объектами.',
      nextStep: 'Закажите топосъёмку для привязки дома, проезда и водоотведения.',
    },
    {
      key: 'geology',
      label: 'Инженерная геология',
      unknownDetail: 'Нет отмеченных инженерно-геологических изысканий.',
      nextStep: 'Подтвердите геологию до расчёта фундамента и подпорных конструкций.',
    },
    {
      key: 'utilities',
      label: 'Инженерные сети',
      unknownDetail: 'Точки и ограничения подключений не отмечены.',
      nextStep: 'Соберите условия подключений и нанесите сети на исходный план.',
    },
  ]

  for (const source of sourceChecks) {
    const status = siteReadiness[source.key]
    if (status === 'available') {
      availableSources += 1
      checks.push({ label: source.label, state: 'ready', detail: 'Отмечено автором как полученное. Система не проверяет документ и его актуальность.' })
    } else if (status === 'requested') {
      requestedSources += 1
      score -= 4
      checks.push({ label: source.label, state: 'attention', detail: 'Запрошено, но ещё не отмечено как полученное.' })
      nextSteps.push(source.nextStep)
    } else {
      score -= 8
      checks.push({ label: source.label, state: 'attention', detail: source.unknownDetail })
      nextSteps.push(source.nextStep)
    }
  }

  nextSteps.push(orientationAdvice[input.facadeOrientation])
  nextSteps.push('Перед строительством подтвердите исходные данные и расчёты с профильным специалистом.')

  score = Math.max(0, score)
  return {
    score,
    plotArea,
    buildingArea,
    totalFloorArea,
    coveragePercent,
    summary: score >= 90 && availableSources === sourceChecks.length
      ? 'Эскиз и отмеченный набор исходных данных готовы к передаче специалисту для проверки.'
      : 'Эскиз требует уточнения геометрии или исходных данных до передачи специалистам.',
    checks,
    nextSteps,
    sourceProgress: { available: availableSources, requested: requestedSources, total: sourceChecks.length },
  }
}
