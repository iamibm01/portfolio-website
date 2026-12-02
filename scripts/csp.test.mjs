import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The Content-Security-Policy in vercel.json allows inline scripts only by their sha256 hash. Edit
// one of those scripts (the theme pickers in these pages) and its hash changes, and browsers would
// silently refuse to run it. This test recomputes them, so that change fails CI instead.

const PAGES = ['index.html', 'public/privacy.html', 'public/404.html']

function inlineScriptHashes(html) {
  return [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attrs]) => !/\bsrc=/.test(attrs) && !/ld\+json/.test(attrs))
    .map(([, , body]) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`)
}

const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
const csp = config.headers
  .flatMap(rule => rule.headers)
  .find(header => header.key === 'Content-Security-Policy').value
const scriptSrc = csp.split(';').find(part => part.trim().startsWith('script-src'))

describe('Content-Security-Policy', () => {
  it.each(PAGES)('allows every inline script in %s by hash', page => {
    const hashes = inlineScriptHashes(readFileSync(page, 'utf8'))
    expect(hashes.length).toBeGreaterThan(0)
    for (const hash of hashes) expect(scriptSrc).toContain(hash)
  })

  it('never falls back to allowing any inline script', () => {
    expect(scriptSrc).not.toContain("'unsafe-inline'")
    expect(scriptSrc).not.toContain("'unsafe-eval'")
  })

  it('stops other sites framing the page', () => {
    expect(csp).toContain("frame-ancestors 'none'")
  })
})
