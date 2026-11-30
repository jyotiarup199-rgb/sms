import { createClient } from '@supabase/supabase-js'
import { isSupabaseConfigured } from './supabase-config'

export { isSupabaseConfigured } from './supabase-config'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null
