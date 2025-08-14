import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'

export function createClient() {
  const cookieStore = cookies()

  // Provide safe fallbacks so build doesn't crash on placeholder envs
  const envUrl = process.env.SUPABASE_URL
  const envAnon = process.env.SUPABASE_ANON_KEY
  const isValidUrl = !!envUrl && /^https?:\/\//.test(envUrl)
  const safeUrl = isValidUrl ? (envUrl as string) : 'https://example.com'
  const safeAnon = envAnon ?? 'anon'

  return createServerClient(
    safeUrl,
    safeAnon,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  )
}