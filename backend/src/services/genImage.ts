import Replicate from 'replicate'

export type ImageGenerationResult =
  | { status: 'generated'; sourceUrl: string }
  | { status: 'unavailable' }
  | { status: 'failed' }

async function getOutputUrl(output: unknown): Promise<string | null> {
  const first = Array.isArray(output) ? output[0] : output
  if (typeof first === 'string') return first
  if (!first || typeof first !== 'object') return null

  const value = first as { url?: string | (() => Promise<string> | string) }
  if (typeof value.url === 'string') return value.url
  if (typeof value.url === 'function') {
    const url = await value.url()
    return typeof url === 'string' ? url : null
  }
  return null
}

export async function generateImage(prompt: string): Promise<ImageGenerationResult> {
  const token = process.env.REPLICATE_API_TOKEN
  if (!token) return { status: 'unavailable' }

  try {
    const replicate = new Replicate({ auth: token })
    const model = process.env.REPLICATE_MODEL || 'black-forest-labs/flux-schnell'
    const output = await replicate.run(model as `${string}/${string}`, {
      input: { prompt, num_outputs: 1 },
    })
    const sourceUrl = await getOutputUrl(output)
    return sourceUrl ? { status: 'generated', sourceUrl } : { status: 'failed' }
  } catch (err) {
    console.error('Replicate image generation failed', err)
    return { status: 'failed' }
  }
}
