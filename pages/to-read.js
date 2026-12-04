import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../lib/AuthContext'

export default function ToRead() {
  const { isAdmin } = useAuth()
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [fetchingCover, setFetchingCover] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/to-read')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setEntries(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (title && author && title.trim() && author.trim()) {
      const timer = setTimeout(async () => {
        setFetchingCover(true)
        try {
          const params = new URLSearchParams({ title, author })
          const res = await fetch(`/api/covers?${params}`)
          const data = await res.json()
          setCoverUrl(data.coverUrl || '')
        } catch { setCoverUrl('') } finally { setFetchingCover(false) }
      }, 800)
      return () => clearTimeout(timer)
    } else {
      setCoverUrl('')
    }
  }, [title, author])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !author.trim()) return
    setSubmitting(true)
    setMessage('')
    try {
      const res = await fetch('/api/to-read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), author: author.trim(), coverUrl }),
      })
      if (res.ok) {
        const newEntry = await res.json()
        setEntries(prev => [newEntry, ...prev])
        setTitle(''); setAuthor(''); setCoverUrl('')
        setMessage('Added to the list.')
        setTimeout(() => setMessage(''), 3000)
      } else {
        const data = await res.json()
        setMessage(data.error || 'Failed to add book')
      }
    } catch { setMessage('Something went wrong') } finally { setSubmitting(false) }
  }

  const deleteEntry = async (id, entryTitle) => {
    if (!confirm(`Remove "${entryTitle}" from the list?`)) return
    const res = await fetch('/api/to-read?id=' + id, { method: 'DELETE' })
    if (res.ok) setEntries(entries.filter(e => e._id !== id))
  }

  return (
    <div className="cosy-page">
      <Head>
        <title>reading list · humblespace</title>
        <meta name="description" content="Books on the reading radar." />
      </Head>
      <main className="cosy-col" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/bookshelf" style={st.navLink}>← bookshelf</Link>
          <Link href="/" style={st.navLink}>humblespace</Link>
        </nav>

        <header style={st.header}>
          <h1 style={st.h1}>reading list</h1>
          <p style={st.intro}>Books waiting their turn. Suggest one if you like.</p>
        </header>

        <form onSubmit={handleSubmit} style={st.form}>
          {message && <p style={st.message}>{message}</p>}
          <div style={st.formRow}>
            <label style={st.field}>
              <span style={st.fieldLabel}>title</span>
              <input value={title} onChange={e => setTitle(e.target.value)} required style={st.input} placeholder="book title" />
            </label>
            <label style={st.field}>
              <span style={st.fieldLabel}>author</span>
              <input value={author} onChange={e => setAuthor(e.target.value)} required style={st.input} placeholder="author name" />
            </label>
          </div>
          {fetchingCover && <p style={st.subtle}>looking for a cover…</p>}
          {coverUrl && <img src={coverUrl} alt="Cover preview" style={st.preview} />}
          <button type="submit" disabled={submitting} style={{ ...st.submitBtn, opacity: submitting ? 0.6 : 1 }}>
            {submitting ? 'adding…' : 'add to list'}
          </button>
        </form>

        {loading ? (
          <p style={st.subtle}>loading the list…</p>
        ) : entries.length === 0 ? (
          <p style={st.subtle}>nothing on the list yet.</p>
        ) : (
          <div style={st.list}>
            {entries.map(entry => (
              <div key={entry._id} style={st.row}>
                {entry.coverUrl
                  ? <img src={entry.coverUrl} alt="" style={st.cover} loading="lazy" decoding="async" />
                  : <div aria-hidden="true" style={st.coverPlaceholder} />}
                <div style={st.rowText}>
                  <span style={st.rowTitle}>{entry.title}</span>
                  <span style={st.rowAuthor}>by {entry.author}</span>
                </div>
                {isAdmin && (
                  <button onClick={() => deleteEntry(entry._id, entry.title)} style={st.removeBtn} aria-label={`Remove ${entry.title}`}>remove</button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '36px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '10px' },
  h1: { fontSize: '40px', fontWeight: 500, letterSpacing: '-0.01em' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },

  form: { display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px', borderBottom: '1px solid var(--rule)' },
  message: { fontStyle: 'italic', color: 'var(--ink-soft)' },
  formRow: { display: 'flex', gap: '16px', flexWrap: 'wrap' },
  field: { display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 200px' },
  fieldLabel: { fontSize: '14px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  input: {
    width: '100%', padding: '10px 0', border: 0, borderBottom: '1px solid var(--rule)',
    background: 'transparent', color: 'var(--ink)', fontSize: '18px',
    fontFamily: "'Newsreader', Georgia, serif", outline: 'none', boxSizing: 'border-box',
  },
  subtle: { fontSize: '16px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  preview: { width: '70px', height: 'auto', borderRadius: '4px', boxShadow: '0 4px 12px rgba(58,39,35,0.15)' },
  submitBtn: {
    alignSelf: 'flex-start', padding: '10px 22px', borderRadius: '22px', border: 0, background: 'var(--link)',
    color: '#FBF7EF', fontSize: '16px', cursor: 'pointer', fontFamily: "'Newsreader', Georgia, serif",
  },

  list: { display: 'flex', flexDirection: 'column' },
  row: { display: 'flex', alignItems: 'center', gap: '16px', padding: '14px 0', borderBottom: '1px solid var(--rule)' },
  cover: { width: '44px', height: '66px', objectFit: 'cover', borderRadius: '3px', flexShrink: 0, boxShadow: '0 2px 8px rgba(58,39,35,0.12)' },
  coverPlaceholder: { width: '44px', height: '66px', borderRadius: '3px', background: 'var(--placeholder)', flexShrink: 0 },
  rowText: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' },
  rowTitle: { fontSize: '19px', lineHeight: 1.3 },
  rowAuthor: { fontSize: '16px', fontStyle: 'italic', color: 'var(--ink-muted)' },
  removeBtn: { flexShrink: 0, background: 'none', border: 0, cursor: 'pointer', color: '#A14A3A', fontStyle: 'italic', fontSize: '15px', fontFamily: "'Newsreader', Georgia, serif", padding: '10px 0', minHeight: '44px' },
}
