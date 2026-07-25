import type * as THREE from 'three'

export interface SceneMeshes {
  houseMesh: THREE.Mesh | null
  poolMesh: THREE.Mesh | null
  parkMesh: THREE.Mesh | null
}

export async function exportGltf(
  meshes: SceneMeshes,
  version: string
): Promise<void> {
  if (!meshes.houseMesh) return
  const THREE = await import('three')
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
  const exporter = new GLTFExporter()
  const group = new THREE.Group()
  if (meshes.houseMesh) group.add(meshes.houseMesh.clone())
  if (meshes.poolMesh) group.add(meshes.poolMesh.clone())
  if (meshes.parkMesh) group.add(meshes.parkMesh.clone())
  exporter.parse(
    group,
    (gltf: object) => {
      const blob = new Blob([JSON.stringify(gltf)], { type: 'model/gltf+json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `SOCHI_HOUSE_${version.replace(/\./g, '_')}.gltf`
      a.click()
      URL.revokeObjectURL(a.href)
    },
    null,
    { binary: false }
  )
}
