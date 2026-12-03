#!/usr/bin/env node
/**
 * Humblespace — Phase 2 weekly digest automation.
 *
 * Pulls the past week of posts from the public Telegram channel, distills them
 * into a digest in the author's established voice with the Claude API, and
 * creates a DRAFT blog post for review (never auto-published). Optionally pings
 * the author on Telegram with a link to review the draft.
 *
 * Designed to run unattended on a schedule (GitHub Actions). No Telegram
 * credentials are needed to READ the channel — it is public — so the only hard
 * requirements are the Claude API key and the site's ADMIN_SECRET. A Telegram
 * bot token + user id are used only for the "draft ready" notification.
 *
 * Env:
 *   ANTHROPIC_API_KEY   (required)  Claude API key
 *   ADMIN_SECRET        (required)  same value as the deployed site's ADMIN_SECRET
 *   SITE_URL            (default https://humblespace.xyz)
 *   CHANNEL             (default humblespace)      public channel username
 *   MODEL               (default claude-sonnet-5-5)
 *   TZ_OFFSET_HOURS     (default 8)                Asia/Singapore, for week boundaries
 *   TELEGRAM_BOT_TOKEN  (optional)  enables the "draft ready" DM
 *   TELEGRAM_USER_ID    (optional)  chat id to DM
 *   DRY_RUN=1           print the digest, do not create a draft or notify
 *   MAX_PAGES           (default 8)                scrape pagination safety cap
 *
 * Usage:
 *   node scripts/weekly-digest.mjs            # real run
 *   node scripts/weekly-digest.mjs --dry-run  # preview only
 *   WEEK_END=2026-11-30 node scripts/weekly-digest.mjs --dry-run  # backfill a specific week
 */

import crypto from 'node:crypto'

const CFG = {
  apiKey: process.env.ANTHROPIC_API_KEY || '',
  adminSecret: process.env.ADMIN_SECRET || '',
  siteUrl: (process.env.SITE_URL || 'https://humblespace.xyz').replace(/\/+$/, ''),
  channel: process.env.CHANNEL || 'humblespace',
  model: process.env.MODEL || 'claude-sonnet-5-5',
  tzOffset: Number(process.env.TZ_OFFSET_HOURS ?? 8),
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',
  userId: process.env.TELEGRAM_USER_ID || '',
  maxPages: Number(process.env.MAX_PAGES ?? 8),
  dryRun: process.argv.includes('--dry-run') || process.env.DRY_RUN === '1',
  weekEndOverride: process.env.WEEK_END || '', // YYYY-MM-DD, optional (for backfilling)
}

const log = (...a) => console.log(...a)
const die = (msg) => { console.error('ERROR:', msg); process.exit(1) }

// ---------------------------------------------------------------------------
// Week window (previous Mon 00:00 .. Sun 23:59:59 in the configured timezone).
// Run on Sunday evening, this captures Mon–Sun of the current week.
// ---------------------------------------------------------------------------
function getWeekWindow() {
  const offMs = CFG.tzOffset * 3600_000
  // "Now" shifted into the target tz, so getUTC* reads local wall-clock parts.
  const nowLocal = CFG.weekEndOverride
    ? new Date(`${CFG.weekEndOverride}T12:00:00Z`)
    : new Date(Date.now() + offMs)
  const dow = nowLocal.getUTCDay() // 0=Sun..6=Sat
  // Days since Monday of the current (local) week.
  const sinceMon = (dow + 6) % 7
  const y = nowLocal.getUTCFullYear(), m = nowLocal.getUTCMonth(), d = nowLocal.getUTCDate()
  // Local midnight Monday, expressed as a real UTC instant.
  const startLocalMidnightUTC = Date.UTC(y, m, d - sinceMon, 0, 0, 0) - offMs
  const endLocalMidnightUTC = startLocalMidnightUTC + 7 * 86400_000 // exclusive
  const fmt = (ms) => new Date(ms + offMs).toISOString().slice(0, 10)
  return {
    startMs: startLocalMidnightUTC,
    endMs: endLocalMidnightUTC,
    weekStart: fmt(startLocalMidnightUTC),
    weekEnd: fmt(endLocalMidnightUTC - 86400_000), // inclusive last day (Sunday)
  }
}

