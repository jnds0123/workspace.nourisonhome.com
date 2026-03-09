-- ============================================================================
-- Migration 033: CRM Module (HubSpot + Salesforce parity)
-- Tables: crm_companies, crm_contacts, crm_deal_pipelines, crm_deal_stages,
--         crm_deals, crm_activities, crm_tags, crm_contact_tags, crm_deal_tags,
--         crm_company_tags, crm_notes
-- ============================================================================

-- ── Companies ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_companies (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(300) NOT NULL,
  domain        VARCHAR(255),
  industry      VARCHAR(100),
  phone         VARCHAR(50),
  website       VARCHAR(500),
  address       TEXT,
  city          VARCHAR(100),
  state         VARCHAR(100),
  country       VARCHAR(100),
  postal_code   VARCHAR(20),
  employee_count INTEGER,
  annual_revenue NUMERIC(15,2),
  description   TEXT,
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  custom_fields JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_companies_name ON crm_companies(name);
CREATE INDEX IF NOT EXISTS idx_crm_companies_owner ON crm_companies(owner_agent_id);
CREATE INDEX IF NOT EXISTS idx_crm_companies_domain ON crm_companies(domain);

-- ── Contacts ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_contacts (
  id            SERIAL PRIMARY KEY,
  first_name    VARCHAR(150) NOT NULL,
  last_name     VARCHAR(150),
  email         VARCHAR(255),
  phone         VARCHAR(50),
  mobile        VARCHAR(50),
  job_title     VARCHAR(200),
  company_id    INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  lifecycle_stage VARCHAR(30) DEFAULT 'lead'
    CHECK (lifecycle_stage IN ('subscriber','lead','mql','sql','opportunity','customer','evangelist','other')),
  lead_status   VARCHAR(30) DEFAULT 'new'
    CHECK (lead_status IN ('new','open','in_progress','open_deal','unqualified','attempted','connected','bad_timing')),
  source        VARCHAR(50),
  address       TEXT,
  city          VARCHAR(100),
  state         VARCHAR(100),
  country       VARCHAR(100),
  postal_code   VARCHAR(20),
  linkedin_url  VARCHAR(500),
  twitter_handle VARCHAR(100),
  description   TEXT,
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  last_contacted_at TIMESTAMPTZ,
  custom_fields JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_contacts_email ON crm_contacts(email);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_company ON crm_contacts(company_id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_owner ON crm_contacts(owner_agent_id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_stage ON crm_contacts(lifecycle_stage);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_name ON crm_contacts(last_name, first_name);

-- ── Deal Pipelines ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_deal_pipelines (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(200) NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Deal Stages (columns in pipeline) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_deal_stages (
  id          SERIAL PRIMARY KEY,
  pipeline_id INTEGER NOT NULL REFERENCES crm_deal_pipelines(id) ON DELETE CASCADE,
  name        VARCHAR(200) NOT NULL,
  probability INTEGER DEFAULT 0 CHECK (probability >= 0 AND probability <= 100),
  sort_order  INTEGER DEFAULT 0,
  color       VARCHAR(7),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_deal_stages_pipeline ON crm_deal_stages(pipeline_id);

-- ── Deals ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_deals (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(300) NOT NULL,
  amount        NUMERIC(15,2),
  currency      VARCHAR(3) DEFAULT 'USD',
  pipeline_id   INTEGER NOT NULL REFERENCES crm_deal_pipelines(id) ON DELETE RESTRICT,
  stage_id      INTEGER REFERENCES crm_deal_stages(id) ON DELETE SET NULL,
  contact_id    INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  company_id    INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  close_date    DATE,
  closed_won_at TIMESTAMPTZ,
  closed_lost_at TIMESTAMPTZ,
  lost_reason   TEXT,
  priority      VARCHAR(20) DEFAULT 'medium'
    CHECK (priority IN ('low','medium','high','urgent')),
  description   TEXT,
  custom_fields JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_deals_pipeline ON crm_deals(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_stage ON crm_deals(stage_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_contact ON crm_deals(contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_company ON crm_deals(company_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_owner ON crm_deals(owner_agent_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_close_date ON crm_deals(close_date);

-- ── Activities (calls, emails, meetings, tasks) ─────────────────────────────
CREATE TABLE IF NOT EXISTS crm_activities (
  id            SERIAL PRIMARY KEY,
  type          VARCHAR(20) NOT NULL
    CHECK (type IN ('call','email','meeting','task','note')),
  subject       VARCHAR(500),
  body          TEXT,
  contact_id    INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
  company_id    INTEGER REFERENCES crm_companies(id) ON DELETE CASCADE,
  deal_id       INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  agent_id      INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  due_date      TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  duration_mins INTEGER,
  outcome       VARCHAR(50),
  metadata      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_activities_contact ON crm_activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_activities_company ON crm_activities(company_id);
CREATE INDEX IF NOT EXISTS idx_crm_activities_deal ON crm_activities(deal_id);
CREATE INDEX IF NOT EXISTS idx_crm_activities_type ON crm_activities(type);
CREATE INDEX IF NOT EXISTS idx_crm_activities_agent ON crm_activities(agent_id);
CREATE INDEX IF NOT EXISTS idx_crm_activities_created ON crm_activities(created_at DESC);

-- ── Tags ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_tags (
  id    SERIAL PRIMARY KEY,
  name  VARCHAR(100) NOT NULL UNIQUE,
  color VARCHAR(7) DEFAULT '#6b7280'
);

CREATE TABLE IF NOT EXISTS crm_contact_tags (
  contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES crm_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (contact_id, tag_id)
);

CREATE TABLE IF NOT EXISTS crm_deal_tags (
  deal_id INTEGER NOT NULL REFERENCES crm_deals(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES crm_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (deal_id, tag_id)
);

CREATE TABLE IF NOT EXISTS crm_company_tags (
  company_id INTEGER NOT NULL REFERENCES crm_companies(id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES crm_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (company_id, tag_id)
);

-- ── Notes (generic notes on any CRM entity) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS crm_notes (
  id         SERIAL PRIMARY KEY,
  body       TEXT NOT NULL,
  contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
  company_id INTEGER REFERENCES crm_companies(id) ON DELETE CASCADE,
  deal_id    INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  agent_id   INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  pinned     BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_notes_contact ON crm_notes(contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_notes_company ON crm_notes(company_id);
CREATE INDEX IF NOT EXISTS idx_crm_notes_deal ON crm_notes(deal_id);

-- ── Triggers ─────────────────────────────────────────────────────────────────
CREATE TRIGGER crm_companies_updated_at BEFORE UPDATE ON crm_companies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER crm_contacts_updated_at BEFORE UPDATE ON crm_contacts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER crm_deals_updated_at BEFORE UPDATE ON crm_deals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER crm_activities_updated_at BEFORE UPDATE ON crm_activities
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER crm_notes_updated_at BEFORE UPDATE ON crm_notes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── Seed default pipeline + stages ───────────────────────────────────────────
INSERT INTO crm_deal_pipelines (name, is_default, sort_order)
VALUES ('Sales Pipeline', TRUE, 0)
ON CONFLICT DO NOTHING;

INSERT INTO crm_deal_stages (pipeline_id, name, probability, sort_order, color)
SELECT p.id, s.name, s.probability, s.sort_order, s.color
FROM crm_deal_pipelines p,
     (VALUES
       ('Qualified',    10, 0, '#3b82f6'),
       ('Meeting',      25, 1, '#8b5cf6'),
       ('Proposal',     50, 2, '#f97316'),
       ('Negotiation',  75, 3, '#eab308'),
       ('Closed Won',  100, 4, '#22c55e'),
       ('Closed Lost',   0, 5, '#ef4444')
     ) AS s(name, probability, sort_order, color)
WHERE p.is_default = TRUE
  AND NOT EXISTS (SELECT 1 FROM crm_deal_stages WHERE pipeline_id = p.id);
