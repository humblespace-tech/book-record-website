import Head from 'next/head'
import Link from 'next/link'
import clientPromise from '../../lib/mongodb'
import {
  bookSlug, spineColor, spineDims, stars, finishedLabel, shortMonthYear, parseFinish,
} from '../../lib/cosy'

export default function BookPage({ book, mentions, neighbours, alsoBy, prev, next }) {
  const genres = book.genre ? book.genre.split(', ').filter(Boolean).map(g => g.toLowerCase()) : []
  const finished = finishedLabel(book.dateFinished)
  const metaBits = [finished && `finished ${finished}`, genres.join(', ')].filter(Boolean).join(' · ')
  const quotes = (book.favouriteQuote || '').split('\n').map(q => q.trim()).filter(Boolean)
  const ratingStr = stars(book.rating)

  return (
    <div className="cosy-page">
      <Head>
        {/* One string, not mixed children: mixing adds a stray "<!-- -->" to the served title. */}
        <title>{`${book.title} · bookshelf · humblespace`}</title>
        <meta name="description" content={`${book.title} by ${book.author}`} />
      </Head>

      <article className="cosy-col" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/bookshelf" style={st.navLink}>← bookshelf</Link>
          <Link href="/" style={st.navLink}>humblespace</Link>
        </nav>

        <header style={st.header}>
          {book.coverUrl
            ? <img src={book.coverUrl} alt={`${book.title} cover`} style={st.cover} />
            : <div aria-hidden="true" style={{ ...st.coverPlaceholder, background: spineColor(book.title) }}>{book.title}</div>}
          <div style={st.headText}>
            <h1 style={st.h1}>{book.title}</h1>
            <div style={st.author}>{book.author}</div>
            {metaBits && <div style={st.meta}>{metaBits}</div>}
            <div style={st.ratingRow}>
              {ratingStr && <span aria-label={`${book.rating} out of 5 stars`} style={st.stars}>{ratingStr}</span>}
              {book.aside && <span className="cosy-note" style={st.aside}>{book.aside}</span>}
            </div>
          </div>
        </header>

        {book.notes && (
          <section style={st.section}>
            <h2 style={st.h2}>what i thought</h2>
            <p style={st.body}>{book.notes}</p>
          </section>
        )}

        {quotes.length > 0 && (
          <section style={st.section}>
            <h2 style={st.h2}>{quotes.length > 1 ? 'lines i kept' : 'a line i kept'}</h2>
            {quotes.map((q, i) => (
              <blockquote key={i} style={st.quote}>&ldquo;{q}&rdquo;</blockquote>
            ))}
          </section>
        )}

        {mentions.length > 0 && (
          <section style={st.sectionTight}>
            <h2 style={st.h2}>where it comes up</h2>
            {mentions.map(m => (
              <Link key={m.slug} href={`/blog/${m.slug}`} style={st.mention}>
                <span style={st.mentionDate}>{m.date}</span>
                <span style={st.mentionBody}>
                  <span style={st.mentionTitle}>{m.title}</span>
                  {m.excerpt && <span style={st.mentionTeaser}>{m.excerpt}</span>}
                </span>
              </Link>
            ))}
          </section>
        )}

        {(neighbours.length > 1 || alsoBy) && (
          <section style={st.section}>
            <h2 style={st.h2}>nearby on the shelf</h2>
            <div style={st.nearbyRow}>
              {neighbours.length > 1 && (
                <div style={st.spineRow}>
                  {neighbours.map(n => {
                    const dims = spineDims(n.title)
                    const isCurrent = n.slug === book.slug
                    return (
                      <Link
                        key={n.slug}
                        href={`/bookshelf/${n.slug}`}
                        aria-label={n.title}
                        aria-current={isCurrent ? 'page' : undefined}
                        style={{
                          ...st.spine,
                          width: `${dims.width}px`,
                          height: `${dims.height}px`,
                          background: spineColor(n.title),
                          transform: isCurrent ? 'translateY(-10px)' : 'none',
                        }}
                      >
                        <span style={st.spineText}>{n.title}</span>
                      </Link>
                    )
                  })}
                </div>
              )}
              {alsoBy && (
                <Link href={`/bookshelf/${alsoBy.slug}`} style={st.alsoBy}>
                  <span className="cosy-note" style={st.alsoByNote}>also by {alsoBy.lastName}</span>
                  <span style={st.alsoByTitle}>
                    {alsoBy.title}{' '}
                    {stars(alsoBy.rating) && <span style={st.alsoByStars}>{stars(alsoBy.rating)}</span>}
                  </span>
                </Link>
              )}
            </div>
          </section>
        )}

        <nav aria-label="More books" style={st.more}>
          {prev
            ? <Link href={`/bookshelf/${prev.slug}`} style={st.moreLink}>← {prev.title}</Link>
            : <span />}
          {next
            ? <Link href={`/bookshelf/${next.slug}`} style={st.moreLink}>{next.title} →</Link>
            : <span />}
        </nav>
      </article>
    </div>
  )
}

function lastNameOf(author) {
  const parts = String(author || '').trim().split(/\s+/)
  return (parts[parts.length - 1] || author || '').toLowerCase()
}

function plain(b) {
  return {
    _id: String(b._id),
    title: b.title || '',
    author: b.author || '',
    slug: bookSlug(b.title),
    genre: b.genre || '',
    rating: b.rating || 0,
    notes: b.notes || '',
    favouriteQuote: b.favouriteQuote || '',
    aside: b.aside || '',
    coverUrl: b.coverUrl || '',
    dateFinished: b.dateFinished || '',
  }
}

