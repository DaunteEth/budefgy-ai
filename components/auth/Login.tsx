'use client'
import React, { useState } from 'react'

export default function Login({ onSubmit }: { onSubmit?: (email: string) => void }) {
  const [email, setEmail] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.(email)
      }}
      style={{ display: 'grid', gap: 8 }}
    >
      <label style={{ fontWeight: 600 }}>Email</label>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        style={{ border: '1px solid #e5e7eb', borderRadius: 6, padding: 8 }}
      />
      <button type="submit" style={{ padding: '8px 12px', border: '1px solid #111827', borderRadius: 6 }}>
        Continue
      </button>
    </form>
  )
}
