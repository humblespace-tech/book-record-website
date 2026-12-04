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
    // Uploaded and copied images live at /media/<id>.<ext> (served by
    // pages/api/images/[id].js). Posts store this public path, so storage can
    // move later without rewriting any post.
    async rewrites() {
        return [
            { source: '/media/:file', destination: '/api/images/:file' },
        ]
    },
}

module.exports = nextConfig
