// Reading the public Telegram channel web view (t.me/s/<channel>). No Telegram
// credentials needed: the channel is public. Shared by weekly-digest.mjs and
// fix-images.mjs.

export function decodeEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&')
}
export const stripTags = (s) => String(s).replace(/<[^>]+>/g, '')

export function htmlToText(html) {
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

export async function fetchChannelPage(channel, before) {
  const url = `https://t.me/s/${channel}${before ? `?before=${before}` : ''}`
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HumblespaceDigest/1.0)' } })
  if (!res.ok) throw new Error(`t.me fetch ${res.status} for ${url}`)
  return res.text()
}

export function parseMessages(html) {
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

// Recent channel posts that have images, newest pages first, up to maxPages.
export async function recentImagePosts(channel, maxPages = 8) {
  const seen = new Map()
  let before
  for (let page = 0; page < maxPages; page++) {
    const msgs = parseMessages(await fetchChannelPage(channel, before))
    if (msgs.length === 0) break
    for (const m of msgs) seen.set(m.id, m)
    before = Math.min(...msgs.map((m) => m.id))
  }
  return [...seen.values()].filter((m) => m.images.length > 0)
}
