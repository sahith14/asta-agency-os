import { NextRequest } from 'next/server'
import { getAuthUser, json, jsonError } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return jsonError('Authentication required', 401)
  return json({
    user: {
      id: user.userId,
      userId: user.userId,
      name: user.name,
      email: user.email,
      role: user.role,
      roles: user.roles,
      userType: user.userType,
      clientId: user.clientId,
      mustChangePassword: user.mustChangePassword,
    },
  })
}
