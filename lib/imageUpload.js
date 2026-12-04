// Browser-side helpers for adding images to posts. They shrink an image before
// upload so posts stay fast, then store it on the site (POST /api/images), which
// returns a permanent /media/... address.

// The post column is 620px wide, so 1600px covers sharp, high-density screens.
// Tall images (screenshots of threads) may stay taller so their text is legible.
const MAX_WIDTH = 1600
const MAX_HEIGHT = 2400
// A file already this small and within the size limits is uploaded untouched.
const KEEP_AS_IS_BYTES = 450 * 1024
const SERVER_LIMIT_BYTES = 3 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new window.Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This browser can’t read that image. Try saving it as a JPEG or PNG first.')) }
    img.src = url
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

// Returns a Blob ready to upload: the original when it's already small and a
// supported type, otherwise a resized JPEG (or PNG, for small graphics with
// transparency or sharp edges).
export async function prepareImage(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  if (file.type === 'image/svg+xml') throw new Error('SVG images aren’t supported. Please use JPEG, PNG, GIF or WebP.')

  // Animated GIFs would lose their animation if redrawn, so keep them as they are.
  if (file.type === 'image/gif') {
    if (file.size > SERVER_LIMIT_BYTES) throw new Error('That GIF is over 3 MB. Please use a smaller one.')
    return file
  }

  const img = await loadImage(file)
  const w = img.naturalWidth, h = img.naturalHeight
  const scale = Math.min(1, MAX_WIDTH / w, MAX_HEIGHT / h)
  if (scale === 1 && file.size <= KEEP_AS_IS_BYTES && ACCEPTED.includes(file.type)) return file

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'

  if (file.type === 'image/png') {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const png = await canvasToBlob(canvas, 'image/png')
    if (png && png.size <= 900 * 1024) return png
  }

  // JPEG has no transparency, so paint a white background first.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.85)
  if (!jpeg) throw new Error('Couldn’t process that image. Try a different file.')
  return jpeg
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(new Error('Couldn’t read that file.'))
    reader.readAsDataURL(blob)
  })
}

async function postImage(body) {
  const res = await fetch('/api/images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status === 401) throw new Error('You’ve been logged out. Log in again, then retry.')
  if (!res.ok) throw new Error(json.error || `Upload failed (${res.status}).`)
  return json.url
}

// Upload an image file from the author's computer. Resolves to "/media/…".
export async function uploadImageFile(file) {
  const blob = await prepareImage(file)
  if (blob.size > SERVER_LIMIT_BYTES) throw new Error('That image is still over 3 MB after shrinking. Please use a smaller one.')
  return postImage({ data: await blobToBase64(blob) })
}

// Store a copy of the image at a link, so the post doesn't depend on another
// site keeping it online. Resolves to "/media/…".
export async function saveImageFromLink(url) {
  return postImage({ url })
}

// True for addresses that are already stored on this site.
export function isOnSite(src) {
  return typeof src === 'string' && src.startsWith('/')
}
