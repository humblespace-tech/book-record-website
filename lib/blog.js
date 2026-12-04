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
    h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], p: [],
    a: ['href', 'title', 'target', 'rel'],
    ul: [], ol: [], li: [], blockquote: [],
    strong: [], em: [], s: [], del: [], code: [], pre: [], hr: [], br: [],
    img: ['src', 'alt', 'title'], figure: [], figcaption: [],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
}

function sanitize(html) {
  const clean = xss(html || '', XSS_OPTIONS)
  return clean
    // Open outbound links in a new tab, safely.
    .replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ')
    // Load post images only as the reader nears them, and make sure every image
    // has an alt attribute (empty when the author gave none).
    .replace(/<img\b([^>]*)>/g, (_, attrs) =>
      `<img loading="lazy" decoding="async"${/\salt=/.test(attrs) ? '' : ' alt=""'}${attrs}>`)
}

// True when the content is already HTML (from the visual editor) rather than Markdown.
function looksLikeHtml(content) {
  return /<(p|h[1-6]|ul|ol|blockquote|img|hr|pre|figure|br|strong|em)\b/i.test(content || '')
}

// Renders post content to sanitized HTML, accepting either HTML (new, visual
// editor) or Markdown (older posts) so both display correctly without migration.
export function renderContent(content) {
  const c = content || ''
  return looksLikeHtml(c) ? sanitize(c) : sanitize(marked.parse(c))
}

// Back-compat alias.
export function renderMarkdown(md) {
  return renderContent(md)
}

// Returns the URL of the first image in the content (Markdown or HTML), or ''.
export function firstImage(content) {
  const md = /!\[[^\]]*\]\(([^)\s]+)/.exec(content || '')
  if (md) return md[1]
  const html = /<img[^>]+src=["']([^"']+)["']/i.exec(content || '')
  return html ? html[1] : ''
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
    // Post type: 'issue' (a digest, monthly or weekly; the default) or a one-off
    // 'note' | 'review' | 'essay'. Existing posts have no type → 'issue'.
    type: doc.type || 'issue',
    status: doc.status || 'draft',
    weekStart: doc.weekStart || '',
    weekEnd: doc.weekEnd || '',
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  }
}
