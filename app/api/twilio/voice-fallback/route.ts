import { NextRequest } from 'next/server'
import { parseTwilioWebhook } from '@/lib/twilio-validate'
import { createServiceSupabase } from '@/lib/supabase-service'
import { getAppUrl } from '@/lib/app-url'

function xmlResponse(body: string) {
  return new Response(body, { headers: { 'Content-Type': 'text/xml; charset=utf-8' } })
}

const MISSED_STATUSES = new Set(['no-answer', 'busy', 'failed'])

export async function POST(req: NextRequest) {
  const params = await parseTwilioWebhook(req)
  if (!params) return new Response('Forbidden', { status: 403 })

  const { DialCallStatus, CallSid } = params

  if (MISSED_STATUSES.has(DialCallStatus ?? '')) {
    // No one answered — mark as voicemail in call_recordings
    if (CallSid) {
      const db = createServiceSupabase()
      // Look up org_id from the row voice-inbound inserted
      const { data: existing } = await db
        .from('call_recordings').select('org_id').eq('call_sid', CallSid).maybeSingle()
      if (existing?.org_id) {
        await db.from('call_recordings').update({ went_to_voicemail: true })
          .eq('call_sid', CallSid)
      }
    }

    const appUrl = getAppUrl()
    return xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Sorry, we missed your call. Please leave a message after the tone, and we will get back to you soon.</Say>
  <Record maxLength="120" playBeep="true"
    recordingStatusCallback="${appUrl}/api/twilio/recording-status"
    recordingStatusCallbackMethod="POST" />
  <Say voice="alice">We did not receive a recording. Goodbye.</Say>
</Response>`)
  }

  // Call was answered or already handled
  return xmlResponse('<Response/>')
}
