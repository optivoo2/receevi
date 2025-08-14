import { createClient } from "@supabase/supabase-js"

function createServiceClient() {
    const envUrl = process.env.SUPABASE_URL
    const envService = process.env.SUPABASE_SERVICE_ROLE
    const isValidUrl = !!envUrl && /^https?:\/\//.test(envUrl)
    const safeUrl = isValidUrl ? envUrl! : 'https://example.com'
    const safeService = envService ?? 'service-role'
    return createClient(safeUrl, safeService)
}

export {
    createServiceClient
}