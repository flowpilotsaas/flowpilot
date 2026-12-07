-- Phase 8 – Track inbound vs. outbound direction and voicemail flag on calls
-- Safe to run multiple times.

ALTER TABLE public.call_recordings
  ADD COLUMN IF NOT EXISTS direction          TEXT,          -- 'inbound' | 'outbound'
  ADD COLUMN IF NOT EXISTS went_to_voicemail  BOOLEAN NOT NULL DEFAULT FALSE;
