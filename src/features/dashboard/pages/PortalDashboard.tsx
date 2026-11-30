import { useQuery } from '@tanstack/react-query'
import { Bell, CalendarDays, LoaderCircle } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'

type PortalNotification = {
  id: string
  title: string
  body: string | null
  created_at: string
  read_at: string | null
}

type Announcement = {
  id: string
  title: string
  body: string
  publish_at: string | null
}

export function PortalDashboard({ portal }: { portal: string }) {
  const { user } = useAuth()
  const notificationsQuery = useQuery({
    queryKey: ['portal-notifications', user?.id],
    enabled: isSupabaseConfigured && Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) throw new Error('You must be signed in to view notifications')
      const { data, error } = await supabase.from('notifications')
        .select('id,title,body,created_at,read_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10)
      if (error) throw error
      return data as PortalNotification[]
    },
  })

  const announcementsQuery = useQuery({
    queryKey: ['portal-announcements'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('announcements')
        .select('id,title,body,publish_at')
        .eq('published', true)
        .order('publish_at', { ascending: false })
        .limit(10)
      if (error) throw error
      return data as Announcement[]
    },
  })

  const notifications = notificationsQuery.data ?? []
  const announcements = announcementsQuery.data ?? []
  const unreadCount = notifications.filter((notification) => !notification.read_at).length

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#123b68] text-white"><Bell size={19} /></span>
        <div><p className="text-sm text-slate-500">{portal}</p><h1 className="text-2xl font-bold">Dashboard</h1></div>
      </div>
      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><div><p className="text-sm text-slate-500">Unread notifications</p><p className="mt-2 text-2xl font-bold">{notificationsQuery.isLoading ? '…' : notificationsQuery.isError ? '—' : unreadCount}</p></div><Bell className="text-blue-600" /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><div><p className="text-sm text-slate-500">Current announcements</p><p className="mt-2 text-2xl font-bold">{announcementsQuery.isLoading ? '…' : announcementsQuery.isError ? '—' : announcements.length}</p></div><CalendarDays className="text-teal-600" /></div>
        </article>
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Notifications</h2>
          {notificationsQuery.isLoading ? <Loading /> : notificationsQuery.isError ? <ErrorMessage message={notificationsQuery.error.message} /> : notifications.length ? (
            <ul className="mt-4 divide-y divide-slate-100">{notifications.map((notification) => (
              <li key={notification.id} className="py-3">
                <div className="flex items-start justify-between gap-3"><p className="text-sm font-semibold">{notification.title}</p>{!notification.read_at && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />}</div>
                {notification.body && <p className="mt-1 text-sm text-slate-600">{notification.body}</p>}
                <time className="mt-1 block text-xs text-slate-400">{new Date(notification.created_at).toLocaleString()}</time>
              </li>
            ))}</ul>
          ) : <EmptyState text="No notifications yet." />}
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">School announcements</h2>
          {announcementsQuery.isLoading ? <Loading /> : announcementsQuery.isError ? <ErrorMessage message={announcementsQuery.error.message} /> : announcements.length ? (
            <ul className="mt-4 divide-y divide-slate-100">{announcements.map((announcement) => (
              <li key={announcement.id} className="py-3">
                <p className="text-sm font-semibold">{announcement.title}</p><p className="mt-1 whitespace-pre-line text-sm text-slate-600">{announcement.body}</p>
                {announcement.publish_at && <time className="mt-1 block text-xs text-slate-400">{new Date(announcement.publish_at).toLocaleDateString()}</time>}
              </li>
            ))}</ul>
          ) : <EmptyState text="No current announcements." />}
        </article>
      </section>
    </div>
  )
}

function Loading() {
  return <div className="grid min-h-32 place-items-center text-sm text-slate-400"><span className="flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" />Loading</span></div>
}

function EmptyState({ text }: { text: string }) {
  return <p className="mt-4 rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">{text}</p>
}

function ErrorMessage({ message }: { message: string }) {
  return <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{message}</p>
}
