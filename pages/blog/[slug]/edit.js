import Head from 'next/head'
import BlogEditor from '../../../components/BlogEditor'
import clientPromise from '../../../lib/mongodb'
import { verifyAuth } from '../../../lib/auth'
import { serializePost } from '../../../lib/blog'

export default function EditPost({ post }) {
  return (
    <>
      <Head>
        <title>Edit Post - Humblespace</title>
      </Head>
      <BlogEditor existing={post} />
    </>
  )
}

export async function getServerSideProps(context) {
  // Only the admin may open the editor.
  if (!verifyAuth(context.req)) {
    return { redirect: { destination: '/', permanent: false } }
  }
  const { slug } = context.params
  try {
    const client = await clientPromise
    const db = client.db('book-database')
    const doc = await db.collection('blogPosts').findOne({ slug })
    if (!doc) return { notFound: true }
    return { props: { post: serializePost(doc) } }
  } catch (error) {
    console.error('Failed to load post for edit:', error.message)
    return { notFound: true }
  }
}
