'use client'

import * as React from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Loader2, ChevronLeft, ChevronRight, CheckCircle2, Clock, AlertCircle, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

// ─── Types ────────────────────────────────────────────────────────────────────

type RegStatus = 'not_started' | 'submitted' | 'in_review' | 'approved' | 'needs_changes'

type RegRow = {
  id?: string
  org_id?: string
  legal_business_name?: string
  ein?: string
  business_type?: string
  address_street?: string
  address_city?: string
  address_state?: string
  address_zip?: string
  address_country?: string
  website_url?: string
  contact_first_name?: string
  contact_last_name?: string
  contact_email?: string
  contact_phone?: string
  contact_title?: string
  use_case_description?: string
  sample_message_1?: string
  sample_message_2?: string
  opt_in_description?: string
  status?: RegStatus
  status_note?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isValidEin(v: string) { return /^\d{2}-?\d{7}$/.test(v.trim()) }
function isValidEmail(v: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) }
function isValidPhone(v: string) { return v.replace(/\D/g, '').length >= 10 }
function isValidUrl(v: string) {
  try { new URL(v.startsWith('http') ? v : `https://${v}`); return true } catch { return false }
}

const BUSINESS_TYPES = [
  { value: 'sole_proprietor', label: 'Sole Proprietor' },
  { value: 'llc',             label: 'LLC' },
  { value: 'corporation',     label: 'Corporation' },
  { value: 'partnership',     label: 'Partnership' },
  { value: 'non_profit',      label: 'Non-Profit' },
]

