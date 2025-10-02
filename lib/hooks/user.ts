import { useAuth } from '@/lib/providers/auth-provider'

export function useUser() {
  const { user, userId, loading } = useAuth()
  return { user, userId, loading }
}
