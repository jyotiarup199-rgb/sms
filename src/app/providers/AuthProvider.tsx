import { useEffect, useState, type ReactNode } from 'react'
import type { Session, SupabaseClient, User } from '@supabase/supabase-js'
import { isSupabaseConfigured } from '../../lib/supabase-config'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [client, setClient] = useState<SupabaseClient | null>(null)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [authorizationLoading, setAuthorizationLoading] = useState(false)
  const [roles, setRoles] = useState<string[]>([])
  const [permissions, setPermissions] = useState<string[]>([])
  const [fullName, setFullName] = useState<string | null>(null)
  const [active, setActive] = useState(false)
  const [authorizationError, setAuthorizationError] = useState<string | null>(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false
    let unsubscribe: (() => void) | undefined

    void import('../../lib/supabase')
      .then(async ({ supabase }) => {
        if (cancelled || !supabase) return
        setClient(supabase)
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (!cancelled) {
          setSession(data.session)
          setUser(data.session?.user ?? null)
          setAuthLoading(false)
        }

        const authListener = supabase.auth.onAuthStateChange((_event, nextSession) => {
          setSession(nextSession)
          setUser(nextSession?.user ?? null)
          setAuthLoading(false)
        })
        unsubscribe = () => authListener.data.subscription.unsubscribe()
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAuthorizationError(error instanceof Error ? error.message : 'Unable to initialize Supabase authentication')
          setAuthLoading(false)
        }
      })

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadAuthorization() {
      if (!user || !client) {
        setRoles([])
        setPermissions([])
        setFullName(null)
        setActive(false)
        setAuthorizationError(null)
        setAuthorizationLoading(false)
        return
      }

      setAuthorizationLoading(true)
      setAuthorizationError(null)
      try {
        const [profileResult, userRolesResult] = await Promise.all([
          client.from('profiles').select('full_name, active').eq('id', user.id).maybeSingle(),
          client.from('user_roles').select('role_id').eq('user_id', user.id),
        ])

        if (profileResult.error) throw profileResult.error
        if (userRolesResult.error) throw userRolesResult.error

        const roleIds = (userRolesResult.data ?? []).map((row) => row.role_id)
        const [roleResult, rolePermissionsResult] = roleIds.length
          ? await Promise.all([
            client.from('roles').select('name').in('id', roleIds),
            client.from('role_permissions').select('permission_id').in('role_id', roleIds),
          ])
          : [{ data: [], error: null }, { data: [], error: null }]
        if (roleResult.error) throw roleResult.error
        if (rolePermissionsResult.error) throw rolePermissionsResult.error

        const permissionIds = (rolePermissionsResult.data ?? []).map((row) => row.permission_id)
        const permissionsResult = permissionIds.length
          ? await client.from('permissions').select('key').in('id', permissionIds)
          : { data: [], error: null }
        if (permissionsResult.error) throw permissionsResult.error

        if (!cancelled) {
          setRoles((roleResult.data ?? []).map((role) => role.name))
          setPermissions((permissionsResult.data ?? []).map((permission) => permission.key))
          setFullName(profileResult.data?.full_name ?? user.email ?? null)
          setActive(profileResult.data?.active === true)
        }
      } catch (error) {
        if (!cancelled) {
          setRoles([])
          setPermissions([])
          setActive(false)
          setAuthorizationError(error instanceof Error ? error.message : 'Unable to load account permissions')
        }
      } finally {
        if (!cancelled) setAuthorizationLoading(false)
      }
    }

    void loadAuthorization()
    return () => { cancelled = true }
  }, [client, user])

  async function signOut() {
    if (!client) return
    const { error } = await client.auth.signOut()
    if (error) throw error
  }

  return (
    <AuthContext.Provider value={{
      user,
      session,
      loading: authLoading || authorizationLoading,
      roles,
      permissions,
      fullName,
      active,
      authorizationError,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
