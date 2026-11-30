import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Shield, UserPlus, UserRoundCheck, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '../../../app/providers/auth-context'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const inviteSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.email(),
  roleId: z.uuid(),
})
const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300),
})

type Role = { id: string; name: string; description: string | null }
type Permission = { id: string; key: string; description: string | null }
type RolePermission = { role_id: string; permission_id: string }
type ManagedUser = {
  user_id: string
  email: string
  full_name: string | null
  phone: string | null
  active: boolean
  last_login_at: string | null
  role_ids: string[]
}

export function AccessManagementPanel() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [selectedRoleChoice, setSelectedRoleChoice] = useState('')
  const inviteForm = useForm({ resolver: zodResolver(inviteSchema), defaultValues: { fullName: '', email: '', roleId: '' } })
  const roleForm = useForm({ resolver: zodResolver(roleSchema), defaultValues: { name: '', description: '' } })

  const usersQuery = useQuery({
    queryKey: ['settings-managed-users'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('admin_list_users')
      if (error) throw error
      return (data ?? []) as ManagedUser[]
    },
  })
  const rolesQuery = useQuery({
    queryKey: ['settings-roles'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('roles').select('id,name,description').order('name')
      if (error) throw error
      return data as Role[]
    },
  })
  const permissionsQuery = useQuery({
    queryKey: ['settings-permissions'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('permissions').select('id,key,description').order('key')
      if (error) throw error
      return data as Permission[]
    },
  })
  const rolePermissionsQuery = useQuery({
    queryKey: ['settings-role-permissions'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('role_permissions').select('role_id,permission_id')
      if (error) throw error
      return data as RolePermission[]
    },
  })

  const refreshAccessData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['settings-managed-users'] }),
      queryClient.invalidateQueries({ queryKey: ['settings-roles'] }),
      queryClient.invalidateQueries({ queryKey: ['settings-role-permissions'] }),
    ])
  }

  const inviteUser = useMutation({
    mutationFn: async (value: z.infer<typeof inviteSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.functions.invoke('invite-user', {
        body: { ...value, fullName: value.fullName.trim(), email: value.email.trim() },
      })
      if (error) throw error
    },
    onSuccess: async () => {
      inviteForm.reset()
      await refreshAccessData()
      toast.success('Invitation sent and role assigned')
    },
    onError: (error) => toast.error(error.message),
  })
  const createRole = useMutation({
    mutationFn: async (value: z.infer<typeof roleSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('admin_create_role', {
        p_name: value.name,
        p_description: value.description || null,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      roleForm.reset()
      await refreshAccessData()
      toast.success('Role created. Configure its permissions below.')
    },
    onError: (error) => toast.error(error.message),
  })
  const setUserRole = useMutation({
    mutationFn: async (value: { userId: string; roleId: string; assign: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('admin_set_user_role', {
        p_user_id: value.userId,
        p_role_id: value.roleId,
        p_assign: value.assign,
      })
      if (error) throw error
    },
    onSuccess: refreshAccessData,
    onError: (error) => toast.error(error.message),
  })
  const setAccountActive = useMutation({
    mutationFn: async (value: { userId: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('admin_set_profile_active', {
        p_user_id: value.userId,
        p_active: value.active,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['settings-managed-users'] })
      toast.success('Account status updated')
    },
    onError: (error) => toast.error(error.message),
  })
  const setRolePermission = useMutation({
    mutationFn: async (value: { roleId: string; permissionId: string; enabled: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('admin_set_role_permission', {
        p_role_id: value.roleId,
        p_permission_id: value.permissionId,
        p_enabled: value.enabled,
      })
      if (error) throw error
    },
    onSuccess: refreshAccessData,
    onError: (error) => toast.error(error.message),
  })

  const roles = rolesQuery.data ?? []
  const permissions = permissionsQuery.data ?? []
  const rolePermissions = rolePermissionsQuery.data ?? []
  const selectedRoleId = selectedRoleChoice || roles[0]?.id || ''
  const selectedRole = roles.find((role) => role.id === selectedRoleId)
  const isLockedRole = selectedRole?.name === 'Super Admin'
  const errors = [usersQuery.error, rolesQuery.error, permissionsQuery.error, rolePermissionsQuery.error]
    .filter((error): error is Error => error instanceof Error)

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-xl font-bold">Users, roles & permissions</h2>
        <p className="mt-1 text-sm text-slate-500">Invite accounts, grant role access, and configure least-privilege permissions.</p>
      </header>
      {errors.map((error) => <p key={error.message} role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error.message}</p>)}

      <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={inviteForm.handleSubmit((value) => inviteUser.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2"><UserPlus size={19} className="text-[#123b68]" /><h3 className="font-bold">Invite a user</h3></div>
          <p className="mt-1 text-xs text-slate-500">Supabase sends the invitation email. The user must accept it and set a password.</p>
          <label className="mt-4 block text-sm font-medium">Full name<input {...inviteForm.register('fullName')} className="form-input" required /></label>
          <label className="mt-3 block text-sm font-medium">Email<input {...inviteForm.register('email')} type="email" className="form-input" required /></label>
          <label className="mt-3 block text-sm font-medium">Initial role<select {...inviteForm.register('roleId')} className="form-input" required><option value="">Select role</option>{roles.filter((role) => role.name !== 'Super Admin').map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
          <button disabled={inviteUser.isPending || !isSupabaseConfigured} className="mt-4 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><UserPlus size={15} />{inviteUser.isPending ? 'Sending…' : 'Send invitation'}</button>
        </form>

        <form onSubmit={roleForm.handleSubmit((value) => createRole.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2"><Shield size={19} className="text-[#123b68]" /><h3 className="font-bold">Create a custom role</h3></div>
          <p className="mt-1 text-xs text-slate-500">Add a role, then select its permissions in the access matrix.</p>
          <label className="mt-4 block text-sm font-medium">Role name<input {...roleForm.register('name')} className="form-input" required /></label>
          <label className="mt-3 block text-sm font-medium">Description<input {...roleForm.register('description')} className="form-input" /></label>
          <button disabled={createRole.isPending || !isSupabaseConfigured} className="mt-4 flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50"><Plus size={15} />{createRole.isPending ? 'Creating…' : 'Create role'}</button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="p-5"><h3 className="font-bold">Accounts</h3><p className="mt-1 text-xs text-slate-500">Existing Supabase Auth users and their assigned school roles.</p></div>
        {usersQuery.isLoading ? <p className="p-6 text-sm text-slate-500">Loading accounts…</p> : !usersQuery.data?.length ? <p className="p-6 text-sm text-slate-500">No user accounts found.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Account</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">Last login</th><th className="px-4 py-3">Status</th></tr></thead>
          <tbody>{usersQuery.data.map((account) => {
            const assignedRoles = roles.filter((role) => account.role_ids.includes(role.id))
            return <tr key={account.user_id} className="border-t border-slate-100 align-top">
              <td className="px-4 py-3"><strong>{account.full_name || account.email}</strong><p className="text-xs text-slate-500">{account.email}</p>{account.phone && <p className="text-xs text-slate-500">{account.phone}</p>}</td>
              <td className="min-w-64 px-4 py-3"><div className="flex flex-wrap gap-1">{assignedRoles.map((role) => <span key={role.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs">{role.name}<button type="button" disabled={setUserRole.isPending || (account.user_id === user?.id && role.name === 'Super Admin')} onClick={() => setUserRole.mutate({ userId: account.user_id, roleId: role.id, assign: false })} aria-label={`Remove ${role.name} role`} className="text-slate-500 disabled:opacity-40"><X size={12} /></button></span>)}</div>
                <select defaultValue="" onChange={(event) => { const roleId = event.currentTarget.value; event.currentTarget.value = ''; if (roleId) setUserRole.mutate({ userId: account.user_id, roleId, assign: true }) }} className="form-input mt-2 py-1 text-xs" aria-label="Add role">
                  <option value="">Add role…</option>{roles.filter((role) => role.name !== 'Super Admin' && !account.role_ids.includes(role.id)).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                </select>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{account.last_login_at ? new Date(account.last_login_at).toLocaleString() : 'No recorded login'}</td>
              <td className="px-4 py-3"><button type="button" disabled={setAccountActive.isPending || account.user_id === user?.id} onClick={() => setAccountActive.mutate({ userId: account.user_id, active: !account.active })} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium disabled:opacity-50 ${account.active ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}><UserRoundCheck size={13} />{account.active ? 'Active' : 'Inactive'}</button></td>
            </tr>
          })}</tbody>
        </table></div>}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="font-bold">Role permission matrix</h3><p className="mt-1 text-xs text-slate-500">Changes apply immediately to newly authorized requests. Super Admin permissions are fixed.</p></div>
          <label className="text-sm font-medium">Role<select value={selectedRoleId} onChange={(event) => setSelectedRoleChoice(event.target.value)} className="form-input min-w-52">{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
        </div>
        {selectedRole && <div className="mt-4 divide-y divide-slate-100">{permissions.map((permission) => {
          const enabled = rolePermissions.some((item) => item.role_id === selectedRole.id && item.permission_id === permission.id)
          return <label key={permission.id} className="flex items-center justify-between gap-4 py-3 text-sm">
            <span><span className="block font-medium">{permission.key}</span>{permission.description && <span className="text-xs text-slate-500">{permission.description}</span>}</span>
            <input type="checkbox" checked={enabled} disabled={isLockedRole || setRolePermission.isPending} onChange={(event) => setRolePermission.mutate({ roleId: selectedRole.id, permissionId: permission.id, enabled: event.target.checked })} />
          </label>
        })}</div>}
      </div>
    </section>
  )
}
