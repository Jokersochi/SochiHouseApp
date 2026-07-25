import { useEffect, useRef } from 'react'
import type * as Three from 'three'
import type { PlanGeometry } from '../lib/planCalculations'
import type { Offsets } from '../lib/planCalculations'

export interface Scene3DMeshes {
  houseMesh: import('three').Mesh | null
  poolMesh: import('three').Mesh | null
  parkMesh: import('three').Mesh | null
}

export interface Scene3DProps {
  plotW: number
  plotH: number
  houseW: number
  houseH: number
  floors: number
  floorH: number
  offs: Offsets
  poolEnabled: boolean
  parkingEnabled: boolean
  plan: PlanGeometry
  onReady: (payload: { canvas: HTMLCanvasElement; meshes: Scene3DMeshes }) => void
}

const SCENE_HEIGHT = 380

export function Scene3D({
  plotW,
  plotH,
  houseW,
  houseH,
  floors,
  floorH,
  offs,
  poolEnabled,
  parkingEnabled,
  plan,
  onReady,
}: Scene3DProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | null = null
    const mount = mountRef.current
    if (!mount) return () => {}

    import('three').then((THREE) => {
      import('three/examples/jsm/controls/OrbitControls.js').then(({ OrbitControls }) => {
        if (disposed || !mountRef.current) return
        const width = mount.clientWidth ?? 640
        const scene = new THREE.Scene()
        scene.background = new THREE.Color(0xf3f6fb)
        const camera = new THREE.PerspectiveCamera(50, width / SCENE_HEIGHT, 0.1, 1000)
        camera.position.set(20, 18, 22)
        const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
        renderer.setSize(width, SCENE_HEIGHT)
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        if (canvasRef.current && mount.contains(canvasRef.current)) mount.removeChild(canvasRef.current)
        mount.appendChild(renderer.domElement)
        canvasRef.current = renderer.domElement

        const hemi = new THREE.HemisphereLight(0xffffff, 0x8ba0b3, 1)
        scene.add(hemi)
        const dir = new THREE.DirectionalLight(0xffffff, 0.9)
        dir.position.set(12, 22, 10)
        scene.add(dir)

        const plotGeom = new THREE.PlaneGeometry(plotW, plotH)
        const plotMat = new THREE.MeshStandardMaterial({ color: 0xe9edf5, side: THREE.DoubleSide })
        const plotMesh = new THREE.Mesh(plotGeom, plotMat)
        plotMesh.rotation.x = -Math.PI / 2
        scene.add(plotMesh)

        const houseGeom = new THREE.BoxGeometry(houseW, floors * floorH, houseH)
        const houseMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.2, roughness: 0.6 })
        const houseMesh = new THREE.Mesh(houseGeom, houseMat)
        const left = -plotW / 2 + offs.left + houseW / 2
        const front = -plotH / 2 + offs.front + houseH / 2
        houseMesh.position.set(left, (floors * floorH) / 2, front)
        scene.add(houseMesh)

        let poolMesh: Three.Mesh | null = null
        if (poolEnabled) {
          const poolGeom = new THREE.BoxGeometry(4, 0.3, 8)
          const poolMat = new THREE.MeshStandardMaterial({ color: 0x74b9ff, metalness: 0.1, roughness: 0.2 })
          poolMesh = new THREE.Mesh(poolGeom, poolMat)
          const px = -plotW / 2 + plan.poolX + 2
          const pz = -plotH / 2 + plan.poolY + 4
          poolMesh.position.set(px, 0.16, pz)
          scene.add(poolMesh)
        }

        let parkMesh: Three.Mesh | null = null
        if (parkingEnabled) {
          const parkGeom = new THREE.BoxGeometry(plan.parkW, 0.2, plan.parkH)
          const parkMat = new THREE.MeshStandardMaterial({ color: 0xd0d6df, metalness: 0.1, roughness: 0.8 })
          parkMesh = new THREE.Mesh(parkGeom, parkMat)
          const x = -plotW / 2 + plan.parkX + plan.parkW / 2
          const z = -plotH / 2 + plan.parkY + plan.parkH / 2
          parkMesh.position.set(x, 0.11, z)
          scene.add(parkMesh)
        }

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.target.set(0, 2, 0)
        controls.update()

        onReadyRef.current({
          canvas: renderer.domElement,
          meshes: { houseMesh, poolMesh, parkMesh },
        })

        const onResize = () => {
          const w = mountRef.current?.clientWidth ?? width
          camera.aspect = w / SCENE_HEIGHT
          camera.updateProjectionMatrix()
          renderer.setSize(w, SCENE_HEIGHT)
        }
        window.addEventListener('resize', onResize)

        const animate = () => {
          if (disposed) return
          renderer.render(scene, camera)
          requestAnimationFrame(animate)
        }
        animate()

        cleanup = () => {
          window.removeEventListener('resize', onResize)
          renderer.dispose()
          scene.traverse((obj) => {
            if ((obj as Three.Mesh).isMesh) {
              const m = obj as Three.Mesh
              m.geometry?.dispose?.()
              if (Array.isArray(m.material)) m.material.forEach((mat: Three.Material) => mat.dispose?.())
              else (m.material as Three.Material)?.dispose?.()
            }
          })
        }
      })
    })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [
    plotW,
    plotH,
    houseW,
    houseH,
    floors,
    floorH,
    offs.left,
    offs.front,
    poolEnabled,
    parkingEnabled,
    plan.poolX,
    plan.poolY,
    plan.parkW,
    plan.parkH,
    plan.parkX,
    plan.parkY,
  ])

  return <div ref={mountRef} className="scene3d-mount" style={{ width: '100%', height: SCENE_HEIGHT, borderRadius: '1rem', border: '1px solid #e2e8f0', background: '#fff' }} />
}
