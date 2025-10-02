'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'

let qc: QueryClient | null = null
function getClient() {
  if (!qc) qc = new QueryClient()
  return qc
}

export function Providers({ children }: { children: React.ReactNode }) {
  const client = getClient()
  return (
    <QueryClientProvider client={client}>
      {children}
    </QueryClientProvider>
  )
}
