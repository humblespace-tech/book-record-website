import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

marked.setOptions({ breaks: true, gfm: true })

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

const SANITIZE_OPTIONS = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'p', 'a', 'ul', 'ol', 'li', 'blockquote',
    'strong', 'em', 'code', 'pre', 'hr', 'br', 'img', 'figure', 'figcaption',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'data'],
  transformTags: {
    a: (tagName, attribs) => ({
      tagName: 'a',
      attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' },
    }),
  },
}

// Converts Markdown to sanitized HTML. Content is admin-authored or
// admin-reviewed, but we still sanitize since the page is public.
export function renderMarkdown(md) {
  const rawHtml = marked.parse(md || '')
  return sanitizeHtml(rawHtml, SANITIZE_OPTIONS)
}

// Shapes a MongoDB post document into a plain, serializable object for props.
export function serializePost(doc) {
  if (!doc) return null
  return {
    _id: doc._id ? String(doc._id) : null,
    title: doc.title || '',
    slug: doc.slug || '',
    excerpt: doc.excerpt || '',
    content: doc.content || '',
    status: doc.status || 'draft',
    weekStart: doc.weekStart || '',
    weekEnd: doc.weekEnd || '',
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  }
}
