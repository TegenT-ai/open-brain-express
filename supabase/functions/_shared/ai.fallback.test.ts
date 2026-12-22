// ============================================================================
// callLLM — free backup models.
//
// RUN THIS FILE ON ITS OWN — see the comment in ai.with-key.test.ts for why.
//   npx deno@2.1.4 test --allow-env --no-check supabase/functions/_shared/ai.fallback.test.ts
// ============================================================================

Deno.env.set('OPENROUTER_API_KEY', 'test-key-for-unit-tests')
Deno.env.set('LLM_MODEL', 'google/gemma-4-31b-it:free')

const { callLLM, callLLMForJSON } = await import('./ai.ts')

function answer(text: string | null): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 })
}

// Runs fn with fetch replaced, and returns the models that were asked, in order.
async function withReplies(replies: Array<() => Response>, fn: () => Promise<void>): Promise<any[]> {
  const orig = globalThis.fetch
  const asked: any[] = []
  // @ts-ignore — test stub
  globalThis.fetch = async (_url: string, init?: RequestInit) => {
    asked.push(JSON.parse(String(init?.body)))
    const reply = replies[asked.length - 1]
    if (!reply) throw new Error('no more replies')
    return reply()
  }
  try { await fn() } finally { globalThis.fetch = orig }
  return asked
}

function same(actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a !== e) throw new Error(`expected ${e}, got ${a}`)
}

Deno.test('uses only the chosen model when it works', async () => {
  const asked = await withReplies([() => answer('hello')], async () => {
    same(await callLLM({ prompt: 'x' }), 'hello')
  })
  same(asked.map(b => b.model), ['google/gemma-4-31b-it:free'])
})

Deno.test('moves on when a model is busy, silent, or replies in the wrong format', async () => {
  const asked = await withReplies([
    () => new Response('busy', { status: 429 }),
    () => answer(null),
    () => answer('sorry, no JSON here'),
    () => answer('```json\n{"tags":["ai"]}\n```'),
  ], async () => {
    same(await callLLMForJSON({ prompt: 'x', maxTokens: 400 }), { tags: ['ai'] })
  })
  same(asked.length, 4)
  if (!asked.every(b => b.model.endsWith(':free'))) throw new Error('asked a paid model')
  if (!asked.every(b => b.max_tokens === 2400)) throw new Error('missing extra room to think')
})

Deno.test('stops straight away on a key or spending-limit error', async () => {
  for (const status of [401, 402, 403]) {
    const asked = await withReplies([() => new Response('no', { status })], async () => {
      same(await callLLM({ prompt: 'x' }), null)
    })
    same(asked.length, 1)
  }
})

Deno.test('returns null when every model fails', async () => {
  const asked = await withReplies([], async () => { same(await callLLM({ prompt: 'x' }), null) })
  same(asked.length, 4)
})