// ---------------------------------------------------------------------------
// Telegram public web view (t.me/s/<channel>) scraper.
// ---------------------------------------------------------------------------
function decodeEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&')
}
const stripTags = (s) => String(s).replace(/<[^>]+>/g, '')

function htmlToText(html) {
  let s = html
  s = s.replace(/<br\s*\/?>/gi, '\n')
  // Preserve links as Markdown; keep bare urls when the label is just the url.
  s = s.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
    const t = decodeEntities(stripTags(label)).trim()
    return t && t !== href ? `[${t}](${href})` : href
  })
  s = stripTags(s)
  s = decodeEntities(s)
  return s.replace(/\n{3,}/g, '\n\n').trim()
}

async function fetchPage(before) {
  const url = `https://t.me/s/${CFG.channel}${before ? `?before=${before}` : ''}`
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HumblespaceDigest/1.0)' } })
  if (!res.ok) throw new Error(`t.me fetch ${res.status} for ${url}`)
  return res.text()
}

function parseMessages(html) {
  const out = []
  // Split into per-message blocks; each real message carries a data-post id.
  const blocks = html.split('js-widget_message_wrap').slice(1)
  // Fallback split marker name varies; also try the non-js class.
  const chunks = blocks.length ? blocks : html.split('tgme_widget_message_wrap').slice(1)
  for (const block of chunks) {
    const idM = block.match(/data-post="[^/]+\/(\d+)"/)
    if (!idM) continue
    const id = Number(idM[1])

    const timeM = block.match(/<time[^>]*datetime="([^"]+)"/)
    const dateMs = timeM ? Date.parse(timeM[1]) : NaN

    // Main message text (exclude reply previews, which use js-message_reply_text).
    // Cut the slice before sibling blocks (link preview, reactions, footer) so
    // their markup doesn't leak into the text — the author's pasted URL already
    // lives in the text itself, so dropping the preview loses nothing.
    let text = ''
    const tStart = block.search(/class="tgme_widget_message_text js-message_text"/)
    if (tStart >= 0) {
      const gt = block.indexOf('>', tStart)
      let end = block.length
      for (const marker of [
        'tgme_widget_message_link_preview',
        'tgme_widget_message_reactions',
        'tgme_widget_message_footer',
      ]) {
        const idx = block.indexOf(marker, gt)
        if (idx > 0 && idx < end) end = idx
      }
      let slice = block.slice(gt + 1, end)
      const lastClose = slice.lastIndexOf('</div>')
      if (lastClose > 0) slice = slice.slice(0, lastClose)
      text = htmlToText(slice)
    }

    // Images: direct photos + link-preview images (ignore tiny emoji/sticker urls).
    const images = []
    const re = /background-image:url\('([^']+)'\)/g
    let mm
    while ((mm = re.exec(block)) !== null) {
      const u = mm[1].replace(/\\\//g, '/')
      if (/telesco\.pe|cdn.*telegram/i.test(u)) images.push(u)
    }

    if (!text && images.length === 0) continue
    out.push({ id, dateMs, dateIso: timeM ? timeM[1] : '', text, images })
  }
  return out
}

async function collectWeek(win) {
  const seen = new Map()
  let before = undefined
  for (let page = 0; page < CFG.maxPages; page++) {
    const html = await fetchPage(before)
    const msgs = parseMessages(html)
    if (msgs.length === 0) break
    for (const m of msgs) seen.set(m.id, m)
    const minId = Math.min(...msgs.map((m) => m.id))
    const oldest = Math.min(...msgs.filter((m) => !Number.isNaN(m.dateMs)).map((m) => m.dateMs))
    // Stop once the page's oldest post predates the window.
    if (Number.isFinite(oldest) && oldest < win.startMs) break
    before = minId
  }
  return [...seen.values()]
    .filter((m) => !Number.isNaN(m.dateMs) && m.dateMs >= win.startMs && m.dateMs < win.endMs)
    .sort((a, b) => a.id - b.id)
}

