// Shared, dependency-free helpers for the cosy redesign. Safe on both the
// server and the client (no marked/xss imports), so bookshelf pages can use it
// without pulling the markdown toolchain into their bundles.

export const MONTHS_LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
export const MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// Muted spine colours from the brief. Pick one per book deterministically.
export const SPINES = ['#C9B79C', '#A9B39A', '#D8C7A8', '#C4A08A', '#A7B2B8', '#E2D8C6', '#B8A894']

// Starting favourites (the author can change these via the book's favourite
// flag; this list is only the fallback when nothing has been flagged yet).
export const SUGGESTED_FAVOURITES = [
  'How to Win Friends and Influence People',
  'Tuesdays with Morrie',
  'The Five People You Meet in Heaven',
  "Man's Search For Meaning",
  'Man’s Search For Meaning',
  'Siddhartha',
  'The Almanack of Naval Ravikant',
  'Flowers for Algernon',
  'The Master of Love',
  'The Monk Who Sold His Ferrari',
]

// Small FNV-1a hash → stable per title, so spines never jump around.
export function hashStr(s) {
  let h = 2166136261 >>> 0
  const str = String(s || '')
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Spine dimensions, derived from the title. Favourite spines are a touch larger.
export function spineDims(title, favourite = false) {
  const h = hashStr(title)
  const height = 126 + (h % 6) * 10          // 126–176
  const width = 26 + (Math.floor(h / 6) % 4) * 5 // 26–41
  return favourite ? { width: width + 6, height: height + 16 } : { width, height }
}

export function spineColor(title) {
  return SPINES[hashStr(title) % SPINES.length]
}

// A slug for book pages (/bookshelf/<slug>). Matches lib/blog's slugify shape.
export function bookSlug(title) {
  return String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

// ★ rating string. Returns '' for no rating.
export function stars(rating) {
  const r = Math.max(0, Math.min(5, parseInt(rating) || 0))
  if (!r) return ''
  return '★'.repeat(r) + '☆'.repeat(5 - r)
}

// Parse a book's finish date into useful parts, or null when unknown/invalid.
// A plain Jan-1 date is treated as approximate ("sometime in YYYY").
export function parseFinish(dateFinished) {
  if (!dateFinished) return null
  const d = new Date(dateFinished)
  if (isNaN(d)) return null
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const day = d.getUTCDate()
  return { y, m, day, time: d.getTime(), approx: m === 0 && day === 1 }
}

// "22 march 2025" / "sometime in 2019" / '' when there is no finish date.
export function finishedLabel(dateFinished) {
  const f = parseFinish(dateFinished)
  if (!f) return ''
  if (f.approx) return `sometime in ${f.y}`
  return `${f.day} ${MONTHS_LONG[f.m]} ${f.y}`
}

// Short "mar 2025" for the places a post/book is mentioned.
export function shortMonthYear(dateFinished) {
  const f = parseFinish(dateFinished)
  if (!f) return ''
  return `${MONTHS_SHORT[f.m]} ${f.y}`
}

// Singapore is UTC+8 all year (no daylight saving). Publish times are read in
// Singapore time so a post published at 7am on the 5th isn't dated the 4th.
const SG_OFFSET_MS = 8 * 60 * 60 * 1000

// { y, m (0-11), d } for a 'YYYY-MM-DD' date (taken as written) or a timestamp
// (read in Singapore time). null when missing or unreadable.
function dayParts(raw) {
  if (!raw) return null
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number)
    return { y, m: m - 1, d }
  }
  const t = new Date(raw)
  if (isNaN(t)) return null
  const sg = new Date(t.getTime() + SG_OFFSET_MS)
  return { y: sg.getUTCFullYear(), m: sg.getUTCMonth(), d: sg.getUTCDate() }
}

// The effective date of a post: prefer the period it covers, then publish/create.
export function postDate(post) {
  const raw = post.weekEnd || post.weekStart || post.publishedAt || post.createdAt
  const p = dayParts(raw)
  if (!p) return null
  return { year: p.y, month: p.m, time: new Date(raw).getTime() }
}

// Day-first label for what a post covers, matching the bookshelf's
// "22 march 2025" style. The "covers from / to" dates decide it:
//   whole month          → "december 2026"
//   a range in one month → "1 – 7 dec 2026"
//   across months        → "30 nov – 6 dec 2026"  (or "… 2025 – … 2026")
//   no dates (a one-off) → the day it was published, "4 december 2026"
export function rangeLabel(post) {
  const start = dayParts(post.weekStart)
  const end = dayParts(post.weekEnd)
  if (start && end) {
    const sameYear = start.y === end.y
    const sameMonth = sameYear && start.m === end.m
    if (sameMonth && start.d === end.d) return dayLabel(start)
    const lastDay = new Date(Date.UTC(end.y, end.m + 1, 0)).getUTCDate()
    if (sameMonth && start.d === 1 && end.d === lastDay) return `${MONTHS_LONG[end.m]} ${end.y}`
    if (sameMonth) return `${start.d} – ${end.d} ${MONTHS_SHORT[end.m]} ${end.y}`
    if (sameYear) return `${start.d} ${MONTHS_SHORT[start.m]} – ${end.d} ${MONTHS_SHORT[end.m]} ${end.y}`
    return `${start.d} ${MONTHS_SHORT[start.m]} ${start.y} – ${end.d} ${MONTHS_SHORT[end.m]} ${end.y}`
  }
  const one = start || end || dayParts(post.publishedAt || post.createdAt)
  return one ? dayLabel(one) : ''
}

function dayLabel(p) { return `${p.d} ${MONTHS_LONG[p.m]} ${p.y}` }

// Post type → the little sage label after a title. Issues get no label.
export function typeLabel(type) {
  return { note: 'a note', review: 'a review', essay: 'an essay' }[type] || ''
}

// Normalise a post's type, defaulting to 'issue'.
export function postType(post) {
  const t = (post && post.type) || 'issue'
  return ['issue', 'note', 'review', 'essay'].includes(t) ? t : 'issue'
}

// Decide favourites for the shelf: honour flagged books, else fall back to the
// suggested starting list so the favourites shelf is never empty on first load.
export function resolveFavourites(books) {
  const flagged = books.filter(b => b.favourite === true)
  if (flagged.length) return new Set(flagged.map(b => b._id))
  const fav = new Set(SUGGESTED_FAVOURITES)
  return new Set(books.filter(b => fav.has(b.title)).map(b => b._id))
}
