import { esc, type RenderedEmail } from './escape.js'

export interface LeadSummary {
  who: string
  wants: string
  intent: 'hiring' | 'freelance' | 'collaboration' | 'just_browsing' | 'other'
  urgency: 'low' | 'medium' | 'high'
  suggestedReply: string
}

export interface OwnerEmailInput {
  name: string
  email: string
  intent: string | null
  notes: string | null
  /** Claude's read of the conversation; null when that call failed */
  summary: LeadSummary | null
  /** The visitor's own messages, oldest first */
  visitorMessages: string[]
}

const INTENT_LABEL: Record<string, string> = {
  hiring: 'hiring',
  freelance: 'freelance',
  collaboration: 'collaboration',
  just_browsing: 'just browsing',
  other: 'other',
}

// The notification to the site owner. Pressing Reply answers the visitor (reply-to is set by the
// sender), so the summary leads with what to say back.
export function ownerTemplate(input: OwnerEmailInput): RenderedEmail {
  const intent = input.summary?.intent ?? input.intent ?? 'other'
  const intentLabel = INTENT_LABEL[intent] ?? intent
  const subject = `Lead: ${input.name} (${intentLabel})`

  const facts: [string, string][] = [
    ['Name', input.name],
    ['Email', input.email],
    ['Intent', intentLabel],
    ...(input.summary ? ([['Urgency', input.summary.urgency]] as [string, string][]) : []),
  ]
  const summaryRows: [string, string][] = input.summary
    ? [
        ['Who', input.summary.who],
        ['Wants', input.summary.wants],
        ['Suggested reply', input.summary.suggestedReply],
      ]
    : []
  if (input.notes) summaryRows.push(['Notes from the chat', input.notes])

  const text = [
    subject,
    facts.map(([k, v]) => `${k}: ${v}`).join('\n'),
    summaryRows.map(([k, v]) => `${k}:\n${v}`).join('\n\n'),
    `What they wrote:\n${input.visitorMessages.map(m => `> ${m}`).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const row = ([k, v]: [string, string]) =>
    `<p style="margin:0 0 6px;"><span style="color:#4a4a47;">${esc(k)}:</span> ${esc(v)}</p>`
  const block = ([k, v]: [string, string]) =>
    `<p style="margin:0 0 4px;font-size:12px;color:#4a4a47;text-transform:uppercase;letter-spacing:0.05em;">${esc(k)}</p>
     <p style="margin:0 0 18px;white-space:pre-wrap;">${esc(v)}</p>`

  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;">
            <tr>
              <td style="padding:32px 40px 8px;">
                <p style="margin:0 0 4px;font-size:12px;color:#b33a0b;text-transform:uppercase;letter-spacing:0.05em;">New lead from the chat</p>
                <h1 style="margin:0 0 20px;font-size:22px;color:#121212;">${esc(input.name)}</h1>
                <div style="font-size:15px;line-height:1.6;color:#121212;margin-bottom:24px;">
                  ${facts.map(row).join('\n                  ')}
                </div>
                <div style="font-size:15px;line-height:1.6;color:#121212;">
                  ${summaryRows.map(block).join('\n                  ')}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 40px 32px;">
                <p style="margin:0 0 8px;font-size:12px;color:#4a4a47;text-transform:uppercase;letter-spacing:0.05em;">What they wrote</p>
                ${input.visitorMessages
                  .map(
                    m =>
                      `<p style="margin:0 0 8px;padding:8px 12px;background:#f5f5f3;border-radius:8px;font-size:14px;line-height:1.5;color:#121212;white-space:pre-wrap;">${esc(m)}</p>`
                  )
                  .join('\n                ')}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject, html, text }
}
