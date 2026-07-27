import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  clamp,
  computePlan,
  formatMeters,
  getScale,
  validateParams,
  type Offsets,
} from '../lib/planCalculations'
import { buildPrompts, type PromptItem } from '../lib/prompts'
import { exportPdf } from '../lib/exportPdf'
import { buildDxf } from '../lib/exportDxf'
import { exportGltf } from '../lib/exportGltf'
import { apiPath } from '../lib/apiUrl'
import { normalizeBoundaryImport, parseGeoJsonBoundary, type BoundaryImport } from '../lib/geoJsonBoundary'
import { Scene3D } from '../components/Scene3D'
import {
  assessProjectReadiness,
  createSiteReadiness,
  normalizeSiteReadiness,
  type FacadeOrientation,
  type SiteProfile,
  type SiteReadiness,
} from '../lib/projectReadiness'
import {
  getProjects,
  getProject,
  createProject,
  createShareLink,
  createTemplate,
  getProjectFeedback,
  getProjectRevisions,
  getTemplates,
  restoreProjectRevision,
  updateProject,
  revokeShareLink,
  type ProjectSummary,
  type ProjectPayload,
  type ProjectRevisionSummary,
  type ProjectDecision,
  type SharedProjectComment,
  type ProjectTemplate,
} from '../api/client'
import { useAuth } from '../context/AuthContext'

const DEFAULTS = {
  plot: { width: 29, height: 16 },
  house: { width: 16, height: 10 },
  floors: 3,
  floorHeight: 3.5,
  offsets: { front: 3, back: 3, left: 3, right: 3 } as Offsets,
  style: 'Хай‑тек',
  materials: 'бетон, стекло, дерево, металл',
  location: 'Сочи, Россия',
  version: 'v1.4.0',
  notes: 'Объединённое приложение Sochi House — студия проектирования',
}

const siteEvidenceFields: Array<{ key: Exclude<keyof SiteReadiness, 'cadastralNumber'>; label: string; hint: string }> = [
  { key: 'boundaries', label: 'Границы участка', hint: 'выписка, схема или подтверждённый контур' },
  { key: 'gpzu', label: 'ГПЗУ и ограничения', hint: 'актуальные ограничения для конкретного участка' },
  { key: 'topoSurvey', label: 'Топосъёмка', hint: 'высоты, существующие объекты и коммуникации' },
  { key: 'geology', label: 'Инженерная геология', hint: 'основание, вода и риски для фундамента' },
  { key: 'utilities', label: 'Инженерные сети', hint: 'точки, мощности и ограничения подключений' },
]

function Section({
  title,
  children,
  right,
}: {
  title: string
  children: React.ReactNode
  right?: React.ReactNode
}) {
  return (
    <div className="ds-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h2>{title}</h2>
        {right}
      </div>
      {children}
    </div>
  )
}

function Dim({ x1, y1, x2, y2, label }: { x1: number; y1: number; x2: number; y2: number; label: string }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#64748b" strokeDasharray="4 3" />
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} fontSize={10} textAnchor="middle" fill="#0f172a">
        {label}
      </text>
    </g>
  )
}

