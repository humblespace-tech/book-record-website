import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useAuth } from '../lib/AuthContext'
import {
  spineDims, spineColor, bookSlug, stars, parseFinish, finishedLabel, resolveFavourites,
} from '../lib/cosy'

const GENRE_OPTIONS = ['Fiction', 'Non-Fiction', 'Science', 'History', 'Fantasy', 'Mystery', 'Philosophy', 'Business', 'Self-help', 'Life', 'Marketing', 'Other']
const THIS_YEAR = new Date().getUTCFullYear()

function firstSentence(text) {
  const t = String(text || '').trim()
  if (!t) return ''
  const m = t.match(/^.*?[.!?](?=\s|$)/)
  const s = m ? m[0] : t
  return s.length > 160 ? s.slice(0, 157).trimEnd() + '…' : s
}

export default function Bookshelf() {
  const { isAdmin, logout } = useAuth()
  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentReadId, setCurrentReadId] = useState(null)
  const [selected, setSelected] = useState(null) // { shelfId, bookId }
  const [open, setOpen] = useState({})
  const [editingBook, setEditingBook] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [editMessage, setEditMessage] = useState('')

  const fetchBooks = () => {
    fetch('/api/books')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setBooks(data); setLoading(false) })
      .catch(() => setLoading(false))
  }
  const fetchCurrentRead = () => {
    fetch('/api/current-read')
      .then(res => res.json())
      .then(data => setCurrentReadId(data ? data.bookId : null))
      .catch(() => {})
  }
  useEffect(() => { fetchBooks(); fetchCurrentRead() }, [])

  // ---- Build shelves -------------------------------------------------------
  const favSet = resolveFavourites(books)
  const finishTime = (b) => { const f = parseFinish(b.dateFinished); return f ? f.time : -Infinity }

  const favBooks = books
    .filter(b => favSet.has(b._id))
    .sort((a, b) => finishTime(b) - finishTime(a))

  const dated = books.filter(b => parseFinish(b.dateFinished))
  const undated = books.filter(b => !parseFinish(b.dateFinished))
  const yearMap = {}
  dated.forEach(b => { const y = parseFinish(b.dateFinished).y; (yearMap[y] = yearMap[y] || []).push(b) })
  Object.values(yearMap).forEach(list => list.sort((a, b) => finishTime(b) - finishTime(a)))
  const yearKeys = Object.keys(yearMap).map(Number).sort((a, b) => b - a)

  const shelves = []
  if (favBooks.length) shelves.push({ id: 'fav', label: 'favourites', note: 'the ones that shaped me', books: favBooks, fav: true })
  yearKeys.forEach(y => shelves.push({ id: String(y), label: String(y), note: '', books: yearMap[y] }))
  if (undated.length) shelves.push({ id: 'sometime', label: 'sometime', note: '', books: undated })

  // Open defaults once books arrive: favourites + current & last year.
  useEffect(() => {
    if (!books.length) return
    setOpen(prev => {
      if (Object.keys(prev).length) return prev
      const init = {}
      if (favBooks.length) init.fav = true
      yearKeys.forEach(y => { init[String(y)] = y >= THIS_YEAR - 1 })
      if (undated.length) init.sometime = false
      return init
    })
  }, [books]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) => setOpen(o => ({ ...o, [id]: !o[id] }))
  const pick = (shelfId, bookId) =>
    setSelected(s => (s && s.shelfId === shelfId && s.bookId === bookId ? null : { shelfId, bookId }))

  const currentBook = currentReadId ? books.find(b => b._id === currentReadId) : null
  const nightstand = currentBook || { title: 'Poison For Breakfast', author: 'Lemony Snicket', _fallback: true }

  // ---- Admin ---------------------------------------------------------------
  const openEditModal = (book) => {
    setEditingBook(book)
    setEditForm({
      title: book.title || '', author: book.author || '', isbn: book.isbn || '',
      genre: book.genre || '', rating: book.rating ? String(book.rating) : '',
      notes: book.notes || '', pages: book.pages ? String(book.pages) : '',
      coverUrl: book.coverUrl || '', dateFinished: book.dateFinished || '',
      favouriteQuote: book.favouriteQuote || '', favourite: book.favourite === true, aside: book.aside || '',
    })
    setEditMessage('')
  }
  const closeEditModal = () => { setEditingBook(null); setEditForm(null); setEditMessage('') }
  const handleEditChange = (e) => {
    const { name, value, type, checked } = e.target
    setEditForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }
  const toggleEditGenre = (g) => setEditForm(prev => {
    const current = prev.genre ? prev.genre.split(', ').filter(Boolean) : []
    const updated = current.includes(g) ? current.filter(x => x !== g) : [...current, g]
    return { ...prev, genre: updated.join(', ') }
  })
  const handleEditSubmit = async (e) => {
    e.preventDefault()
    setEditMessage('')
    try {
      const res = await fetch('/api/books?id=' + editingBook._id, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editForm),
      })
      if (res.ok) { setEditMessage('Saved.'); fetchBooks(); setTimeout(closeEditModal, 800) }
      else { const d = await res.json(); setEditMessage(d.error || 'Failed to update book') }
    } catch { setEditMessage('Something went wrong') }
  }
  const deleteBook = async (id, title) => {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return
    const res = await fetch('/api/books?id=' + id, { method: 'DELETE' })
    if (res.ok) { setBooks(books.filter(b => b._id !== id)); if (id === currentReadId) clearCurrentRead() }
  }
  const setCurrentRead = async (bookId) => {
    const res = await fetch('/api/current-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookId }) })
    if (res.ok) setCurrentReadId(bookId)
  }
  const clearCurrentRead = async () => {
    const res = await fetch('/api/current-read', { method: 'DELETE' })
    if (res.ok) setCurrentReadId(null)
  }

  return (
    <div className="cosy-page">
      <Head>
        <title>bookshelf · humblespace</title>
        <meta name="description" content="Books that kept me company, shelved by the year I finished them." />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="cosy-col cosy-col--wide" style={st.col}>
        <nav aria-label="Main" style={st.topNav}>
          <Link href="/" style={st.navLink}>← humblespace</Link>
          <a href="https://t.me/humblespace" style={st.navLink}>telegram</a>
        </nav>

        <header style={st.header}>
          <h1 style={st.h1}>bookshelf</h1>
          <p style={st.intro}>Books that kept me company, shelved by the year I finished them. Tap a spine.</p>
          <nav aria-label="Bookshelf" style={st.subNav}>
            <Link href="/search" style={st.subLink}>search</Link>
            <Link href="/statistics" style={st.subLink}>reading stats</Link>
            <Link href="/quotes" style={st.subLink}>favourite quotes</Link>
            <Link href="/to-read" style={st.subLink}>reading list</Link>
            {isAdmin && <Link href="/add-book" style={st.subLink}>add a book</Link>}
            {isAdmin && <button onClick={logout} style={st.subBtn}>log out</button>}
          </nav>
        </header>

        {/* On the nightstand */}
        <div style={st.nightstand}>
          <div aria-hidden="true" style={{ ...st.nightSpine, background: spineColor(nightstand.title) }} />
          <div style={st.nightText}>
            <span className="cosy-note" style={st.nightNote}>on the nightstand</span>
            <span style={st.nightTitle}>
              <span style={{ fontWeight: 500 }}>{nightstand.title}</span>{' '}
              <span style={st.nightAuthor}>by {nightstand.author}</span>
            </span>
            {isAdmin && currentBook && (
              <button onClick={clearCurrentRead} style={st.tinyBtn}>clear</button>
            )}
          </div>
        </div>

        {loading ? (
          <p style={st.loading}>finding the books…</p>
        ) : shelves.length === 0 ? (
          <p style={st.loading}>no books on the shelf yet.</p>
        ) : shelves.map(sh => {
          const isOpen = !!open[sh.id]
          const sel = selected && selected.shelfId === sh.id ? sh.books.find(b => b._id === selected.bookId) : null
          return (
            <section key={sh.id} style={st.shelf}>
              <button type="button" onClick={() => toggle(sh.id)} aria-expanded={isOpen} style={st.shelfHeader}>
                <span style={st.shelfLabel}>{sh.label}</span>
                <span style={st.shelfCount}>{sh.books.length} {sh.books.length === 1 ? 'book' : 'books'}</span>
                {sh.note && <span className="cosy-note" style={st.shelfNote}>{sh.note}</span>}
                <span style={st.shelfArrow}>{isOpen ? 'fold up' : 'open'}</span>
              </button>

              {isOpen && (
                <div style={st.shelfBody}>
                  <div className="cosy-shelf-scroll" style={st.spineRow}>
                    {sh.books.map(b => {
                      const dims = spineDims(b.title, sh.fav)
                      const lifted = sel && sel._id === b._id
                      return (
                        <button
                          key={b._id}
                          type="button"
                          onClick={() => pick(sh.id, b._id)}
                          aria-label={`${b.title} by ${b.author}`}
                          aria-pressed={!!lifted}
                          style={{
                            ...st.spine,
                            flex: `0 0 ${dims.width}px`,
                            height: `${dims.height}px`,
                            background: spineColor(b.title),
                            transform: lifted ? 'translateY(-10px)' : 'none',
                          }}
                        >
                          <span style={st.spineText}>{b.title}</span>
                        </button>
                      )
                    })}
                  </div>

                  {sel && (
                    <div style={st.detail}>
                      <p style={st.detailTitle}>
                        <span style={{ fontWeight: 500 }}>{sel.title}</span>{' '}
                        <span style={st.detailAuthor}>by {sel.author}</span>{' '}
                        {stars(sel.rating) && <span style={st.detailStars} aria-label={`${sel.rating} out of 5 stars`}>{stars(sel.rating)}</span>}
                      </p>
                      {firstSentence(sel.notes) && <p style={st.detailNote}>{firstSentence(sel.notes)}</p>}
                      <p style={st.detailMeta}>
                        {finishedLabel(sel.dateFinished) && <>finished {finishedLabel(sel.dateFinished)} · </>}
                        <Link href={`/library/${bookSlug(sel.title)}`} style={st.detailLink}>read the full note →</Link>
                      </p>
                      {isAdmin && (
                        <div style={st.detailAdmin}>
                          <button onClick={() => openEditModal(sel)} style={st.tinyBtn}>edit</button>
                          {sel._id !== currentReadId
                            ? <button onClick={() => setCurrentRead(sel._id)} style={st.tinyBtn}>mark reading</button>
                            : <span style={st.tinyNote}>currently reading</span>}
                          <button onClick={() => deleteBook(sel._id, sel.title)} style={st.tinyBtnDanger}>delete</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>

      {editingBook && editForm && (
        <div style={st.overlay} onClick={closeEditModal}>
          <div style={st.modal} onClick={e => e.stopPropagation()}>
            <div style={st.modalHead}>
              <h2 style={st.modalTitle}>edit book</h2>
              <button onClick={closeEditModal} style={st.modalClose} aria-label="Close">×</button>
            </div>
            {editMessage && <p style={st.modalMsg}>{editMessage}</p>}
            <form onSubmit={handleEditSubmit} style={st.form}>
              <Field label="Title"><input name="title" value={editForm.title} onChange={handleEditChange} required style={st.input} /></Field>
              <Field label="Author"><input name="author" value={editForm.author} onChange={handleEditChange} required style={st.input} /></Field>
              <Field label="Genre">
                <div style={st.pills}>
                  {GENRE_OPTIONS.map(g => {
                    const on = editForm.genre ? editForm.genre.split(', ').includes(g) : false
                    return <button key={g} type="button" onClick={() => toggleEditGenre(g)} style={on ? st.pillOn : st.pill}>{g}</button>
                  })}
                </div>
              </Field>
              <div style={st.formRow}>
                <Field label="Rating">
                  <select name="rating" value={editForm.rating} onChange={handleEditChange} style={st.input}>
                    <option value="">No rating</option>
                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </Field>
                <Field label="Date finished"><input name="dateFinished" type="date" value={editForm.dateFinished} onChange={handleEditChange} style={st.input} /></Field>
              </div>
              <Field label="Notes"><textarea name="notes" value={editForm.notes} onChange={handleEditChange} style={{ ...st.input, minHeight: '80px' }} /></Field>
              <Field label="Favourite quote"><textarea name="favouriteQuote" value={editForm.favouriteQuote} onChange={handleEditChange} style={{ ...st.input, minHeight: '60px' }} placeholder="One per line for several" /></Field>
              <Field label="Aside (handwritten note)"><input name="aside" value={editForm.aside} onChange={handleEditChange} style={st.input} placeholder="e.g. one to reread" /></Field>
              <Field label="Cover image URL"><input name="coverUrl" value={editForm.coverUrl && !editForm.coverUrl.startsWith('data:') ? editForm.coverUrl : ''} onChange={handleEditChange} style={st.input} placeholder="https://…" /></Field>
              <label style={st.checkRow}>
                <input type="checkbox" name="favourite" checked={editForm.favourite} onChange={handleEditChange} />
                <span>a favourite (shows on the favourites shelf)</span>
              </label>
              <div style={st.formActions}>
                <button type="button" onClick={closeEditModal} style={st.cancelBtn}>cancel</button>
                <button type="submit" style={st.saveBtn}>save changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label style={st.field}>
      <span style={st.fieldLabel}>{label}</span>
      {children}
    </label>
  )
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '48px' },
  topNav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '10px' },
  h1: { fontSize: '40px', fontWeight: 500, letterSpacing: '-0.01em' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },
  subNav: { display: 'flex', flexWrap: 'wrap', gap: '0 18px', fontSize: '16px', fontStyle: 'italic', alignItems: 'baseline' },
  subLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  subBtn: { color: 'var(--ink-muted)', padding: '10px 0', background: 'none', border: 0, cursor: 'pointer', font: 'inherit', fontStyle: 'italic' },

  nightstand: { display: 'flex', alignItems: 'center', gap: '16px' },
  nightSpine: { flex: '0 0 26px', height: '92px', borderRadius: '2px', transform: 'rotate(-8deg)' },
  nightText: { display: 'flex', flexDirection: 'column', gap: '2px' },
  nightNote: { fontSize: '22px' },
  nightTitle: { fontSize: '19px' },
  nightAuthor: { fontStyle: 'italic', color: 'var(--ink-muted)' },

  loading: { fontSize: '18px', fontStyle: 'italic', color: 'var(--ink-faint)' },

  shelf: { display: 'flex', flexDirection: 'column', gap: '12px' },
  shelfHeader: {
    display: 'flex', alignItems: 'baseline', gap: '12px', minHeight: '44px', padding: 0,
    background: 'none', border: 0, cursor: 'pointer', fontFamily: "'Newsreader', Georgia, serif",
    color: 'var(--ink)', textAlign: 'left', flexWrap: 'wrap',
  },
  shelfLabel: { fontSize: '22px', fontWeight: 500 },
  shelfCount: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  shelfNote: { fontSize: '21px' },
  shelfArrow: { marginLeft: 'auto', fontSize: '15px', color: 'var(--ink-faint)', fontStyle: 'italic' },

  shelfBody: { display: 'flex', flexDirection: 'column', gap: '12px' },
  spineRow: { display: 'flex', gap: '4px', alignItems: 'flex-end', paddingTop: '16px', borderBottom: '2px solid var(--shelf)' },
  spine: {
    border: 0, borderRadius: '2px 2px 0 0', cursor: 'pointer', color: 'var(--ink)',
    padding: '8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'transform 0.2s',
  },
  spineText: {
    writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontFamily: "'Newsreader', Georgia, serif",
    fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxHeight: '100%',
  },
  detail: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '4px' },
  detailTitle: { fontSize: '18px', lineHeight: 1.5 },
  detailAuthor: { fontStyle: 'italic', color: 'var(--ink-muted)' },
  detailStars: { color: 'var(--star)', letterSpacing: '0.05em' },
  detailNote: { fontSize: '17px', lineHeight: 1.6, color: '#5E544C' },
  detailMeta: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  detailLink: { color: 'var(--link)', textDecoration: 'underline', textUnderlineOffset: '3px' },
  detailAdmin: { display: 'flex', gap: '14px', marginTop: '2px' },
  tinyBtn: { background: 'none', border: 0, padding: '4px 0', cursor: 'pointer', color: 'var(--ink-faint)', font: 'inherit', fontSize: '14px', fontStyle: 'italic' },
  tinyBtnDanger: { background: 'none', border: 0, padding: '4px 0', cursor: 'pointer', color: '#A14A3A', font: 'inherit', fontSize: '14px', fontStyle: 'italic' },
  tinyNote: { color: 'var(--sage)', fontSize: '14px', fontStyle: 'italic' },

  // Admin modal
  overlay: { position: 'fixed', inset: 0, background: 'rgba(58,51,45,0.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px', overflowY: 'auto', zIndex: 50 },
  modal: { background: 'var(--paper)', borderRadius: '12px', border: '1px solid var(--rule)', padding: '28px', maxWidth: '560px', width: '100%', boxShadow: '0 20px 50px rgba(58,51,45,0.18)' },
  modalHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  modalTitle: { fontSize: '24px', fontWeight: 500 },
  modalClose: { background: 'none', border: 0, fontSize: '28px', lineHeight: 1, cursor: 'pointer', color: 'var(--ink-muted)' },
  modalMsg: { marginBottom: '12px', fontStyle: 'italic', color: 'var(--ink-soft)' },
  form: { display: 'flex', flexDirection: 'column', gap: '14px' },
  formRow: { display: 'flex', gap: '14px', flexWrap: 'wrap' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px', flex: '1 1 200px' },
  fieldLabel: { fontSize: '14px', fontStyle: 'italic', color: 'var(--ink-muted)' },
  input: { width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid var(--rule)', background: '#FCFAF4', color: 'var(--ink)', fontSize: '16px', fontFamily: "'Newsreader', Georgia, serif", boxSizing: 'border-box' },
  pills: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  pill: { padding: '5px 12px', borderRadius: '16px', border: '1px solid var(--rule)', background: 'transparent', color: 'var(--ink-muted)', cursor: 'pointer', fontSize: '14px', fontFamily: "'Newsreader', Georgia, serif" },
  pillOn: { padding: '5px 12px', borderRadius: '16px', border: '1px solid var(--link)', background: 'rgba(154,74,42,0.1)', color: 'var(--link)', cursor: 'pointer', fontSize: '14px', fontFamily: "'Newsreader', Georgia, serif" },
  checkRow: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', color: 'var(--ink-soft)', cursor: 'pointer' },
  formActions: { display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '4px' },
  cancelBtn: { padding: '9px 18px', borderRadius: '20px', border: '1px solid var(--rule)', background: 'transparent', color: 'var(--ink-muted)', cursor: 'pointer', fontFamily: "'Newsreader', Georgia, serif", fontSize: '16px' },
  saveBtn: { padding: '9px 20px', borderRadius: '20px', border: 0, background: 'var(--link)', color: '#FBF7EF', cursor: 'pointer', fontFamily: "'Newsreader', Georgia, serif", fontSize: '16px' },
}
