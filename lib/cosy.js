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

// The effective date of a post: prefer the week it covers, then publish/create.
export function postDate(post) {
  const raw = post.weekEnd || post.weekStart || post.publishedAt || post.createdAt
  if (!raw) return null
  const d = new Date(raw)
  if (isNaN(d)) return null
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), time: d.getTime() }
}

// Human label for a post's date range, matching the existing feed logic.
// A full calendar month collapses to "December 2026".
export function rangeLabel(post) {
  if (post.weekStart && post.weekEnd) {
    const [sy, sm, sd] = post.weekStart.split('-').map(Number)
    const [ey, em, ed] = post.weekEnd.split('-').map(Number)
    if (sy && sm && sd && ey && em && ed) {
      const lastDay = new Date(Date.UTC(ey, em, 0)).getUTCDate()
      if (sy === ey && sm === em && sd === 1 && ed === lastDay) {
        return `${cap(MONTHS_LONG[sm - 1])} ${sy}`
      }
      return `${cap(MONTHS_SHORT[sm - 1])} ${sd} – ${cap(MONTHS_SHORT[em - 1])} ${ed}, ${ey}`
    }
  }
  const d = post.publishedAt || post.createdAt
  if (d) {
    const date = new Date(d)
    if (!isNaN(date)) {
      return `${cap(MONTHS_LONG[date.getUTCMonth()])} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
    }
  }
  return ''
}

function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s }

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
