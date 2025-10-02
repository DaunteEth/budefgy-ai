'use client'
import React, { type ReactNode } from 'react'

// Stub implementations to satisfy Next Devtools imports without executing runtime logic.
// These get tree-shaken in production where Devtools is not bundled.
export function SegmentViewNode({ children }: { children?: ReactNode }) {
  return <>{children}</>
}

export function SegmentBoundaryTriggerNode() {
  return null
}

export function SegmentStateProvider({ children }: { children?: ReactNode }) {
  return <>{children}</>
}

export function SegmentViewStateNode() {
  return null
}

export function useSegmentState(): {
  boundaryType: null
  setBoundaryType: (type: unknown) => void
} {
  return {
    boundaryType: null,
    setBoundaryType: () => {},
  }
}

export default SegmentViewNode