export function DesignStudio() {
  const [plotW, setPlotW] = useState(DEFAULTS.plot.width)
  const [plotH, setPlotH] = useState(DEFAULTS.plot.height)
  const [houseW, setHouseW] = useState(DEFAULTS.house.width)
  const [houseH, setHouseH] = useState(DEFAULTS.house.height)
  const [floors, setFloors] = useState(DEFAULTS.floors)
  const [floorH, setFloorH] = useState(DEFAULTS.floorHeight)
  const [offs, setOffs] = useState<Offsets>({ ...DEFAULTS.offsets })
  const [style, setStyle] = useState(DEFAULTS.style)
  const [materials, setMaterials] = useState(DEFAULTS.materials)
  const [location, setLocation] = useState(DEFAULTS.location)
  const [siteProfile, setSiteProfile] = useState<SiteProfile>('coast')
  const [facadeOrientation, setFacadeOrientation] = useState<FacadeOrientation>('south')
  const [siteReadiness, setSiteReadiness] = useState<SiteReadiness>(() => createSiteReadiness())
  const [boundaryImport, setBoundaryImport] = useState<BoundaryImport | null>(null)
  const [boundaryImportError, setBoundaryImportError] = useState<string | null>(null)
  const [poolEnabled, setPoolEnabled] = useState(true)
  const [parkingEnabled, setParkingEnabled] = useState(false)
  const [version, setVersion] = useState(DEFAULTS.version)
  const [notes, setNotes] = useState(DEFAULTS.notes)

  const { user, token, login, logout } = useAuth()
  const auth = { token: token || undefined, email: user?.email || undefined }
  const [searchParams, setSearchParams] = useSearchParams()
  const projectFromUrl = searchParams.get('project')
  const [loginOpen, setLoginOpen] = useState(false)
  const [isRendering, setIsRendering] = useState(false)
  const [images, setImages] = useState<{ goal: string; url: string }[]>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [saveLoadError, setSaveLoadError] = useState<string | null>(null)
  const [saveLoadNotice, setSaveLoadNotice] = useState<string | null>(null)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [sharedRevisionIds, setSharedRevisionIds] = useState<string[]>([])
  const [revisions, setRevisions] = useState<ProjectRevisionSummary[]>([])
  const [revisionsLoading, setRevisionsLoading] = useState(false)
  const [restoringRevisionId, setRestoringRevisionId] = useState<string | null>(null)
  const [revisionLabel, setRevisionLabel] = useState('')
  const [clientComments, setClientComments] = useState<SharedProjectComment[]>([])
  const [clientDecisions, setClientDecisions] = useState<ProjectDecision[]>([])
  const [newlyReadFeedbackCount, setNewlyReadFeedbackCount] = useState(0)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [templates, setTemplates] = useState<ProjectTemplate[]>([])
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const svgRef = useRef<SVGSVGElement>(null)
  const scenePayloadRef = useRef<{ canvas: HTMLCanvasElement; meshes: import('../components/Scene3D').Scene3DMeshes } | null>(null)
  const onSceneReady = useCallback((p: { canvas: HTMLCanvasElement; meshes: import('../components/Scene3D').Scene3DMeshes }) => {
    scenePayloadRef.current = p
  }, [])

  const scale = useMemo(() => getScale(plotW), [plotW])
  const plan = useMemo(
    () => computePlan(plotW, plotH, houseW, houseH, offs, poolEnabled, parkingEnabled),
    [plotW, plotH, houseW, houseH, offs, poolEnabled, parkingEnabled]
  )
  const validation = useMemo(
    () => [...validateParams(plotW, plotH, houseW, houseH, offs, floors, floorH), ...plan.warnings],
    [plotW, plotH, houseW, houseH, offs, floors, floorH, plan]
  )
  const readiness = useMemo(
    () => assessProjectReadiness({ plotW, plotH, houseW, houseH, floors, poolEnabled, parkingEnabled, siteProfile, facadeOrientation, plan, siteReadiness }),
    [plotW, plotH, houseW, houseH, floors, poolEnabled, parkingEnabled, siteProfile, facadeOrientation, plan, siteReadiness]
  )
  const poolPlaced = poolEnabled && plan.poolFits
  const parkingPlaced = parkingEnabled && plan.parkingFits
  const prompts = useMemo<PromptItem[]>(
    () =>
      buildPrompts({
        style,
        materials,
        houseW,
        houseH,
        floors,
        floorH,
        location,
        plotW,
        plotH,
        siteProfile,
        facadeOrientation,
        poolEnabled: poolPlaced,
        parkingEnabled: parkingPlaced,
      }),
    [style, materials, houseW, houseH, floors, floorH, location, plotW, plotH, siteProfile, facadeOrientation, poolPlaced, parkingPlaced]
  )

  const handleExportPdf = async () => {
    const payload = scenePayloadRef.current
    await exportPdf({
      location,
      plotW,
      plotH,
      houseW,
      houseH,
      floors,
      floorH,
      style,
      materials,
      version,
      notes,
      author: user?.email || 'Гость',
      prompts,
      svgElement: svgRef.current,
      canvasDataUrl: payload?.canvas ? payload.canvas.toDataURL('image/png') : null,
      readiness,
      boundaryImport,
    })
  }

  const handleGeoJsonImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setBoundaryImportError(null)
    setSaveLoadNotice(null)
    try {
      const imported = parseGeoJsonBoundary(await file.text())
      if (imported.widthM < 6 || imported.heightM < 6 || imported.widthM > 200 || imported.heightM > 200) {
        throw new Error('Габариты импортированного контура должны быть в диапазоне 6–200 м для текущей Студии.')
      }
      setBoundaryImport(imported)
      setPlotW(imported.widthM)
      setPlotH(imported.heightM)
      setSiteReadiness((current) => ({ ...current, boundaries: 'available' }))
      setSaveLoadNotice(`Импортирован «${imported.label}»: конверт ${imported.widthM} × ${imported.heightM} м. Проверьте его перед проектированием.`)
    } catch (error) {
      setBoundaryImportError(error instanceof Error ? error.message : 'Не удалось импортировать GeoJSON.')
    }
  }

  const handleExportDxf = () => {
    const { blob, filename } = buildDxf(plotW, plotH, houseW, houseH, plan, poolPlaced, parkingPlaced, version)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const handleExportGltf = async () => {
    const payload = scenePayloadRef.current
    if (!payload?.meshes) return
    await exportGltf(payload.meshes, version)
  }

  const handleExportIfc = async () => {
    const base = apiPath('')
    const url = base ? `${base}/api/export-ifc` : '/api/export-ifc'
    try {
      let res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotW,
          plotH,
          houseW,
          houseH,
          floors,
          floorH,
          offs,
          poolEnabled: poolPlaced,
          parkingEnabled: parkingPlaced,
          version,
        }),
      })
      if (res.status === 405) {
        const qs = encodeURIComponent(
          JSON.stringify({
            plotW,
            plotH,
            houseW,
            houseH,
            floors,
            floorH,
            offs,
            poolEnabled: poolPlaced,
            parkingEnabled: parkingPlaced,
            version,
          })
        )
        res = await fetch(`${url}?payload=${qs}`, { method: 'GET' })
      }
      if (!res.ok) {
        if (res.status === 501) {
          alert('Экспорт IFC пока не реализован на бэкенде.')
          return
        }
        throw new Error(`IFC export failed: ${res.status}`)
      }
      const ct = res.headers.get('content-type') || ''
      if (ct.includes('application/json')) {
        const data = await res.json()
        const fileUrl = data.dataUrl || data.url
        if (fileUrl) {
          const a = document.createElement('a')
          a.href = fileUrl
          a.download = `SOCHI_HOUSE_${version.replace(/\./g, '_')}.ifc`
          a.click()
        }
      } else {
        const blob = await res.blob()
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `SOCHI_HOUSE_${version.replace(/\./g, '_')}.ifc`
        a.click()
        URL.revokeObjectURL(a.href)
      }
    } catch (e) {
      console.error(e)
      alert(e instanceof Error ? e.message : 'Ошибка экспорта IFC')
    }
  }

  const handleGenerateImages = async () => {
    if (!token) {
      setSaveLoadError('Войдите в аккаунт, чтобы создавать AI‑рендеры.')
      setLoginOpen(true)
      return
    }

    setIsRendering(true)
    setSaveLoadError(null)
    try {
      const url = apiPath('') ? `${apiPath('')}/api/gen-image` : '/api/gen-image'
      const out: { goal: string; url: string }[] = []
      const errors: string[] = []
      for (const p of prompts) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              prompt: p.prompt,
              params: p.params,
              project: { plotW, plotH, houseW, houseH, floors, floorH, location, siteProfile, facadeOrientation, poolEnabled: poolPlaced, parkingEnabled: parkingPlaced },
            }),
          })
          const data = await res.json().catch(() => ({})) as { url?: unknown; error?: unknown; code?: unknown }
          if (res.ok) {
            if (typeof data.url === 'string') out.push({ goal: p.goal, url: data.url })
            else errors.push(`${p.goal}: сервер не вернул изображение.`)
          } else {
            const message = typeof data.error === 'string' ? data.error : `Ошибка генерации (${res.status})`
            errors.push(`${p.goal}: ${message}`)
            if (res.status === 401 || res.status === 429 || res.status === 503) break
          }
        } catch (e) {
          errors.push(`${p.goal}: ${e instanceof Error ? e.message : 'нет соединения с сервисом'}`)
        }
      }
      if (out.length > 0) setImages(out)
      if (errors.length > 0) {
        const prefix = out.length > 0 ? `Создано рендеров: ${out.length}. ` : ''
        setSaveLoadError(`${prefix}${errors[0]}`)
      }
      if (out.length === 0) return

      const payload: ProjectPayload = {
        plotW,
        plotH,
        houseW,
        houseH,
        floors,
        floorH,
        offs,
        style,
        materials,
        location,
        siteProfile,
        facadeOrientation,
        siteReadiness,
        boundaryImport: boundaryImport || undefined,
        poolEnabled,
        parkingEnabled,
        version,
        notes,
        images: out,
      }
      if (user?.email) {
        try {
          if (projectId) {
            await updateProject(projectId, `Проект ${new Date().toLocaleDateString('ru-RU')}`, payload, auth, 'Добавлены AI-рендеры')
          } else {
            const created = await createProject(`Проект ${new Date().toLocaleDateString('ru-RU')}`, payload, auth)
            setProjectId(created.id)
            await fetchProjectsListCb()
          }
        } catch {
          /* persist to localStorage as fallback */
          localStorage.setItem(currentProjectKey(), JSON.stringify(payload))
        }
      } else {
        localStorage.setItem(currentProjectKey(), JSON.stringify(payload))
      }
    } finally {
      setIsRendering(false)
    }
  }

  const currentProjectKey = () => `archapp_${user?.email || 'guest'}_project`

  const applyProjectPayload = (payload: Record<string, unknown>) => {
    if (typeof payload.plotW === 'number') setPlotW(payload.plotW)
    if (typeof payload.plotH === 'number') setPlotH(payload.plotH)
    if (typeof payload.houseW === 'number') setHouseW(payload.houseW)
    if (typeof payload.houseH === 'number') setHouseH(payload.houseH)
    if (typeof payload.floors === 'number') setFloors(payload.floors)
    if (typeof payload.floorH === 'number') setFloorH(payload.floorH)
    if (payload.offs && typeof payload.offs === 'object') setOffs(payload.offs as Offsets)
    if (typeof payload.style === 'string') setStyle(payload.style)
    if (typeof payload.materials === 'string') setMaterials(payload.materials)
    if (typeof payload.location === 'string') setLocation(payload.location)
    if (payload.siteProfile === 'coast' || payload.siteProfile === 'foothills') setSiteProfile(payload.siteProfile)
    if (payload.facadeOrientation === 'north' || payload.facadeOrientation === 'east' || payload.facadeOrientation === 'south' || payload.facadeOrientation === 'west') setFacadeOrientation(payload.facadeOrientation)
    setSiteReadiness(normalizeSiteReadiness(payload.siteReadiness))
    setBoundaryImport(normalizeBoundaryImport(payload.boundaryImport))
    if (typeof payload.poolEnabled === 'boolean') setPoolEnabled(payload.poolEnabled)
    if (typeof payload.parkingEnabled === 'boolean') setParkingEnabled(payload.parkingEnabled)
    if (payload.version != null) setVersion(String(payload.version))
    if (payload.notes != null) setNotes(String(payload.notes))
    if (Array.isArray(payload.images)) setImages(payload.images as { goal: string; url: string }[])
  }

  const refreshRevisions = async (id: string) => {
    if (!user?.email || !token) {
      setRevisions([])
      return
    }
    setRevisionsLoading(true)
    try {
      setRevisions(await getProjectRevisions(id, auth))
    } catch (error) {
      setSaveLoadError(error instanceof Error ? error.message : 'Не удалось загрузить историю версий')
    } finally {
      setRevisionsLoading(false)
    }
  }

  const refreshClientFeedback = async (id: string) => {
    if (!user?.email || !token) {
      setClientComments([])
      setClientDecisions([])
      setNewlyReadFeedbackCount(0)
      return
    }
    setCommentsLoading(true)
    try {
      const feedback = await getProjectFeedback(id, auth)
      setClientComments(feedback.comments)
      setClientDecisions(feedback.decisions)
      setNewlyReadFeedbackCount(feedback.newlyReadCount || 0)
    } catch (error) {
      setSaveLoadError(error instanceof Error ? error.message : 'Не удалось загрузить комментарии')
    } finally {
      setCommentsLoading(false)
    }
  }

  const refreshTemplates = async () => {
    if (!user?.email || !token) {
      setTemplates([])
      return
    }
    setTemplatesLoading(true)
    try {
      setTemplates(await getTemplates(auth))
    } catch (error) {
      setSaveLoadError(error instanceof Error ? error.message : 'Не удалось загрузить шаблоны')
    } finally {
      setTemplatesLoading(false)
    }
  }

  const fetchProjectsListCb = useCallback(async () => {
    if (!user?.email && !token) return
    setProjectsLoading(true)
    setSaveLoadError(null)
    try {
      const list = await getProjects(auth)
      setProjects(list)
    } catch (e) {
      if ((e as Error).message === 'AUTH_REQUIRED') {
        logout()
      } else {
        setSaveLoadError((e as Error).message)
      }
    } finally {
      setProjectsLoading(false)
    }
  }, [user?.email, token])

  useEffect(() => {
    if (user?.email || token) {
      fetchProjectsListCb()
    } else {
      setProjects([])
      setProjectId(null)
    }
  }, [user?.email, token, fetchProjectsListCb])

  useEffect(() => {
    if (user?.email || token) {
      refreshTemplates()
    } else {
      setTemplates([])
    }
  }, [user?.email, token])

  const currentProjectPayload = (): ProjectPayload => ({
    plotW,
    plotH,
    houseW,
    houseH,
    floors,
    floorH,
    offs,
    style,
    materials,
    location,
    siteProfile,
    facadeOrientation,
    siteReadiness,
    boundaryImport: boundaryImport || undefined,
    poolEnabled,
    parkingEnabled,
    version,
    notes,
    images: images.length > 0 ? images : undefined,
  })

  const handleCreateTemplate = async () => {
    if (!user?.email || !token) {
      setSaveLoadError('Войдите, чтобы сохранить шаблон бюро.')
      return
    }
    const name = templateName.trim()
    if (!name) {
      setSaveLoadError('Назовите шаблон перед сохранением.')
      return
    }
    setSaveLoadError(null)
    setSaveLoadNotice(null)
    try {
      await createTemplate(name, currentProjectPayload(), auth)
      setTemplateName('')
      await refreshTemplates()
      setSaveLoadNotice(`Шаблон «${name}» сохранён для вашего аккаунта.`)
    } catch (error) {
      setSaveLoadError(error instanceof Error ? error.message : 'Не удалось сохранить шаблон')
    }
  }

  const handleApplyTemplate = (template: ProjectTemplate) => {
    applyProjectPayload(template.payload)
    setSaveLoadError(null)
    setSaveLoadNotice(`Применён шаблон «${template.name}». Сохраните проект, чтобы зафиксировать этот вариант.`)
  }

  const saveProject = async () => {
    const payload = currentProjectPayload()
    if (user?.email) {
      setSaveLoadError(null)
      try {
        let savedProjectId = projectId
        if (projectId) {
          await updateProject(projectId, `Проект ${new Date().toLocaleDateString('ru-RU')}`, payload, auth, revisionLabel.trim() || undefined)
        } else {
          const created = await createProject(`Проект ${new Date().toLocaleDateString('ru-RU')}`, payload, auth)
          setProjectId(created.id)
          savedProjectId = created.id
        }
        await fetchProjectsListCb()
        if (savedProjectId) await Promise.all([refreshRevisions(savedProjectId), refreshClientFeedback(savedProjectId)])
        setRevisionLabel('')
      } catch (e) {
        setSaveLoadError((e as Error).message)
      }
    } else {
      localStorage.setItem(currentProjectKey(), JSON.stringify(payload))
    }
  }

  const loadProject = async () => {
    if (!user?.email) {
      const raw = localStorage.getItem(currentProjectKey())
      if (!raw) return
      try {
        const p: unknown = JSON.parse(raw)
        if (p && typeof p === 'object' && !Array.isArray(p)) applyProjectPayload(p as Record<string, unknown>)
      } catch {
        /* ignore */
      }
      return
    }
    if (!projectId) {
      setSaveLoadError('Выберите проект для загрузки')
      return
    }
    setSaveLoadError(null)
    try {
      const proj = await getProject(projectId, auth)
      if (!proj) {
        setSaveLoadError('Проект не найден')
        return
      }
      applyProjectPayload(proj.payload)
      setShareUrl(proj.shareToken ? new URL(`/share/${proj.shareToken}`, window.location.origin).toString() : null)
      setSharedRevisionIds(proj.sharedRevisionIds || [])
      await Promise.all([refreshRevisions(projectId), refreshClientFeedback(projectId)])
    } catch (e) {
      setSaveLoadError((e as Error).message)
    }
  }

  useEffect(() => {
    if (!projectFromUrl || !user?.email || !token) return

    let active = true
    const openProjectFromUrl = async () => {
      setProjectId(projectFromUrl)
      setSaveLoadError(null)
      try {
        const project = await getProject(projectFromUrl, auth)
        if (!active) return
        if (!project) {
          setSaveLoadError('Проект не найден')
          return
        }
        applyProjectPayload(project.payload)
        setShareUrl(project.shareToken ? new URL(`/share/${project.shareToken}`, window.location.origin).toString() : null)
        setSharedRevisionIds(project.sharedRevisionIds || [])
        await Promise.all([refreshRevisions(projectFromUrl), refreshClientFeedback(projectFromUrl)])
      } catch (error) {
        if (active) setSaveLoadError(error instanceof Error ? error.message : 'Не удалось загрузить проект')
      }
    }

    openProjectFromUrl()
    return () => {
      active = false
    }
  }, [projectFromUrl, user?.email, token])

  const handleSelectProject = (id: string) => {
    setProjectId(id === '' ? null : id)
    setShareUrl(null)
    setSharedRevisionIds([])
    setRevisions([])
    setClientComments([])
    setClientDecisions([])
  }

  const handleRestoreRevision = async (revision: ProjectRevisionSummary) => {
    if (!projectId || !user?.email) return
    setRestoringRevisionId(revision.id)
    setSaveLoadError(null)
    setSaveLoadNotice(null)
    try {
      const restored = await restoreProjectRevision(projectId, revision.id, auth)
      applyProjectPayload(restored.payload)
      setShareUrl(restored.shareToken ? new URL(`/share/${restored.shareToken}`, window.location.origin).toString() : null)
      setSharedRevisionIds(restored.sharedRevisionIds || [])
      await Promise.all([refreshRevisions(projectId), refreshClientFeedback(projectId), fetchProjectsListCb()])
      setSaveLoadNotice(`Восстановлена версия ${revision.revisionNumber}. Предыдущий эскиз сохранён как контрольная точка.`)
    } catch (error) {
      setSaveLoadError(error instanceof Error ? error.message : 'Не удалось восстановить версию')
    } finally {
      setRestoringRevisionId(null)
    }
  }

  const handleCreateShareLink = async () => {
    if (!user?.email || !projectId) {
      setSaveLoadError('Сначала войдите и сохраните проект, затем можно открыть доступ клиенту.')
      return
    }
    setSaveLoadError(null)
    try {
      const { shareToken, revisionIds } = await createShareLink(projectId, auth, sharedRevisionIds)
      const url = new URL(`/share/${shareToken}`, window.location.origin).toString()
      setShareUrl(url)
      setSharedRevisionIds(revisionIds)
      setSaveLoadNotice(revisionIds.length > 0
        ? `Клиентская ссылка обновлена: опубликован текущий вариант и ${revisionIds.length} вариант(а) для сравнения.`
        : 'Клиентская ссылка обновлена: опубликован текущий вариант.')
      try {
        await navigator.clipboard?.writeText(url)
      } catch {
        // The link remains visible below for browsers that deny clipboard access.
      }
    } catch (e) {
      setSaveLoadError((e as Error).message)
    }
  }

  const toggleSharedRevision = (revisionId: string) => {
    setSaveLoadError(null)
    setSharedRevisionIds((selected) => {
      if (selected.includes(revisionId)) return selected.filter((id) => id !== revisionId)
      if (selected.length >= 2) {
        setSaveLoadError('Для ясного решения можно сравнить текущий вариант максимум с двумя версиями.')
        return selected
      }
      return [...selected, revisionId]
    })
  }

  const handleRevokeShareLink = async () => {
    if (!user?.email || !projectId) return
    setSaveLoadError(null)
    try {
      await revokeShareLink(projectId, auth)
      setShareUrl(null)
    } catch (e) {
      setSaveLoadError((e as Error).message)
    }
  }

  return (
    <div className="design-studio">
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          backdropFilter: 'blur(8px)',
          background: 'rgba(255,255,255,.6)',
          borderBottom: '1px solid #e2e8f0',
          padding: '0.75rem 1rem',
        }}
      >
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 16, background: '#1e293b', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
              A
            </div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 600 }}>Sochi House — Студия проектирования</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Эскиз участка · проверка размещения · PDF/DXF/GLTF/IFC · AI‑рендеры</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ds-btn ds-btn-indigo" onClick={handleGenerateImages} disabled={isRendering}>
              {isRendering ? 'Генерация…' : 'Генерировать рендеры'}
            </button>
            <button type="button" className="ds-btn ds-btn-primary" onClick={handleExportPdf}>
              Экспорт PDF
            </button>
            <button type="button" className="ds-btn ds-btn-success" onClick={handleExportDxf}>
              Экспорт DXF
            </button>
            <button type="button" className="ds-btn ds-btn-teal" onClick={handleExportGltf}>
              Экспорт GLTF
            </button>
            <button type="button" className="ds-btn ds-btn-cyan" onClick={handleExportIfc}>
              Экспорт IFC
            </button>
            <button type="button" className="ds-btn ds-btn-secondary" onClick={handleCreateShareLink}>
              Поделиться с клиентом
            </button>
            {user ? (
              <>
                <span style={{ fontSize: 12, color: '#475569' }}>{user.email}</span>
                <button type="button" className="ds-btn ds-btn-secondary" onClick={saveProject}>Сохранить</button>
                <button type="button" className="ds-btn ds-btn-secondary" onClick={loadProject}>Загрузить</button>
                <button type="button" className="ds-btn ds-btn-rose" onClick={logout}>
                  Выйти
                </button>
              </>
            ) : (
              <button type="button" className="ds-btn ds-btn-secondary" onClick={() => setLoginOpen(true)}>
                Войти
              </button>
            )}
          </div>
        </div>
      </header>

      {loginOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.4)',
            zIndex: 30,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const email = (e.currentTarget.elements.namedItem('email') as HTMLInputElement)?.value
              const password = (e.currentTarget.elements.namedItem('password') as HTMLInputElement)?.value || ''
              if (email) {
                try {
                  await login(email, password)
                  setLoginOpen(false)
                } catch (err) {
                  alert((err as Error).message)
                }
              }
            }}
            style={{ background: '#fff', borderRadius: 16, padding: 20, maxWidth: 360, width: '100%', border: '1px solid #e2e8f0' }}
          >
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Вход</div>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: 14 }}>
              <span style={{ color: '#64748b' }}>Email</span>
              <input name="email" type="email" required className="ds-input" placeholder="you@domain.com" style={{ marginTop: 4 }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: 14, marginTop: 16 }}>
              <span style={{ color: '#64748b' }}>Пароль (для зарегистрированных)</span>
              <input name="password" type="password" className="ds-input" placeholder="••••••••" style={{ marginTop: 4 }} />
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button type="submit" className="ds-btn ds-btn-primary">Продолжить</button>
              <button type="button" className="ds-btn ds-btn-secondary" onClick={() => setLoginOpen(false)}>
                Отмена
              </button>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 12 }}>JWT‑авторизация. Пароль нужен для зарегистрированных пользователей.</div>
          </form>
        </div>
      )}

      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.5rem 1rem' }} className="ds-main-cols">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Section title="Параметры участка и здания" right={<span style={{ fontSize: 12, color: '#64748b' }}>Локация: {location}</span>}>
            <div className="ds-grid-2">
              <label><span style={{ color: '#64748b' }}>Участок ширина (м)</span><input type="number" step={0.1} value={plotW} onChange={(e) => setPlotW(clamp(+e.target.value, 6, 200))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Участок длина (м)</span><input type="number" step={0.1} value={plotH} onChange={(e) => setPlotH(clamp(+e.target.value, 6, 200))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Дом ширина X (м)</span><input type="number" step={0.1} value={houseW} onChange={(e) => setHouseW(clamp(+e.target.value, 3, plotW))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Дом длина Y (м)</span><input type="number" step={0.1} value={houseH} onChange={(e) => setHouseH(clamp(+e.target.value, 3, plotH))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Этажей</span><input type="number" value={floors} onChange={(e) => setFloors(clamp(+e.target.value, 1, 5))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Высота этажа (м)</span><input type="number" step={0.1} value={floorH} onChange={(e) => setFloorH(clamp(+e.target.value, 2.5, 5))} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Отступ спереди (м)</span><input type="number" step={0.1} value={offs.front} onChange={(e) => setOffs({ ...offs, front: clamp(+e.target.value, 0, plotH) })} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Отступ сзади (м)</span><input type="number" step={0.1} value={offs.back} onChange={(e) => setOffs({ ...offs, back: clamp(+e.target.value, 0, plotH) })} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Отступ слева (м)</span><input type="number" step={0.1} value={offs.left} onChange={(e) => setOffs({ ...offs, left: clamp(+e.target.value, 0, plotW) })} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Отступ справа (м)</span><input type="number" step={0.1} value={offs.right} onChange={(e) => setOffs({ ...offs, right: clamp(+e.target.value, 0, plotW) })} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label style={{ gridColumn: '1 / -1' }}><span style={{ color: '#64748b' }}>Стиль</span><input value={style} onChange={(e) => setStyle(e.target.value)} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label style={{ gridColumn: '1 / -1' }}><span style={{ color: '#64748b' }}>Материалы (через запятую)</span><input value={materials} onChange={(e) => setMaterials(e.target.value)} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label style={{ gridColumn: '1 / -1' }}><span style={{ color: '#64748b' }}>Локация</span><input value={location} onChange={(e) => setLocation(e.target.value)} className="ds-input" style={{ marginTop: 4 }} /></label>
              <label><span style={{ color: '#64748b' }}>Профиль участка</span><select value={siteProfile} onChange={(e) => setSiteProfile(e.target.value as SiteProfile)} className="ds-input" style={{ marginTop: 4 }}><option value="coast">Побережье</option><option value="foothills">Предгорья / склон</option></select></label>
              <label><span style={{ color: '#64748b' }}>Главный фасад</span><select value={facadeOrientation} onChange={(e) => setFacadeOrientation(e.target.value as FacadeOrientation)} className="ds-input" style={{ marginTop: 4 }}><option value="north">Север</option><option value="east">Восток</option><option value="south">Юг</option><option value="west">Запад</option></select></label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={poolEnabled} onChange={(e) => setPoolEnabled(e.target.checked)} />Разместить бассейн 4×8 м</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={parkingEnabled} onChange={(e) => setParkingEnabled(e.target.checked)} />Разместить парковку на 2 авто</label>
            </div>
            {validation.length > 0 && (
              <div className="ds-validation">
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Проверьте параметры:</div>
                <ul>{validation.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
            {user?.email && (
              <div style={{ marginTop: 16 }}>
                <label style={{ display: 'flex', flexDirection: 'column', fontSize: 14 }}>
                  <span style={{ color: '#64748b', marginBottom: 4 }}>Мои проекты</span>
                  <select
                    value={projectId ?? ''}
                    onChange={(e) => handleSelectProject(e.target.value)}
                    className="ds-input"
                    style={{ maxWidth: 320 }}
                    disabled={projectsLoading}
                  >
                    <option value="">— новый проект —</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({new Date(p.updatedAt).toLocaleDateString('ru-RU')})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {saveLoadError && (
              <div style={{ marginTop: 8, padding: 8, background: '#fef2f2', borderRadius: 8, fontSize: 13, color: '#991b1b' }}>
                {saveLoadError}
              </div>
            )}
            {saveLoadNotice && (
              <div style={{ marginTop: 8, padding: 8, background: '#f0fdf4', borderRadius: 8, fontSize: 13, color: '#047857' }}>
                {saveLoadNotice}
              </div>
            )}
            {user?.email && projectId && (
              <label style={{ display: 'flex', flexDirection: 'column', fontSize: 13, marginTop: 16, maxWidth: 420 }}>
                <span style={{ color: '#64748b', marginBottom: 4 }}>Что изменилось в этой версии (необязательно)</span>
                <input value={revisionLabel} onChange={(event) => setRevisionLabel(event.target.value.slice(0, 120))} className="ds-input" placeholder="Например: сместили дом от склона" />
              </label>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button type="button" className="ds-btn ds-btn-secondary" onClick={saveProject}>Сохранить проект</button>
              <button type="button" className="ds-btn ds-btn-secondary" onClick={loadProject}>Загрузить проект</button>
            </div>
            {shareUrl && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#047857' }}>Клиентский просмотр включён</div>
                <a href={shareUrl} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 4, fontSize: 12, overflowWrap: 'anywhere' }}>{shareUrl}</a>
                <button type="button" className="ds-btn ds-btn-rose" style={{ marginTop: 8 }} onClick={handleRevokeShareLink}>Закрыть доступ</button>
              </div>
            )}
          </Section>

          <Section title="Шаблоны бюро" right={user?.email ? <button type="button" className="ds-btn ds-btn-secondary" onClick={refreshTemplates} disabled={templatesLoading}>{templatesLoading ? 'Обновляем…' : 'Обновить'}</button> : undefined}>
            {!user?.email ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Войдите, чтобы сохранять повторяемые решения для своих проектов.</p>
            ) : (
              <>
                <p style={{ margin: '0 0 12px', color: '#64748b', fontSize: 14 }}>Применение шаблона меняет текущий эскиз, но не перезаписывает проект, пока вы не нажмёте «Сохранить проект».</p>
                {templatesLoading && templates.length === 0 ? <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Загружаем шаблоны…</p> : templates.length === 0 ? <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Пока нет шаблонов. Сохраните удачный вариант ниже.</p> : <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>{templates.map((template) => <div key={template.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 10, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}><span><strong>{template.name}</strong>{template.isPublic && <span style={{ marginLeft: 6, fontSize: 12, color: '#0f766e' }}>общий</span>}</span><button type="button" className="ds-btn ds-btn-secondary" onClick={() => handleApplyTemplate(template)}>Применить</button></div>)}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input value={templateName} onChange={(event) => setTemplateName(event.target.value.slice(0, 120))} className="ds-input" placeholder="Название шаблона" aria-label="Название шаблона" style={{ flex: '1 1 220px' }} />
                  <button type="button" className="ds-btn ds-btn-primary" onClick={handleCreateTemplate}>Сохранить как шаблон</button>
                </div>
              </>
            )}
          </Section>

          <Section title="История решений" right={projectId ? <span style={{ fontSize: 12, color: '#64748b' }}>{revisions.length} верс.</span> : undefined}>
            {!user?.email ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Войдите и сохраните проект, чтобы фиксировать решения и восстанавливать варианты.</p>
            ) : !projectId ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Сохраните проект — первая версия создаётся автоматически.</p>
            ) : revisionsLoading ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Загружаем историю…</p>
            ) : revisions.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Версии появятся после сохранения проекта.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ padding: 10, borderRadius: 10, background: '#ecfeff', color: '#155e75', fontSize: 13 }}>
                  Текущий проект публикуется всегда. Отметьте до двух прошлых версий, чтобы клиент сравнил варианты по одной ссылке, затем нажмите «Поделиться с клиентом».
                </div>
                {revisions.map((revision, index) => (
                  <div key={revision.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 10, borderRadius: 10, background: index === 0 ? '#f0fdf4' : '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div><strong>Версия {revision.revisionNumber}</strong>{index === 0 && <span style={{ marginLeft: 6, color: '#047857', fontSize: 12 }}>последняя</span>}<div style={{ marginTop: 2, color: '#64748b', fontSize: 12 }}>{revision.label || 'Без подписи'} · {new Date(revision.createdAt).toLocaleString('ru-RU')}</div></div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {index > 0 && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: sharedRevisionIds.includes(revision.id) ? '#0f766e' : '#475569', fontWeight: sharedRevisionIds.includes(revision.id) ? 700 : 500 }}>
                          <input type="checkbox" checked={sharedRevisionIds.includes(revision.id)} onChange={() => toggleSharedRevision(revision.id)} />
                          В сравнение
                        </label>
                      )}
                      <button type="button" className="ds-btn ds-btn-secondary" onClick={() => handleRestoreRevision(revision)} disabled={restoringRevisionId !== null}>{restoringRevisionId === revision.id ? 'Восстанавливаем…' : 'Восстановить'}</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p style={{ margin: '12px 0 0', color: '#64748b', fontSize: 12 }}>Восстановление не удаляет текущий вариант: перед ним автоматически создаётся контрольная точка.</p>
          </Section>

          <Section title="Клиентская обратная связь" right={projectId ? <button type="button" className="ds-btn ds-btn-secondary" onClick={() => refreshClientFeedback(projectId)} disabled={commentsLoading}>{commentsLoading ? 'Обновляем…' : 'Обновить'}</button> : undefined}>
            {!user?.email ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Войдите, чтобы видеть вопросы по проектам.</p>
            ) : !projectId ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Создайте проект и включите клиентскую ссылку, чтобы собирать вопросы здесь.</p>
            ) : commentsLoading && clientComments.length === 0 && clientDecisions.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Загружаем комментарии…</p>
            ) : clientComments.length === 0 && clientDecisions.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Пока нет вопросов или решений. Отправьте клиенту share-ссылку, когда будете готовы к обсуждению.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {newlyReadFeedbackCount > 0 && <div role="status" style={{ padding: 10, borderRadius: 10, background: '#eff6ff', color: '#1d4ed8', fontSize: 13 }}>Отмечено прочитанным новых ответов: {newlyReadFeedbackCount}.</div>}
                {clientDecisions.map((item) => (
                  <article key={item.id} style={{ padding: 10, borderRadius: 10, background: item.decision === 'approved' ? '#f0fdf4' : '#fffbeb', border: `1px solid ${item.decision === 'approved' ? '#bbf7d0' : '#fde68a'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12 }}><strong style={{ color: item.decision === 'approved' ? '#047857' : '#b45309' }}>{item.decision === 'approved' ? 'Клиент: концепт подходит' : 'Клиент: нужна доработка'}</strong><time dateTime={item.createdAt} style={{ color: '#64748b' }}>{new Date(item.createdAt).toLocaleString('ru-RU')}</time></div>
                    {item.revisionLabel && <div style={{ marginTop: 5, color: '#0f766e', fontSize: 12, fontWeight: 700 }}>Вариант: {item.revisionLabel}</div>}
                    <div style={{ marginTop: 4, color: '#475569', fontSize: 13 }}>{item.authorName || 'Гость'}{item.note ? ` · ${item.note}` : ''}</div>
                  </article>
                ))}
                {clientComments.map((comment) => (
                  <article key={comment.id} style={{ padding: 10, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: '#64748b', fontSize: 12 }}><strong style={{ color: '#334155' }}>{comment.authorName || 'Гость'}</strong><time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString('ru-RU')}</time></div>
                    {comment.revisionLabel && <div style={{ marginTop: 6, color: '#0f766e', fontSize: 12, fontWeight: 700 }}>Вариант: {comment.revisionLabel}</div>}
                    {comment.planPoint && <div style={{ marginTop: 6, color: '#c2410c', fontSize: 12, fontWeight: 700 }}>Метка на плане: {comment.planPoint.x}% × {comment.planPoint.y}%</div>}
                    <p style={{ margin: '7px 0 0', whiteSpace: 'pre-wrap', fontSize: 14 }}>{comment.body}</p>
                  </article>
                ))}
              </div>
            )}
          </Section>

          <Section title="Досье исходных данных участка" right={<span style={{ fontSize: 12, fontWeight: 700, color: readiness.sourceProgress.available === readiness.sourceProgress.total ? '#047857' : '#b45309' }}>{readiness.sourceProgress.available}/{readiness.sourceProgress.total} отмечено полученным</span>}>
            <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 14 }}>Это не автоматическая проверка документов. Статусы делают неизвестное видимым до передачи эскиза специалисту и клиенту.</p>
            <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 14 }}>
                <strong>Контур участка из GeoJSON</strong>
                <span style={{ color: '#64748b', fontSize: 12 }}>Файл читается только в браузере. GeoJSON трактуется как WGS84; для локальных метров укажите в properties `coordinateMode: "local-meters"`. Студия берёт габаритный конверт крупнейшего полигона, а не заменяет геодезическую привязку.</span>
                <input type="file" accept=".geojson,.json,application/geo+json,application/json" onChange={handleGeoJsonImport} className="ds-input" />
              </label>
              {boundaryImportError && <div role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 8 }}>{boundaryImportError}</div>}
              {boundaryImport && <div style={{ marginTop: 10, fontSize: 13, color: '#334155' }}><strong>{boundaryImport.label}</strong> · {boundaryImport.areaSqM.toFixed(0)} м² контур · {boundaryImport.widthM} × {boundaryImport.heightM} м конверт · {boundaryImport.coordinateMode === 'wgs84' ? 'координаты WGS84' : 'локальные метры'}<div style={{ color: '#64748b', marginTop: 3 }}>Эскиз использует прямоугольный конверт ({boundaryImport.envelopeAreaSqM.toFixed(0)} м²); разница с площадью контура: {Math.max(0, (1 - boundaryImport.areaSqM / boundaryImport.envelopeAreaSqM) * 100).toFixed(0)}%.</div></div>}
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', maxWidth: 420, marginBottom: 12 }}>
              <span style={{ color: '#64748b', fontSize: 13 }}>Кадастровый номер (только владельцу проекта)</span>
              <input value={siteReadiness.cadastralNumber} onChange={(event) => setSiteReadiness((current) => ({ ...current, cadastralNumber: event.target.value.slice(0, 64) }))} className="ds-input" placeholder="23:49:…" style={{ marginTop: 4 }} />
            </label>
            <div className="ds-grid-2">
              {siteEvidenceFields.map((field) => (
                <label key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ color: '#475569', fontSize: 14 }}>{field.label}</span>
                  <select value={siteReadiness[field.key]} onChange={(event) => setSiteReadiness((current) => ({ ...current, [field.key]: event.target.value as SiteReadiness[typeof field.key] }))} className="ds-input">
                    <option value="unknown">Неизвестно / не собрано</option>
                    <option value="requested">Запрошено</option>
                    <option value="available">Получено (отмечено автором)</option>
                  </select>
                  <span style={{ color: '#64748b', fontSize: 12 }}>{field.hint}</span>
                </label>
              ))}
            </div>
            <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: '#f8fafc', fontSize: 12, color: '#475569' }}>Кадастровый номер не передаётся через публичную ссылку. Статус «Получено» — заявление автора, а не результат проверки органом власти или специалистом.</div>
          </Section>

          <Section title="Паспорт эскиза · Сочи" right={<span style={{ fontSize: 12, fontWeight: 700, color: readiness.score >= 90 ? '#047857' : '#b45309' }}>{readiness.score}/100</span>}>
            <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 14 }}>{readiness.summary}</p>
            <div className="ds-grid-2" style={{ marginBottom: 12 }}>
              <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: '#64748b' }}>Площадь участка</div><strong>{readiness.plotArea.toFixed(0)} м²</strong></div>
              <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: '#64748b' }}>Суммарная площадь этажей</div><strong>{readiness.totalFloorArea.toFixed(0)} м²</strong></div>
              <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: '#64748b' }}>Пятно дома</div><strong>{readiness.buildingArea.toFixed(0)} м²</strong></div>
              <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: '#64748b' }}>Покрытие участка</div><strong>{readiness.coveragePercent.toFixed(1)}%</strong></div>
              <div style={{ padding: 12, borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: '#64748b' }}>Исходные данные</div><strong>{readiness.sourceProgress.available}/{readiness.sourceProgress.total} получено</strong></div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {readiness.checks.map((check) => <div key={check.label} style={{ padding: 10, borderRadius: 10, background: check.state === 'ready' ? '#f0fdf4' : '#fffbeb', fontSize: 13 }}><strong style={{ color: check.state === 'ready' ? '#047857' : '#b45309' }}>{check.state === 'ready' ? 'Готово' : 'Внимание'} · {check.label}</strong><div style={{ color: '#475569', marginTop: 2 }}>{check.detail}</div></div>)}
            </div>
            <div style={{ marginTop: 12, fontSize: 13, color: '#475569' }}><strong>Следующие шаги:</strong><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{readiness.nextSteps.map((step) => <li key={step}>{step}</li>)}</ul></div>
            <div style={{ marginTop: 12, fontSize: 11, color: '#64748b' }}>Это прозрачная геометрическая проверка эскиза, а не подтверждение соответствия нормам или инженерное заключение.</div>
          </Section>

          <Section title="Промты для 5 сцен">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {prompts.map((p, i) => (
                <div key={i} style={{ padding: 12, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{i + 1}. {p.goal}</div>
                  <div style={{ fontSize: 12, color: '#334155', whiteSpace: 'pre-wrap' }}>{p.prompt}</div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Параметры: {JSON.stringify(p.params)}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>Серверный эндпоинт: POST /api/gen-image → {'{ url | dataUrl }'}</div>
          </Section>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Section title="2D‑План (SVG)" right={<span style={{ fontSize: 12, color: '#64748b' }}>Масштаб: {scale.toFixed(1)} px/м</span>}>
            <div style={{ width: '100%', overflow: 'auto' }}>
              <svg ref={svgRef} width={plotW * scale + 80} height={plotH * scale + 80} style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0' }}>
                <g transform="translate(40,40)">
                  <rect x={0} y={0} width={plotW * scale} height={plotH * scale} fill="#f8fafc" stroke="#cbd5e1" />
                  <rect x={plan.houseX * scale} y={plan.houseY * scale} width={houseW * scale} height={houseH * scale} fill="#e2e8f0" stroke="#334155" />
                  <text x={(plan.houseX + houseW / 2) * scale} y={(plan.houseY + houseH / 2) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill="#0f172a">Дом {formatMeters(houseW)} × {formatMeters(houseH)}</text>
                  {poolPlaced && (
                    <g>
                      <rect x={plan.poolX * scale} y={plan.poolY * scale} width={4 * scale} height={8 * scale} fill="#bae6fd" stroke="#0284c7" />
                      <text x={(plan.poolX + 2) * scale} y={(plan.poolY + 4) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#075985">Бассейн 4×8 м</text>
                    </g>
                  )}
                  {parkingPlaced && (
                    <g>
                      <rect x={plan.parkX * scale} y={plan.parkY * scale} width={plan.parkW * scale} height={plan.parkH * scale} fill="#e5e7eb" stroke="#6b7280" strokeDasharray="4 3" />
                      <text x={(plan.parkX + plan.parkW / 2) * scale} y={(plan.parkY + plan.parkH / 2) * scale} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#374151">Парковка ×2</text>
                    </g>
                  )}
                  <path d={`M ${(plan.houseX + houseW / 2) * scale} ${(plan.houseY + houseH) * scale} v ${1 * scale}`} stroke="#94a3b8" strokeWidth={3} />
                  {poolPlaced && <path d={`M ${(plan.houseX + houseW / 2) * scale} ${plan.houseY * scale} v ${-1 * scale}`} stroke="#94a3b8" strokeWidth={3} />}
                  <Dim x1={0} y1={-12} x2={plotW * scale} y2={-12} label={`Ширина участка: ${formatMeters(plotW)}`} />
                  <Dim x1={-12} y1={0} x2={-12} y2={plotH * scale} label={`Длина участка: ${formatMeters(plotH)}`} />
                  <Dim x1={plan.houseX * scale} y1={(plan.houseY - 10) * scale} x2={(plan.houseX + houseW) * scale} y2={(plan.houseY - 10) * scale} label={`Дом X: ${formatMeters(houseW)}`} />
                  <Dim x1={(plan.houseX - 10) * scale} y1={plan.houseY * scale} x2={(plan.houseX - 10) * scale} y2={(plan.houseY + houseH) * scale} label={`Дом Y: ${formatMeters(houseH)}`} />
                  <Dim x1={0} y1={plan.houseY * scale} x2={plan.houseX * scale} y2={plan.houseY * scale} label={`Отступ слева: ${formatMeters(offs.left)}`} />
                  <Dim x1={(plan.houseX + houseW) * scale} y1={plan.houseY * scale} x2={plotW * scale} y2={plan.houseY * scale} label={`Справа: ${formatMeters(plotW - (plan.houseX + houseW))}`} />
                  <Dim x1={plan.houseX * scale} y1={0} x2={plan.houseX * scale} y2={plan.houseY * scale} label={`Спереди: ${formatMeters(offs.front)}`} />
                  <Dim x1={plan.houseX * scale} y1={(plan.houseY + houseH) * scale} x2={plan.houseX * scale} y2={plotH * scale} label={`Сзади: ${formatMeters(plotH - (plan.houseY + houseH))}`} />
                  {clientComments.filter((comment) => comment.planPoint).map((comment, index) => {
                    const point = comment.planPoint!
                    const x = (point.x / 100) * plotW * scale
                    const y = (point.y / 100) * plotH * scale
                    return <g key={`feedback-${comment.id}`} pointerEvents="none"><circle cx={x} cy={y} r="10" fill="#ea580c" stroke="#fff" strokeWidth="2" /><text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="700" fill="#fff">{index + 1}</text></g>
                  })}
                </g>
              </svg>
            </div>
          </Section>

          <Section title="3D‑Предпросмотр (масса здания)">
            <Scene3D
              plotW={plotW}
              plotH={plotH}
              houseW={houseW}
              houseH={houseH}
              floors={floors}
              floorH={floorH}
              offs={offs}
              poolEnabled={poolPlaced}
              parkingEnabled={parkingPlaced}
              plan={plan}
              onReady={onSceneReady}
            />
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>Поверните сцену мышью · Снимок попадёт в PDF/GLTF</div>
          </Section>

          {images.length > 0 && (
            <Section title="Галерея рендеров (ИИ)">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                {images.map((im, i) => (
                  <figure key={i} style={{ margin: 0, overflow: 'hidden', borderRadius: 12, border: '1px solid #e2e8f0', background: '#fff' }}>
                    <img src={im.url} alt={im.goal} style={{ width: '100%', height: 'auto' }} />
                    <figcaption style={{ padding: 8, fontSize: 12, color: '#475569' }}>{im.goal}</figcaption>
                  </figure>
                ))}
              </div>
            </Section>
          )}
        </div>
      </main>

      <footer style={{ maxWidth: 1280, margin: '0 auto', padding: '1rem', borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#64748b' }}>
        © {new Date().getFullYear()} Sochi House Project. Бэкенд обрабатывает /api/gen-image и /api/export-ifc.
      </footer>
    </div>
  )
}
