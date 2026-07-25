export interface PromptItem {
  goal: string
  prompt: string
  params: Record<string, string>
}

export function buildPrompts(params: {
  style: string
  materials: string
  houseW: number
  houseH: number
  floors: number
  floorH: number
  location: string
  plotW: number
  plotH: number
  siteProfile?: 'coast' | 'foothills'
  facadeOrientation?: 'north' | 'east' | 'south' | 'west'
  poolEnabled?: boolean
  parkingEnabled?: boolean
}): PromptItem[] {
  const materialsList = params.materials.split(',').map((s) => s.trim()).filter(Boolean)
  const base = {
    style: params.style,
    materials: materialsList,
    size: `${params.houseH}×${params.houseW} м`,
    floors: params.floors,
    floorH: params.floorH,
    location: params.location,
  }
  const common = 'ультрареализм, 8K, кинематографическое освещение, единая цветовая температура'
  const siteContext = params.siteProfile === 'foothills' ? 'предгорный участок с учётом естественного рельефа' : 'прибрежный участок с влажным субтропическим климатом'
  const orientationContext = params.facadeOrientation ? `главный фасад ориентирован на ${params.facadeOrientation === 'south' ? 'юг' : params.facadeOrientation === 'north' ? 'север' : params.facadeOrientation === 'east' ? 'восток' : 'запад'}` : ''
  const poolContext = params.poolEnabled ? 'бассейн на участке' : 'без бассейна'
  const parkingContext = params.parkingEnabled ? 'парковка на 2 авто' : 'без парковки на участке'
  return [
    {
      goal: 'Экстерьер (вечер)',
      prompt: `Современный дом ${base.size}, панорамные фасады, стиль ${base.style}, материалы: ${base.materials.join('/ ')}, ${poolContext}, ${parkingContext}, море на заднем плане, теплый вечерний свет, широкоугольный вид, ${siteContext}, ${orientationContext}, ${common}. Локация: ${base.location}.`,
      params: { ar: '16:9', lighting: 'evening' },
    },
    {
      goal: 'Генплан (дрон)',
      prompt: `Вид сверху на участок ${params.plotW}×${params.plotH} м, дом ${base.size} (этажей: ${base.floors}, высота этажа ${base.floorH} м), ${poolContext}, ${parkingContext}, дорожки, барбекю, озеленение, дневной свет, ${common}. Локация: ${base.location}.`,
      params: { ar: '16:9', lighting: 'day' },
    },
    {
      goal: 'Гостиная',
      prompt: `Гостиная двойной высоты, панорамные стены с видом на море, минимализм, серо‑белая палитра, дерево/бетон, дизайнерская мебель, дневной свет, ${common}. Локация: ${base.location}.`,
      params: { ar: '16:9', lighting: 'day' },
    },
    {
      goal: 'Спальня (утро)',
      prompt: `Современная спальня с панорамным окном, бетон/дерево, мягкое утреннее освещение, минимализм, нейтральная гамма, вид на море, ${common}. Локация: ${base.location}.`,
      params: { ar: '3:2', lighting: 'morning' },
    },
    {
      goal: 'Ночной фасад',
      prompt: `Ночной фасад с панорамным остеклением, теплый свет внутри, отражение в бассейне, хай‑тек, ${common}. Локация: ${base.location}.`,
      params: { ar: '16:9', lighting: 'night' },
    },
  ]
}
