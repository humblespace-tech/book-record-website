import clientPromise from '../../../lib/mongodb'
import { verifyAuth } from '../../../lib/auth'
import { firstImage } from '../../../lib/blog'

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
  const { slug } = req.query

  if (req.method === 'GET') {
    try {
      const post = await collection.findOne({ slug })
      if (!post) {
        return res.status(404).json({ error: 'Post not found' })
      }
      // Drafts are only visible to the admin.
      if (post.status !== 'published' && !verifyAuth(req)) {
        return res.status(404).json({ error: 'Post not found' })
      }
      return res.status(200).json(post)
    } catch (error) {
      console.error('Failed to fetch post:', error.message)
      return res.status(500).json({ error: 'Failed to fetch post' })
    }
  }

  if (!verifyAuth(req)) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  if (req.method === 'PUT') {
    try {
      const existing = await collection.findOne({ slug })
      if (!existing) {
        return res.status(404).json({ error: 'Post not found' })
      }

      const { title, excerpt, content, status, weekStart, weekEnd, coverImage, type } = req.body
      const update = { updatedAt: new Date() }

      if (title !== undefined) update.title = String(title).trim()
      if (excerpt !== undefined) update.excerpt = String(excerpt).trim()
      if (content !== undefined) update.content = content
      if (weekStart !== undefined) update.weekStart = weekStart
      if (weekEnd !== undefined) update.weekEnd = weekEnd
      if (type !== undefined) {
        update.type = ['issue', 'note', 'review', 'essay'].includes(type) ? type : 'issue'
      }

      // Explicit coverImage wins; otherwise keep in sync with the first image
      // in the content when the content changes and no cover was set manually.
      if (coverImage !== undefined) {
        update.coverImage = coverImage
      } else if (content !== undefined && !existing.coverImage) {
        update.coverImage = firstImage(content)
      }

      if (status !== undefined) {
        update.status = status === 'published' ? 'published' : 'draft'
        // Stamp publishedAt the first time it goes live.
        if (update.status === 'published' && !existing.publishedAt) {
          update.publishedAt = new Date()
        }
        if (update.status === 'draft') {
          update.publishedAt = null
        }
      }

      await collection.updateOne({ slug }, { $set: update })
      const updated = await collection.findOne({ slug })
      return res.status(200).json(updated)
    } catch (error) {
      console.error('Failed to update post:', error.message)
      return res.status(500).json({ error: 'Failed to update post' })
    }
  }

  if (req.method === 'DELETE') {
    try {
      const result = await collection.deleteOne({ slug })
      if (result.deletedCount === 0) {
        return res.status(404).json({ error: 'Post not found' })
      }
      return res.status(200).json({ message: 'Post deleted' })
    } catch (error) {
      console.error('Failed to delete post:', error.message)
      return res.status(500).json({ error: 'Failed to delete post' })
    }
  }

  res.setHeader('Allow', ['GET', 'PUT', 'DELETE'])
  return res.status(405).end(`Method ${req.method} Not Allowed`)
}
