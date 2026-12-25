// ============================================================================
// READING WHAT THE IPHONE SHORTCUT SENDS
// ============================================================================
// Shortcuts can't escape text safely, so each event arrives as one block:
//   §E§title§F§start§F§end§F§all day§F§location
// Dates carry the phone's own offset (2026-12-05T15:00:00-06:00). AllYou keeps
// clock times, so everything after the minutes is dropped on purpose.
// ============================================================================

export interface PhoneEvent {
  id: string; title: string; start: string; end: string; allDay: boolean; location: string
}

const STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/
const stamp = (s = ''): string | null => {
  const m = STAMP.exec(s.trim())
  return m ? `${m[1]}T${m[2]}` : null
}
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00Z`) - 864e5).toISOString().slice(0, 10)

// A short, steady id, so a check mark stays with its event from one send to the next.
function idFor(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761)
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677)
  }
  return 'phone-' + (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

export function parseEvents(text: string): PhoneEvent[] {
  const out = new Map<string, PhoneEvent>()
  for (const block of text.split('§E§').slice(1, 3001)) {
    const [title = '', from, to, all = '', location = ''] = block.split('§F§')
    const start = stamp(from), last = stamp(to) ?? start
    if (!start || !last) continue
    let end = last < start ? start : last
    const wholeDay = start.endsWith('T00:00') && /T23:59$/.test(end)
    const allDay = wholeDay || /^\s*(yes|true|1|s[ií])\s*$/i.test(all)
    let from_ = start
    if (allDay) {
      // AllYou's last day is included, so an end at midnight means the day before
      let day = end.slice(0, 10)
      if (end.endsWith('T00:00') && day > start.slice(0, 10)) day = dayBefore(day)
      from_ = `${start.slice(0, 10)}T00:00`
      end = `${day}T00:00`
    }
    const name = title.trim().slice(0, 300) || 'Untitled event'
    const id = idFor(`${name}|${from_}`)
    out.set(id, { id, title: name, start: from_, end, allDay, location: location.trim().slice(0, 300) })
  }
  return [...out.values()].sort((a, b) => a.start.localeCompare(b.start))
}

// The phone only sends what's ahead. Events that already started are kept from
// the last send for 60 days, so today and last week don't go blank.
export function mergeEvents(old: PhoneEvent[], sent: PhoneEvent[], now: string): PhoneEvent[] {
  const cutoff = new Date(Date.parse(now.slice(0, 10) + 'T00:00Z') - 60 * 864e5).toISOString().slice(0, 10)
  const all = new Map(old.filter((e) => e.start <= now && e.end >= cutoff).map((e) => [e.id, e]))
  for (const e of sent) all.set(e.id, e)
  return [...all.values()].sort((a, b) => a.start.localeCompare(b.start))
}

export { stamp }