export async function getServerSideProps(context) {
  const { slug } = context.params
  try {
    const client = await clientPromise
    const db = client.db('book-database')
    const rawBooks = await db.collection('books').find({}).toArray()
    const books = rawBooks.map(plain)

    const book = books.find(b => b.slug === slug)
    if (!book) return { notFound: true }

    // Mentions: published posts whose title/excerpt/content names this book.
    const posts = await db
      .collection('blogPosts')
      .find({ status: 'published' }, { projection: { title: 1, slug: 1, excerpt: 1, content: 1, weekStart: 1, weekEnd: 1, publishedAt: 1, createdAt: 1 } })
      .toArray()
    const needle = book.title.toLowerCase()
    const mentions = posts
      .filter(p => {
        const hay = `${p.title || ''} ${p.excerpt || ''} ${p.content || ''}`.toLowerCase()
        return needle.length >= 4 && hay.includes(needle)
      })
      .map(p => ({
        slug: p.slug,
        title: p.title || '',
        excerpt: p.excerpt || '',
        date: shortMonthYear(p.weekEnd || p.weekStart || p.publishedAt || p.createdAt),
      }))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    // Neighbours in finish-date order (only books that have a finish date).
    const dated = books
      .filter(b => parseFinish(b.dateFinished))
      .sort((a, b) => parseFinish(b.dateFinished).time - parseFinish(a.dateFinished).time)
    const idx = dated.findIndex(b => b.slug === book.slug)

    let neighbours = []
    let prev = null
    let next = null
    if (idx !== -1) {
      const newer = dated[idx - 1] || null // finished after (more recent)
      const older = dated[idx + 1] || null // finished before
      neighbours = [newer, dated[idx], older].filter(Boolean).map(b => ({ title: b.title, slug: b.slug }))
      // "previous book" = the one finished just before (older), "next" = newer.
      prev = older ? { title: older.title, slug: older.slug } : null
      next = newer ? { title: newer.title, slug: newer.slug } : null
    }

    // Also by the same author.
    const sameAuthor = books.find(b => b.slug !== book.slug && b.author && book.author && b.author.toLowerCase() === book.author.toLowerCase())
    const alsoBy = sameAuthor
      ? { title: sameAuthor.title, slug: sameAuthor.slug, rating: sameAuthor.rating, lastName: lastNameOf(sameAuthor.author) }
      : null

    return { props: { book, mentions, neighbours, alsoBy, prev, next } }
  } catch (error) {
    console.error('Failed to load book page:', error.message)
    return { notFound: true }
  }
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '44px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },

  header: { display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'flex-end' },
  cover: { flex: '0 0 112px', width: '112px', height: '168px', objectFit: 'cover', borderRadius: '3px 8px 8px 3px', boxShadow: 'inset 6px 0 0 rgba(58,51,45,0.12), 0 8px 18px rgba(58,51,45,0.12)' },
  coverPlaceholder: {
    flex: '0 0 112px', width: '112px', height: '168px', borderRadius: '3px 8px 8px 3px',
    boxShadow: 'inset 6px 0 0 rgba(58,51,45,0.12), 0 8px 18px rgba(58,51,45,0.12)',
    display: 'flex', alignItems: 'flex-end', padding: '12px', boxSizing: 'border-box',
    fontSize: '15px', lineHeight: 1.15, color: 'var(--ink)',
  },
  headText: { flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: '8px' },
  h1: { fontSize: '40px', fontWeight: 500, lineHeight: 1.1, letterSpacing: '-0.01em' },
  author: { fontSize: '19px', fontStyle: 'italic', color: 'var(--ink-soft)' },
  meta: { fontSize: '16px', color: 'var(--ink-faint)' },
  ratingRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '6px 16px', marginTop: '2px' },
  stars: { fontSize: '18px', color: 'var(--star)', letterSpacing: '0.08em' },
  aside: { fontSize: '24px' },

  section: { display: 'flex', flexDirection: 'column', gap: '14px' },
  sectionTight: { display: 'flex', flexDirection: 'column', gap: '6px' },
  h2: { fontSize: '22px', fontWeight: 500 },
  body: { fontSize: '19px', lineHeight: 1.7 },
  quote: { margin: '0 0 0 28px', fontSize: '24px', lineHeight: 1.45, fontStyle: 'italic', color: '#4A4039' },

  mention: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', padding: '10px 0', color: 'var(--ink)' },
  mentionDate: { flex: '0 0 84px', fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)', paddingTop: '2px' },
  mentionBody: { flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: '2px' },
  mentionTitle: { fontSize: '19px', lineHeight: 1.4 },
  mentionTeaser: { fontSize: '15px', color: 'var(--ink-muted)' },

  nearbyRow: { display: 'flex', flexWrap: 'wrap', gap: '20px 32px', alignItems: 'flex-end' },
  spineRow: { display: 'flex', gap: '4px', alignItems: 'flex-end', paddingTop: '8px', borderBottom: '2px solid var(--shelf)' },
  spine: { borderRadius: '2px 2px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)', overflow: 'hidden' },
  spineText: { writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: '13px', whiteSpace: 'nowrap' },
  alsoBy: { display: 'flex', flexDirection: 'column', gap: '2px', color: 'var(--ink)', paddingBottom: '4px' },
  alsoByNote: { fontSize: '21px' },
  alsoByTitle: { fontSize: '18px' },
  alsoByStars: { color: 'var(--star)', fontSize: '15px', letterSpacing: '0.05em' },

  more: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '16px', paddingTop: '24px', borderTop: '1px solid var(--rule)', fontSize: '17px' },
  moreLink: { color: 'var(--ink-soft)', padding: '10px 0' },
}
