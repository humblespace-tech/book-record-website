import clientPromise from '../../../lib/mongodb'
import { mediaId, IMAGES_COLLECTION } from '../../../lib/images'

// GET /media/<id>.<ext>  (rewritten here by next.config.js)
// An image's address never changes and its bytes never change (the id is a hash
// of them), so browsers and Vercel's CDN may keep it for a year: after the first
// view, readers get it from the CDN without touching the database.
const FOREVER = 'public, max-age=31536000, s-maxage=31536000, immutable'

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }

  const id = mediaId(req.query.id)
  if (!id) return res.status(404).end()

  const etag = `"${id}"`
  if (req.headers['if-none-match'] === etag) {
    res.setHeader('Cache-Control', FOREVER)
    res.setHeader('ETag', etag)
    return res.status(304).end()
  }

  try {
    const client = await clientPromise
    const doc = await client.db('book-database').collection(IMAGES_COLLECTION).findOne(
      { _id: id },
      { projection: { data: 1, contentType: 1 } },
    )
    if (!doc) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(404).end()
    }
    const buf = imageBytes(doc.data)
    res.setHeader('Content-Type', doc.contentType)
    res.setHeader('Content-Length', buf.length)
    res.setHeader('Cache-Control', FOREVER)
    res.setHeader('ETag', etag)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'none'")
    if (req.method === 'HEAD') return res.status(200).end()
    return res.status(200).end(buf)
  } catch (error) {
    console.error('Image read failed:', error.message)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(500).end()
  }
}

// The stored bytes come back as a BSON Binary (or a Buffer). Take exactly the
// image's bytes: a Buffer's `.buffer` can be a larger shared memory block.
function imageBytes(data) {
  if (Buffer.isBuffer(data)) return data
  const view = data && data._bsontype === 'Binary' ? data.buffer.subarray(0, data.position) : data
  return Buffer.from(view.buffer, view.byteOffset, view.byteLength)
}
