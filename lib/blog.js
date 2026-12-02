import { marked } from 'marked'
import xss from 'xss'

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

const XSS_OPTIONS = {
  whiteList: {
    h1: [], h2: [], h3: [], h4: [], p: [],
    a: ['href', 'title', 'target', 'rel'],
    ul: [], ol: [], li: [], blockquote: [],
    strong: [], em: [], code: [], pre: [], hr: [], br: [],
    img: ['src', 'alt', 'title'], figure: [], figcaption: [],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
}

// Converts Markdown to sanitized HTML. Content is admin-authored or
// admin-reviewed, but we still sanitize since the page is public.
export function renderMarkdown(md) {
  const rawHtml = marked.parse(md || '')
  const clean = xss(rawHtml, XSS_OPTIONS)
  // Open outbound links in a new tab, safely.
  return clean.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ')
}

// Returns the URL of the first markdown image in the content, or '' if none.
export function firstImage(content) {
  const m = /!\[[^\]]*\]\(([^)\s]+)/.exec(content || '')
  return m ? m[1] : ''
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
    coverImage: doc.coverImage || firstImage(doc.content),
    status: doc.status || 'draft',
    weekStart: doc.weekStart || '',
    weekEnd: doc.weekEnd || '',
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  }
}
