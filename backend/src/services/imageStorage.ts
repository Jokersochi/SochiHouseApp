import { randomUUID } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

const MAX_IMAGE_BYTES = 12 * 1024 * 1024

function extensionFor(contentType: string | null): string {
  if (contentType?.includes('png')) return 'png'
  if (contentType?.includes('webp')) return 'webp'
  return 'jpg'
}

/** Persists a provider image so saved projects do not depend on expiring third-party URLs. */
export async function persistGeneratedImage(sourceUrl: string): Promise<string> {
  const response = await fetch(sourceUrl)
  if (!response.ok) throw new Error(`Failed to download generated image: ${response.status}`)

  const contentLength = Number(response.headers.get('content-length') || 0)
  if (contentLength > MAX_IMAGE_BYTES) throw new Error('Generated image is too large')

  const image = Buffer.from(await response.arrayBuffer())
  if (image.length === 0 || image.length > MAX_IMAGE_BYTES) throw new Error('Generated image is invalid or too large')

  const dir = process.env.IMAGE_STORAGE_DIR || path.join(__dirname, '..', '..', 'releases', 'renders')
  await mkdir(dir, { recursive: true })
  const filename = `${randomUUID()}.${extensionFor(response.headers.get('content-type'))}`
  await writeFile(path.join(dir, filename), image)
  return `/releases/renders/${filename}`
}
