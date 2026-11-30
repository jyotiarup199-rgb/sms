import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const allowedOrigins = new Set((Deno.env.get('APP_ALLOWED_ORIGINS') ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean))

function respond(body: unknown, status: number, origin: string | null) {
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
    if (origin && !allowedOrigins.has(origin)) return respond({ error: 'Origin not allowed' }, 403, null)
    return respond({}, 200, origin)
  }
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405, origin)
  if (origin && !allowedOrigins.has(origin)) return respond({ error: 'Origin not allowed' }, 403, null)

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return respond({ error: 'User invitation is not configured' }, 503, origin)
  }

  try {
    const authorization = request.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ')) return respond({ error: 'Sign in as an administrator' }, 401, origin)
    let body: Record<string, unknown>
    try {
      const payload: unknown = await request.json()
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return respond({ error: 'An invitation request object is required' }, 400, origin)
      }
      body = payload as Record<string, unknown>
    } catch {
      return respond({ error: 'Invitation request must contain valid JSON' }, 400, origin)
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    const roleId = typeof body.roleId === 'string' ? body.roleId : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || fullName.length < 2 || fullName.length > 150
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roleId)) {
      return respond({ error: 'Enter a valid email, full name, and role' }, 400, origin)
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData, error: userError } = await callerClient.auth.getUser()
    if (userError || !userData.user) return respond({ error: 'Your session is invalid or expired' }, 401, origin)
    const { error: permissionError } = await callerClient.rpc('admin_assert_settings_manager')
    if (permissionError) return respond({ error: 'You do not have permission to invite accounts' }, 403, origin)

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: role, error: roleError } = await adminClient.from('roles')
      .select('id,name').eq('id', roleId).maybeSingle()
    if (roleError) throw roleError
    if (!role || role.name === 'Super Admin') return respond({ error: 'Choose a valid non-Super Admin role' }, 400, origin)

    const redirectTo = origin ? `${origin}/login` : undefined
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo,
    })
    if (inviteError) return respond({ error: inviteError.message }, 400, origin)
    if (!inviteData.user) throw new Error('Supabase did not return the invited user')

    const { error: roleAssignmentError } = await callerClient.rpc('admin_set_user_role', {
      p_user_id: inviteData.user.id,
      p_role_id: role.id,
      p_assign: true,
    })
    if (roleAssignmentError) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(inviteData.user.id)
      if (cleanupError) console.error('Unable to remove invited account after role assignment failed', cleanupError)
      throw roleAssignmentError
    }

    return respond({ invited: true, email, role: role.name }, 200, origin)
  } catch (error) {
    console.error('Account invitation failed', error)
    return respond({ error: error instanceof Error ? error.message : 'Unable to invite this account' }, 500, origin)
  }
})
