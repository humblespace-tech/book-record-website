import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useAuth } from '../lib/AuthContext'
import clientPromise from '../lib/mongodb'
import { serializePost } from '../lib/blog'
import { MONTHS_SHORT, postDate, rangeLabel, typeLabel, postType } from '../lib/cosy'

const THIS_YEAR = new Date().getUTCFullYear()
const TITLE = 'humblespace · life in books & ideas'
const INTRO = 'A little corner for things worth reading, and everything in between.'

function sortNewest(a, b) {
  const da = postDate(a), db = postDate(b)
  return (db ? db.time : 0) - (da ? da.time : 0)
}

export default function Home({ initialPosts }) {
  const { isAdmin, logout } = useAuth()
  const [posts, setPosts] = useState(initialPosts || [])

  // Once we know the viewer is the author, reload including drafts.
  useEffect(() => {
    if (!isAdmin) return
    fetch('/api/blog?all=1')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setPosts(data) })
      .catch(() => {})
  }, [isAdmin])

  const ordered = [...posts].sort(sortNewest)
  const featured = ordered[0] || null
  const rest = ordered.slice(1)

  // Group the archive by year, newest first.
  const byYear = {}
  rest.forEach(p => {
    const d = postDate(p)
    const y = d ? d.year : 'undated'
    ;(byYear[y] = byYear[y] || []).push(p)
  })
  const years = Object.keys(byYear)
    .sort((a, b) => (b === 'undated' ? -1 : a === 'undated' ? 1 : b - a))

  // Current year and the year before start open; older years start folded.
  const [open, setOpen] = useState(() => {
    const init = {}
    years.forEach(y => { init[y] = (y !== 'undated' && Number(y) >= THIS_YEAR - 1) })
    return init
  })
  const toggle = (y) => setOpen(o => ({ ...o, [y]: !o[y] }))

  const togglePublish = async (post) => {
    const nextStatus = post.status === 'published' ? 'draft' : 'published'
    const res = await fetch('/api/blog/' + post.slug, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    })
    if (res.ok) {
      const updated = await res.json()
      setPosts(posts.map(p => p.slug === post.slug ? { ...p, status: updated.status, publishedAt: updated.publishedAt } : p))
    }
  }

  const deletePost = async (post) => {
    if (!confirm(`Delete "${post.title}"? This cannot be undone.`)) return
    const res = await fetch('/api/blog/' + post.slug, { method: 'DELETE' })
    if (res.ok) setPosts(posts.filter(p => p.slug !== post.slug))
  }

  return (
    <div className="cosy-page">
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={INTRO} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={INTRO} />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="cosy-col" style={st.col}>
        <div style={st.top}>
        <header style={st.header}>
          <div style={st.topRow}>
            <div style={st.brand}>
              <div style={st.wordmark}>humblespace</div>
              <div style={st.tagline}>life in books &amp; ideas</div>
            </div>
            <nav aria-label="Main" style={st.nav}>
              <Link href="/bookshelf" style={st.navLink}>bookshelf</Link>
              <a href="https://t.me/humblespace" style={st.navLink}>telegram</a>
              {isAdmin && <Link href="/blog/new" style={st.navLink}>write</Link>}
              {isAdmin && <button onClick={logout} style={st.navBtnLink}>log out</button>}
            </nav>
          </div>
          <p style={st.intro}>{INTRO}</p>
        </header>

        {featured && (
          <Link href={`/blog/${featured.slug}`} style={st.featured}>
            {featured.coverImage
              ? <img src={featured.coverImage} alt="" loading="lazy" decoding="async" style={st.featuredImg} />
              : <div aria-hidden="true" style={st.featuredPlaceholder} />}
            <div style={st.featuredText}>
              <div style={st.featuredKicker}>
                newest · {rangeLabel(featured).toLowerCase()}
                {featured.status !== 'published' && <span style={st.draft}> · draft</span>}
              </div>
              <div style={st.featuredTitle}>{featured.title}</div>
              {featured.excerpt && <div style={st.featuredTeaser}>{featured.excerpt}</div>}
            </div>
          </Link>
        )}
        </div>

        <section style={st.archive}>
          {ordered.length === 0 && (
            <p style={st.empty}>Nothing here yet. Something new will land soon.</p>
          )}
          {years.map(year => {
            const items = byYear[year]
            const isOpen = !!open[year]
            const label = year === 'undated' ? 'sometime' : year
            return (
              <div key={year} style={st.yearBlock}>
                <button
                  type="button"
                  onClick={() => toggle(year)}
                  aria-expanded={isOpen}
                  style={st.yearHeader}
                >
                  <span style={st.yearLabel}>{label}</span>
                  <span style={st.yearCount}>{items.length} {items.length === 1 ? 'thing' : 'things'}</span>
                  <span style={st.yearArrow}>{isOpen ? 'fold up' : 'open'}</span>
                </button>
                {isOpen && (
                  <div style={st.entries}>
                    {items.map(p => {
                      const d = postDate(p)
                      const kind = typeLabel(postType(p))
                      return (
                        <div key={p.slug} style={st.entryWrap}>
                          <Link href={`/blog/${p.slug}`} style={st.entry}>
                            <span style={st.entryDate}>{d ? MONTHS_SHORT[d.month] : ''}</span>
                            <span style={st.entryBody}>
                              <span style={st.entryTitle}>
                                {p.title}
                                {kind && <span style={st.kind}> {kind}</span>}
                                {p.status !== 'published' && <span style={st.draft}> · draft</span>}
                              </span>
                              {p.excerpt && <span style={st.entryTeaser}>{p.excerpt}</span>}
                            </span>
                          </Link>
                          {isAdmin && (
                            <div style={st.adminRow}>
                              <Link href={`/blog/${p.slug}/edit`} style={st.adminLink}>edit</Link>
                              <button onClick={() => togglePublish(p)} style={st.adminBtn}>
                                {p.status === 'published' ? 'unpublish' : 'publish'}
                              </button>
                              <button onClick={() => deletePost(p)} style={st.adminBtnDanger}>delete</button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </section>

        <footer style={st.footer}>
          <p style={st.quote}>
            &ldquo;A reader lives a thousand lives before they die.&rdquo;{' '}
            <span style={st.quoteAttr}>— George R.R. Martin</span>
          </p>
          <p style={st.footerNote}>
            If you&rsquo;d like to know when something new is up,{' '}
            <a href="https://t.me/humblespace" style={st.footerLink}>I post it on telegram</a>. No pressure.
          </p>
        </footer>
      </div>
    </div>
  )
}

export async function getServerSideProps() {
  try {
    const client = await clientPromise
    const db = client.db('book-database')
    const docs = await db
      .collection('blogPosts')
      .find({ status: 'published' })
      .sort({ weekStart: -1, publishedAt: -1, createdAt: -1 })
      .toArray()
    const initialPosts = docs.map(d => ({ ...serializePost(d), content: '' }))
    return { props: { initialPosts } }
  } catch (error) {
    console.error('Failed to load posts for home:', error.message)
    return { props: { initialPosts: [] } }
  }
}

const st = {
  col: { padding: '72px 0 80px', display: 'flex', flexDirection: 'column', gap: '64px' },
  // Header + newest post sit closer together (36px) than the page's other sections (64px).
  top: { display: 'flex', flexDirection: 'column', gap: '36px' },
  header: { display: 'flex', flexDirection: 'column', gap: '20px' },
  topRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' },
  brand: { display: 'flex', flexDirection: 'column' },
  wordmark: { fontSize: '30px', fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.1 },
  tagline: {
    fontFamily: "'Caveat', cursive", fontWeight: 500, fontSize: '22px', lineHeight: 1.1,
    color: 'var(--link)', transform: 'rotate(-2deg)', marginLeft: '40px', alignSelf: 'flex-start',
  },
  nav: { display: 'flex', gap: '20px', fontSize: '17px', fontStyle: 'italic', alignItems: 'baseline', flexWrap: 'wrap' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  navBtnLink: { color: 'var(--ink-muted)', padding: '10px 0', background: 'none', border: 0, cursor: 'pointer', font: 'inherit', fontStyle: 'italic' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },

  featured: { display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap', color: 'var(--ink)' },
  // The whole cover shows inside a sand frame, like a print on a card, whatever its shape.
  featuredImg: {
    flex: '0 0 132px', width: '132px', height: '132px', borderRadius: '10px',
    objectFit: 'contain', background: '#E2DACB', padding: '8px', boxSizing: 'border-box',
  },
  featuredPlaceholder: { flex: '0 0 132px', width: '132px', height: '132px', borderRadius: '10px', background: 'var(--placeholder)' },
  featuredText: { flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '8px' },
  featuredKicker: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  featuredTitle: { fontSize: '31px', lineHeight: 1.15, fontWeight: 500 },
  featuredTeaser: { fontSize: '17px', lineHeight: 1.5, color: 'var(--ink-soft)' },

  archive: { display: 'flex', flexDirection: 'column', gap: '40px' },
  empty: { fontSize: '18px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  yearBlock: { display: 'flex', flexDirection: 'column', gap: '6px' },
  yearHeader: {
    display: 'flex', alignItems: 'baseline', gap: '12px', minHeight: '44px', padding: 0,
    background: 'none', border: 0, borderBottom: '1px solid var(--rule)', cursor: 'pointer',
    fontFamily: "'Newsreader', Georgia, serif", color: 'var(--ink)', textAlign: 'left',
  },
  yearLabel: { fontSize: '22px', fontWeight: 500 },
  yearCount: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  yearArrow: { marginLeft: 'auto', fontSize: '15px', color: 'var(--ink-faint)', fontStyle: 'italic' },

  entries: { display: 'flex', flexDirection: 'column' },
  entryWrap: { display: 'flex', flexDirection: 'column' },
  entry: { display: 'flex', gap: '20px', padding: '16px 0', flexWrap: 'wrap', color: 'var(--ink)' },
  entryDate: { flex: '0 0 84px', fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)', paddingTop: '3px' },
  entryBody: { flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: '4px' },
  entryTitle: { fontSize: '20px', lineHeight: 1.3 },
  kind: { fontSize: '15px', fontStyle: 'italic', color: 'var(--sage)' },
  entryTeaser: { fontSize: '16px', lineHeight: 1.5, color: 'var(--ink-muted)' },
  draft: { fontSize: '14px', fontStyle: 'italic', color: '#A86A4A' },

  adminRow: { display: 'flex', gap: '16px', padding: '0 0 10px 104px', fontSize: '14px', fontStyle: 'italic' },
  adminLink: { color: 'var(--ink-faint)' },
  adminBtn: { background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--ink-faint)', font: 'inherit', fontStyle: 'italic' },
  adminBtnDanger: { background: 'none', border: 0, padding: 0, cursor: 'pointer', color: '#A14A3A', font: 'inherit', fontStyle: 'italic' },

  footer: { display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '8px' },
  quote: { fontSize: '21px', lineHeight: 1.5, fontStyle: 'italic', color: 'var(--ink-soft)' },
  quoteAttr: { fontStyle: 'normal', fontSize: '15px', color: 'var(--ink-faint)' },
  footerNote: { fontSize: '17px', color: 'var(--ink-soft)' },
  footerLink: { color: 'var(--link)', textDecoration: 'underline', textUnderlineOffset: '3px' },
}
