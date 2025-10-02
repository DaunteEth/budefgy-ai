'use client'

// Lightweight Plaid Link singleton helper (no React dependency)
// Usage:
//   import { openPlaidLink } from '@/lib/plaid/link'
//   <button onClick={() => openPlaidLink({ onSuccess: () => router.refresh() })}>Connect bank</button>

import { apiJson } from '@/lib/api'

let plaidScriptPromise: Promise<void> | null = null
let linkInstance: any | null = null

async function ensurePlaidScript(): Promise<void> {
  if (typeof window === 'undefined') return
  // Already available
  if ((window as any).Plaid) return
  if (!plaidScriptPromise) {
    plaidScriptPromise = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script')
      el.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'
      el.async = true
      el.onload = () => resolve()
      el.onerror = () => reject(new Error('Failed to load Plaid Link script'))
      document.head.appendChild(el)
    }).then(() => {
      // Wait up to ~1s for window.Plaid to initialize after onload
      return new Promise<void>((resolve, reject) => {
        let tries = 0
        const max = 20
        const iv = setInterval(() => {
          tries++
          if ((window as any).Plaid) {
            clearInterval(iv)
            resolve()
          } else if (tries >= max) {
            clearInterval(iv)
            reject(new Error('Plaid not initialized on window'))
          }
        }, 50)
      })
    })
  }
  return plaidScriptPromise
}

export type OpenPlaidOptions = {
  // Called after successful exchange on server
  onSuccess?: () => void
  // Optional: override link token endpoint
  linkTokenUrl?: string
}

export async function openPlaidLink(opts: OpenPlaidOptions = {}): Promise<void> {
  if (typeof window === 'undefined') return
  await ensurePlaidScript()

  // Fetch or create a fresh link_token (server caches it via Redis if implemented)
  const linkTokenEndpoint = opts.linkTokenUrl || '/api/plaid/link-token'
  // The API returns { ok, data: { link_token } } — fallback to plain { link_token } if needed
  const resp = await apiJson<any>(linkTokenEndpoint, { method: 'POST' })
  const link_token = resp?.data?.link_token || resp?.link_token
  if (!link_token) {
    console.error('Plaid link_token missing from response', resp)
    alert('Unable to start Plaid Link. Please try again or contact support.')
    return
  }

  // Create or update the singleton
  const Plaid = (window as any).Plaid
  if (!Plaid) throw new Error('Plaid Link not available on window')

  // Always re-create to bind latest callbacks and token (Plaid recommends a new token per session)
  linkInstance = Plaid.create({
    token: link_token,
    onSuccess: async (public_token: string) => {
      try {
        await apiJson('/api/plaid/exchange', {
          method: 'POST',
          body: JSON.stringify({ public_token }),
        })
        opts.onSuccess?.()
      } catch (e) {
        console.error('Plaid exchange failed', e)
        alert('Could not complete Plaid connection. Please try again.')
      }
    },
    onExit: (err: unknown) => {
      if (err) console.warn('Plaid exited with error', err)
    },
    onEvent: (_eventName: string, _metadata: unknown) => {
      // no-op hook for analytics
    },
  })

  // Guard in case Plaid is still initializing
  linkInstance?.open?.()
}
