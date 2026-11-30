import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? ''
const encoder = new TextEncoder()

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function secureEqual(left: string, right: string) {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}

async function verifySignature(body: string, signature: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)))
  return secureEqual(toHex(digest), signature.toLowerCase())
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)
  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    console.error('Razorpay webhook secrets are not configured')
    return jsonResponse({ error: 'Webhook configuration is incomplete' }, 503)
  }

  const rawBody = await request.text()
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  if (!signature || !(await verifySignature(rawBody, signature))) {
    return jsonResponse({ error: 'Invalid webhook signature' }, 401)
  }

  let event: Record<string, unknown>
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400)
  }
  const eventName = typeof event.event === 'string' ? event.event : ''
  const eventId = request.headers.get('x-razorpay-event-id')
    ?? (typeof event.id === 'string' ? event.id : '')
  if (!eventId || eventId.length > 200) return jsonResponse({ error: 'Missing gateway event ID' }, 400)

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: existingEvent, error: existingError } = await adminClient.from('payment_webhook_events')
      .select('id')
      .eq('gateway', 'razorpay')
      .eq('event_id', eventId)
      .maybeSingle()
    if (existingError) throw existingError
    if (existingEvent) return jsonResponse({ received: true, duplicate: true }, 200)

    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      const payload = event.payload as Record<string, unknown> | undefined
      const paymentWrapper = payload?.payment as Record<string, unknown> | undefined
      const gatewayPayment = paymentWrapper?.entity as Record<string, unknown> | undefined
      if (!gatewayPayment || typeof gatewayPayment.order_id !== 'string'
        || typeof gatewayPayment.id !== 'string' || typeof gatewayPayment.amount !== 'number'
        || gatewayPayment.currency !== 'INR' || gatewayPayment.status !== 'captured') {
        return jsonResponse({ error: 'Captured payment details are missing or invalid' }, 400)
      }

      const { error: confirmError } = await adminClient.rpc('confirm_online_fee_payment', {
        p_gateway_order_id: gatewayPayment.order_id,
        p_gateway_payment_id: gatewayPayment.id,
        p_amount_paise: gatewayPayment.amount,
      })
      if (confirmError) throw confirmError
    }

    const { error: logError } = await adminClient.from('payment_webhook_events').upsert({
      gateway: 'razorpay',
      event_id: eventId,
      payload: event,
      signature_valid: true,
      processed_at: new Date().toISOString(),
    }, { onConflict: 'gateway,event_id', ignoreDuplicates: true })
    if (logError) throw logError
    return jsonResponse({ received: true, processed: eventName === 'payment.captured' || eventName === 'order.paid' }, 200)
  } catch (error) {
    console.error('Razorpay webhook processing failed', { eventId, eventName, error })
    return jsonResponse({ error: 'Webhook processing failed; the gateway may retry this event' }, 500)
  }
})
