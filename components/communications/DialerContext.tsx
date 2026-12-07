'use client'

import React from 'react'
import type { Device as DeviceType, Call as CallType } from '@twilio/voice-sdk'

export type DialerState = 'idle' | 'loading' | 'connecting' | 'ringing' | 'in-call' | 'ended' | 'error'
export interface DialerContact { number: string; name?: string }

interface DialerContextValue {
  state: DialerState
  errorMsg: string
  contact: DialerContact | null
  businessLine: string
  isMuted: boolean
  elapsed: number
  isInbound: boolean

  call: (contact: DialerContact, fromNumber: string) => Promise<void>
  hangUp: () => void
  toggleMute: () => void
  dismiss: () => void

  incomingCall: CallType | null
  incomingFrom: string
  incomingTo: string
  answerIncoming: () => Promise<void>
  declineIncoming: () => void
}

const DialerContext = React.createContext<DialerContextValue | null>(null)

export function useDialerContext(): DialerContextValue {
  const ctx = React.useContext(DialerContext)
  if (!ctx) throw new Error('useDialerContext must be inside DialerProvider')
  return ctx
}

export function DialerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState]       = React.useState<DialerState>('idle')
  const [errorMsg, setErrorMsg] = React.useState('')
  const [contact, setContact]   = React.useState<DialerContact | null>(null)
  const [businessLine, setBusinessLine] = React.useState('')
  const [isMuted, setIsMuted]   = React.useState(false)
  const [elapsed, setElapsed]   = React.useState(0)
  const [isInbound, setIsInbound] = React.useState(false)

  const [incomingCall, setIncomingCall] = React.useState<CallType | null>(null)
  const [incomingFrom, setIncomingFrom] = React.useState('')
  const [incomingTo, setIncomingTo]     = React.useState('')

  const deviceRef    = React.useRef<DeviceType | null>(null)
  const callRef      = React.useRef<CallType | null>(null)
  const timerRef     = React.useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = React.useRef<number>(0)

  const stopTimer = React.useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
    setElapsed(0)
  }, [])

  const startTimer = React.useCallback(() => {
    startTimeRef.current = Date.now()
    timerRef.current = setInterval(
      () => setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000)),
      1000,
    )
  }, [])

  const fetchToken = async (): Promise<string> => {
    const res = await fetch('/api/twilio/voice-token')
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Failed to get calling token')
    return data.token as string
  }

  const getOrCreateDevice = React.useCallback(async (): Promise<DeviceType | null> => {
    if (deviceRef.current) return deviceRef.current

    let token: string
    try { token = await fetchToken() } catch (e) {
      console.error('[dialer] token fetch failed', e); return null
    }

    const { Device } = await import('@twilio/voice-sdk')
    const device = new Device(token)

    device.on('tokenWillExpire', async () => {
      try { device.updateToken(await fetchToken()) } catch (e) {
        console.error('[dialer] token refresh failed', e)
      }
    })

    device.on('error', (err: Error) => console.error('[dialer] device error', err))

    device.on('incoming', (ic: CallType) => {
      // If already on a call, reject immediately
      if (callRef.current) { ic.reject(); return }

      const params = (ic as unknown as { parameters: Record<string, string> }).parameters ?? {}
      const custom = (ic as unknown as { customParameters: Map<string, string> }).customParameters

      const from = params.From ?? ''
      const to   = custom?.get('BusinessLine') ?? ''

      setIncomingCall(ic)
      setIncomingFrom(from)
      setIncomingTo(to)

      // If the caller hangs up or someone else answers
      ic.on('cancel', () => {
        setIncomingCall(null)
        setIncomingFrom('')
        setIncomingTo('')
      })
    })

    deviceRef.current = device
    return device
  }, [])

  // Register device eagerly so incoming calls ring immediately
  React.useEffect(() => {
    getOrCreateDevice().catch(console.error)
    return () => {
      stopTimer()
      callRef.current?.disconnect()
      deviceRef.current?.destroy()
      deviceRef.current = null
    }
  }, [getOrCreateDevice, stopTimer])

  const call = async (c: DialerContact, fromNumber: string) => {
    if (incomingCall || (state !== 'idle' && state !== 'ended' && state !== 'error')) return
    setState('loading')
    setContact(c)
    setBusinessLine(fromNumber)
    setIsInbound(false)
    setIsMuted(false)
    setErrorMsg('')
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true })
      const device = await getOrCreateDevice()
      if (!device) throw new Error('Could not initialize calling device.')
      setState('connecting')

      const conn = await device.connect({ params: { To: c.number, From: fromNumber } })
      callRef.current = conn

      conn.on('ringing',    ()                 => setState('ringing'))
      conn.on('accept',     ()                 => { setState('in-call'); startTimer() })
      conn.on('disconnect', ()                 => { setState('ended');   stopTimer()  })
      conn.on('cancel',     ()                 => { setState('ended');   stopTimer()  })
      conn.on('error',      (err: Error)       => { setErrorMsg(err.message); setState('error'); stopTimer() })
      conn.on('mute',       (muted: boolean)   => setIsMuted(muted))
    } catch (err) {
      const msg = (err as Error).message
      setErrorMsg(msg.toLowerCase().includes('permission') ? 'Microphone access was denied.' : msg)
      setState('error')
    }
  }

  const answerIncoming = async () => {
    if (!incomingCall) return
    const ic     = incomingCall
    const from   = incomingFrom
    const to     = incomingTo

    // Clear ringing state before async work
    setIncomingCall(null)
    setIncomingFrom('')
    setIncomingTo('')

    try {
      await navigator.mediaDevices.getUserMedia({ audio: true })

      callRef.current = ic
      setContact({ number: from })
      setBusinessLine(to)
      setIsInbound(true)
      setState('connecting')

      ic.on('accept',     ()                 => { setState('in-call'); startTimer() })
      ic.on('disconnect', ()                 => { setState('ended');   stopTimer()  })
      ic.on('cancel',     ()                 => { setState('ended');   stopTimer()  })
      ic.on('error',      (err: Error)       => { setErrorMsg(err.message); setState('error'); stopTimer() })
      ic.on('mute',       (muted: boolean)   => setIsMuted(muted))

      ic.accept()
    } catch (err) {
      const msg = (err as Error).message
      setErrorMsg(msg.toLowerCase().includes('permission') ? 'Microphone access was denied.' : msg)
      setState('error')
    }
  }

  const declineIncoming = () => {
    incomingCall?.reject()
    setIncomingCall(null)
    setIncomingFrom('')
    setIncomingTo('')
  }

  const hangUp = () => {
    callRef.current?.disconnect()
    callRef.current = null
    stopTimer()
    setState('ended')
  }

  const toggleMute = () => {
    if (!callRef.current) return
    const next = !isMuted
    callRef.current.mute(next)
    setIsMuted(next)
  }

  const dismiss = () => {
    setState('idle')
    setContact(null)
    setErrorMsg('')
    setElapsed(0)
    setBusinessLine('')
    setIsInbound(false)
  }

  return (
    <DialerContext.Provider value={{
      state, errorMsg, contact, businessLine, isMuted, elapsed, isInbound,
      call, hangUp, toggleMute, dismiss,
      incomingCall, incomingFrom, incomingTo, answerIncoming, declineIncoming,
    }}>
      {children}
    </DialerContext.Provider>
  )
}
