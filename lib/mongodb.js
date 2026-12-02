import { MongoClient } from 'mongodb'

const options = { maxPoolSize: 10 }

// Lazily open (and cache) the connection on first use rather than at import
// time. This reuses the promise across invocations — including warm serverless
// instances — while keeping module import side-effect free, so `next build`
// never blocks on a connection during page-data collection.
function getClientPromise() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    throw new Error('Please add your MongoDB URI to .env.local')
  }
  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri, options)
    global._mongoClientPromise = client.connect()
  }
  return global._mongoClientPromise
}

// Thenable facade: awaiting this triggers the (cached) connection. Existing
// callers keep using `await clientPromise` unchanged.
const clientPromise = {
  then: (onFulfilled, onRejected) => getClientPromise().then(onFulfilled, onRejected),
  catch: (onRejected) => getClientPromise().catch(onRejected),
  finally: (onFinally) => getClientPromise().finally(onFinally),
}

export default clientPromise
