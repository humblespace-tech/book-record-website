import Head from 'next/head'
import { AuthProvider } from '../lib/AuthContext'
import '../styles/cosy.css'

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Component {...pageProps} />
    </AuthProvider>
  )
}
