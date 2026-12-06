import { NextRequest } from 'next/server'
import { createServerSupabase } from '@/lib/supabase-server'
import { checkWriteAccess } from '@/lib/trial-gate'

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const access = await checkWriteAccess(supabase, user.id)
  if (!access.allowed) {
    return Response.json({ error: access.message, code: access.code }, { status: 402 })
  }

  const areaCode = req.nextUrl.searchParams.get('areaCode') ?? ''
  if (!/^\d{3}$/.test(areaCode)) {
    return Response.json({ error: 'Area code must be exactly 3 digits.' }, { status: 400 })
  }

  const contains = req.nextUrl.searchParams.get('contains') ?? ''
  const page = Math.max(0, parseInt(req.nextUrl.searchParams.get('page') ?? '0', 10))
  const PAGE_SIZE = 20

  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    return Response.json({ error: 'Twilio not configured.' }, { status: 500 })
  }

  try {
    const twilio = (await import('twilio')).default
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    const params: Record<string, unknown> = { areaCode: parseInt(areaCode, 10), limit: PAGE_SIZE * (page + 1) }
    if (contains.trim()) params.contains = contains.trim()
    const all = await client.availablePhoneNumbers('US').local.list(params)
    const numbers = all.slice(page * PAGE_SIZE)
    return Response.json({
      numbers: numbers.map((n) => ({ phoneNumber: n.phoneNumber, friendlyName: n.friendlyName })),
      hasMore: all.length === PAGE_SIZE * (page + 1),
    })
  } catch (err) {
    console.error('[search-numbers]', err)
    return Response.json({ error: (err as Error).message }, { status: 500 })
  }
}
