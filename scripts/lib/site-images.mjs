// Keeping post images permanent: find images a post loads from other sites,
// download them, store a copy on humblespace (POST /api/images), and point the
// post at the copy. Shared by weekly-digest.mjs and fix-images.mjs.
import crypto from 'node:crypto'
import { decodeEntities } from './telegram.mjs'

const MAX_BYTES = 3 * 1024 * 1024 // matches the site's limit in lib/images.js

export function adminToken(secret) {
  return crypto.createHmac('sha256', secret).update('admin-session').digest('hex')
}

export const isTelegramImage = (url) => /telesco\.pe|cdn[^/]*telegram/i.test(url)

// Images in Markdown (![alt](url)) or editor HTML (<img src alt>) that point at
// another site. `raw` is the address exactly as written in the post (HTML may
// encode & as &amp;); `url` is the address to download.
export function externalImages(content) {
  const found = new Map()
  const c = String(content || '')
  for (const m of c.matchAll(/!\[([^\]]*)\]\(\s*(https?:\/\/[^)\s]+)\s*\)/g)) {
    if (!found.has(m[2])) found.set(m[2], { raw: m[2], url: m[2], alt: decodeEntities(m[1]) })
  }
  for (const m of c.matchAll(/<img\b[^>]*>/gi)) {
    const src = /\ssrc=["'](https?:\/\/[^"']+)["']/i.exec(m[0])
    if (!src || found.has(src[1])) continue
    const alt = /\salt=["']([^"']*)["']/i.exec(m[0])
    found.set(src[1], { raw: src[1], url: decodeEntities(src[1]), alt: alt ? decodeEntities(alt[1]) : '' })
  }
  return [...found.values()]
}

// Swap image addresses (keys: `raw` as written) for their stored copies.
export function replaceImageUrls(content, map) {
  if (!map.size) return content
  return String(content)
    .replace(/!\[([^\]]*)\]\(\s*(https?:\/\/[^)\s]+)\s*\)/g, (all, alt, url) => (map.has(url) ? `![${alt}](${map.get(url)})` : all))
    .replace(/<img\b[^>]*>/gi, (tag) =>
      tag.replace(/(\ssrc=["'])(https?:\/\/[^"']+)(["'])/i, (all, a, url, b) => (map.has(url) ? `${a}${map.get(url)}${b}` : all)))
}

export class DownloadError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.status = status
  }
}

export async function downloadImage(url) {
  let res
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HumblespaceImageCopy/1.0)', Accept: 'image/*' },
      signal: AbortSignal.timeout(20000),
    })
  } catch (e) {
    throw new DownloadError(`couldn't download (${e.name === 'TimeoutError' ? 'timed out' : e.message})`)
  }
  if (!res.ok) throw new DownloadError(`download failed (${res.status})`, res.status)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_BYTES) throw new DownloadError(`image is ${(buf.length / 1048576).toFixed(1)} MB, over the 3 MB limit`)
  return buf
}

export async function uploadImage({ siteUrl, secret, buf, source }) {
  const res = await fetch(`${siteUrl}/api/images`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `admin_token=${adminToken(secret)}` },
    body: JSON.stringify({ data: buf.toString('base64'), source }),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status === 401) throw new Error('site rejected the upload (401): ADMIN_SECRET does not match the deployed site')
  if (!res.ok) throw new Error(`site couldn't store it (${res.status}${json.error ? `: ${json.error}` : ''})`)
  return json.url
}

// Copy each image onto the site. When a download fails and `recover` is given,
// it may return a fresh address for the same image ({ url, label }) to try instead.
// With dryRun, images are downloaded (to check them) but nothing is stored, and
// the map stays empty.
export async function copyImages(images, { siteUrl, secret, source, recover, dryRun = false, log = () => {} }) {
  const map = new Map()
  const saved = [], recovered = [], failed = []
  for (const im of images) {
    try {
      const buf = await downloadImage(im.url)
      if (!dryRun) map.set(im.raw, await uploadImage({ siteUrl, secret, buf, source }))
      saved.push(im)
      log(`  ✓ ${dryRun ? 'reachable' : 'saved'}: ${im.alt || im.url.slice(0, 60)}`)
    } catch (err) {
      let reason = err.message
      const fresh = recover && err instanceof DownloadError ? await recover(im, err) : null
      if (fresh) {
        try {
          const buf = await downloadImage(fresh.url)
          if (!dryRun) map.set(im.raw, await uploadImage({ siteUrl, secret, buf, source: 'repair' }))
          recovered.push({ ...im, from: fresh.label })
          log(`  ↺ ${dryRun ? 'recoverable' : 'recovered'} from ${fresh.label}: ${im.alt || im.url.slice(0, 60)}`)
          continue
        } catch (err2) {
          reason = `${reason}; fresh copy from ${fresh.label} also failed (${err2.message})`
        }
      }
      failed.push({ ...im, reason })
      log(`  ✗ ${im.alt || im.url.slice(0, 60)}: ${reason}`)
    }
  }
  return { map, saved, recovered, failed }
}

// ---------------------------------------------------------------------------
// Recovering an expired Telegram image: Telegram replaces its image links after
// a while, so an old link can't be fixed directly. Instead, find the channel post
// the image came from by matching the image's description to the post's text,
// and take that post's current link. Only confident, unambiguous matches count.
// ---------------------------------------------------------------------------
const STOP = new Set(('the and for with that this from into about your what when are was were not but its his her their they them ' +
  'have has had why how who you our out all any can will just than then there these those over under very also more most some such ' +
  'only own same too off one two new now via http https www com').split(' '))

export function keywords(s) {
  return new Set(
    decodeEntities(String(s || '')).toLowerCase().replace(/['’]s\b/g, '')
      .split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)),
  )
}

export function bestTelegramMatch(alt, posts) {
  const want = keywords(alt)
  if (want.size < 2) return null
  const scored = posts
    .filter((p) => p.images.length === 1) // with several images we couldn't tell which one it was
    .map((p) => {
      const have = keywords(p.text.slice(0, 400))
      let hits = 0
      for (const w of want) if (have.has(w)) hits++
      return { post: p, hits, score: hits / want.size }
    })
    .sort((a, b) => b.score - a.score)
  const [best, next] = scored
  if (!best || best.hits < 2 || best.score < 0.6) return null
  if (next && next.score > best.score - 0.25) return null // too close to call
  return { url: best.post.images[0], label: `channel post ${best.post.id}`, score: best.score }
}
