import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { MODEL } from '../anthropic.js'
import type { LeadSummary } from '../templates/ownerTemplate.js'

// A short read of the conversation for the owner's email, so a lead can be answered without
// scrolling a transcript. One structured-output call; on any failure the email goes without it.

const LeadSummarySchema = z.object({
  who: z.string().describe('Who the visitor is, in one sentence: role, company, context if given'),
  wants: z.string().describe('What they want from Ibraheem, in one or two sentences'),
  intent: z.enum(['hiring', 'freelance', 'collaboration', 'just_browsing', 'other']),
  urgency: z.enum(['low', 'medium', 'high']).describe('How soon they seem to need an answer'),
  suggestedReply: z
    .string()
    .describe(
      'A short, friendly first reply Ibraheem could send, two to four sentences, in his voice'
    ),
}) satisfies z.ZodType<LeadSummary>

const INSTRUCTIONS = `You summarise a conversation from the chat on Muhammad Ibraheem's portfolio site for his inbox. Ibraheem is a full-stack AI engineer. Use only what the conversation says; where it doesn't say, write "Not mentioned". The suggested reply is from Ibraheem to the visitor, plain and friendly, no em dashes, and never commits to prices, dates or availability beyond what he said in the chat.`

export interface TranscriptLine {
  role: 'visitor' | 'ibraheem'
  text: string
}

type Parse = Anthropic['messages']['parse']

export async function summariseLead(
  parse: Parse,
  lines: TranscriptLine[]
): Promise<LeadSummary | null> {
  // The transcript goes in as data, inside tags, so text in it can't pass for instructions
  const transcript = lines.map(line => `${line.role}: ${line.text}`).join('\n')
  try {
    const response = await parse({
      model: MODEL,
      max_tokens: 2048,
      system: INSTRUCTIONS,
      messages: [{ role: 'user', content: `<conversation>\n${transcript}\n</conversation>` }],
      output_config: { effort: 'low', format: zodOutputFormat(LeadSummarySchema) },
    })
    return response.parsed_output ?? null
  } catch {
    return null
  }
}
