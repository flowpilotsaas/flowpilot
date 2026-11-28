-- Text (10DLC/A2P) registration data: one row per organization
CREATE TABLE IF NOT EXISTS text_registrations (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               UUID        NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,

  -- Business details
  legal_business_name  TEXT,
  ein                  TEXT,  -- stored encrypted at rest by Supabase; never log
  business_type        TEXT,  -- 'sole_proprietor' | 'llc' | 'corporation' | 'partnership' | 'non_profit'
  address_street       TEXT,
  address_city         TEXT,
  address_state        TEXT,
  address_zip          TEXT,
  address_country      TEXT  NOT NULL DEFAULT 'US',
  website_url          TEXT,

  -- Contact person
  contact_first_name   TEXT,
  contact_last_name    TEXT,
  contact_email        TEXT,
  contact_phone        TEXT,
  contact_title        TEXT,

  -- Messaging details
  use_case_description TEXT,
  sample_message_1     TEXT,
  sample_message_2     TEXT,
  opt_in_description   TEXT,

  -- Workflow
  status               TEXT  NOT NULL DEFAULT 'not_started',
  --  not_started | submitted | in_review | approved | needs_changes
  status_note          TEXT,

  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION set_text_registrations_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;
CREATE TRIGGER trg_text_registrations_updated_at
  BEFORE UPDATE ON text_registrations
  FOR EACH ROW EXECUTE FUNCTION set_text_registrations_updated_at();

-- RLS: only the org's owner or admin may read or write their own row
ALTER TABLE text_registrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_read_own_text_registration" ON text_registrations
  FOR SELECT USING (
    org_id IN (
      SELECT organization_id FROM organization_members
      WHERE user_id = auth.uid()
        AND status   = 'active'
        AND role    IN ('owner', 'admin')
    )
  );

CREATE POLICY "admin_insert_own_text_registration" ON text_registrations
  FOR INSERT WITH CHECK (
    org_id IN (
      SELECT organization_id FROM organization_members
      WHERE user_id = auth.uid()
        AND status   = 'active'
        AND role    IN ('owner', 'admin')
    )
  );

CREATE POLICY "admin_update_own_text_registration" ON text_registrations
  FOR UPDATE USING (
    org_id IN (
      SELECT organization_id FROM organization_members
      WHERE user_id = auth.uid()
        AND status   = 'active'
        AND role    IN ('owner', 'admin')
    )
  );
