// ============================================================================
// WHICH SUPABASE KEYS THE FUNCTIONS USE
// ============================================================================
// Supabase is retiring the old JWT-style keys ("anon" and "service_role").
// These functions prefer the new keys, stored as your own secrets:
//
//   BRAIN_SECRET_KEY       your sb_secret_... key (full database access)
//   BRAIN_PUBLISHABLE_KEY  your sb_publishable_... key (safe to be public)
//
// If those aren't set, they fall back to the old keys Supabase injects
// automatically, so an un-migrated project keeps working.
//
// The new keys are not JWTs, so Supabase's built-in "verify JWT" gate
// rejects them. Every function is therefore deployed with --no-verify-jwt
// and checks its caller itself:
//   - functions the web app calls check the user's login (auth.getUser)
//   - background functions (trigger, schedule) call isServiceCaller() below
// ============================================================================

export const SERVICE_KEY: string =
  Deno.env.get('BRAIN_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

export const PUBLIC_KEY: string =
  Deno.env.get('BRAIN_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''

// Constant-time string comparison, so response timing can't leak the key.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// True only when the request carries the secret key, either as
// "Authorization: Bearer <key>" or as an "apikey: <key>" header.
// Used by functions that only the database trigger or schedule should call.
export function isServiceCaller(req: Request): boolean {
  if (!SERVICE_KEY) return false
  const auth = req.headers.get('Authorization') ?? ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const apikey = (req.headers.get('apikey') ?? '').trim()
  return safeEqual(bearer, SERVICE_KEY) || safeEqual(apikey, SERVICE_KEY)
}
