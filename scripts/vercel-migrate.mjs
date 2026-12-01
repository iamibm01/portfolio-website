// Runs before every Vercel build (`npm run build:vercel`) and decides whether to apply migrations.
// The script is deliberately not named `vercel-build`: Vercel's Node function builder runs a script
// with that name once per function, on top of the build command, so it would run three times.
//
// Production: always migrate. A failed migration fails the build.
// Preview: the Neon integration gives each preview git branch its own database branch, which starts
// without the tables until someone migrates it. Migrate it here, but only when the database is
// provably not production: its Neon endpoint must differ from PRODUCTION_DB_ENDPOINT. If that
// variable is missing, or the endpoints match, skip with a warning and build anyway. A preview can
// never touch the production database, even when an env var is misconfigured.
// Anything else (development, local builds): do nothing.

import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/** Neon endpoint id from a connection string or hostname: "ep-foo-bar-123abc", without "-pooler". */
export function endpointId(urlOrHost) {
  if (!urlOrHost) return null
  let host = urlOrHost.trim()
  try {
    if (host.includes('://')) host = new URL(host).hostname
  } catch {
    return null
  }
  const label = host.split('.')[0].toLowerCase()
  return label.replace(/-pooler$/, '') || null
}

/** @returns {{ migrate: boolean, reason: string }} */
export function decide(env) {
  const vercelEnv = env.VERCEL_ENV
  if (vercelEnv === 'production') return { migrate: true, reason: 'production build' }
  if (vercelEnv !== 'preview')
    return { migrate: false, reason: `not a Vercel deploy (${vercelEnv ?? 'unset'})` }

  const production = endpointId(env.PRODUCTION_DB_ENDPOINT)
  if (!production) {
    return {
      migrate: false,
      reason:
        'PRODUCTION_DB_ENDPOINT is not set, so this preview database cannot be told apart from production',
    }
  }
  // Check every URL this deployment could use: prisma.config.ts migrates over the unpooled one,
  // the app talks over the pooled one
  const urls = [env.DATABASE_URL_UNPOOLED, env.DATABASE_URL].filter(Boolean)
  if (urls.length === 0) return { migrate: false, reason: 'no DATABASE_URL in this preview' }
  const endpoints = urls.map(endpointId)
  if (endpoints.some(id => !id))
    return { migrate: false, reason: 'could not read the database host' }
  if (endpoints.some(id => id === production)) {
    return {
      migrate: false,
      reason: `this preview points at the production database (${production})`,
    }
  }
  return { migrate: true, reason: `preview database ${endpoints[0]}` }
}

function main() {
  const { migrate, reason } = decide(process.env)
  if (!migrate) {
    const warn = process.env.VERCEL_ENV === 'preview'
    console[warn ? 'warn' : 'log'](
      `[migrate] ${warn ? 'WARNING: ' : ''}skipping migrations: ${reason}`
    )
    return
  }
  console.log(`[migrate] applying migrations: ${reason}`)
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit' })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
