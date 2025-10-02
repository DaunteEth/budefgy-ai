import { Suspense } from 'react'
import CallbackClient from './CallbackClient'

export const dynamic = 'force-dynamic'

export default function OAuthCallbackPage() {
  return (
    <Suspense fallback={<main className="max-w-md mx-auto p-6 space-y-4"><h1 className="text-xl font-semibold">Signing you in…</h1></main>}>
      <CallbackClient />
    </Suspense>
  )
}
