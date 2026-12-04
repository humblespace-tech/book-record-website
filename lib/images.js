// Permanent image storage for posts, kept in MongoDB next to the posts.
//
// Images are stored once, keyed by a hash of their bytes (the same image saved
// twice gets the same address), and served from /media/<id>.<ext> — see
// pages/api/images/[id].js and the rewrite in next.config.js. Server-only.
import crypto from 'crypto'

export const MEDIA_PREFIX = '/media/'
export const IMAGES_COLLECTION = 'images'

// Uploads are shrunk in the browser first (lib/imageUpload.js), so real images
// land far below this. It keeps one image comfortably inside a MongoDB document
// and inside Vercel's 4.5 MB request limit once base64-encoded.
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' }
export const SOURCES = ['upload', 'link', 'telegram', 'repair']

export class ImageError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

// Identify the format from the file's first bytes rather than trusting what
// the sender claims. SVG is deliberately not accepted: served from our own
// domain it could carry script.
export function sniffImageType(buf) {
  if (!buf || buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  const head6 = buf.subarray(0, 6).toString('latin1')
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif'
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return null
}

export function mediaPath(id, contentType) {
  return `${MEDIA_PREFIX}${id}.${EXT[contentType] || 'img'}`
}

// "/media/<id>.<ext>" or "<id>.<ext>" → "<id>", or null if it isn't one of ours.
export function mediaId(pathOrFile) {
  const m = /^(?:\/media\/)?([a-f0-9]{32})(?:\.(?:jpg|png|gif|webp))?$/.exec(String(pathOrFile || ''))
  return m ? m[1] : null
}

export async function storeImage(db, buf, { source = 'upload', originalUrl = '' } = {}) {
  const contentType = sniffImageType(buf)
  if (!contentType) throw new ImageError('That file isn’t a supported image (JPEG, PNG, GIF or WebP).', 415)
  if (buf.length > MAX_IMAGE_BYTES) {
    throw new ImageError(`That image is too large to store (${(buf.length / 1048576).toFixed(1)} MB; the limit is 3 MB).`, 413)
  }
  const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)
  await db.collection(IMAGES_COLLECTION).updateOne(
    { _id: id },
    {
      $setOnInsert: {
        data: buf,
        contentType,
        size: buf.length,
        source: SOURCES.includes(source) ? source : 'upload',
        originalUrl: String(originalUrl || '').slice(0, 2000),
        createdAt: new Date(),
      },
    },
    { upsert: true },
  )
  return { id, contentType, size: buf.length, url: mediaPath(id, contentType) }
}

// Hosts a server should never be asked to fetch from (its own machine or a
// private network). Copying is admin-only, but there's no reason to allow it.
function isPrivateHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (h.includes(':')) return h === '::1' || h === '::' || /^f[cd]/.test(h) || h.startsWith('fe80') || h.startsWith('::ffff:')
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h)
  if (!v4) return false
  const [a, b] = [Number(v4[1]), Number(v4[2])]
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

// Download an image from a link so a copy can be stored. Throws ImageError with
// a message suitable for showing to the author.
export async function fetchRemoteImage(url, { timeoutMs = 15000 } = {}) {
  let u
  try { u = new URL(url) } catch { throw new ImageError('That doesn’t look like a web link.') }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ImageError('Only http(s) links can be copied.')
  if (isPrivateHost(u.hostname)) throw new ImageError('That link points to a private address.')

  let res
  try {
    res = await fetch(u.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HumblespaceImageCopy/1.0)', Accept: 'image/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    throw new ImageError(e && e.name === 'TimeoutError' ? 'The image took too long to download.' : 'Couldn’t reach that link.', 502)
  }
  if (res.url && isPrivateHost(new URL(res.url).hostname)) throw new ImageError('That link redirects to a private address.')
  if (!res.ok) throw new ImageError(`The link returned an error (${res.status}); the image may have been removed or expired.`, 502)
  const declared = Number(res.headers.get('content-length') || 0)
  if (declared > MAX_IMAGE_BYTES) {
    throw new ImageError('That image is over 3 MB. Download it and use Upload instead, which shrinks it first.', 413)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_IMAGE_BYTES) {
    throw new ImageError('That image is over 3 MB. Download it and use Upload instead, which shrinks it first.', 413)
  }
  return buf
}
