import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useAuth } from '../../lib/AuthContext'
import clientPromise from '../../lib/mongodb'
import { verifyAuth } from '../../lib/auth'
import { renderContent, serializePost } from '../../lib/blog'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatRange(post) {
  if (post.weekStart && post.weekEnd) {
    const [sy, sm, sd] = post.weekStart.split('-').map(Number)
    const [ey, em, ed] = post.weekEnd.split('-').map(Number)
    if (sy && sm && sd && ey && em && ed) {
      const lastDay = new Date(Date.UTC(ey, em, 0)).getUTCDate()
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

export default function BlogPost({ post, html }) {
  const { isAdmin } = useAuth()
  const router = useRouter()

  const deletePost = async () => {
    if (!confirm(`Delete "${post.title}"? This cannot be undone.`)) return
    const res = await fetch('/api/blog/' + post.slug, { method: 'DELETE' })
    if (res.ok) router.push('/')
    else alert('Failed to delete post')
  }

  return (
    <div style={styles.container}>
      <Head>
        <title>{post.title} - Humblespace</title>
        <meta name="description" content={post.excerpt || post.title} />
      </Head>

      <main style={styles.main}>
        <Link href="/" style={styles.backBtn}>← Back to Blog</Link>

        <article style={styles.article}>
          <div style={styles.metaRow}>
            <span style={styles.date}>{formatRange(post)}</span>
            {post.status !== 'published' && <span style={styles.draftBadge}>Draft</span>}
          </div>
          <h1 style={styles.title}>{post.title}</h1>

          {isAdmin && (
            <div style={styles.adminBar}>
              <Link href={`/blog/${post.slug}/edit`} style={styles.adminLink}>Edit</Link>
              <button onClick={deletePost} style={styles.deleteBtn}>Delete</button>
            </div>
          )}

          <div style={styles.content} className="blog-content" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </main>

      <style jsx global>{`
        .blog-content { font-family: 'Lora', Georgia, serif; color: #5D4E37; font-size: 1.08rem; line-height: 1.85; }
        .blog-content h2 { font-family: 'Playfair Display', Georgia, serif; color: #3E2723; font-size: 1.6rem; margin: 2.2rem 0 0.8rem; }
        .blog-content h3 { font-family: 'Playfair Display', Georgia, serif; color: #3E2723; font-size: 1.3rem; margin: 1.8rem 0 0.6rem; }
        .blog-content h4 { font-family: 'Merriweather', Georgia, serif; color: #5D4E37; font-size: 1.1rem; margin: 1.4rem 0 0.5rem; }
        .blog-content p { margin: 0 0 1.1rem; }
        .blog-content a { color: #D4774E; text-decoration: underline; text-underline-offset: 2px; }
        .blog-content ul, .blog-content ol { margin: 0 0 1.1rem 1.4rem; }
        .blog-content li { margin: 0 0 0.4rem; }
        .blog-content blockquote { border-left: 3px solid #D4774E; margin: 1.4rem 0; padding: 0.3rem 0 0.3rem 1.2rem; color: #8B7E66; font-style: italic; }
        .blog-content img { max-width: 100%; height: auto; border-radius: 12px; margin: 1.2rem 0; box-shadow: 0 6px 20px rgba(62, 39, 35, 0.15); }
        /* An image placed directly under a section header sits flush with it (no gap).
           Covers both a bare <img> (visual editor) and a Markdown-rendered <p><img></p>. */
        .blog-content h2 + img, .blog-content h3 + img { margin-top: 0; }
        .blog-content h2:has(+ img), .blog-content h3:has(+ img) { margin-bottom: 0.4rem; }
        .blog-content h2 + p:has(> img:first-child), .blog-content h3 + p:has(> img:first-child) { margin-top: 0; }
        .blog-content h2 + p:has(> img:first-child) img, .blog-content h3 + p:has(> img:first-child) img { margin-top: 0; }
        .blog-content h2:has(+ p > img:first-child), .blog-content h3:has(+ p > img:first-child) { margin-bottom: 0.4rem; }
        .blog-content code { background: rgba(93, 78, 55, 0.08); padding: 0.1rem 0.4rem; border-radius: 6px; font-size: 0.92em; }
        .blog-content pre { background: rgba(93, 78, 55, 0.08); padding: 1rem; border-radius: 12px; overflow-x: auto; }
        .blog-content hr { border: none; border-top: 2px solid #F4D9C6; margin: 2rem 0; }
      `}</style>
    </div>
  )
}

export async function getServerSideProps(context) {
  const { slug } = context.params
  try {
    const client = await clientPromise
    const db = client.db('book-database')
    const doc = await db.collection('blogPosts').findOne({ slug })

    if (!doc) return { notFound: true }
    // Drafts only render for the admin.
    if (doc.status !== 'published' && !verifyAuth(context.req)) {
      return { notFound: true }
    }

    return {
      props: {
        post: serializePost(doc),
        html: renderContent(doc.content),
      },
    }
  } catch (error) {
    console.error('Failed to load post:', error.message)
    return { notFound: true }
  }
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(180deg, #FFFDF7 0%, #F5EBE0 50%, #F0E4D6 100%)',
    padding: '2rem',
  },
  main: { maxWidth: '720px', margin: '0 auto', color: '#5D4E37' },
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
    boxShadow: '0 3px 10px rgba(93, 78, 55, 0.1)',
  },
  article: {
    marginTop: '1.5rem',
    background: 'linear-gradient(135deg, #FFFDF7 0%, rgba(244, 217, 198, 0.25) 100%)',
    borderRadius: '20px',
    padding: '2.5rem',
    border: '3px solid #F4D9C6',
    boxShadow: '0 10px 30px rgba(93, 78, 55, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.5)',
  },
  metaRow: { display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.6rem' },
  date: {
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
  title: {
    fontSize: '2.4rem',
    margin: '0 0 1rem',
    color: '#3E2723',
    fontWeight: '700',
    fontFamily: "'Playfair Display', Georgia, serif",
    lineHeight: '1.2',
  },
  adminBar: { display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', paddingBottom: '1.5rem', borderBottom: '2px solid #F4D9C6' },
  adminLink: {
    color: '#5D4E37',
    textDecoration: 'none',
    fontSize: '0.85rem',
    border: '2px solid #5D4E37',
    padding: '0.3rem 0.9rem',
    borderRadius: '20px',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  deleteBtn: {
    background: 'transparent',
    border: '2px solid #b45050',
    color: '#b45050',
    padding: '0.3rem 0.9rem',
    borderRadius: '20px',
    cursor: 'pointer',
    fontSize: '0.85rem',
    fontFamily: "'Merriweather', Georgia, serif",
  },
  content: {},
}
