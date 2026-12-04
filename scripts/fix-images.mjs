#!/usr/bin/env node
/**
 * Humblespace — make every post's images permanent.
 *
 * Finds images that posts (published and drafts) still load from other sites,
 * usually Telegram links, which expire. It stores a copy of each on the site and
 * points the post at the copy. If a Telegram link has already expired, it finds
 * the channel post the image came from (by matching the image's description to
 * the post's text) and copies that post's current image instead.
 *
 * Safe to run any time: posts whose images all live on the site are untouched.
 * Runs weekly in GitHub Actions ("Fix images"), and can be started by hand.
 *
 * Env:
 *   ADMIN_SECRET  (required to fix anything; without it, a dry run checks published posts only)
 *   SITE_URL      (default https://humblespace.xyz)
 *   CHANNEL       (default humblespace)  public Telegram channel to recover expired images from
 *   MAX_PAGES     (default 10)           how far back through the channel to look
 *   DRY_RUN=1 / --dry-run                report what would change, change nothing
 */
import { recentImagePosts } from './lib/telegram.mjs'
import {
  adminToken, externalImages, replaceImageUrls, copyImages, isTelegramImage, bestTelegramMatch,
} from './lib/site-images.mjs'

const CFG = {
  secret: process.env.ADMIN_SECRET || '',
  siteUrl: (process.env.SITE_URL || 'https://humblespace.xyz').replace(/\/+$/, ''),
  channel: process.env.CHANNEL || 'humblespace',
  maxPages: Number(process.env.MAX_PAGES || 10),
  dryRun: process.argv.includes('--dry-run') || process.env.DRY_RUN === '1',
}

const log = (...a) => console.log(...a)
const warn = (title, msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning title=${title}::${msg}` : `WARNING ${title}: ${msg}`)
const headers = () => (CFG.secret ? { cookie: `admin_token=${adminToken(CFG.secret)}` } : {})

async function api(path, init = {}) {
  const res = await fetch(`${CFG.siteUrl}${path}`, { ...init, headers: { ...headers(), ...(init.headers || {}) } })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path} → ${res.status}${json.error ? `: ${json.error}` : ''}`)
  return json
}

let channelCache
async function channelPosts() {
  if (!channelCache) {
    log(`  (looking through recent posts on t.me/${CFG.channel} for fresh image links…)`)
    channelCache = await recentImagePosts(CFG.channel, CFG.maxPages)
  }
  return channelCache
}

// An expired Telegram link answers 403/404/410; try the channel for a fresh one.
async function recover(im, err) {
  if (!isTelegramImage(im.url) || ![403, 404, 410].includes(err.status)) return null
  return bestTelegramMatch(im.alt, await channelPosts())
}

async function main() {
  if (!CFG.secret && !CFG.dryRun) {
    console.error('ERROR: ADMIN_SECRET is required (or use --dry-run to check published posts only)')
    process.exit(1)
  }
  log(`Checking post images on ${CFG.siteUrl}${CFG.dryRun ? ' (dry run: nothing will change)' : ''}`)
  // A wrong secret would quietly hide the drafts, so check it first.
  if (CFG.secret && !(await api('/api/auth/me')).authenticated) {
    throw new Error('ADMIN_SECRET does not match the deployed site, so drafts can\'t be checked or fixed')
  }

  const list = await api(CFG.secret ? '/api/blog?all=1' : '/api/blog')
  const totals = { posts: list.length, clean: 0, fixed: 0, saved: 0, recovered: 0, failed: 0 }

  for (const summary of list) {
    const post = await api(`/api/blog/${encodeURIComponent(summary.slug)}`)
    const images = externalImages(post.content)
    const cover = post.coverImage && /^https?:\/\//.test(post.coverImage) ? post.coverImage : ''
    if (cover && !images.some((im) => im.raw === cover || im.url === cover)) {
      images.push({ raw: cover, url: cover, alt: '' })
    }
    if (images.length === 0) { totals.clean++; continue }

    log(`\n${post.status === 'draft' ? '[draft] ' : ''}${post.title} — ${images.length} image(s) on other sites`)
    const result = await copyImages(images, {
      siteUrl: CFG.siteUrl, secret: CFG.secret, source: 'repair', recover, dryRun: CFG.dryRun, log,
    })
    totals.saved += result.saved.length
    totals.recovered += result.recovered.length
    totals.failed += result.failed.length
    for (const f of result.failed) warn('Image could not be saved', `"${post.title}": ${f.alt || f.url} — ${f.reason}`)

    if (!CFG.dryRun && result.map.size) {
      const body = { content: replaceImageUrls(post.content, result.map) }
      if (cover && result.map.has(cover)) body.coverImage = result.map.get(cover)
      await api(`/api/blog/${encodeURIComponent(post.slug)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      totals.fixed++
      log(`  → post updated`)
    }
  }

  log(`\nChecked ${totals.posts} post(s): ${totals.clean} already fine; ` +
    `${totals.saved} image(s) ${CFG.dryRun ? 'can be saved' : 'saved'}, ` +
    `${totals.recovered} ${CFG.dryRun ? 'can be recovered' : 'recovered'} from the channel, ` +
    `${totals.failed} couldn't be saved` + (CFG.dryRun ? '.' : `; ${totals.fixed} post(s) updated.`))
  if (totals.failed) log('Images that couldn\'t be saved can be re-added in the editor (Image → Upload from computer).')
}

main().catch((e) => { console.error('ERROR:', e.message || String(e)); process.exit(1) })
