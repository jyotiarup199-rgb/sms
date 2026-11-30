import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID') ?? ''
const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''
const allowedOrigins = new Set((Deno.env.get('APP_ALLOWED_ORIGINS') ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((origin) => origin.trim()).filter(Boolean))

function response(body: unknown, status: number, origin: string | null) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (origin && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Vary', 'Origin')
  }
  headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type')
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  return new Response(JSON.stringify(body), { status, headers })
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) return response({ error: 'Origin not allowed' }, 403, null)
    return response({}, 200, origin)
  }
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405, origin)
  if (origin && !allowedOrigins.has(origin)) return response({ error: 'Origin not allowed' }, 403, null)

  try {
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !razorpayKeyId || !razorpayKeySecret) {
      return response({ error: 'Payment gateway is not configured. Ask the administrator to configure Razorpay secrets.' }, 503, origin)
    }

    const authorization = request.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ')) return response({ error: 'Sign in to start a payment' }, 401, origin)
    const input = await request.json()
    if (typeof input.invoiceId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.invoiceId)) {
      return response({ error: 'A valid invoice ID is required' }, 400, origin)
    }

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } })
    const { data: userData, error: userError } = await userClient.auth.getUser()
    if (userError || !userData.user) return response({ error: 'Your session is invalid or expired' }, 401, origin)
    const { data: payment, error: paymentError } = await userClient.rpc('create_online_fee_payment', { p_invoice_id: input.invoiceId })
    if (paymentError) return response({ error: paymentError.message }, 400, origin)

    const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: existingOrder, error: lookupError } = await adminClient.from('payment_gateway_orders')
      .select('gateway_order_id,amount')
      .eq('payment_id', payment.payment_id)
      .eq('gateway', 'razorpay')
      .eq('status', 'created')
      .maybeSingle()
    if (lookupError) throw lookupError

    let orderId = existingOrder?.gateway_order_id
    if (!orderId) {
      const paise = Math.round(Number(payment.amount) * 100)
      if (!Number.isSafeInteger(paise) || paise < 100) {
        await adminClient.from('payments').update({ status: 'failed' }).eq('id', payment.payment_id).eq('status', 'pending')
        return response({ error: 'Razorpay requires an outstanding payment of at least ₹1.00' }, 400, origin)
      }

      const gatewayResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: paise,
          currency: 'INR',
          receipt: `fee-${payment.payment_id.replaceAll('-', '').slice(0, 32)}`,
          notes: { payment_id: payment.payment_id },
        }),
      })
      const gatewayOrder = await gatewayResponse.json()
      if (!gatewayResponse.ok || typeof gatewayOrder.id !== 'string') {
        await adminClient.from('payments').update({ status: 'failed' }).eq('id', payment.payment_id).eq('status', 'pending')
        console.error('Razorpay order creation failed', gatewayOrder)
        return response({ error: 'Razorpay could not create the payment order. Try again or contact the school.' }, 502, origin)
      }
      orderId = gatewayOrder.id

      const { error: saveOrderError } = await adminClient.from('payment_gateway_orders').insert({
        payment_id: payment.payment_id,
        gateway: 'razorpay',
        gateway_order_id: orderId,
        amount: payment.amount,
        status: 'created',
      })
      if (saveOrderError) {
        await adminClient.from('payments').update({ status: 'failed' }).eq('id', payment.payment_id).eq('status', 'pending')
        throw saveOrderError
      }
      const { error: saveReferenceError } = await adminClient.from('payments')
        .update({ reference: orderId })
        .eq('id', payment.payment_id)
        .eq('status', 'pending')
      if (saveReferenceError) throw saveReferenceError
    }

    return response({
      keyId: razorpayKeyId,
      orderId,
      amount: Math.round(Number(payment.amount) * 100),
      currency: 'INR',
      paymentId: payment.payment_id,
      invoiceNumber: payment.invoice_number,
      name: 'North Valley Academy',
    }, 200, origin)
  } catch (error) {
    console.error('Payment order request failed', error)
    return response({ error: 'Unable to start the payment. Please try again or contact the school.' }, 500, origin)
  }
})
