# Weekly digest automation (Phase 2)

Each week this pulls the past 7 days of posts from the **public** Telegram
channel, distills them into a digest in your voice using the Claude API, and
creates a **draft** blog post for you to review. Nothing is ever published
automatically — you review and hit publish in the admin editor.

- **Source:** `https://t.me/s/humblespace` (public web view — no Telegram login needed to read)
- **Distill:** Claude API
- **Output:** a draft in MongoDB (`blogPosts`, `status: "draft"`, with `weekStart`/`weekEnd`)
- **Notify:** a Telegram DM with a link to the draft
- **Runs:** GitHub Actions, Sunday 18:00 Asia/Singapore (`.github/workflows/weekly-digest.yml`)

## One-time setup

### 1. Add repository **secrets**
GitHub → repo **Settings → Secrets and variables → Actions → Secrets → New repository secret**:

| Secret | What it is |
| --- | --- |
| `ANTHROPIC_API_KEY` | Claude API key — https://console.anthropic.com → API Keys |
| `ADMIN_SECRET` | **Exactly the same value** as `ADMIN_SECRET` in the site's Vercel env (the script mints the admin cookie from it to save the draft) |
| `SITE_URL` | `https://humblespace.xyz` |
| `TELEGRAM_BOT_TOKEN` | From **@BotFather** → `/newbot` (only for the "draft ready" DM) |
| `TELEGRAM_USER_ID` | Your Telegram numeric id — message **@userinfobot** to get it |

### 2. Add repository **variables** (optional)
Same page → **Variables** tab. Defaults are fine if you skip these.

| Variable | Default | Notes |
| --- | --- | --- |
| `CHANNEL` | `humblespace` | public channel username |
| `MODEL` | `claude-sonnet-5-5` | use `claude-opus-5-5` for higher quality |

### 3. Let the bot DM you
Telegram bots can't message you until **you message them first**. Open your bot
in Telegram and send it any message once. (It does **not** need to be added to
the channel — reading the channel uses the public web view, not the bot.)

## Testing before the first real run

- **GitHub:** Actions → **Weekly digest** → **Run workflow** → tick **dry run**.
  It prints the digest in the logs without creating a draft or sending a DM.
- **Locally:**
  ```bash
  ANTHROPIC_API_KEY=sk-... node scripts/weekly-digest.mjs --dry-run
  ```
  Backfill a specific past week to preview:
  ```bash
  WEEK_END=2026-11-30 ANTHROPIC_API_KEY=sk-... node scripts/weekly-digest.mjs --dry-run
  ```

Once a dry run looks right, a normal run (no dry-run) creates the draft and DMs you.

## How it behaves

- **No posts that week** → exits quietly, no draft.
- **A draft for that `weekStart` already exists** → skips (safe to re-run).
- **Images** → the draft embeds the Telegram CDN image URLs inline; swap or
  self-host them during review if you want. (`firstImage()` picks the cover.)
- The digest is stored as Markdown; it renders on the site and loads cleanly
  into the TipTap editor for review.

## Changing the schedule

Edit the `cron` in `.github/workflows/weekly-digest.yml`. It's in **UTC**:
`0 10 * * 0` = Sunday 10:00 UTC = Sunday 18:00 SGT. (Cron has no timezone;
adjust the UTC hour if you move.)
