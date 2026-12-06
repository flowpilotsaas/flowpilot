import { createServerSupabase } from '@/lib/supabase-server'
import { createServiceSupabase } from '@/lib/supabase-service'

export async function GET() {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: mem } = await supabase
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()

  if (!mem || (mem.role !== 'owner' && mem.role !== 'admin')) {
    return Response.json({ status: null })
  }

  const service = createServiceSupabase()
  const { data: reg, error } = await service
    .from('text_registrations')
    .select('status')
    .eq('org_id', mem.organization_id)
    .maybeSingle()

  if (error) {
    console.error('[reg-status]', error)
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ status: reg?.status ?? 'not_started' })
}
