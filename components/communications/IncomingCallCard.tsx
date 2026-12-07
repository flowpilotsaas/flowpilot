'use client'

import React from 'react'
import { Phone, PhoneOff, Mic, MicOff, X } from 'lucide-react'
import { useDialerContext } from './DialerContext'
import { fmtElapsed } from './useDialer'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'

type PurchasedNumber = { phone_number: string; friendly_name: string | null }
type Customer = { id: string; name: string; phone: string | null }

function normalizePhone(p: string) { return p.replace(/\D/g, '').slice(-10) }

export function IncomingCallCard() {
  const dialer = useDialerContext()
  const [customers, setCustomers]     = React.useState<Customer[]>([])
  const [orgNumbers, setOrgNumbers]   = React.useState<PurchasedNumber[]>([])
  const [answering, setAnswering]     = React.useState(false)
  const [loaded, setLoaded]           = React.useState(false)

  const isRinging   = dialer.incomingCall !== null
  const isActive    = dialer.isInbound && (dialer.state === 'connecting' || dialer.state === 'in-call' || dialer.state === 'ended' || dialer.state === 'error')

  React.useEffect(() => {
    if (!isRinging && !isActive) return
    if (loaded) return
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: mem } = await supabase
        .from('organization_members').select('organization_id')
        .eq('user_id', user.id).eq('status', 'active').maybeSingle()
      if (!mem) return
      const [custsRes, numsRes] = await Promise.all([
        supabase.from('customers').select('id, name, phone').eq('organization_id', mem.organization_id),
        supabase.from('phone_numbers').select('phone_number, friendly_name').eq('organization_id', mem.organization_id),
      ])
      if (custsRes.data) setCustomers(custsRes.data)
      if (numsRes.data)  setOrgNumbers(numsRes.data)
      setLoaded(true)
    }
    load()
  }, [isRinging, isActive, loaded])

  if (!isRinging && !isActive) return null

  const callerPhone = isRinging ? dialer.incomingFrom : (dialer.contact?.number ?? '')
  const callerName  = customers.find(c => c.phone && normalizePhone(c.phone) === normalizePhone(callerPhone))?.name ?? null
  const isNewCaller = callerName === null

  const bizLine = isRinging ? dialer.incomingTo : dialer.businessLine
  const bizName = orgNumbers.find(n => n.phone_number === bizLine)?.friendly_name ?? bizLine

  const handleAnswer = async () => {
    setAnswering(true)
    await dialer.answerIncoming()
    setAnswering(false)
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 bg-background border border-border rounded-2xl shadow-2xl overflow-hidden">
      {isRinging ? (
        /* ── Ringing ── */
        <div className="p-4 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
              <Phone className="w-5 h-5 text-primary animate-pulse" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground">Incoming call</p>
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-semibold truncate">{callerName ?? callerPhone}</p>
                {isNewCaller && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 shrink-0">New caller</span>
                )}
              </div>
              {callerName && <p className="text-xs text-muted-foreground font-mono">{callerPhone}</p>}
              {bizName && <p className="text-xs text-muted-foreground">→ {bizName}</p>}
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={dialer.declineIncoming}
              className="flex-1 h-10 rounded-full bg-red-100 hover:bg-red-200 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center gap-1.5 text-sm font-medium transition-colors">
              <PhoneOff className="w-4 h-4" />Decline
            </button>
            <button type="button" onClick={handleAnswer} disabled={answering}
              className="flex-1 h-10 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center gap-1.5 text-sm font-medium transition-colors disabled:opacity-60">
              <Phone className="w-4 h-4" />{answering ? 'Connecting…' : 'Answer'}
            </button>
          </div>
        </div>
      ) : (
        /* ── Active / ended inbound call ── */
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{callerName ?? callerPhone}</p>
                {bizName && <p className="text-xs text-muted-foreground">→ {bizName}</p>}
              </div>
            </div>
            {(dialer.state === 'ended' || dialer.state === 'error') && (
              <button type="button" onClick={dialer.dismiss} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className={cn('text-sm font-mono text-center',
            dialer.state === 'in-call'    ? 'text-green-600 dark:text-green-400'
            : dialer.state === 'error'    ? 'text-red-500'
            : 'text-muted-foreground'
          )}>
            {dialer.state === 'connecting' && 'Connecting…'}
            {dialer.state === 'in-call'    && fmtElapsed(dialer.elapsed)}
            {dialer.state === 'ended'      && 'Call ended'}
            {dialer.state === 'error'      && (dialer.errorMsg || 'Call failed')}
          </p>

          {(dialer.state === 'connecting' || dialer.state === 'in-call') && (
            <div className="flex justify-center gap-3">
              <button type="button" onClick={dialer.toggleMute} disabled={dialer.state !== 'in-call'}
                className={cn('w-10 h-10 rounded-full border flex items-center justify-center transition-colors',
                  dialer.isMuted ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:text-foreground',
                  dialer.state !== 'in-call' && 'opacity-40 cursor-not-allowed',
                )}>
                {dialer.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button type="button" onClick={dialer.hangUp}
                className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors">
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
