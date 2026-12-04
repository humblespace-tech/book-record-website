import clientPromise from '../../../lib/mongodb'
import { verifyAuth } from '../../../lib/auth'
import { storeImage, fetchRemoteImage, ImageError, SOURCES } from '../../../lib/images'

// Base64 of a 3 MB image is ~4 MB; Vercel caps request bodies at 4.5 MB.
export const config = { api: { bodyParser: { sizeLimit: '4.5mb' } } }

// POST /api/images  (admin only)
//   { data: "<base64>" }  store an uploaded image
//   { url: "https://…" }  download the image at that link and store a copy
// → 201 { id, url: "/media/<id>.<ext>", contentType, size }
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!verifyAuth(req)) return res.status(401).json({ error: 'Authentication required' })

  const { data, url, source } = req.body || {}
  try {
    let buf
    let origin = { source: 'upload', originalUrl: '' }
    if (typeof data === 'string' && data) {
      buf = Buffer.from(data.replace(/^data:[^,]*,/, ''), 'base64')
      if (SOURCES.includes(source)) origin.source = source
    } else if (typeof url === 'string' && url.trim()) {
      buf = await fetchRemoteImage(url.trim())
      origin = { source: SOURCES.includes(source) ? source : 'link', originalUrl: url.trim() }
    } else {
      return res.status(400).json({ error: 'Send an image file or a link to one.' })
    }

    const client = await clientPromise
    const saved = await storeImage(client.db('book-database'), buf, origin)
    return res.status(201).json(saved)
  } catch (error) {
    if (error instanceof ImageError) return res.status(error.status).json({ error: error.message })
    console.error('Image save failed:', error.message)
    return res.status(500).json({ error: 'Couldn’t save the image. Please try again.' })
  }
}
