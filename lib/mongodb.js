import { MongoClient } from 'mongodb'

const uri = process.env.MONGODB_URI
const options = { maxPoolSize: 10 }

let client
let clientPromise

if (!uri) {
    throw new Error('Please add your MongoDB URI to .env.local')
}

// Reuse the connection promise across invocations (including warm serverless
// instances) so we don't open a new MongoDB connection on every request.
if (!global._mongoClientPromise) {
    client = new MongoClient(uri, options)
    global._mongoClientPromise = client.connect()
}
clientPromise = global._mongoClientPromise

export default clientPromise
