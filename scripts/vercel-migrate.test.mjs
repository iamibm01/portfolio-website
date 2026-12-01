import { describe, expect, it } from 'vitest'
import { decide, endpointId } from './vercel-migrate.mjs'

const PROD = 'ep-curly-rain-bbgxtnef'
const neon = (ep, pooler = false) =>
  `postgresql://u:p@${ep}${pooler ? '-pooler' : ''}.c-15.us-east-1.aws.neon.tech/neondb?sslmode=require`

describe('endpointId', () => {
  it('reads the endpoint from pooled and direct URLs and from bare hosts', () => {
    expect(endpointId(neon('ep-a-b-1', true))).toBe('ep-a-b-1')
    expect(endpointId(neon('ep-a-b-1'))).toBe('ep-a-b-1')
    expect(endpointId('ep-a-b-1-pooler.c-15.us-east-1.aws.neon.tech')).toBe('ep-a-b-1')
    expect(endpointId(' EP-A-B-1 ')).toBe('ep-a-b-1')
    expect(endpointId('')).toBeNull()
    expect(endpointId(undefined)).toBeNull()
  })
})

describe('decide', () => {
  it('always migrates production', () => {
    expect(decide({ VERCEL_ENV: 'production' }).migrate).toBe(true)
  })

  it('never migrates outside Vercel', () => {
    expect(decide({ DATABASE_URL: neon('ep-x') }).migrate).toBe(false)
    expect(decide({ VERCEL_ENV: 'development', PRODUCTION_DB_ENDPOINT: PROD }).migrate).toBe(false)
  })

  it('migrates a preview on its own Neon branch', () => {
    const env = {
      VERCEL_ENV: 'preview',
      PRODUCTION_DB_ENDPOINT: PROD,
      DATABASE_URL: neon('ep-square-grass-bbq85jty', true),
      DATABASE_URL_UNPOOLED: neon('ep-square-grass-bbq85jty'),
    }
    expect(decide(env)).toEqual({
      migrate: true,
      reason: 'preview database ep-square-grass-bbq85jty',
    })
  })

  it('skips a preview when the production endpoint is unknown', () => {
    expect(decide({ VERCEL_ENV: 'preview', DATABASE_URL: neon('ep-x') }).migrate).toBe(false)
  })

  it('skips a preview that points at production through either URL', () => {
    const base = {
      VERCEL_ENV: 'preview',
      PRODUCTION_DB_ENDPOINT: `${PROD}-pooler.c-15.us-east-1.aws.neon.tech`,
    }
    expect(decide({ ...base, DATABASE_URL: neon(PROD, true) }).migrate).toBe(false)
    expect(
      decide({ ...base, DATABASE_URL: neon('ep-x', true), DATABASE_URL_UNPOOLED: neon(PROD) })
        .migrate
    ).toBe(false)
  })

  it('skips a preview with no database or an unreadable one', () => {
    expect(decide({ VERCEL_ENV: 'preview', PRODUCTION_DB_ENDPOINT: PROD }).migrate).toBe(false)
    expect(
      decide({ VERCEL_ENV: 'preview', PRODUCTION_DB_ENDPOINT: PROD, DATABASE_URL: 'not a url://' })
        .migrate
    ).toBe(false)
  })
})
