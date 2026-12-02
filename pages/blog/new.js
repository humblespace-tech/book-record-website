import Head from 'next/head'
import BlogEditor from '../../components/BlogEditor'

export default function NewPost() {
  return (
    <>
      <Head>
        <title>New Post - Humblespace</title>
      </Head>
      <BlogEditor existing={null} />
    </>
  )
}
