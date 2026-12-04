/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    // The bookshelf used to live at /library. Keep old links and bookmarks working.
    async redirects() {
        return [
            { source: '/library', destination: '/bookshelf', permanent: true },
            { source: '/library/:slug', destination: '/bookshelf/:slug', permanent: true },
        ]
    },
}

module.exports = nextConfig
