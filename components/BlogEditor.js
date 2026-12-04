import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { marked } from 'marked'
import { useAuth } from '../lib/AuthContext'
import { uploadImageFile } from '../lib/imageUpload'

marked.setOptions({ breaks: true, gfm: true })

// The visual editor touches the DOM, so load it client-side only.
const RichEditor = dynamic(() => import('./RichEditor'), { ssr: false })

// Markdown wraps an image in a paragraph (<p><img><br>prose</p>). TipTap's Image
// is a BLOCK node, so when it loads such HTML it hoists the image out of that
// paragraph and leaves an empty <p></p> stranded between the header and the image
// — which renders as a gap and gets written back into the saved HTML. Lifting the
// image out of its wrapper <p> up front gives TipTap a clean <h2> + <img> that
// stays adjacent (so the flush-spacing CSS applies), and the second pass heals any
// draft that was already saved with that empty paragraph.
function liftImages(html) {
  return String(html || '')
    .replace(/<p>\s*(<img\b[^>]*>)\s*(?:<br\s*\/?>\s*)?(.*?)<\/p>/gis,
      (_, img, rest) => (rest.trim() ? `${img}<p>${rest}</p>` : img))
    .replace(/(<\/h[1-6]>)\s*<p>\s*(?:<br\s*\/?>)?\s*<\/p>\s*(<img\b)/gi, '$1$2')
}

// The editor works in HTML. Older posts are Markdown, so convert them once for
// the initial editor content; new/edited posts are already HTML.
function toHtml(content) {
  const c = content || ''
  if (!c) return ''
  const html = /<(p|h[1-6]|ul|ol|blockquote|img|hr|pre|figure|br|strong|em)\b/i.test(c) ? c : marked.parse(c)
  return liftImages(html)
}

// Shared create/edit form for blog posts. `existing` is null when creating.
export default function BlogEditor({ existing }) {
  const { isAdmin, loading: authLoading } = useAuth()
  const router = useRouter()

  const initialHtml = toHtml(existing?.content)
  const [form, setForm] = useState({
    title: existing?.title || '',
    excerpt: existing?.excerpt || '',
    content: initialHtml,
    coverImage: existing?.coverImage || '',
    weekStart: existing?.weekStart || '',
    weekEnd: existing?.weekEnd || '',
    type: existing?.type || 'issue',
  })
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [coverStatus, setCoverStatus] = useState('')
  const coverInput = useRef(null)

  const uploadCover = async (file) => {
    if (!file) return
    setCoverStatus('Uploading…')
    try {
      const url = await uploadImageFile(file)
      setForm(prev => ({ ...prev, coverImage: url }))
      setCoverStatus('')
    } catch (e) {
      setCoverStatus(e.message)
    }
  }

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
            <label style={styles.label}>Type</label>
            <select name="type" value={form.type} onChange={handleChange} style={styles.input}>
              <option value="issue">Digest</option>
              <option value="note">One-off · a note</option>
              <option value="review">One-off · a review</option>
              <option value="essay">One-off · an essay</option>
            </select>
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Cover image</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input name="coverImage" value={form.coverImage} onChange={handleChange} style={{ ...styles.input, flex: 1 }} placeholder="Shown on the homepage card. Leave blank to use the first image in the post." />
              <button type="button" onClick={() => coverInput.current && coverInput.current.click()} style={styles.uploadBtn} disabled={coverStatus === 'Uploading…'}>Upload</button>
              <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/*" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; uploadCover(f) }} />
            </div>
            {coverStatus && <div role="status" style={{ marginTop: '0.4rem', fontSize: '0.85rem', fontStyle: 'italic', color: coverStatus === 'Uploading…' ? '#8B7E66' : '#A3412A' }}>{coverStatus}</div>}
            {form.coverImage && (
              <div style={{ marginTop: '0.6rem' }}>
                <img src={form.coverImage} alt="Cover preview" style={{ width: '100%', maxHeight: '200px', objectFit: 'contain', background: '#E2DACB', borderRadius: '12px' }} />
              </div>
            )}
          </div>

          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>Covers from</label>
              <input name="weekStart" type="date" value={form.weekStart} onChange={handleChange} style={styles.input} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Covers to</label>
              <input name="weekEnd" type="date" value={form.weekEnd} onChange={handleChange} style={styles.input} />
            </div>
          </div>
          <p style={styles.hint}>
            A whole month (1st to last day) shows as &ldquo;december 2026&rdquo;; a week shows as &ldquo;30 nov – 6 dec 2026&rdquo;.
            For a one-off, leave both blank and it shows the day you publish.
          </p>

          <div style={styles.field}>
            <label style={styles.label}>Content</label>
            <div style={styles.editorWrap}>
              <RichEditor
                initialValue={initialHtml}
                onChange={(html) => setForm(prev => ({ ...prev, content: html }))}
              />
            </div>
            <p style={styles.editorHint}>Use the toolbar for headings, bold, quotes, lists, links, and images. Click the image button to paste an image URL.</p>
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
  hint: { margin: '-0.4rem 0 1.2rem', fontSize: '0.88rem', fontStyle: 'italic', color: '#8B7E66', lineHeight: 1.5 },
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
  uploadBtn: {
    flex: '0 0 auto',
    padding: '0 1rem',
    borderRadius: '12px',
    border: '2px solid #F4D9C6',
    background: 'transparent',
    color: '#5D4E37',
    fontSize: '0.9rem',
    cursor: 'pointer',
    fontFamily: "'Lora', Georgia, serif",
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
  editorWrap: {
    borderRadius: '12px',
    overflow: 'hidden',
    border: '2px solid #F4D9C6',
    background: '#FFFDF7',
  },
  editorHint: {
    fontSize: '0.78rem',
    color: '#8B7E66',
    fontStyle: 'italic',
    fontFamily: "'Lora', Georgia, serif",
    margin: '0.5rem 0 0',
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
