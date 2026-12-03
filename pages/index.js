import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useAuth } from '../lib/AuthContext'
import clientPromise from '../lib/mongodb'
import { serializePost } from '../lib/blog'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatRange(post) {
  if (post.weekStart && post.weekEnd) {
    const [sy, sm, sd] = post.weekStart.split('-').map(Number)
    const [ey, em, ed] = post.weekEnd.split('-').map(Number)
    if (sy && sm && sd && ey && em && ed) {
      const lastDay = new Date(Date.UTC(ey, em, 0)).getUTCDate()
      // A full calendar month shows as "Month Year".
      if (sy === ey && sm === em && sd === 1 && ed === lastDay) {
        return `${MONTHS[sm - 1]} ${sy}`
      }
      return `${MONTHS_SHORT[sm - 1]} ${sd} – ${MONTHS_SHORT[em - 1]} ${ed}, ${ey}`
    }
  }
  const d = post.publishedAt || post.createdAt
  if (d) {
    const date = new Date(d)
    if (!isNaN(date)) return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
  }
  return ''
}

export default function Home({ initialPosts }) {
  const { isAdmin, loading: authLoading, logout } = useAuth()
  const [posts, setPosts] = useState(initialPosts || [])

  // Once we know the viewer is an admin, reload including drafts.
  useEffect(() => {
    if (!isAdmin) return
    fetch('/api/blog?all=1')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setPosts(data) })
      .catch(() => {})
  }, [isAdmin])

  const deletePost = async (slug, title) => {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return
    try {
      const res = await fetch('/api/blog/' + slug, { method: 'DELETE' })
      if (res.ok) setPosts(posts.filter(p => p.slug !== slug))
      else alert('Failed to delete post')
    } catch (err) {
      alert('Failed to delete post')
    }
  }

  const togglePublish = async (post) => {
    const nextStatus = post.status === 'published' ? 'draft' : 'published'
    try {
      const res = await fetch('/api/blog/' + post.slug, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (res.ok) {
        const updated = await res.json()
        setPosts(posts.map(p => p.slug === post.slug ? { ...p, status: updated.status, publishedAt: updated.publishedAt } : p))
      } else {
        alert('Failed to update post')
      }
    } catch (err) {
      alert('Failed to update post')
    }
  }

  return (
    <div style={styles.container}>
      <Head>
        <title>Humblespace</title>
        <meta name="description" content="Weekly distilled readings and reflections from the Humblespace Telegram channel." />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <main style={styles.main}>
        <h1 style={styles.title}>Humblespace</h1>
        <p style={styles.description}>Life in books &amp; ideas</p>
        <p style={styles.tagline}>A little corner for things worth reading, and everything in between</p>
        <p style={styles.telegramLink}>
          Join me on <a href="https://t.me/humblespace" target="_blank" rel="noopener noreferrer" style={styles.telegramAnchor}>Telegram</a>
        </p>

        <div style={styles.navButtons}>
          <Link href="/library" style={styles.navBtn}>Bookshelf</Link>
          {isAdmin && <Link href="/blog/new" style={styles.navBtn}>+ New Post</Link>}
          {isAdmin && (
            <button onClick={logout} style={styles.logoutBtn}>Logout</button>
          )}
        </div>

        <div style={styles.feedIntro}>
          <h2 style={styles.feedIntroHeading}>Things worth keeping</h2>
          <p style={styles.feedIntroSub}>A handpicked collection of reads, thoughts, and interesting finds</p>
        </div>

        <section style={styles.feed}>
          {posts.length === 0 ? (
            <p style={styles.empty}>
              {authLoading ? 'Loading…' : 'No posts yet. The weekly digest will appear here.'}
            </p>
          ) : (
            posts.map(post => (
              <article key={post.slug} style={styles.card}>
                {post.coverImage && (
                  <Link href={`/blog/${post.slug}`} style={styles.cardCover}>
                    <img src={post.coverImage} alt="" loading="lazy" decoding="async" style={styles.cardCoverImg} />
                  </Link>
                )}
                <div style={styles.cardMeta}>
                  <span style={styles.cardDate}>{formatRange(post)}</span>
                  {post.status !== 'published' && <span style={styles.draftBadge}>Draft</span>}
                </div>
                <h2 style={styles.cardTitle}>
                  <Link href={`/blog/${post.slug}`} style={styles.cardTitleLink}>{post.title}</Link>
                </h2>
                {post.excerpt && <p style={styles.cardExcerpt}>{post.excerpt}</p>}
                <div style={styles.cardFooter}>
                  <Link href={`/blog/${post.slug}`} style={styles.readMore}>Read more →</Link>
                  {isAdmin && (
                    <span style={styles.adminControls}>
                      <Link href={`/blog/${post.slug}/edit`} style={styles.editLink}>Edit</Link>
                      <button onClick={() => togglePublish(post)} style={styles.smallBtn}>
                        {post.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button onClick={() => deletePost(post.slug, post.title)} style={styles.deleteSmallBtn}>Delete</button>
                    </span>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      </main>

      <footer style={styles.footer}>
        <p>&ldquo;A reader lives a thousand lives before they die.&rdquo; &mdash; George R.R. Martin</p>
      </footer>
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
    // Serialize (which derives coverImage from the content) then drop the
    // heavy content field so the feed payload stays small.
    const initialPosts = docs.map(d => ({ ...serializePost(d), content: '' }))
    return { props: { initialPosts } }
  } catch (error) {
    console.error('Failed to load posts for home:', error.message)
    return { props: { initialPosts: [] } }
  }
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(180deg, #FFFDF7 0%, #F5EBE0 50%, #F0E4D6 100%)',
    padding: '2rem',
  },
  main: {
    maxWidth: '760px',
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    color: '#5D4E37',
  },
  title: {
    fontSize: '3.2rem',
    margin: '1rem 0 0.3rem',
    color: '#3E2723',
    fontWeight: '700',
    fontFamily: "'Playfair Display', Georgia, serif",
    letterSpacing: '-0.5px',
    textAlign: 'center',
  },
  description: {
    fontSize: '1.15rem',
    color: '#8B7E66',
    fontStyle: 'italic',
    fontFamily: "'Lora', Georgia, serif",
    textAlign: 'center',
  },
  tagline: {
    fontSize: '1rem',
    color: '#5D4E37',
    fontFamily: "'Lora', Georgia, serif",
    textAlign: 'center',
    maxWidth: '520px',
    lineHeight: '1.6',
    margin: '0.6rem auto 0',
  },
  telegramLink: {
    fontSize: '0.95rem',
    color: '#8B7E66',
    margin: '0.4rem 0 1.5rem',
    fontFamily: "'Lora', Georgia, serif",
  },
  telegramAnchor: { color: '#D4774E', fontWeight: '600', textDecoration: 'none' },
  navButtons: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.75rem',
    justifyContent: 'center',
    marginBottom: '2.5rem',
  },
  navBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '0.6rem 1.5rem',
    background: '#5D4E37',
    color: '#FFFDF7',
    borderRadius: '30px',
    textDecoration: 'none',
    fontSize: '0.95rem',
    fontFamily: "'Merriweather', Georgia, serif",
    boxShadow: '0 3px 10px rgba(93, 78, 55, 0.1)',
    cursor: 'pointer',
  },
  logoutBtn: {
    background: 'none',
    border: 'none',
    color: '#D4774E',
    cursor: 'pointer',
    fontSize: '0.9rem',
    fontFamily: "'Merriweather', Georgia, serif",
    fontWeight: '600',
  },
  feedIntro: {
    width: '100%',
    textAlign: 'center',
    margin: '0.5rem 0 2rem',
    paddingTop: '1.5rem',
    borderTop: '1px solid #EADBC8',
  },
  feedIntroHeading: {
    fontSize: '1.7rem',
    color: '#3E2723',
    fontWeight: '700',
    fontFamily: "'Playfair Display', Georgia, serif",
    margin: '0 0 0.3rem',
  },
  feedIntroSub: {
    fontSize: '1rem',
    color: '#8B7E66',
    fontStyle: 'italic',
    fontFamily: "'Lora', Georgia, serif",
    margin: 0,
  },
  feed: { width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' },
  empty: {
    textAlign: 'center',
    color: '#8B7E66',
    padding: '3rem 1rem',
    fontFamily: "'Lora', Georgia, serif",
    fontStyle: 'italic',
  },
  card: {
    background: 'linear-gradient(135deg, #FFFDF7 0%, rgba(244, 217, 198, 0.3) 100%)',
    borderRadius: '20px',
    padding: '1.8rem',
    border: '3px solid #F4D9C6',
    boxShadow: '0 10px 30px rgba(93, 78, 55, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.5)',
    overflow: 'hidden',
  },
  cardCover: {
    display: 'block',
    margin: '-1.8rem -1.8rem 1.3rem',
    height: '220px',
    // Letterbox: images that don't match the band are shown whole (contain),
    // with this solid filling the leftover space instead of being cropped. A warm
    // camel frames images like a gallery mat — enough contrast against the pale
    // cards to read as intentional, without the heaviness of a dark mat.
    background: '#BFA47B',
  },
  cardCoverImg: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
  },
  cardMeta: { display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' },
  cardDate: {
    fontSize: '0.82rem',
    color: '#C9A961',
    fontFamily: "'Merriweather', Georgia, serif",
    letterSpacing: '0.5px',
    textTransform: 'uppercase',
  },
  draftBadge: {
    fontSize: '0.72rem',
    background: 'rgba(180, 80, 80, 0.12)',
    color: '#b45050',
    padding: '0.15rem 0.6rem',
    borderRadius: '20px',
    fontWeight: '600',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  cardTitle: {
    fontSize: '1.7rem',
    margin: '0 0 0.6rem',
    color: '#3E2723',
    fontWeight: '700',
    fontFamily: "'Playfair Display', Georgia, serif",
    lineHeight: '1.25',
  },
  cardTitleLink: { color: '#3E2723', textDecoration: 'none' },
  cardExcerpt: {
    fontSize: '1rem',
    color: '#5D4E37',
    lineHeight: '1.7',
    fontFamily: "'Lora', Georgia, serif",
    margin: '0 0 1rem',
  },
  cardFooter: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' },
  readMore: {
    color: '#D4774E',
    textDecoration: 'none',
    fontWeight: '600',
    fontSize: '0.95rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  adminControls: { display: 'flex', alignItems: 'center', gap: '0.6rem' },
  editLink: {
    color: '#5D4E37',
    textDecoration: 'none',
    fontSize: '0.85rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  smallBtn: {
    background: 'transparent',
    border: '2px solid #5D4E37',
    color: '#5D4E37',
    padding: '0.3rem 0.8rem',
    borderRadius: '20px',
    cursor: 'pointer',
    fontSize: '0.8rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  deleteSmallBtn: {
    background: 'transparent',
    border: '2px solid #b45050',
    color: '#b45050',
    padding: '0.3rem 0.8rem',
    borderRadius: '20px',
    cursor: 'pointer',
    fontSize: '0.8rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  footer: {
    marginTop: '4rem',
    textAlign: 'center',
    color: '#8B7E66',
    fontSize: '0.9rem',
    fontStyle: 'italic',
    fontFamily: "'Lora', Georgia, serif",
  },
}
