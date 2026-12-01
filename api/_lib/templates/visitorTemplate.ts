import { esc, type RenderedEmail } from './escape.js'

// The confirmation the visitor gets after leaving their details in the chat. Plain and personal: no
// images, no links, nothing that reads like a newsletter, which also keeps it out of spam folders.
export function visitorTemplate({
  firstName,
  ownerName,
}: {
  firstName: string
  ownerName: string
}): RenderedEmail {
  const signOff = ownerName.split(' ').at(-1) ?? ownerName
  const paragraphs = [
    `Thanks for reaching out through my site, it was good to chat. I've got your details and I'll follow up personally soon to continue the conversation.`,
    `If anything else comes to mind in the meantime, just reply to this email.`,
  ]

  const text = [`Hi ${firstName},`, ...paragraphs, signOff].join('\n\n')

  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;">
            <tr>
              <td style="padding:36px 40px;font-size:15px;line-height:1.7;color:#121212;">
                <p style="margin:0 0 18px;">Hi ${esc(firstName)},</p>
                ${paragraphs.map(p => `<p style="margin:0 0 18px;">${esc(p)}</p>`).join('\n                ')}
                <p style="margin:0;">${esc(signOff)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 40px 24px;border-top:1px solid #eaeae6;font-size:12px;color:#4a4a47;">
                ${esc(ownerName)} · Full-Stack AI Engineer · iamibm.me
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject: `Thanks for reaching out, ${firstName}`, html, text }
}
