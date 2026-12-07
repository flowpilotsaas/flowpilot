import { NextRequest } from 'next/server'
import { parseTwilioWebhook } from '@/lib/twilio-validate'
import { createServiceSupabase } from '@/lib/supabase-service'
import { getAppUrl } from '@/lib/app-url'

function normalizePhone(p: string) { return p.replace(/\D/g, '').slice(-10) }
function xmlResponse(body: string) {
  return new Response(body, { headers: { 'Content-Type': 'text/xml; charset=utf-8' } })
}

export async function POST(req: NextRequest) {
  const params = await parseTwilioWebhook(req)
  if (!params) return new Response('Forbidden', { status: 403 })

  const { To, From, CallSid } = params
  if (!To) return xmlResponse('<Response><Say>Missing parameters.</Say></Response>')

  const db = createServiceSupabase()

  // Find org by the number that was called
  const { data: numRow } = await db
    .from('phone_numbers')
    .select('organization_id, phone_number, friendly_name')
    .filter('phone_number', 'ilike', `%${normalizePhone(To)}`)
    .maybeSingle()

  if (!numRow) {
    return xmlResponse(`<Response><Say>This number is not in service.</Say></Response>`)
  }

  const orgId = numRow.organization_id as string

  // Insert initial record so voice-fallback can find the org
  if (CallSid) {
    await db.from('call_recordings').upsert({
      call_sid:  CallSid,
      org_id:    orgId,
      direction: 'inbound',
    }, { onConflict: 'call_sid', ignoreDuplicates: true })
  }

  // Get active members to ring
  const { data: members } = await db
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', orgId)
    .eq('status', 'active')

  const appUrl = getAppUrl()

  if (!members || members.length === 0) {
    // No members — go straight to voicemail
    return xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Sorry, we missed your call. Please leave a message after the tone, and we will get back to you soon.</Say>
  <Record maxLength="120" playBeep="true"
    recordingStatusCallback="${appUrl}/api/twilio/recording-status"
    recordingStatusCallbackMethod="POST" />
  <Say voice="alice">We did not receive a recording. Goodbye.</Say>
</Response>`)
  }

  // Build a <Client> per member — ring all simultaneously
  const clientTags = members.map((m) => {
    const identity = `org_${orgId}_user_${m.user_id}`
    return `    <Client>
      <Identity>${identity}</Identity>
      <Parameter name="BusinessLine" value="${numRow.phone_number}" />
    </Client>`
  }).join('\n')

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial timeout="25"
        answerOnBridge="true"
        record="record-from-answer-dual"
        recordingStatusCallback="${appUrl}/api/twilio/recording-status"
        recordingStatusCallbackMethod="POST"
        action="${appUrl}/api/twilio/voice-fallback"
        method="POST">
${clientTags}
  </Dial>
</Response>`

  return xmlResponse(twiml)
}
