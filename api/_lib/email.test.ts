import type { CreateEmailOptions, CreateEmailResponse } from 'resend'
import { describe, expect, it } from 'vitest'
import { readEmailConfig, sendWithRetry, type EmailSender } from './email.js'

const ok = (id = 'id') => ({ data: { id }, error: null }) as CreateEmailResponse
const err = (name: string) =>
  ({ data: null, error: { name, message: `${name} for jane@example.com` } }) as CreateEmailResponse

function fakeSender(replies: (CreateEmailResponse | Error)[] = []) {
  const calls: { payload: CreateEmailOptions; idempotencyKey?: string }[] = []
  const sender: EmailSender = {
    async send(payload, options) {
      calls.push({ payload, idempotencyKey: options?.idempotencyKey })
      const next = replies.shift() ?? ok()
      if (next instanceof Error) throw next
      return next
    },
  }
  return { sender, calls }
}

const payload = { from: 'a@iamibm.me', to: 'jane@example.com', subject: 's', text: 't' }
const noWait = async () => undefined

describe('sendWithRetry', () => {
  it('sends once and passes the idempotency key every time', async () => {
    const { sender, calls } = fakeSender([ok('re_1')])
    await expect(sendWithRetry(sender, payload, 'lead1:visitor', noWait)).resolves.toEqual({
      ok: true,
      providerId: 're_1',
      attempts: 1,
    })
    expect(calls[0].idempotencyKey).toBe('lead1:visitor')
  })

  it('retries rate limits, server errors and network failures, with the same key', async () => {
    const delays: number[] = []
    const { sender, calls } = fakeSender([
      err('rate_limit_exceeded'),
      new TypeError('fetch failed'),
      ok(),
    ])
    const result = await sendWithRetry(sender, payload, 'k', async ms => delays.push(ms))
    expect(result).toMatchObject({ ok: true, attempts: 3 })
    expect(delays).toEqual([300, 1000])
    expect(new Set(calls.map(c => c.idempotencyKey))).toEqual(new Set(['k']))
  })

  it('gives up after three tries', async () => {
    const { sender, calls } = fakeSender([
      err('internal_server_error'),
      err('internal_server_error'),
      err('internal_server_error'),
      ok(),
    ])
    await expect(sendWithRetry(sender, payload, 'k', noWait)).resolves.toEqual({
      ok: false,
      error: 'internal_server_error',
      attempts: 3,
    })
    expect(calls).toHaveLength(3)
  })

  it("doesn't retry an error that will fail the same way, and never echoes the address", async () => {
    const { sender, calls } = fakeSender([err('validation_error')])
    const result = await sendWithRetry(sender, payload, 'k', noWait)
    expect(result).toEqual({ ok: false, error: 'validation_error', attempts: 1 })
    expect(calls).toHaveLength(1)
    expect(JSON.stringify(result)).not.toContain('jane@example.com')
  })
})

describe('readEmailConfig', () => {
  const good = {
    RESEND_API_KEY: 're_x',
    FROM_DOMAIN: 'hello@iamibm.me',
    MY_EMAIL: 'owner@example.com',
  }

  it('accepts a complete configuration', () => {
    expect(readEmailConfig({ ...good, OWNER_NAME: 'Muhammad Ibraheem' })).toEqual({
      ok: true,
      config: {
        from: 'hello@iamibm.me',
        ownerEmail: 'owner@example.com',
        ownerName: 'Muhammad Ibraheem',
      },
    })
  })

  it('names every missing variable instead of falling back to a test sender', () => {
    expect(readEmailConfig({})).toEqual({
      ok: false,
      problems: ['RESEND_API_KEY is not set', 'FROM_DOMAIN is not set', 'MY_EMAIL is not set'],
    })
  })

  it('rejects a bare domain as the sender', () => {
    const result = readEmailConfig({ ...good, FROM_DOMAIN: 'iamibm.me' })
    expect(result.ok).toBe(false)
  })

  it("refuses Resend's test sender in production only", () => {
    const test = { ...good, FROM_DOMAIN: 'onboarding@resend.dev' }
    expect(readEmailConfig({ ...test, VERCEL_ENV: 'production' }).ok).toBe(false)
    expect(readEmailConfig(test).ok).toBe(true)
  })
})
