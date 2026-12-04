import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { bookSlug, stars, finishedLabel } from '../lib/cosy'

export default function Search() {
  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [ratingFilter, setRatingFilter] = useState('')
  const [sortBy, setSortBy] = useState('newest')

  useEffect(() => {
    fetch('/api/books')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setBooks(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const genres = [...new Set(books.flatMap(b => b.genre ? b.genre.split(', ').filter(Boolean) : []))].sort()

  const filtered = books
    .filter(book => {
      const q = query.toLowerCase()
      const matchesQuery = !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        (book.isbn && book.isbn.toLowerCase().includes(q)) ||
        (book.notes && book.notes.toLowerCase().includes(q))
      const matchesGenre = !genre || (book.genre && book.genre.split(', ').includes(genre))
      const matchesRating = !ratingFilter || book.rating >= parseInt(ratingFilter)
      return matchesQuery && matchesGenre && matchesRating
    })
    .sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.createdAt) - new Date(a.createdAt)
      if (sortBy === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt)
      if (sortBy === 'title') return a.title.localeCompare(b.title)
      if (sortBy === 'author') return a.author.localeCompare(b.author)
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0)
      return 0
    })

  const clearFilters = () => { setQuery(''); setGenre(''); setRatingFilter(''); setSortBy('newest') }
  const hasFilters = query || genre || ratingFilter || sortBy !== 'newest'

  return (
    <div className="cosy-page">
      <Head><title>search · humblespace</title></Head>
      <main className="cosy-col cosy-col--wide" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/bookshelf" style={st.navLink}>← bookshelf</Link>
          <Link href="/" style={st.navLink}>humblespace</Link>
        </nav>

        <header style={st.header}>
          <h1 style={st.h1}>search &amp; filter</h1>
          <p style={st.intro}>Find a book by title, author, or a word in the note.</p>
        </header>

        <div style={st.controls}>
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="search by title, author, isbn, or notes…"
            aria-label="Search books"
            style={st.searchInput}
          />
          <div style={st.filters}>
            <label style={st.filterItem}>
              <span style={st.filterLabel}>genre</span>
              <select value={genre} onChange={e => setGenre(e.target.value)} style={st.select}>
                <option value="">all genres</option>
                {genres.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label style={st.filterItem}>
              <span style={st.filterLabel}>min rating</span>
              <select value={ratingFilter} onChange={e => setRatingFilter(e.target.value)} style={st.select}>
                <option value="">any</option>
                {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}+ stars</option>)}
              </select>
            </label>
            <label style={st.filterItem}>
              <span style={st.filterLabel}>sort by</span>
              <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={st.select}>
                <option value="newest">newest first</option>
                <option value="oldest">oldest first</option>
                <option value="title">title a–z</option>
                <option value="author">author a–z</option>
                <option value="rating">highest rated</option>
              </select>
            </label>
            {hasFilters && <button onClick={clearFilters} style={st.clearBtn}>clear all</button>}
          </div>
        </div>

        {loading ? (
          <p style={st.loading}>loading books…</p>
        ) : (
          <>
            <p style={st.count}>
              {filtered.length === books.length
                ? `${books.length} book${books.length !== 1 ? 's' : ''} on the shelf`
                : `${filtered.length} of ${books.length} match`}
            </p>
            {filtered.length === 0 ? (
              <p style={st.loading}>nothing matches — try a gentler filter.</p>
            ) : (
              <div style={st.list}>
                {filtered.map(book => (
                  <Link key={book._id} href={`/bookshelf/${bookSlug(book.title)}`} style={st.row}>
                    <span style={st.rowTitle}>
                      {book.title}{' '}
                      {stars(book.rating) && <span style={st.rowStars}>{stars(book.rating)}</span>}
                    </span>
                    <span style={st.rowAuthor}>
                      by {book.author}
                      {book.genre && <span style={st.rowGenre}> · {book.genre.toLowerCase()}</span>}
                      {finishedLabel(book.dateFinished) && <span style={st.rowGenre}> · finished {finishedLabel(book.dateFinished)}</span>}
                    </span>
                    {book.notes && <span style={st.rowNotes}>{book.notes}</span>}
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '32px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '10px' },
  h1: { fontSize: '40px', fontWeight: 500, letterSpacing: '-0.01em' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },
  controls: { display: 'flex', flexDirection: 'column', gap: '16px' },
  searchInput: {
    width: '100%', padding: '12px 0', border: 0, borderBottom: '1px solid var(--rule)',
    background: 'transparent', color: 'var(--ink)', fontSize: '20px',
    fontFamily: "'Newsreader', Georgia, serif", outline: 'none', boxSizing: 'border-box',
  },
  filters: { display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-end' },
  filterItem: { display: 'flex', flexDirection: 'column', gap: '4px' },
  filterLabel: { fontSize: '14px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  select: {
    padding: '7px 8px', borderRadius: '6px', border: '1px solid var(--rule)', background: '#FCFAF4',
    color: 'var(--ink)', fontSize: '16px', cursor: 'pointer', fontFamily: "'Newsreader', Georgia, serif",
  },
  clearBtn: {
    padding: '7px 0', background: 'none', border: 0, cursor: 'pointer', color: 'var(--link)',
    fontStyle: 'italic', fontSize: '16px', fontFamily: "'Newsreader', Georgia, serif",
    textDecoration: 'underline', textUnderlineOffset: '3px', minHeight: '44px',
  },
  count: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  loading: { fontSize: '18px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  list: { display: 'flex', flexDirection: 'column' },
  row: { display: 'flex', flexDirection: 'column', gap: '3px', padding: '16px 0', borderBottom: '1px solid var(--rule)', color: 'var(--ink)' },
  rowTitle: { fontSize: '20px', lineHeight: 1.3 },
  rowStars: { color: 'var(--star)', fontSize: '15px', letterSpacing: '0.05em' },
  rowAuthor: { fontSize: '16px', fontStyle: 'italic', color: 'var(--ink-muted)' },
  rowGenre: { fontStyle: 'normal' },
  rowNotes: { fontSize: '16px', lineHeight: 1.5, color: 'var(--ink-muted)', marginTop: '2px' },
}