// ---------------------------------------------------------------------------
// Distillation via Claude API.
// ---------------------------------------------------------------------------
const VOICE_SYSTEM = `You are ghost-writing a weekly digest for a personal channel called Humblespace, in the author's own established voice. The author curates links, book notes, and reflections. You turn a week of raw channel posts into one cohesive, readable digest.

VOICE AND STYLE (match exactly):
- All lowercase, first person ("i"). Reflective and essayistic, never a bullet dump.
- Find the 1–3 threads that tie the week together and build the piece around them; do not just summarize each post in order.
- Quote selectively using Markdown blockquotes (>), compressing long quotes to their essence rather than pasting them whole.
- Keep every source link, as inline Markdown links [label](url), woven into prose.
- Use ## section headers with short, lowercase, thematic titles.
- NO introduction. Do not open with a scene-setting or overview paragraph. Start the body immediately with the first "## section header" — the most interesting thread of the week — and go straight into it.
- If there are book notes or reading progress, fold them in naturally near the end (the author writes things like "finished [BR] <title> (x/5, note)").
- Be concise and un-slopped: no filler, no "in conclusion", no hype, no emoji.
- End with a "## more worth reading" section: a Markdown bullet list of the leftover links that didn't make the main narrative, each as [a short human label](url). Omit this section only if there are no leftover links.

IMAGES:
- You will be given a numbered list of available image URLs. You may embed at most 2–3 of the most relevant ones, using Markdown: ![short alt text](exact-url). Use the exact URLs provided. Skip images that don't add anything.
- PLACEMENT: put an image on the line IMMEDIATELY AFTER the "## header" of the section it belongs to, before that section's prose, with NO blank line between the header and the image. Example:
  ## the section title
  ![short alt](exact-url)
  then the prose...
  Do not float images at the end of a section or between paragraphs.

OUTPUT FORMAT — respond with EXACTLY this structure and nothing else:
TITLE: <a lowercase title, a memorable line drawn from the week>
EXCERPT: <one lowercase line, a few comma-separated themes>
===
<the digest body in Markdown>`

function buildUserPrompt(posts, win) {
  const lines = []
  lines.push(`Here are the Humblespace posts for the week of ${win.weekStart} to ${win.weekEnd}.`)
  lines.push('')
  const images = []
  posts.forEach((p, i) => {
    const day = p.dateIso ? p.dateIso.slice(0, 10) : ''
    lines.push(`--- post ${i + 1} (${day}) ---`)
    if (p.text) lines.push(p.text)
    p.images.forEach((u) => images.push({ url: u, context: (p.text || '').slice(0, 80) }))
    lines.push('')
  })
  if (images.length) {
    lines.push('AVAILABLE IMAGES (use exact urls, embed at most 2–3 relevant ones):')
    images.forEach((im, i) => lines.push(`IMAGE ${i + 1}: ${im.url}  — context: ${im.context}`))
  }
  return lines.join('\n')
}

