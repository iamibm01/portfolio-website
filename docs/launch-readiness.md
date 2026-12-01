# Launch readiness audit

Audited 2026-12-02, against `main` at `dbfaf79` (PR #5 merged) and the live site at https://iamibm.me.

Out of scope here, handled separately: the placeholder project write-ups and screenshots, and the
experience updates.

## Summary

The site is in good shape:

- Lighthouse: Accessibility 100, Best Practices 100, SEO 100; Performance 86 on mobile, 96 on desktop.
- No console errors and no horizontal overflow on phone or desktop, in light or dark mode.
- The chat works in production: streaming, transcript restore, rate limits and the origin check.

What's left is mostly trust and polish, plus making lead capture properly reliable.

**How this was checked:**
- Read all of the frontend, API and content code.
- Ran Lighthouse on iamibm.me for mobile and desktop.
- Took screenshots of every section on a Pixel 7 and at 1440×900, in both themes.
- Checked every outbound link, launch file and response header on production.

**Who acts on each item:**
- **[code]** a change in this repo
- **[you]** content or an account setting only you can do
- **[dashboard]** a setting in Vercel, Resend, Neon or Anthropic

---

## 1. Blockers: fix before going public

1. **Two of the three project "Code" links are broken.**
   - `github.com/iamibm01/saas-boilerplate` and `github.com/iamibm01/neox` both return 404.
   - Neox exists, but as the private repos `neox-frontend` and `neox-backend`.
   - The chatbot's prompt (`api/_lib/chat/systemPrompt.ts`) quotes the same dead links to visitors.
   - **[you]** decide for each project: public repo, private repo, or no link.
   - **[code]** update `src/data/projects.ts` and the prompt to match.

2. **`www.iamibm.me` shows a certificate error.**
   - DNS points to Vercel, but the domain isn't added to the project, so the certificate only covers
     `iamibm.me`.
   - **[dashboard]** add `www.iamibm.me` under Vercel → Settings → Domains, redirecting to `iamibm.me`.

3. **Lead capture in production has never been tested end to end.**
   - It's still the legacy flow: regex guesses the name and email from the chat text, then
     `/api/send-lead` sends the emails.
   - It's unverified whether `RESEND_API_KEY`, `FROM_DOMAIN` and `MY_EMAIL` are set in production, and
     whether the domain is verified in Resend.
   - **[you]** run one real test chat with your own email.
   - **[code]** Phase 2 of `docs/chatbot-revamp-plan.md` is the proper fix:
     - the `save_lead` and `send_followup_email` tools;
     - `Lead` and `EmailAttempt` tables;
     - idempotent sends with retries;
     - removing the regex extraction.

4. **The page can go blank on load when storage is blocked.**
   - The dark-mode script in `index.html` and the initial state in `src/context/ThemeContext.tsx` both
     read `localStorage` without try/catch.
   - When a browser blocks storage (Safari with "Block all cookies", some in-app browsers), the read
     throws and React never renders.
   - **[code]**, a small fix.

5. **Visitor data is kept with no deletion policy.**
   - Chats, and soon leads, are stored forever.
   - The planned 90-day retention job doesn't exist yet.
   - The only privacy notice is one line under the chat.
   - **[code]** build the retention cron (Phase 5 in the plan) and add a short privacy note or page,
     linked from the chat.

6. **Shared links show no preview image.**
   - There's no `og:image`, `og:url` or canonical link.
   - The Twitter card is the small `summary` type.
   - A link pasted into LinkedIn or WhatsApp shows only text.
   - **[code]** add the tags and a 1200×630 OG image.

---

## 2. Should do for launch

### Chat
- **"● Online" with a green dot implies a human is live.** That conflicts with decision #2 (never
  volunteer that it's an AI). Remove it or reword it, e.g. "Usually replies here". **[code]**
- **The chat avatar shows "MI" initials** even though `public/profile.jpg` exists. **[code]**
- **There are no behaviour evals.** Add a small suite of 10–12 key scenarios:
  - a bare greeting gets one line;
  - no invented facts;
  - name and email are asked for at the right time;
  - injected instructions are ignored;
  - AI disclosure only when asked.

  **[code]**

### Performance (mobile LCP is 3.3s; the target is under 2.5s)
- **The main hero image is lazy-loaded.** The first card in the hero carousel is the LCP element, but
  `src/components/ui/ProjectCard.tsx` sets `loading="lazy"`. Make the first card `eager` with
  `fetchpriority="high"`. **[code]**
- **The Google Fonts stylesheet blocks rendering** (about 380–490ms). Self-host Schibsted Grotesk, or
  preload it. **[code]**
- **About 75 KB of JavaScript is unused at load.** `gsap` is loaded only for the navbar, on top of
  `framer-motion`. **[code]**
- **Images aren't optimised:** about 45 KB of savings from responsive sizes and modern formats.
  **[code]**

### SEO and launch files
None of these exist today. Each returns 404.
- `robots.txt` and `sitemap.xml`. **[code]**
- `favicon.ico`, `apple-touch-icon.png` and a web manifest. Only `logo.svg` exists today. **[code]**
- JSON-LD `Person` structured data (name, title, links). **[code]**
- **Unknown paths return a plain-text 404.** Add a simple 404 page. **[code]**

### Security headers
Only HSTS is set today. Add these through `vercel.json`:
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy`
- `frame-ancestors` (or `X-Frame-Options`)
- a basic `Content-Security-Policy`

**[code]**

### Site UX
- **There's no footer** (copyright, social links, privacy link). **[code]**
- **The nav has no home or name link.** **[code]**
- **Dark mode ignores `prefers-color-scheme`.** It only changes when the visitor toggles it.
  **[code]**
- **There's no resume download.** **[you]** supply `public/resume.pdf`; **[code]** link it.

### Analytics and monitoring
- **There's nothing today.** Add Vercel Web Analytics **[dashboard + code]** and basic frontend error
  reporting **[code]**.

### Copy and repo hygiene
- **The repo README is still the Vite starter template.** The portfolio repo is linked from the site as
  a project, so visitors will open it. **[code]** write a real README.
- **Em dashes and stale values in the content files.**
  - The experience bullets and project titles use "—", which the site's own style avoids. **[code]**
  - `PERSONAL_INFO.phone` still holds `'+92 XXX XXXXXXX'`. It isn't displayed, so remove it.
    **[code]**
- **Three open copy decisions [you]:**
  - title casing: "Full-Stack AI Engineer" or "Full-stack AI engineer";
  - the Resumize role: "Software Engineer" or "Software Engineering Intern";
  - whether to keep "Lahore" in the meta and OG descriptions.
- **Stale files and branches.** Delete `UI_UX_IMPROVEMENTS.md` (it describes the pre-revamp design) and
  the old merged branches. **[code]**

### Infra
- **The chat function runs in `bom1` (Mumbai)**, but the database is in us-east-1. Set the Function
  Region to `iad1`. **[dashboard]**
- **`pg` warns about `sslmode` on every cold start.** Add `sslmode=verify-full` to the database URLs.
  **[dashboard]**
- **Change the `ep-curly-rain` database password.** It was exposed in a chat transcript.
  **[dashboard]**
- **Set a monthly spend limit in the Anthropic console** as a backstop to `DAILY_BUDGET_USD`.
  **[dashboard]**

### Real devices
- **[you]** test on an actual iPhone (Safari) and an Android phone (Chrome):
  - the chat input with the keyboard open;
  - landscape orientation;
  - the pinned project slides;
  - VoiceOver / TalkBack reading the chat.

---

## 3. Can wait until after launch

- **Phase 3:** the bot answers from structured content through tools, and the prompt shrinks to an
  index.
- **Phase 4:** the bot scrolls to and highlights projects, project cards, the "Back to chat" pill and
  `share_resume`.
- **Phase 5, the rest:**
  - the full eval suite with its own CI workflow (`evals.yml`);
  - the Resend delivery webhook;
  - the unnotified-leads digest.

---

## Suggested launch PR scope

The **[code]** items from sections 1 and 2, done as separate commits in one PR:

1. **Lead capture (Phase 2):** tools, tables, the email pipeline, and removing the legacy flow.
2. **Privacy:** the retention cron, plus a privacy note or page.
3. **A small eval suite.**
4. **Robustness:** the storage-safe theme and system-preference dark mode.
5. **SEO:** OG and Twitter tags, OG image, canonical, robots, sitemap, icons, manifest, JSON-LD, the
   404 page.
6. **Performance:** an eager LCP image, the font loading, and trimming unused JS.
7. **Security headers.**
8. **UX:** the footer, nav home link, chat avatar and status, and the resume link.
9. **Analytics and error reporting.**
10. **Content and hygiene:** fixed links in the data and prompt, no em dashes, the README, and deleting
    stale files.

Roughly 6–8 days of work. The **[you]** and **[dashboard]** items run alongside it. Resend domain
verification should start first, because DNS can take time to propagate.
