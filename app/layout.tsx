import 'server-only'

import SupabaseUserProvider from '@/components/supabase-user-provider'
import { createClient } from '@/utils/supabase-server'
import NextTopLoader from 'nextjs-toploader'
import './globals.css'
import SupabaseProvider from '@/components/supabase-provider'
import I18nProvider from '@/components/i18n-provider'

// do not cache this layout
export const revalidate = 0

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = createClient()

  const {
    data: { session },
  } = await supabase.auth.getSession()

  // Sanitize env vars to avoid build-time errors with placeholder values
  const envUrl = process.env.SUPABASE_URL
  const envAnon = process.env.SUPABASE_ANON_KEY
  const isValidUrl = !!envUrl && /^https?:\/\//.test(envUrl)
  const safeUrl = isValidUrl ? (envUrl as string) : 'https://example.com'
  const safeAnon = envAnon ?? 'anon'
  return (
    <html lang="pt-BR">
      <head>
        <title>Optivoo</title>
        <meta name="description" content="Atendente WhatsApp e Orquestração de IA" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body>
        <NextTopLoader color="#000" />
        <SupabaseProvider supabaseUrl={safeUrl} supabaseAnonKey={safeAnon}>
          <SupabaseUserProvider user={session?.user}>
            <I18nProvider>
              {children}
            </I18nProvider>
          </SupabaseUserProvider>
        </SupabaseProvider>
      </body>
    </html>
  )
}
