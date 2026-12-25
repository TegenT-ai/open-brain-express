// ============================================================================
// CALENDAR-SYNC
// ============================================================================
// The "Send Calendar to AllYou" Shortcut on the iPhone posts upcoming events
// here. They're saved as one private row that only the owner can read. Nothing
// is sent to an AI model.
//
// The caller proves itself with CALENDAR_KEY, a key made just for this. It can
// only replace the phone's events. It can't read anything back.
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { SERVICE_KEY } from '../_shared/keys.ts'
import { mergeEvents, parseEvents, stamp } from '../_shared/phone-calendar.ts'

const CALENDAR_KEY = Deno.env.get('CALENDAR_KEY') ?? ''
const OWNER_USER_ID = Deno.env.get('OWNER_USER_ID') ?? ''
const MAX_BYTES = 1_500_000

const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
async function sameKey(sent: string): Promise<boolean> {
  if (CALENDAR_KEY.length < 32) return false
  const [a, b] = await Promise.all([digest(sent), digest(CALENDAR_KEY)])
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0
}
// Shortcuts shows this text on the phone, so it's written for a person.
const answer = (text: string, status = 200) =>
  new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return answer('Not found', 404)
  if (!(await sameKey(req.headers.get('x-calendar-key') ?? ''))) return answer('AllYou did not recognize this Shortcut.', 401)
  if (!OWNER_USER_ID) return answer('AllYou setup is incomplete.', 500)
  try {
    const raw = await req.text()
    if (raw.length > MAX_BYTES) return answer('That is too many events to send at once.', 413)
    const body = JSON.parse(raw)
    const now = stamp(String(body?.now ?? ''))
    if (!now || typeof body?.events !== 'string') return answer('AllYou could not read the events.', 400)

    const sent = parseEvents(body.events)
    // Text arrived but no event could be read: keep what's there instead of wiping it
    if (!sent.length && body.events.trim()) return answer('AllYou could not read the events.', 400)

    const db = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY)
    const row = { user_id: OWNER_USER_ID, kind: 'phone', id: 'calendar' }
    const { data, error } = await db.from('allyou_items').select('data').match(row).maybeSingle()
    if (error) throw error
    const events = mergeEvents(data?.data?.events ?? [], sent, now)
    const saved = await db.from('allyou_items').upsert({
      ...row, data: { synced: now, events }, updated_at: new Date().toISOString(),
    })
    if (saved.error) throw saved.error
    return answer(`Sent ${sent.length} event${sent.length === 1 ? '' : 's'} to AllYou.`)
  } catch (err) {
    // Never log the body: it holds the owner's calendar
    console.error('[calendar-sync]', err instanceof SyntaxError ? 'bad JSON' : (err as { code?: string })?.code ?? 'failed')
    return answer('AllYou could not save the events. Try again later.', 500)
  }
})
