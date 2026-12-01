import { z } from 'zod'

// The checks behind save_lead. The model is told to pass clean values, but the server decides what
// counts as a name or an email the visitor really gave, so a confused or manipulated model can't
// store junk or point the follow-up email at someone else.

// Words people put in front of their name ("it's John", "ok so I'm John"), stripped as a safety net
const LEADING_FILLER =
  /^(?:(?:ok(?:ay)?|so|well|sure|yeah|yes|hey|hi|hello|um+|uh+|hm+)[\s,.!]+)*(?:(?:it'?s|its|i'?m|im|i am|my name(?:'s| is)|name'?s|this is|call me|you can call me|just)\s+)?/i

// Answers that aren't a name. Compared against the whole cleaned value.
const NOT_A_NAME = new Set([
  'no',
  'nope',
  'nah',
  'none',
  'na',
  'anonymous',
  'anon',
  'test',
  'testing',
  'user',
  'guest',
  'unknown',
  'idk',
  'nobody',
  'someone',
  'rather not',
  'not telling',
  'no thanks',
  'skip',
])

// Refusals phrased as a sentence ("I'd rather not", "prefer not to say")
const REFUSAL = /\b(?:rather not|prefer not|not telling|no thanks|don'?t|won'?t|i'?d|i'?ll)\b/i

// One to four words of letters, with apostrophes and hyphens inside words (O'Brien, Jean-Luc)
const NAME_SHAPE = /^\p{L}[\p{L}\p{M}'’-]*(?: \p{L}[\p{L}\p{M}'’-]*){0,3}$/u

export type NameResult = { ok: true; name: string } | { ok: false }

export function cleanName(raw: string): NameResult {
  const name = raw
    .normalize('NFC')
    .trim()
    .replace(LEADING_FILLER, '')
    .replace(/[\s.,!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (name.length < 2 || name.length > 60) return { ok: false }
  if (/[@\d]/.test(name) || !NAME_SHAPE.test(name)) return { ok: false }
  if (NOT_A_NAME.has(name.toLowerCase()) || REFUSAL.test(name)) return { ok: false }
  // Someone who typed their name in lowercase gets it capitalised; any other casing is theirs
  const capitalised =
    name === name.toLowerCase()
      ? name.replace(/(^|[\s'’-])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase())
      : name
  return { ok: true, name: capitalised }
}

const EmailSchema = z.email().max(254)

export type EmailResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'email_invalid' | 'email_not_typed' }

/**
 * An email is accepted only if it's well formed and the visitor typed it themselves, in one of their
 * own messages this session. That blocks invented addresses, "email my friend at …" written by the
 * model, and addresses smuggled in through anything other than the visitor's own words.
 */
export function checkEmail(raw: string, visitorMessages: string[]): EmailResult {
  const email = raw
    .normalize('NFC')
    .trim()
    .replace(/^mailto:/i, '')
  if (!EmailSchema.safeParse(email).success) return { ok: false, reason: 'email_invalid' }
  const needle = email.toLowerCase()
  const typed = visitorMessages.some(text => text.normalize('NFC').toLowerCase().includes(needle))
  if (!typed) return { ok: false, reason: 'email_not_typed' }
  return { ok: true, email }
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name
}
