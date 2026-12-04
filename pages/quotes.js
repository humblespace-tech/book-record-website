import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { bookSlug } from '../lib/cosy'

export default function Quotes() {
  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/books')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setBooks(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const withQuotes = books.filter(b => b.favouriteQuote && b.favouriteQuote.trim())

  return (
    <div className="cosy-page">
      <Head>
        <title>favourite quotes · humblespace</title>
        <meta name="description" content="Words worth remembering from the bookshelf." />
      </Head>
      <main className="cosy-col" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/bookshelf" style={st.navLink}>← bookshelf</Link>
          <Link href="/" style={st.navLink}>humblespace</Link>
        </nav>

        <header style={st.header}>
          <h1 style={st.h1}>favourite quotes</h1>
          <p style={st.intro}>Words worth remembering, kept from the books along the way.</p>
        </header>

        {loading ? (
          <p style={st.loading}>gathering the lines…</p>
        ) : withQuotes.length === 0 ? (
          <p style={st.loading}>no quotes saved yet.</p>
        ) : (
          <div style={st.list}>
            {withQuotes.map(book => (
              book.favouriteQuote.split('\n').map(q => q.trim()).filter(Boolean).map((q, i) => (
                <figure key={book._id + '-' + i} style={st.item}>
                  <blockquote style={st.quote}>&ldquo;{q}&rdquo;</blockquote>
                  <figcaption style={st.cap}>
                    <Link href={`/bookshelf/${bookSlug(book.title)}`} style={st.capLink}>{book.title}</Link>
                    <span style={st.capAuthor}> — {book.author}</span>
                  </figcaption>
                </figure>
              ))
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '40px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '10px' },
  h1: { fontSize: '40px', fontWeight: 500, letterSpacing: '-0.01em' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },
  loading: { fontSize: '18px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  list: { display: 'flex', flexDirection: 'column', gap: '36px' },
  item: { margin: 0, display: 'flex', flexDirection: 'column', gap: '10px' },
  quote: { margin: '0 0 0 28px', fontSize: '24px', lineHeight: 1.45, fontStyle: 'italic', color: '#4A4039' },
  cap: { marginLeft: '28px', fontSize: '16px', color: 'var(--ink-faint)' },
  capLink: { color: 'var(--ink)', fontStyle: 'normal' },
  capAuthor: { fontStyle: 'italic' },
}
