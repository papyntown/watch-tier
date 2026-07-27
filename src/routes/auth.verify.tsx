import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { verifyMagicLink } from '../server/auth/functions'

export const Route = createFileRoute('/auth/verify')({
  validateSearch: z.object({
    token: z.string().min(1),
  }),
  beforeLoad: async ({ search }) => {
    const result = await verifyMagicLink({ data: { token: search.token } })
    if (!result.ok) {
      throw redirect({ to: '/login', search: { error: 'invalid-link' } })
    }
    throw redirect({ to: '/' })
  },
})
