import clientPromise from '../../../lib/mongodb'
import { verifyAuth } from '../../../lib/auth'
import { slugify, firstImage } from '../../../lib/blog'

export default async function handler(req, res) {
  let client
  try {
    client = await clientPromise
  } catch (error) {
    console.error('MongoDB connection error:', error.message)
    return res.status(500).json({ error: 'Database connection failed: ' + error.message })
  }

  const db = client.db('book-database')
  const collection = db.collection('blogPosts')

  if (req.method === 'GET') {
    try {
      const includeDrafts = req.query.all === '1' && verifyAuth(req)
      const filter = includeDrafts ? {} : { status: 'published' }
      const docs = await collection
        .find(filter)
        .sort({ weekStart: -1, publishedAt: -1, createdAt: -1 })
        .toArray()
      // Drop the heavy content field, but derive a coverImage from it first
      // so posts created before the field existed still get a preview.
      const posts = docs.map(({ content, ...rest }) => ({
        ...rest,
        coverImage: rest.coverImage || firstImage(content),
      }))
      if (!includeDrafts) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
      } else {
        res.setHeader('Cache-Control', 'no-store')
      }
      return res.status(200).json(posts)
    } catch (error) {
      console.error('Failed to fetch posts:', error.message)
      return res.status(500).json({ error: 'Failed to fetch posts' })
    }
  }

  if (req.method === 'POST') {
    if (!verifyAuth(req)) {
      return res.status(401).json({ error: 'Authentication required' })
    }
    try {
      const { title, excerpt, content, status, weekStart, weekEnd, coverImage, type } = req.body
      const VALID_TYPES = ['issue', 'note', 'review', 'essay']
      const postType = VALID_TYPES.includes(type) ? type : 'issue'

      if (!title || !title.trim()) {
        return res.status(400).json({ error: 'Title is required' })
      }

      // Build a unique slug from the title.
      const base = slugify(title) || 'post'
      let slug = base
      let n = 1
      while (await collection.findOne({ slug })) {
        slug = `${base}-${n++}`
      }

      const now = new Date()
      const publish = status === 'published'
      const post = {
        title: title.trim(),
        slug,
        excerpt: (excerpt || '').trim(),
        content: content || '',
        coverImage: coverImage || firstImage(content),
        type: postType,
        status: publish ? 'published' : 'draft',
        weekStart: weekStart || '',
        weekEnd: weekEnd || '',
        publishedAt: publish ? now : null,
        createdAt: now,
        updatedAt: now,
      }

      const result = await collection.insertOne(post)
      return res.status(201).json({ ...post, _id: result.insertedId })
    } catch (error) {
      console.error('Failed to create post:', error.message)
      return res.status(500).json({ error: 'Failed to create post' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).end(`Method ${req.method} Not Allowed`)
}