async function distill(posts, win) {
  const body = {
    model: CFG.model,
    max_tokens: 4000,
    system: VOICE_SYSTEM,
    messages: [{ role: 'user', content: buildUserPrompt(posts, win) }],
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': CFG.apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 500)}`)
  const data = await res.json()
  const raw = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim()
  return parseDigest(raw)
}

function parseDigest(raw) {
  const titleM = raw.match(/^TITLE:\s*(.+)$/m)
  const exM = raw.match(/^EXCERPT:\s*(.+)$/m)
  const sepIdx = raw.indexOf('===')
  const content = sepIdx >= 0 ? raw.slice(sepIdx + 3).trim() : raw
  return {
    title: titleM ? titleM[1].trim() : '',
    excerpt: exM ? exM[1].trim() : '',
    content,
  }
}

// ---------------------------------------------------------------------------
// Publish draft via the site API (mints the admin cookie from ADMIN_SECRET).
// ---------------------------------------------------------------------------
function adminToken() {
  return crypto.createHmac('sha256', CFG.adminSecret).update('admin-session').digest('hex')
}

async function weekAlreadyDrafted(win) {
  const res = await fetch(`${CFG.siteUrl}/api/blog?all=1`, {
    headers: { cookie: `admin_token=${adminToken()}` },
  })
  if (!res.ok) throw new Error(`list posts ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const posts = await res.json()
  return posts.some((p) => p.weekStart === win.weekStart)
}

async function createDraft(digest, win) {
  const res = await fetch(`${CFG.siteUrl}/api/blog`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `admin_token=${adminToken()}` },
    body: JSON.stringify({
      title: digest.title || `week of ${win.weekStart}`,
      excerpt: digest.excerpt,
      content: digest.content,
      status: 'draft',
      weekStart: win.weekStart,
      weekEnd: win.weekEnd,
    }),
  })
  if (res.status === 401) throw new Error('Draft create rejected (401): ADMIN_SECRET does not match the deployed site.')
  if (!res.ok) throw new Error(`create draft ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

async function notify(text) {
  if (!CFG.botToken || !CFG.userId) return false
  const res = await fetch(`https://api.telegram.org/bot${CFG.botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: CFG.userId, text, disable_web_page_preview: true }),
  })
  if (!res.ok) console.error('Telegram notify failed:', res.status, (await res.text()).slice(0, 200))
  return res.ok
}

// ---------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------
async function main() {
  if (!CFG.apiKey) die('ANTHROPIC_API_KEY is required')
  if (!CFG.dryRun && !CFG.adminSecret) die('ADMIN_SECRET is required (or use --dry-run)')

  const win = getWeekWindow()
  log(`Week window: ${win.weekStart} → ${win.weekEnd}  (channel: ${CFG.channel}, tz +${CFG.tzOffset})`)

  log('Scraping Telegram public channel…')
  const posts = await collectWeek(win)
  log(`Collected ${posts.length} post(s) in window.`)
  if (posts.length === 0) {
    log('Nothing to digest this week — exiting without creating a draft.')
    return
  }

  if (process.env.DEBUG_RAW === '1') {
    log('\n--------- DEBUG_RAW: parsed posts fed to Claude ---------\n')
    log(buildUserPrompt(posts, win))
    log('\n--------------------------------------------------------')
    return
  }

  if (!CFG.dryRun) {
    log('Checking for an existing draft for this week…')
    if (await weekAlreadyDrafted(win)) {
      log(`A post for week ${win.weekStart} already exists — skipping to avoid duplicates.`)
      return
    }
  }

  log(`Distilling with ${CFG.model}…`)
  const digest = await distill(posts, win)
  if (!digest.content) die('Claude returned an empty digest')

  if (CFG.dryRun) {
    log('\n================= DRY RUN — DIGEST PREVIEW =================\n')
    log(`TITLE:   ${digest.title}`)
    log(`EXCERPT: ${digest.excerpt}`)
    log(`WEEK:    ${win.weekStart} → ${win.weekEnd}`)
    log('\n' + digest.content + '\n')
    log('=========================================================')
    log('(dry run — no draft created, no notification sent)')
    return
  }

  log('Creating draft…')
  const post = await createDraft(digest, win)
  const editUrl = `${CFG.siteUrl}/blog/${post.slug}/edit`
  log(`Draft created: ${editUrl}`)

  const sent = await notify(
    `📝 Humblespace weekly draft ready for review\n\n` +
    `"${digest.title}"\n${win.weekStart} → ${win.weekEnd} · ${posts.length} posts\n\n` +
    `Review & publish: ${editUrl}`
  )
  log(sent ? 'Telegram notification sent.' : 'No Telegram notification (bot token/user id not set).')
}

main().catch((e) => die(e.message || String(e)))