// ─── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status, note }: { status: RegStatus; note?: string | null }) {
  const cfg: Record<RegStatus, { label: string; icon: React.ElementType; cls: string }> = {
    not_started:   { label: 'Not started',  icon: Clock,         cls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
    submitted:     { label: 'Submitted',    icon: Clock,         cls: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
    in_review:     { label: 'In review',    icon: Clock,         cls: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300' },
    approved:      { label: 'Approved',     icon: CheckCircle2,  cls: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
    needs_changes: { label: 'Needs changes',icon: AlertCircle,   cls: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  }
  const { label, icon: Icon, cls } = cfg[status]
  return (
    <div className="flex flex-col gap-1.5">
      <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium w-fit', cls)}>
        <Icon className="w-3.5 h-3.5" />
        {label}
      </span>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  )
}

// ─── Texting status notice (also exported for Communications page) ─────────────

export function TextingStatusNotice({ status }: { status: RegStatus | null }) {
  if (status === 'approved') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-700 dark:text-green-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span className="font-medium">Texting is active.</span>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <div>
        <span className="font-medium">Texting isn&apos;t active yet.</span>
        {' '}Until your registration is approved, estimates and updates are sent by email. We&apos;ll notify you when texting is ready.
        {status === null || status === 'not_started' ? (
          <>{' '}<Link href="/dashboard/texting-setup" className="underline font-medium">Set up texting →</Link></>
        ) : null}
      </div>
    </div>
  )
}

// ─── Field component ──────────────────────────────────────────────────────────

function Field({ label, required, children, error }: {
  label: string; required?: boolean; children: React.ReactNode; error?: string
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}

// ─── Review row ───────────────────────────────────────────────────────────────

function ReviewRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex gap-3 py-2 border-b border-border last:border-0">
      <span className="w-44 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="text-sm text-foreground break-words flex-1">{value || <span className="text-muted-foreground/50">—</span>}</span>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const STEP_LABELS = ['Business details', 'Contact person', 'How you\'ll text', 'Review']

const DEFAULT_SAMPLE_1 = 'Hi [Customer Name], this is [Business Name]. Your appointment is confirmed for [Date] at [Time]. Reply STOP to opt out.'
const DEFAULT_SAMPLE_2 = 'Hi [Customer Name], your technician from [Business Name] is on the way and will arrive in about 30 minutes. Reply STOP to opt out.'
const DEFAULT_USE_CASE  = 'We send appointment reminders, job confirmations, estimate links, and follow-up messages to our customers. All recipients are existing customers who have provided their phone number.'
const DEFAULT_OPT_IN    = 'Customers provide their phone number when booking a service or requesting an estimate. We confirm consent verbally or via our intake form before sending any messages.'

export default function TextingSetupPage() {
  const [orgId,     setOrgId]     = React.useState<string | null>(null)
  const [orgRole,   setOrgRole]   = React.useState<string | null>(null)
  const [regId,     setRegId]     = React.useState<string | null>(null)
  const [status,    setStatus]    = React.useState<RegStatus>('not_started')
  const [statusNote, setStatusNote] = React.useState<string | null>(null)
  const [loading,   setLoading]   = React.useState(true)
  const [step,      setStep]      = React.useState(0)  // 0–3
  const [saving,    setSaving]    = React.useState(false)
  const [saveMsg,   setSaveMsg]   = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [companyName, setCompanyName] = React.useState('')

  // ── Step 1: Business details ────────────────────────────────────────────
  const [legalName,     setLegalName]     = React.useState('')
  const [ein,           setEin]           = React.useState('')
  const [bizType,       setBizType]       = React.useState('')
  const [addrStreet,    setAddrStreet]    = React.useState('')
  const [addrCity,      setAddrCity]      = React.useState('')
  const [addrState,     setAddrState]     = React.useState('')
  const [addrZip,       setAddrZip]       = React.useState('')
  const [websiteUrl,    setWebsiteUrl]    = React.useState('')

  // ── Step 2: Contact person ──────────────────────────────────────────────
  const [contactFirst,  setContactFirst]  = React.useState('')
  const [contactLast,   setContactLast]   = React.useState('')
  const [contactEmail,  setContactEmail]  = React.useState('')
  const [contactPhone,  setContactPhone]  = React.useState('')
  const [contactTitle,  setContactTitle]  = React.useState('')

  // ── Step 3: Messaging details ───────────────────────────────────────────
  const [useCase,       setUseCase]       = React.useState(DEFAULT_USE_CASE)
  const [sample1,       setSample1]       = React.useState(DEFAULT_SAMPLE_1)
  const [sample2,       setSample2]       = React.useState(DEFAULT_SAMPLE_2)
  const [optIn,         setOptIn]         = React.useState(DEFAULT_OPT_IN)

  // ── Validation errors ───────────────────────────────────────────────────
  const [errs, setErrs] = React.useState<Record<string, string>>({})

  // ── Load ────────────────────────────────────────────────────────────────

  React.useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: mem } = await supabase
        .from('organization_members')
        .select('organization_id, role')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle()
      if (!mem) return
      setOrgId(mem.organization_id)
      setOrgRole(mem.role)

      // Load company name for sample message prefill
      const { data: org } = await supabase
        .from('organizations')
        .select('name')
        .eq('id', mem.organization_id)
        .maybeSingle()
      if (org?.name) {
        setCompanyName(org.name)
        const biz = org.name
        setSample1(`Hi [Customer Name], this is ${biz}. Your appointment is confirmed for [Date] at [Time]. Reply STOP to opt out.`)
        setSample2(`Hi [Customer Name], your technician from ${biz} is on the way and will arrive in about 30 minutes. Reply STOP to opt out.`)
      }

      const { data: reg } = await supabase
        .from('text_registrations')
        .select('*')
        .eq('org_id', mem.organization_id)
        .maybeSingle()

      if (reg) {
        setRegId(reg.id)
        setStatus(reg.status ?? 'not_started')
        setStatusNote(reg.status_note ?? null)
        setLegalName(reg.legal_business_name ?? '')
        setEin(reg.ein ?? '')
        setBizType(reg.business_type ?? '')
        setAddrStreet(reg.address_street ?? '')
        setAddrCity(reg.address_city ?? '')
        setAddrState(reg.address_state ?? '')
        setAddrZip(reg.address_zip ?? '')
        setWebsiteUrl(reg.website_url ?? '')
        setContactFirst(reg.contact_first_name ?? '')
        setContactLast(reg.contact_last_name ?? '')
        setContactEmail(reg.contact_email ?? '')
        setContactPhone(reg.contact_phone ?? '')
        setContactTitle(reg.contact_title ?? '')
        setUseCase(reg.use_case_description ?? DEFAULT_USE_CASE)
        setSample1(reg.sample_message_1 ?? DEFAULT_SAMPLE_1)
        setSample2(reg.sample_message_2 ?? DEFAULT_SAMPLE_2)
        setOptIn(reg.opt_in_description ?? DEFAULT_OPT_IN)
      }
      setLoading(false)
    }
    load()
  }, [])

  // ── Validation ──────────────────────────────────────────────────────────

  function validateStep(s: number): Record<string, string> {
    const e: Record<string, string> = {}
    if (s === 0) {
      if (!legalName.trim())  e.legalName  = 'Legal business name is required.'
      if (!isValidEin(ein))   e.ein        = 'Enter a valid EIN (e.g. 12-3456789).'
      if (!bizType)           e.bizType    = 'Select a business type.'
      if (!addrStreet.trim()) e.addrStreet = 'Street address is required.'
      if (!addrCity.trim())   e.addrCity   = 'City is required.'
      if (!addrState.trim())  e.addrState  = 'State is required.'
      if (!addrZip.trim())    e.addrZip    = 'ZIP code is required.'
      if (websiteUrl && !isValidUrl(websiteUrl)) e.websiteUrl = 'Enter a valid URL (e.g. https://example.com).'
    } else if (s === 1) {
      if (!contactFirst.trim())          e.contactFirst = 'First name is required.'
      if (!contactLast.trim())           e.contactLast  = 'Last name is required.'
      if (!isValidEmail(contactEmail))   e.contactEmail = 'Enter a valid email address.'
      if (!isValidPhone(contactPhone))   e.contactPhone = 'Enter a valid phone number (10+ digits).'
      if (!contactTitle.trim())          e.contactTitle = 'Job title is required.'
    } else if (s === 2) {
      if (!useCase.trim())   e.useCase = 'Describe how you plan to use texting.'
      if (!sample1.trim())   e.sample1 = 'Sample message 1 is required.'
      if (!sample2.trim())   e.sample2 = 'Sample message 2 is required.'
      if (!optIn.trim())     e.optIn   = 'Describe how customers opt in.'
    }
    return e
  }

  // ── Save ────────────────────────────────────────────────────────────────

  async function saveStep(s: number): Promise<boolean> {
    if (!orgId) return false
    setSaving(true); setSaveMsg('')
    const payload: RegRow = { org_id: orgId }

    if (s >= 0) {
      payload.legal_business_name = legalName.trim()
      payload.ein                 = ein.trim()
      payload.business_type       = bizType
      payload.address_street      = addrStreet.trim()
      payload.address_city        = addrCity.trim()
      payload.address_state       = addrState.trim()
      payload.address_zip         = addrZip.trim()
      payload.address_country     = 'US'
      payload.website_url         = websiteUrl.trim() || null as unknown as string
    }
    if (s >= 1) {
      payload.contact_first_name = contactFirst.trim()
      payload.contact_last_name  = contactLast.trim()
      payload.contact_email      = contactEmail.trim()
      payload.contact_phone      = contactPhone.trim()
      payload.contact_title      = contactTitle.trim()
    }
    if (s >= 2) {
      payload.use_case_description = useCase.trim()
      payload.sample_message_1     = sample1.trim()
      payload.sample_message_2     = sample2.trim()
      payload.opt_in_description   = optIn.trim()
    }

    let error
    if (regId) {
      ;({ error } = await supabase.from('text_registrations').update(payload).eq('id', regId))
    } else {
      const { data, error: e } = await supabase.from('text_registrations').insert(payload).select('id').single()
      error = e
      if (data) setRegId(data.id)
    }

    setSaving(false)
    if (error) { setSaveMsg(`Error: ${error.message}`); return false }
    setSaveMsg('Saved.')
    setTimeout(() => setSaveMsg(''), 2000)
    return true
  }

  async function handleNext() {
    const e = validateStep(step)
    setErrs(e)
    if (Object.keys(e).length > 0) return
    const ok = await saveStep(step)
    if (ok) setStep((s) => s + 1)
  }

  async function handleSubmit() {
    if (!orgId) return
    setSubmitting(true)
    const { error } = await supabase
      .from('text_registrations')
      .update({ status: 'submitted' })
      .eq('org_id', orgId)
    if (error) { setSaveMsg(`Error: ${error.message}`); setSubmitting(false); return }
    setStatus('submitted')
    setSubmitting(false)
    setSaveMsg('Registration submitted!')
  }

  const isPrivileged = orgRole === 'owner' || orgRole === 'admin'
  const isLocked = status === 'submitted' || status === 'in_review' || status === 'approved'

  if (loading) {
    return (
      <div className="p-8 max-w-3xl mx-auto flex items-center gap-2 text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    )
  }

  if (!isPrivileged) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <p className="text-sm text-muted-foreground">Only owners and admins can manage texting registration.</p>
      </div>
    )
  }

  return (
    <div className="p-6 md:p-8 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <Link href="/dashboard/settings" className="mt-1 text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Texting setup</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Register your business to send texts to your customers</p>
        </div>
      </div>

      {/* Status */}
      <StatusBadge status={status} note={statusNote} />

      {/* Notice */}
      <TextingStatusNotice status={status} />

      {/* Intro */}
      <Card className="p-5">
        <div className="flex gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4 text-primary" />
          </div>
          <div className="text-sm leading-relaxed text-muted-foreground space-y-1">
            <p className="text-foreground font-medium">About the registration process</p>
            <p>Phone carriers require every business to register before sending texts. This takes about 2 to 4 weeks to process. Calls and email work in the meantime.</p>
            <p>Fill out the form below and submit — we&apos;ll handle the rest and notify you when you&apos;re approved.</p>
          </div>
        </div>
      </Card>

      {/* Step indicator */}
      <div className="flex items-center gap-0">
        {STEP_LABELS.map((label, i) => (
          <React.Fragment key={label}>
            <button
              type="button"
              onClick={() => { if (i < step || isLocked) return; setStep(i) }}
              className={cn(
                'flex flex-col items-center gap-1 px-2',
                i <= step ? 'cursor-default' : 'cursor-not-allowed',
              )}
            >
              <div className={cn(
                'w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-colors',
                i < step ? 'bg-primary text-primary-foreground'
                : i === step ? 'border-2 border-primary text-primary'
                : 'border-2 border-border text-muted-foreground'
              )}>
                {i < step ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}
              </div>
              <span className={cn('text-xs hidden sm:block', i === step ? 'text-foreground font-medium' : 'text-muted-foreground')}>{label}</span>
            </button>
            {i < STEP_LABELS.length - 1 && (
              <div className={cn('flex-1 h-0.5 mx-1 mt-[-12px]', i < step ? 'bg-primary' : 'bg-border')} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Form card */}
      <Card className="p-6 space-y-5">

        {/* ── Step 0: Business details ── */}
        {step === 0 && (
          <>
            <h2 className="text-base font-semibold text-foreground">Business details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Field label="Legal business name" required error={errs.legalName}>
                  <Input placeholder="e.g. Smith HVAC Services LLC" value={legalName} onChange={e => setLegalName(e.target.value)} disabled={isLocked} />
                </Field>
              </div>
              <Field label="EIN" required error={errs.ein}>
                <Input placeholder="12-3456789" value={ein} onChange={e => setEin(e.target.value)} disabled={isLocked} />
                <p className="text-xs text-muted-foreground mt-1">9-digit Employer Identification Number</p>
              </Field>
              <Field label="Business type" required error={errs.bizType}>
                <select
                  value={bizType}
                  onChange={e => setBizType(e.target.value)}
                  disabled={isLocked}
                  className="h-9 w-full rounded-[12px] border border-input bg-transparent px-2.5 py-1 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  <option value="">Select…</option>
                  {BUSINESS_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Street address" required error={errs.addrStreet}>
                  <Input placeholder="123 Main St" value={addrStreet} onChange={e => setAddrStreet(e.target.value)} disabled={isLocked} />
                </Field>
              </div>
              <Field label="City" required error={errs.addrCity}>
                <Input placeholder="Atlanta" value={addrCity} onChange={e => setAddrCity(e.target.value)} disabled={isLocked} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="State" required error={errs.addrState}>
                  <Input placeholder="GA" value={addrState} onChange={e => setAddrState(e.target.value)} disabled={isLocked} />
                </Field>
                <Field label="ZIP" required error={errs.addrZip}>
                  <Input placeholder="30301" value={addrZip} onChange={e => setAddrZip(e.target.value)} disabled={isLocked} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Website URL" error={errs.websiteUrl}>
                  <Input placeholder="https://smithhvac.com" value={websiteUrl} onChange={e => setWebsiteUrl(e.target.value)} disabled={isLocked} />
                </Field>
              </div>
            </div>
          </>
        )}

        {/* ── Step 1: Contact person ── */}
        {step === 1 && (
          <>
            <h2 className="text-base font-semibold text-foreground">Contact person</h2>
            <p className="text-sm text-muted-foreground">The point of contact for registration — usually the owner or manager.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="First name" required error={errs.contactFirst}>
                <Input placeholder="Jane" value={contactFirst} onChange={e => setContactFirst(e.target.value)} disabled={isLocked} />
              </Field>
              <Field label="Last name" required error={errs.contactLast}>
                <Input placeholder="Smith" value={contactLast} onChange={e => setContactLast(e.target.value)} disabled={isLocked} />
              </Field>
              <Field label="Email" required error={errs.contactEmail}>
                <Input type="email" placeholder="jane@smithhvac.com" value={contactEmail} onChange={e => setContactEmail(e.target.value)} disabled={isLocked} />
              </Field>
              <Field label="Phone" required error={errs.contactPhone}>
                <Input type="tel" placeholder="(555) 123-4567" value={contactPhone} onChange={e => setContactPhone(e.target.value)} disabled={isLocked} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Job title" required error={errs.contactTitle}>
                  <Input placeholder="Owner" value={contactTitle} onChange={e => setContactTitle(e.target.value)} disabled={isLocked} />
                </Field>
              </div>
            </div>
          </>
        )}

        {/* ── Step 2: Messaging details ── */}
        {step === 2 && (
          <>
            <h2 className="text-base font-semibold text-foreground">How you&apos;ll text</h2>
            <p className="text-sm text-muted-foreground">Carriers review this to decide whether to approve your registration.</p>
            <Field label="How will you use texting?" required error={errs.useCase}>
              <textarea
                value={useCase}
                onChange={e => setUseCase(e.target.value)}
                disabled={isLocked}
                rows={4}
                className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none disabled:opacity-50"
              />
            </Field>
            <Field label="Sample message 1" required error={errs.sample1}>
              <textarea
                value={sample1}
                onChange={e => setSample1(e.target.value)}
                disabled={isLocked}
                rows={3}
                className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none disabled:opacity-50"
              />
              <p className="text-xs text-muted-foreground mt-1">Must include your business name and &ldquo;Reply STOP to opt out&rdquo;</p>
            </Field>
            <Field label="Sample message 2" required error={errs.sample2}>
              <textarea
                value={sample2}
                onChange={e => setSample2(e.target.value)}
                disabled={isLocked}
                rows={3}
                className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none disabled:opacity-50"
              />
            </Field>
            <Field label="How do customers consent to receive texts?" required error={errs.optIn}>
              <textarea
                value={optIn}
                onChange={e => setOptIn(e.target.value)}
                disabled={isLocked}
                rows={3}
                className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none disabled:opacity-50"
              />
            </Field>
          </>
        )}

        {/* ── Step 3: Review ── */}
        {step === 3 && (
          <>
            <h2 className="text-base font-semibold text-foreground">Review your registration</h2>
            <p className="text-sm text-muted-foreground">Double-check everything before submitting. Use the Back button to make changes.</p>

            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Business details</p>
              <div className="rounded-lg border border-border divide-y divide-border">
                {[
                  ['Legal business name', legalName],
                  ['Business type', BUSINESS_TYPES.find(t => t.value === bizType)?.label],
                  ['Address', [addrStreet, addrCity, addrState, addrZip].filter(Boolean).join(', ')],
                  ['Website', websiteUrl],
                ].map(([l, v]) => <ReviewRow key={l as string} label={l as string} value={v as string} />)}
              </div>

              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contact person</p>
              <div className="rounded-lg border border-border divide-y divide-border">
                {[
                  ['Name',  `${contactFirst} ${contactLast}`.trim()],
                  ['Title', contactTitle],
                  ['Email', contactEmail],
                  ['Phone', contactPhone],
                ].map(([l, v]) => <ReviewRow key={l as string} label={l as string} value={v as string} />)}
              </div>

              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Messaging</p>
              <div className="rounded-lg border border-border divide-y divide-border">
                {[
                  ['Use case',       useCase],
                  ['Sample message 1', sample1],
                  ['Sample message 2', sample2],
                  ['Opt-in method',  optIn],
                ].map(([l, v]) => <ReviewRow key={l as string} label={l as string} value={v as string} />)}
              </div>
            </div>

            {status !== 'submitted' && status !== 'in_review' && status !== 'approved' && (
              <div className="rounded-lg bg-muted/50 border border-border p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground mb-1">Ready to submit?</p>
                <p>Your registration will be reviewed within a few days. You&apos;ll receive an email notification when it&apos;s approved or if any changes are needed.</p>
              </div>
            )}

            {saveMsg && <p className={cn('text-sm', saveMsg.startsWith('Error') ? 'text-red-500' : 'text-green-600 dark:text-green-400')}>{saveMsg}</p>}
          </>
        )}

        {/* ── Navigation ── */}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep(s => s - 1)} className="gap-1.5">
                <ChevronLeft className="w-4 h-4" />Back
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {saveMsg && step < 3 && (
              <span className={cn('text-sm', saveMsg.startsWith('Error') ? 'text-red-500' : 'text-green-600 dark:text-green-400')}>{saveMsg}</span>
            )}
            {step < 3 && (
              <Button onClick={handleNext} disabled={saving || isLocked} className="gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Save &amp; continue
                <ChevronRight className="w-4 h-4" />
              </Button>
            )}
            {step === 3 && !isLocked && (
              <Button onClick={handleSubmit} disabled={submitting} className="gap-1.5">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit registration
              </Button>
            )}
            {step === 3 && isLocked && (
              <span className="text-sm text-muted-foreground">Submitted — no changes allowed.</span>
            )}
          </div>
        </div>

      </Card>
    </div>
  )
}
