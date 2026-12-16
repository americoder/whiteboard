// Proxies a whiteboard AI command to the xAI chat completions API.
// Deploy steps are in the README. This file is not deployed by the app.
// The platform verifies the Supabase user JWT (verify_jwt defaults to true).
// The handler checks it again, allows only the owner account, and reads XAI_API_KEY
// from the function secret or, if unset, from private.app_secrets via get_xai_key().

import { createSupabaseContext } from 'npm:@supabase/server@1'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const XAI_URL = 'https://api.x.ai/v1/chat/completions'
const MAX_BODY = 80_000
const MAX_MESSAGES = 4
const MAX_CONTENT = 24_000

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function cleanMessages(value: unknown): { role: string; content: string }[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_MESSAGES) return null
  const out: { role: string; content: string }[] = []
  for (const item of value) {
    const row = asObject(item)
    if (!row) return null
    const role = row.role === 'system' || row.role === 'user' ? row.role : ''
    const content = typeof row.content === 'string' ? row.content : ''
    if (!role || !content || content.length > MAX_CONTENT) return null
    out.push({ role, content })
  }
  return out
}

function cleanResponseFormat(value: unknown): Record<string, unknown> | undefined {
  const row = asObject(value)
  if (!row) return undefined
  if (row.type !== 'json_schema' && row.type !== 'json_object') return undefined
  const encoded = JSON.stringify(row)
  if (encoded.length > 20_000) return undefined
  return JSON.parse(encoded) as Record<string, unknown>
}


// Only the board owner's account may spend the server-side xAI key.
const OWNER_USER_ID = 'f5407aa3-7c45-46ae-9301-ebd0a7dd3e55'

// Reads the xAI key from private.app_secrets through public.get_xai_key(),
// which only the service role may execute. The key never leaves the server.
async function readStoredXaiKey(): Promise<string> {
  const url = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  if (!url || !serviceKey) return ''
  try {
    const res = await fetch(url + '/rest/v1/rpc/get_xai_key', {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Type': 'application/json',
      },
      body: '{}',
    })
    if (!res.ok) return ''
    const data = await res.json()
    return typeof data === 'string' ? data.trim() : ''
  } catch (_err) {
    return ''
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  const header = req.headers.get('Authorization') || ''
  if (!/^Bearer\s+\S+\.\S+\.\S+$/.test(header)) {
    return json({ error: 'Sign in required. The AI function only accepts a Supabase user JWT.' }, 401)
  }

  const { data: ctx, error: authError } = await createSupabaseContext(req, { auth: 'user' })
  if (authError || !ctx?.userClaims?.id) {
    return json({ error: 'Sign in required. The AI function only accepts a Supabase user JWT.' }, 401)
  }

  if (ctx.userClaims.id !== OWNER_USER_ID) {
    return json({ error: 'This AI function is only available to the board owner.' }, 403)
  }

  let xaiKey = Deno.env.get('XAI_API_KEY') || ''
  if (!xaiKey) xaiKey = await readStoredXaiKey()
  if (!xaiKey) return json({ error: 'XAI_API_KEY is not set on the AI function.' }, 500)

  let raw = ''
  try {
    raw = await req.text()
  } catch (_err) {
    return json({ error: 'Could not read the request.' }, 400)
  }
  if (raw.length > MAX_BODY) return json({ error: 'Request is too large.' }, 413)

  let body: Record<string, unknown>
  try {
    const parsed = asObject(JSON.parse(raw))
    if (!parsed) return json({ error: 'Expected a JSON object.' }, 400)
    body = parsed
  } catch (_err) {
    return json({ error: 'Expected JSON.' }, 400)
  }

  const model = typeof body.model === 'string' ? body.model.trim() : ''
  if (!/^grok[A-Za-z0-9._:-]{0,40}$/.test(model)) {
    return json({ error: 'Model must be a grok model name.' }, 400)
  }
  const messages = cleanMessages(body.messages)
  if (!messages) return json({ error: 'Messages must be a short system and user prompt.' }, 400)

  const effort = body.reasoning_effort === 'low' || body.reasoning_effort === 'medium' || body.reasoning_effort === 'high'
    ? body.reasoning_effort
    : 'low'
  const temperature = typeof body.temperature === 'number' && Number.isFinite(body.temperature)
    ? Math.max(0, Math.min(1, body.temperature))
    : 0.2
  const maxTokens = typeof body.max_completion_tokens === 'number' && Number.isFinite(body.max_completion_tokens)
    ? Math.max(1, Math.min(4096, Math.round(body.max_completion_tokens)))
    : 4096

  const outbound: Record<string, unknown> = {
    model,
    messages,
    temperature,
    reasoning_effort: effort,
    max_completion_tokens: maxTokens,
  }
  const responseFormat = cleanResponseFormat(body.response_format)
  if (responseFormat) outbound.response_format = responseFormat

  let upstream: Response
  try {
    upstream = await fetch(XAI_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + xaiKey,
      },
      body: JSON.stringify(outbound),
    })
  } catch (_err) {
    return json({ error: 'Could not reach the xAI API.' }, 502)
  }

  const text = await upstream.text()
  let parsed: Record<string, unknown> | null = null
  try { parsed = asObject(JSON.parse(text)) } catch (_err) { parsed = null }
  if (!upstream.ok) {
    const errObj = parsed && asObject(parsed.error)
    const message = (errObj && typeof errObj.message === 'string' && errObj.message) ||
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      'The xAI request failed (' + upstream.status + ').'
    return json({ error: message.slice(0, 300) }, upstream.status === 401 ? 502 : 502)
  }
  return json(parsed || { error: 'The xAI response was not JSON.' }, parsed ? 200 : 502)
})
