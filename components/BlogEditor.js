import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { marked } from 'marked'
import { useAuth } from '../lib/AuthContext'

marked.setOptions({ breaks: true, gfm: true })

// Shared create/edit form for blog posts. `existing` is null when creating.
export default function BlogEditor({ existing }) {
  const { isAdmin, loading: authLoading } = useAuth()
  const router = useRouter()

  const [form, setForm] = useState({
    title: existing?.title || '',
    excerpt: existing?.excerpt || '',
    content: existing?.content || '',
    coverImage: existing?.coverImage || '',
    weekStart: existing?.weekStart || '',
    weekEnd: existing?.weekEnd || '',
  })
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    if (!authLoading && !isAdmin) router.replace('/')
  }, [authLoading, isAdmin, router])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
  }

  const save = async (status) => {
    if (!form.title.trim()) {
      setMessage('Title is required')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const body = { ...form, status }
      const url = existing ? '/api/blog/' + existing.slug : '/api/blog'
      const method = existing ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (res.ok) {
        router.push(status === 'published' ? `/blog/${data.slug}` : '/')
      } else {
        setMessage(data.error || 'Failed to save')
        setSaving(false)
      }
    } catch (err) {
      setMessage('Something went wrong')
      setSaving(false)
    }
  }

  if (authLoading || !isAdmin) {
    return (
      <div style={styles.container}>
        <main style={styles.main}>
          <p style={styles.checking}>{authLoading ? 'Checking access…' : 'Redirecting…'}</p>
        </main>
      </div>
    )
  }

  return (
    <div style={styles.container}>
      <main style={styles.main}>
        <Link href="/" style={styles.backBtn}>← Back to Blog</Link>
        <h1 style={styles.heading}>{existing ? 'Edit Post' : 'New Post'}</h1>

        {message && <p style={styles.message}>{message}</p>}

        <div style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Title *</label>
            <input name="title" value={form.title} onChange={handleChange} style={styles.input} placeholder="Weekly digest title" />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Excerpt</label>
            <textarea name="excerpt" value={form.excerpt} onChange={handleChange} style={{ ...styles.input, minHeight: '60px' }} placeholder="Short summary shown on the homepage feed" />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Cover image URL</label>
            <input name="coverImage" value={form.coverImage} onChange={handleChange} style={styles.input} placeholder="Shown on the homepage card. Leave blank to use the first image in the post." />
            {form.coverImage && (
              <div style={{ marginTop: '0.6rem' }}>
                <img src={form.coverImage} alt="Cover preview" style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '12px', boxShadow: '0 4px 15px rgba(62,39,35,0.15)' }} />
              </div>
            )}
          </div>

          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>Week start</label>
              <input name="weekStart" type="date" value={form.weekStart} onChange={handleChange} style={styles.input} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Week end</label>
              <input name="weekEnd" type="date" value={form.weekEnd} onChange={handleChange} style={styles.input} />
            </div>
          </div>

          <div style={styles.field}>
            <div style={styles.contentHeader}>
              <label style={styles.label}>Content (Markdown)</label>
              <button type="button" onClick={() => setShowPreview(!showPreview)} style={styles.previewToggle}>
                {showPreview ? 'Edit' : 'Preview'}
              </button>
            </div>
            {showPreview ? (
              <div style={styles.preview} dangerouslySetInnerHTML={{ __html: marked.parse(form.content || '_Nothing to preview yet._') }} />
            ) : (
              <textarea name="content" value={form.content} onChange={handleChange} style={{ ...styles.input, minHeight: '340px', fontFamily: "'Lora', Georgia, serif" }} placeholder={'## This week\n\nYour distilled thoughts, with [links](https://example.com), **bold**, lists, and images.'} />
            )}
          </div>

          <div style={styles.actions}>
            <button onClick={() => save('draft')} disabled={saving} style={styles.draftBtn}>
              {saving ? 'Saving…' : 'Save as draft'}
            </button>
            <button onClick={() => save('published')} disabled={saving} style={styles.publishBtn}>
              {saving ? 'Saving…' : 'Publish'}
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(180deg, #FFFDF7 0%, #F5EBE0 50%, #F0E4D6 100%)',
    padding: '2rem',
  },
  main: { maxWidth: '760px', margin: '0 auto', color: '#5D4E37' },
  checking: { textAlign: 'center', color: '#8B7E66', fontStyle: 'italic', marginTop: '3rem', fontFamily: "'Lora', Georgia, serif" },
  backBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '0.6rem 1.5rem',
    background: '#5D4E37',
    color: '#FFFDF7',
    borderRadius: '30px',
    textDecoration: 'none',
    fontSize: '0.9rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  heading: {
    fontSize: '2.6rem',
    margin: '1.5rem 0',
    color: '#3E2723',
    fontWeight: '700',
    fontFamily: "'Playfair Display', Georgia, serif",
  },
  message: {
    padding: '0.9rem 1rem',
    borderRadius: '12px',
    border: '2px solid #b45050',
    background: 'rgba(180, 80, 80, 0.12)',
    marginBottom: '1.2rem',
    fontFamily: "'Lora', Georgia, serif",
  },
  form: {
    background: 'linear-gradient(135deg, #FFFDF7 0%, rgba(244, 217, 198, 0.3) 100%)',
    padding: '2rem',
    borderRadius: '20px',
    border: '3px solid #F4D9C6',
    boxShadow: '0 10px 30px rgba(93, 78, 55, 0.12)',
  },
  row: { display: 'flex', gap: '1rem', flexWrap: 'wrap' },
  field: { flex: '1', minWidth: '200px', marginBottom: '1rem' },
  label: {
    display: 'block',
    marginBottom: '0.4rem',
    fontSize: '0.82rem',
    fontWeight: '600',
    color: '#5D4E37',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  input: {
    width: '100%',
    padding: '0.7rem 0.9rem',
    borderRadius: '12px',
    border: '2px solid #F4D9C6',
    background: 'rgba(255, 253, 247, 0.8)',
    color: '#3E2723',
    fontSize: '0.95rem',
    boxSizing: 'border-box',
    fontFamily: "'Lora', Georgia, serif",
  },
  contentHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  previewToggle: {
    background: 'transparent',
    border: '2px solid #5D4E37',
    color: '#5D4E37',
    padding: '0.25rem 0.9rem',
    borderRadius: '20px',
    cursor: 'pointer',
    fontSize: '0.8rem',
    fontFamily: "'Merriweather', Georgia, serif",
    marginBottom: '0.4rem',
  },
  preview: {
    minHeight: '340px',
    padding: '1rem 1.2rem',
    borderRadius: '12px',
    border: '2px solid #F4D9C6',
    background: 'rgba(255, 253, 247, 0.8)',
    fontFamily: "'Lora', Georgia, serif",
    color: '#5D4E37',
    lineHeight: '1.8',
  },
  actions: { display: 'flex', gap: '1rem', marginTop: '0.5rem', flexWrap: 'wrap' },
  draftBtn: {
    padding: '0.9rem 2rem',
    borderRadius: '30px',
    border: '2px solid #5D4E37',
    background: 'transparent',
    color: '#5D4E37',
    fontSize: '1rem',
    cursor: 'pointer',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  publishBtn: {
    padding: '0.9rem 2.2rem',
    borderRadius: '30px',
    border: 'none',
    background: '#D4774E',
    color: '#FFFDF7',
    fontSize: '1rem',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: '0 4px 15px rgba(212, 119, 78, 0.3)',
    fontFamily: "'Merriweather', Georgia, serif",
  },
}
