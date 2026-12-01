import { z } from 'zod'
import type { CreateEmailOptions, CreateEmailRequestOptions, CreateEmailResponse } from 'resend'

export interface EmailConfig {
  from: string
  ownerEmail: string
  ownerName: string
}

export type EmailConfigResult =
  | { ok: true; config: EmailConfig }
  | { ok: false; problems: string[] }

/** The slice of Resend's client the pipeline uses, so tests can pass a fake */
export interface EmailSender {
  send(
    payload: CreateEmailOptions,
    options?: CreateEmailRequestOptions
  ): Promise<CreateEmailResponse>
}

const isEmail = (value: string) => z.email().safeParse(value).success

/**
 * Reads the email settings and names everything that's wrong. There's deliberately no fallback
 * sender: Resend's shared onboarding@resend.dev only delivers to the Resend account owner, so
 * falling back to it would lose visitor emails without any visible error.
 */
export function readEmailConfig(
  env: Record<string, string | undefined> = process.env
): EmailConfigResult {
  const problems: string[] = []
  const from = env.FROM_DOMAIN?.trim() ?? ''
  const ownerEmail = env.MY_EMAIL?.trim() ?? ''

  if (!env.RESEND_API_KEY?.trim()) problems.push('RESEND_API_KEY is not set')
  if (!from) problems.push('FROM_DOMAIN is not set')
  else if (!isEmail(from)) problems.push('FROM_DOMAIN must be a full address, like name@domain.com')
  else if (from.endsWith('@resend.dev') && env.VERCEL_ENV === 'production') {
    problems.push('FROM_DOMAIN uses resend.dev, which only delivers to the Resend account owner')
  }
  if (!ownerEmail) problems.push('MY_EMAIL is not set')
  else if (!isEmail(ownerEmail)) problems.push('MY_EMAIL is not a valid email address')

  if (problems.length) return { ok: false, problems }
  return {
    ok: true,
    config: { from, ownerEmail, ownerName: env.OWNER_NAME?.trim() || 'Muhammad Ibraheem' },
  }
}

// Worth another try: Resend's own rate limit and server errors, and a clash with an in-flight
// request carrying the same idempotency key. Anything else (bad address, bad key) fails the same way
// every time.
const RETRYABLE = new Set([
  'rate_limit_exceeded',
  'application_error',
  'internal_server_error',
  'concurrent_idempotent_requests',
])
export const RETRY_DELAYS_MS = [300, 1000]

export type SendResult =
  | { ok: true; providerId: string; attempts: number }
  | { ok: false; error: string; attempts: number }

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Sends one email, retrying transient failures twice. The idempotency key goes to Resend with every
 * try, so a retry after a lost response can't deliver the email twice. Errors carry only Resend's
 * error name, because its messages can contain the recipient's address.
 */
export async function sendWithRetry(
  sender: EmailSender,
  payload: CreateEmailOptions,
  idempotencyKey: string,
  wait: (ms: number) => Promise<unknown> = sleep
): Promise<SendResult> {
  let error = 'unknown'
  for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length + 1; attempt++) {
    let retryable: boolean
    try {
      const result = await sender.send(payload, { idempotencyKey })
      if (result.data) return { ok: true, providerId: result.data.id, attempts: attempt }
      error = result.error?.name ?? 'unknown'
      retryable = RETRYABLE.has(error)
    } catch (thrown) {
      // A network failure: the SDK threw before Resend answered
      error = thrown instanceof Error ? thrown.name : 'unknown'
      retryable = true
    }
    const delay = RETRY_DELAYS_MS[attempt - 1]
    if (!retryable || delay === undefined) return { ok: false, error, attempts: attempt }
    await wait(delay)
  }
  return { ok: false, error, attempts: RETRY_DELAYS_MS.length + 1 }
}
