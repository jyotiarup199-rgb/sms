import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, Send } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '../../../app/providers/auth-context'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const announcementSchema = z.object({
  title: z.string().trim().min(2).max(150),
  body: z.string().trim().min(2).max(10000),
})
type Notification = { id: string; title: string; body: string | null; type: string; read_at: string | null; created_at: string }
type Announcement = { id: string; title: string; body: string; publish_at: string | null; created_at: string; target_roles: string[] }
type DeliveryLog = { id: string; channel: string; status: string; provider: string | null; attempted_at: string; error_message: string | null }

const targetRoles = ['Student', 'Parent', 'Teacher', 'Class Teacher', 'Principal', 'Accountant', 'Staff']

export function NotificationsPage() {
  const { user, permissions } = useAuth()
  const canManage = permissions.includes('notifications.manage') || permissions.includes('settings.manage')
  const queryClient = useQueryClient()
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const form = useForm({ resolver: zodResolver(announcementSchema), defaultValues: { title: '', body: '' } })

  const notificationQuery = useQuery({
    queryKey: ['my-notifications', user?.id],
    enabled: isSupabaseConfigured && Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) throw new Error('Sign in to load notifications')
      const { data, error } = await supabase.from('notifications').select('id,title,body,type,read_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100)
      if (error) throw error
      return data as Notification[]
    },
  })
  const announcementQuery = useQuery({
    queryKey: ['announcements', user?.id],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('announcements').select('id,title,body,publish_at,created_at,target_roles').order('created_at', { ascending: false }).limit(100)
      if (error) throw error
      return data as Announcement[]
    },
  })
  const deliveryQuery = useQuery({
    queryKey: ['notification-delivery-logs'],
    enabled: isSupabaseConfigured && canManage,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('notification_delivery_logs').select('id,channel,status,provider,attempted_at,error_message').order('attempted_at', { ascending: false }).limit(100)
      if (error) throw error
      return data as DeliveryLog[]
    },
  })
  const preferencesQuery = useQuery({
    queryKey: ['notification-preferences', user?.id],
    enabled: isSupabaseConfigured && Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) throw new Error('Sign in to load notification preferences')
      const { data, error } = await supabase.from('notification_preferences').select('event_type,in_app_enabled').eq('user_id', user.id)
      if (error) throw error
      return data as Array<{ event_type: string; in_app_enabled: boolean }>
    },
  })
  const publishAnnouncement = useMutation({
    mutationFn: async (target: { title: string; body: string; roles: string[] }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('publish_school_announcement', {
        p_title: target.title,
        p_body: target.body,
        p_target_roles: target.roles,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['announcements'] }),
        queryClient.invalidateQueries({ queryKey: ['notification-delivery-logs'] }),
      ])
      form.reset()
      toast.success('Announcement published and in-app notifications created')
    },
    onError: (error) => toast.error(error.message),
  })
  const markRead = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase || !user) throw new Error('Sign in to update notifications')
      const { error } = await supabase.rpc('mark_notification_read', { p_notification_id: id })
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['my-notifications', user?.id] }) },
    onError: (error) => toast.error(error.message),
  })
  const updatePreference = useMutation({
    mutationFn: async ({ eventType, enabled }: { eventType: string; enabled: boolean }) => {
      if (!supabase || !user) throw new Error('Sign in to update preferences')
      const { error } = await supabase.from('notification_preferences').upsert({
        user_id: user.id,
        event_type: eventType,
        in_app_enabled: enabled,
        email_enabled: false,
        sms_enabled: false,
        whatsapp_enabled: false,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,event_type' })
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['notification-preferences', user?.id] }); toast.success('In-app notification preference saved') },
    onError: (error) => toast.error(error.message),
  })

  const inAppEnabled = (eventType: string) => preferencesQuery.data?.find((item) => item.event_type === eventType)?.in_app_enabled ?? true

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Notifications & notices</h1><p className="mt-1 text-sm text-slate-500">Read in-app updates, manage preferences, and publish role-targeted school notices.</p></header>
      {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Connect Supabase to use notifications.</p>}
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><div><h2 className="font-bold">My in-app notifications</h2><p className="mt-1 text-xs text-slate-500">Updates are private to your signed-in account.</p></div><Bell className="text-slate-400" size={20} /></div>
          {notificationQuery.error ? <ErrorPanel message={notificationQuery.error.message} /> : !notificationQuery.data?.length ? <Empty text="No notifications yet." /> : <ul className="mt-4 divide-y">{notificationQuery.data.map((item) => <li key={item.id} className="flex items-start justify-between gap-3 py-4"><div><p className="font-medium">{item.title}{!item.read_at && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] text-blue-700">New</span>}</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.body}</p><p className="mt-1 text-xs text-slate-400">{item.type} · {new Date(item.created_at).toLocaleString()}</p></div>{!item.read_at && <button onClick={() => markRead.mutate(item.id)} aria-label="Mark notification as read" className="rounded border border-slate-200 p-2"><Check size={14} /></button>}</li>)}</ul>}
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Notification preferences</h2>{['attendance', 'announcement', 'fee_payment'].map((eventType) => <label key={eventType} className="flex items-center justify-between border-b border-slate-100 py-3 text-sm"><span className="capitalize">{eventType.replace('_', ' ')}</span><input type="checkbox" checked={inAppEnabled(eventType)} onChange={(event) => updatePreference.mutate({ eventType, enabled: event.target.checked })} disabled={updatePreference.isPending} /></label>)}<p className="mt-3 text-xs text-slate-500">Email, SMS, and WhatsApp are disabled until delivery providers are configured; no external message is represented as sent.</p></section>
          {canManage && <form onSubmit={form.handleSubmit((value) => publishAnnouncement.mutate({ ...value, roles: selectedRoles }))} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold">Publish a notice</h2><p className="mt-1 text-xs text-slate-500">Publish immediately to selected roles. Leave empty to notify all active accounts.</p>
            <Field label="Title"><input {...form.register('title')} className="form-input" required /></Field>
            <Field label="Message"><textarea {...form.register('body')} className="form-input min-h-28" required /></Field>
            <label className="mt-3 block text-sm font-medium">Target roles<select multiple value={selectedRoles} onChange={(event) => setSelectedRoles(Array.from(event.currentTarget.selectedOptions).map((option) => option.value))} className="form-input min-h-28">{targetRoles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label>
            <button disabled={publishAnnouncement.isPending} className="mt-4 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} />{publishAnnouncement.isPending ? 'Publishing…' : 'Publish notice'}</button>
          </form>}
        </div>
      </div>

      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Published announcements</h2>{announcementQuery.error ? <ErrorPanel message={announcementQuery.error.message} /> : !announcementQuery.data?.length ? <Empty text="No visible announcements." /> : <ul className="mt-3 divide-y">{announcementQuery.data.map((item) => <li key={item.id} className="py-3"><p className="font-medium">{item.title}</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.body}</p><p className="mt-1 text-xs text-slate-400">Published {item.publish_at ? new Date(item.publish_at).toLocaleString() : new Date(item.created_at).toLocaleString()} · {item.target_roles.length ? item.target_roles.join(', ') : 'All authenticated roles'}</p></li>)}</ul>}</section>

      {canManage && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Delivery status</h2><p className="mt-1 text-xs text-slate-500">In-app delivery is recorded. External channels remain unconfigured until a provider is added.</p>{deliveryQuery.error ? <ErrorPanel message={deliveryQuery.error.message} /> : <div className="mt-3 divide-y">{deliveryQuery.data?.map((row) => <div key={row.id} className="flex flex-wrap justify-between gap-2 py-2 text-xs"><span>{row.channel} · {row.status}{row.provider ? ` · ${row.provider}` : ''}</span><span>{new Date(row.attempted_at).toLocaleString()}{row.error_message ? ` · ${row.error_message}` : ''}</span></div>)}</div>}</section>}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="mt-3 block text-sm font-medium">{label}{children}</label> }
function Empty({ text }: { text: string }) { return <p className="py-8 text-center text-sm text-slate-500">{text}</p> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p> }
