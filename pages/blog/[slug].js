import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useAuth } from '../../lib/AuthContext'
import clientPromise from '../../lib/mongodb'
import { verifyAuth } from '../../lib/auth'
import { renderContent, serializePost, firstImage } from '../../lib/blog'
import { rangeLabel, postDate, typeLabel, postType } from '../../lib/cosy'

export default function BlogPost({ post, html, topCover, prev }) {
  const { isAdmin } = useAuth()
  const router = useRouter()

  const deletePost = async () => {
    if (!confirm(`Delete "${post.title}"? This cannot be undone.`)) return
    const res = await fetch('/api/blog/' + post.slug, { method: 'DELETE' })
    if (res.ok) router.push('/')
    else alert('Failed to delete post')
  }

  const kind = typeLabel(postType(post))

  return (
    <div className="cosy-page">
      <Head>
        {/* One string, not mixed children: mixing adds a stray "<!-- -->" to the served title. */}
        <title>{`${post.title} · humblespace`}</title>
        <meta name="description" content={post.excerpt || post.title} />
      </Head>

      <article className="cosy-col" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/" style={st.navLink}>← humblespace</Link>
          <Link href="/bookshelf" style={st.navLink}>bookshelf</Link>
        </nav>

        <header style={st.header}>
          <div style={st.date}>
            {rangeLabel(post).toLowerCase()}
            {kind && <span style={st.kind}> · {kind}</span>}
            {post.status !== 'published' && <span style={st.draft}> · draft</span>}
          </div>
          <h1 style={st.title}>{post.title}</h1>
          {post.excerpt && <p style={st.teaser}>{post.excerpt}</p>}
        </header>

        {isAdmin && (
          <div style={st.adminBar}>
            <Link href={`/blog/${post.slug}/edit`} style={st.adminLink}>edit</Link>
            <button onClick={deletePost} style={st.adminBtn}>delete</button>
          </div>
        )}

        {topCover && <img src={topCover} alt="" style={st.cover} loading="lazy" decoding="async" />}

        <div className="blog-content" dangerouslySetInnerHTML={{ __html: html }} />

        <nav aria-label="More" style={st.more}>
          {prev
            ? <Link href={`/blog/${prev.slug}`} style={st.moreLink}>← {prev.title}</Link>
            : <span />}
          <Link href="/" style={st.moreHome}>back to the corner</Link>
        </nav>
      </article>

      <style jsx global>{`
        .blog-content { font-size: 19px; line-height: 1.7; color: var(--ink); }
        .blog-content > *:first-child { margin-top: 0; }
        .blog-content h2 { font-size: 24px; font-weight: 500; line-height: 1.25; margin: 2.2rem 0 0.9rem; letter-spacing: -0.005em; }
        .blog-content h3 { font-size: 20px; font-weight: 500; line-height: 1.3; margin: 1.8rem 0 0.6rem; }
        .blog-content h4 { font-size: 18px; font-weight: 500; margin: 1.4rem 0 0.5rem; }
        .blog-content p { margin: 0 0 1.1rem; }
        .blog-content a { color: var(--link); text-decoration: underline; text-underline-offset: 3px; }
        .blog-content a:hover { color: var(--link-hover); }
        .blog-content ul, .blog-content ol { margin: 0 0 1.1rem 1.25rem; }
        .blog-content li { margin: 0 0 0.5rem; line-height: 1.6; }
        /* Quotes: large italic, indented 28px, no left border bar. */
        .blog-content blockquote {
          margin: 1.6rem 0 1.6rem 28px;
          font-size: 24px;
          line-height: 1.45;
          font-style: italic;
          color: #4A4039;
          border: 0;
          padding: 0;
        }
        .blog-content blockquote p { margin: 0 0 0.4rem; }
        .blog-content img { max-width: 100%; height: auto; border-radius: 12px; margin: 1.4rem 0; display: block; }
        .blog-content figure { margin: 1.4rem 0 1.4rem 28px; }
        .blog-content figcaption { font-size: 15px; color: var(--ink-faint); margin-top: 0.4rem; }
        /* An image directly under a header sits flush with it. */
        .blog-content h2 + img, .blog-content h3 + img { margin-top: 0; }
        .blog-content h2:has(+ img), .blog-content h3:has(+ img) { margin-bottom: 0.6rem; }
        .blog-content h2 + p:has(> img:first-child), .blog-content h3 + p:has(> img:first-child) { margin-top: 0; }
        .blog-content h2 + p:has(> img:first-child) img, .blog-content h3 + p:has(> img:first-child) img { margin-top: 0; }
        .blog-content h2:has(+ p > img:first-child), .blog-content h3:has(+ p > img:first-child) { margin-bottom: 0.6rem; }
        .blog-content code { background: rgba(58, 51, 45, 0.06); padding: 0.1rem 0.4rem; border-radius: 5px; font-size: 0.92em; }
        .blog-content pre { background: rgba(58, 51, 45, 0.06); padding: 1rem; border-radius: 10px; overflow-x: auto; }
        .blog-content hr { border: 0; border-top: 1px solid var(--rule); margin: 2.4rem 0; }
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
    if (doc.status !== 'published' && !verifyAuth(context.req)) {
      return { notFound: true }
    }

    const post = serializePost(doc)

    // Only show a cover at the top when it's a distinct, manually chosen image,
    // otherwise it would just repeat the first image already in the content.
    const first = firstImage(doc.content)
    const topCover = doc.coverImage && doc.coverImage !== first ? doc.coverImage : ''

    // Find the previous (immediately older) published post for the footer link.
    const published = await db
      .collection('blogPosts')
      .find({ status: 'published' }, { projection: { title: 1, slug: 1, weekStart: 1, weekEnd: 1, publishedAt: 1, createdAt: 1 } })
      .toArray()
    const serial = published.map(serializePost)
    const cur = postDate(post)
    let prev = null
    if (cur) {
      serial
        .filter(p => p.slug !== post.slug)
        .forEach(p => {
          const d = postDate(p)
          if (d && d.time < cur.time && (!prev || d.time > postDate(prev).time)) prev = p
        })
    }

    return {
      props: {
        post,
        html: renderContent(doc.content),
        topCover,
        prev: prev ? { title: prev.title, slug: prev.slug } : null,
      },
    }
  } catch (error) {
    console.error('Failed to load post:', error.message)
    return { notFound: true }
  }
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '40px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '12px' },
  date: { fontSize: '16px', fontStyle: 'italic', color: 'var(--ink-faint)' },
  kind: { color: 'var(--sage)' },
  draft: { color: '#A86A4A' },
  title: { fontSize: 'clamp(34px, 5vw, 44px)', lineHeight: 1.12, fontWeight: 500, letterSpacing: '-0.01em' },
  teaser: { fontSize: '19px', lineHeight: 1.55, fontStyle: 'italic', color: 'var(--ink-soft)' },
  adminBar: { display: 'flex', gap: '16px', fontSize: '15px', fontStyle: 'italic', marginTop: '-24px' },
  adminLink: { color: 'var(--ink-faint)', padding: '6px 0' },
  adminBtn: { background: 'none', border: 0, padding: '6px 0', cursor: 'pointer', color: '#A14A3A', font: 'inherit', fontStyle: 'italic' },
  cover: { width: '100%', borderRadius: '12px', background: 'var(--placeholder)' },
  more: {
    display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '16px',
    paddingTop: '24px', borderTop: '1px solid var(--rule)', fontSize: '17px',
  },
  moreLink: { color: 'var(--ink-soft)', padding: '10px 0' },
  moreHome: { color: 'var(--ink-soft)', padding: '10px 0', fontStyle: 'italic' },
}
