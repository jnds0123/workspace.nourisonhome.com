I now have a comprehensive understanding of the entire codebase. Let me compile the full implementation plan.

---

# Nourison Workspace Platform Expansion -- Comprehensive Implementation Plan

## Current State Summary

The existing application is a helpdesk system with:
- **Database**: PostgreSQL with 31 migrations, core tables: `agents`, `tickets`, `tasks`, `call_logs`, `departments`, `settings`, plus supporting tables for SLAs, queues, automations, KB, etc.
- **Backend**: Express.js on port 3001, PM2 cluster (2 instances), Redis for rate limiting, Azure AD (MSAL) JWT auth, file uploads via multer
- **Frontend**: React + Vite SPA, Tailwind CSS, react-query (TanStack Query), zustand stores, axios API client, lucide-react icons, react-hot-toast
- **Existing tasks table**: Simple flat tasks with `title`, `description`, `assigned_to_agent_id`, `created_by_agent_id`, `due_date`, `is_completed`, `ticket_id`, `department_id`, plus notes and attachments
- **Existing telephony**: 3CX webhook integration for call logs, SIP.js WebRTC softphone with Kamailio proxy (`/wss` endpoint), `telephonyStore` zustand store, `sipClient.js` using sip.js library
- **Auth**: Azure AD SSO via MSAL, JWT tokens, roles: `agent`, `supervisor`, `admin`, `super_admin`
- **Navigation**: Sidebar with `navItems` array for main nav, `adminSections` array for collapsible admin sections, role-based visibility

---

## PHASE 1: Project Management Module (Asana-like)

### 1.1 Database Schema (Migration 032)

**Strategy**: The existing `tasks` table is a flat to-do list. Rather than breaking it, we create a parallel `projects` system that can optionally reference or import existing tasks.

```
-- Migration 032: Project Management Module

-- Projects (top-level containers)
CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(300) NOT NULL,
  description TEXT,
  color VARCHAR(7) DEFAULT '#3b82f6',
  icon VARCHAR(50),                          -- lucide icon name
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','on_hold','completed','archived')),
  visibility VARCHAR(20) DEFAULT 'team' CHECK (visibility IN ('private','team','organization')),
  start_date DATE,
  due_date DATE,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Project members (who can see/edit)
CREATE TABLE project_members (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('owner','admin','member','viewer')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(project_id, agent_id)
);

-- Sections (columns in board view, groups in list view)
CREATE TABLE project_sections (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  sort_order INTEGER DEFAULT 0,
  color VARCHAR(7),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Project tasks (the rich task entity -- different from helpdesk tasks)
CREATE TABLE project_tasks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  section_id INTEGER REFERENCES project_sections(id) ON DELETE SET NULL,
  parent_task_id INTEGER REFERENCES project_tasks(id) ON DELETE CASCADE,  -- subtasks
  title VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(30) DEFAULT 'todo' CHECK (status IN ('todo','in_progress','in_review','done','cancelled')),
  priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('urgent','high','medium','low','none')),
  assigned_to_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  start_date DATE,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  estimated_hours NUMERIC(6,2),
  sort_order INTEGER DEFAULT 0,
  is_milestone BOOLEAN DEFAULT FALSE,
  custom_fields JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Task dependencies (finish-to-start, start-to-start, etc.)
CREATE TABLE project_task_dependencies (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  depends_on_task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  dependency_type VARCHAR(10) DEFAULT 'fs' CHECK (dependency_type IN ('fs','ss','ff','sf')),
  UNIQUE(task_id, depends_on_task_id)
);

-- Multiple assignees (beyond the primary)
CREATE TABLE project_task_assignees (
  project_task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  PRIMARY KEY (project_task_id, agent_id)
);

-- Task comments / activity
CREATE TABLE project_task_comments (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  is_system BOOLEAN DEFAULT FALSE,        -- for auto-generated activity entries
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Task attachments
CREATE TABLE project_task_attachments (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  filename VARCHAR(500) NOT NULL,
  original_filename VARCHAR(500) NOT NULL,
  mimetype VARCHAR(255) NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Task labels/tags
CREATE TABLE project_labels (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(7) DEFAULT '#6b7280',
  UNIQUE(project_id, name)
);

CREATE TABLE project_task_labels (
  task_id INTEGER NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  label_id INTEGER NOT NULL REFERENCES project_labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

-- Custom field definitions per project
CREATE TABLE project_custom_fields (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  field_key VARCHAR(100) NOT NULL,
  field_type VARCHAR(20) CHECK (field_type IN ('text','number','date','select','multiselect','checkbox')),
  options JSONB,
  sort_order INTEGER DEFAULT 0,
  UNIQUE(project_id, field_key)
);

-- Activity feed (project-level audit)
CREATE TABLE project_activity (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES project_tasks(id) ON DELETE CASCADE,
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  field_name VARCHAR(100),
  old_value TEXT,
  new_value TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_projects_owner ON projects(owner_agent_id);
CREATE INDEX idx_projects_dept ON projects(department_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX idx_project_tasks_section ON project_tasks(section_id);
CREATE INDEX idx_project_tasks_parent ON project_tasks(parent_task_id);
CREATE INDEX idx_project_tasks_assigned ON project_tasks(assigned_to_agent_id);
CREATE INDEX idx_project_tasks_status ON project_tasks(status);
CREATE INDEX idx_project_tasks_due ON project_tasks(due_date);
CREATE INDEX idx_project_activity_project ON project_activity(project_id);
CREATE INDEX idx_project_activity_created ON project_activity(created_at DESC);
```

### 1.2 Backend API Routes

New file: `backend/src/routes/projects.routes.js` mounted at `/api/projects`

```
GET    /api/projects                       -- list projects (filtered by membership/visibility)
POST   /api/projects                       -- create project
GET    /api/projects/:id                   -- get project with sections, member count
PATCH  /api/projects/:id                   -- update project
DELETE /api/projects/:id                   -- archive/delete project

GET    /api/projects/:id/members           -- list members
POST   /api/projects/:id/members           -- add member
PATCH  /api/projects/:id/members/:agentId  -- change member role
DELETE /api/projects/:id/members/:agentId  -- remove member

GET    /api/projects/:id/sections          -- list sections
POST   /api/projects/:id/sections          -- create section
PATCH  /api/projects/:id/sections/:sid     -- rename/reorder section
DELETE /api/projects/:id/sections/:sid     -- delete section

GET    /api/projects/:id/tasks             -- list tasks (supports ?section_id, ?status, ?assigned_to, ?view=board|list|timeline)
POST   /api/projects/:id/tasks             -- create task
GET    /api/projects/:id/tasks/:tid        -- get task detail (comments, attachments, subtasks, dependencies)
PATCH  /api/projects/:id/tasks/:tid        -- update task (move section, change status, assign, etc.)
DELETE /api/projects/:id/tasks/:tid        -- delete task
POST   /api/projects/:id/tasks/:tid/move   -- reorder within/between sections (drag-and-drop)
PATCH  /api/projects/:id/tasks/bulk        -- bulk update (status, assignee, etc.)

GET    /api/projects/:id/tasks/:tid/comments     -- list comments
POST   /api/projects/:id/tasks/:tid/comments     -- add comment
DELETE /api/projects/:id/tasks/:tid/comments/:cid -- delete comment

POST   /api/projects/:id/tasks/:tid/attachments  -- upload attachments
DELETE /api/projects/:id/tasks/:tid/attachments/:aid -- delete attachment

GET    /api/projects/:id/tasks/:tid/dependencies -- list dependencies
POST   /api/projects/:id/tasks/:tid/dependencies -- add dependency
DELETE /api/projects/:id/tasks/:tid/dependencies/:did -- remove dependency

GET    /api/projects/:id/labels            -- project labels
POST   /api/projects/:id/labels            -- create label
DELETE /api/projects/:id/labels/:lid       -- delete label

GET    /api/projects/:id/activity          -- project activity feed
GET    /api/projects/:id/timeline          -- tasks with start/due dates for Gantt rendering
```

New files needed:
- `backend/src/controllers/projects.controller.js`
- `backend/src/routes/projects.routes.js`

### 1.3 Frontend Pages and Components

**Pages** (under `frontend/src/pages/`):
- `ProjectsPage.jsx` -- project list with cards (grid layout)
- `ProjectDetailPage.jsx` -- wraps view modes, has project header/tabs
- `ProjectBoardView.jsx` -- Kanban board (drag-and-drop via `@dnd-kit/core`)
- `ProjectListView.jsx` -- table/list view like Asana list
- `ProjectTimelineView.jsx` -- Gantt chart (use a lightweight lib or custom SVG)
- `ProjectSettingsPage.jsx` -- members, labels, custom fields, danger zone

**Components** (under `frontend/src/components/projects/`):
- `ProjectCard.jsx` -- project card for grid listing
- `TaskCard.jsx` -- draggable card in board view
- `TaskDetailDrawer.jsx` -- slide-out right panel for task details (subtasks, comments, attachments, dependencies)
- `TaskRow.jsx` -- row component for list view
- `SectionColumn.jsx` -- board column
- `GanttBar.jsx` -- timeline bar component
- `DependencyLine.jsx` -- SVG dependency arrows
- `ProjectMembersModal.jsx`
- `CreateProjectModal.jsx`
- `CreateTaskModal.jsx`
- `TaskComments.jsx`
- `SubtaskList.jsx`

**API client**: `frontend/src/api/projects.js`
**Store**: `frontend/src/store/projectStore.js` (zustand -- for board drag state, active view, filters)
**New dependency**: `@dnd-kit/core` + `@dnd-kit/sortable` for drag-and-drop

### 1.4 Navigation Integration

Add to the `navItems` array in `Sidebar.jsx`:
```js
{ path: '/projects', icon: FolderKanban, label: 'Projects' }
```
Place it after "Tasks" in the sidebar. Import `FolderKanban` from lucide-react.

Add routes to `router/index.jsx`:
```
/projects                          -- ProjectsPage
/projects/:id                      -- ProjectDetailPage (board view default)
/projects/:id/list                 -- ProjectDetailPage (list view)
/projects/:id/timeline             -- ProjectDetailPage (timeline view)
/projects/:id/settings             -- ProjectSettingsPage
```

---

## PHASE 2: CRM Module (HubSpot + Salesforce)

### 2.1 Database Schema (Migration 033)

The existing `organizations` and `users` tables serve as a foundation. The CRM extends them with contacts, companies (separate from organizations), deals, and marketing.

```
-- Migration 033: CRM Module

-- CRM Contacts (extends the concept of users -- external people you track)
CREATE TABLE crm_contacts (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email VARCHAR(255),
  phone VARCHAR(50),
  mobile VARCHAR(50),
  job_title VARCHAR(200),
  company_id INTEGER,                        -- FK added after crm_companies
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  lifecycle_stage VARCHAR(30) DEFAULT 'lead' CHECK (lifecycle_stage IN ('subscriber','lead','mql','sql','opportunity','customer','evangelist','other')),
  lead_score INTEGER DEFAULT 0,
  source VARCHAR(50),                        -- web, referral, cold_call, event, etc.
  address_line1 VARCHAR(255),
  address_line2 VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(100),
  zip VARCHAR(20),
  country VARCHAR(100),
  notes TEXT,
  custom_fields JSONB DEFAULT '{}',
  last_contacted_at TIMESTAMPTZ,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- link to helpdesk user
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- CRM Companies
CREATE TABLE crm_companies (
  id SERIAL PRIMARY KEY,
  name VARCHAR(300) NOT NULL,
  domain VARCHAR(255),
  industry VARCHAR(100),
  company_size VARCHAR(30),
  annual_revenue NUMERIC(15,2),
  phone VARCHAR(50),
  address_line1 VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(100),
  zip VARCHAR(20),
  country VARCHAR(100),
  website VARCHAR(500),
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL, -- link to helpdesk org
  notes TEXT,
  custom_fields JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE crm_contacts ADD CONSTRAINT fk_crm_contacts_company
  FOREIGN KEY (company_id) REFERENCES crm_companies(id) ON DELETE SET NULL;

-- Deal pipelines (multiple pipelines)
CREATE TABLE crm_pipelines (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pipeline stages
CREATE TABLE crm_pipeline_stages (
  id SERIAL PRIMARY KEY,
  pipeline_id INTEGER NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  probability INTEGER DEFAULT 0 CHECK (probability >= 0 AND probability <= 100),
  sort_order INTEGER DEFAULT 0,
  is_won BOOLEAN DEFAULT FALSE,
  is_lost BOOLEAN DEFAULT FALSE
);

-- Deals
CREATE TABLE crm_deals (
  id SERIAL PRIMARY KEY,
  name VARCHAR(300) NOT NULL,
  pipeline_id INTEGER NOT NULL REFERENCES crm_pipelines(id) ON DELETE RESTRICT,
  stage_id INTEGER NOT NULL REFERENCES crm_pipeline_stages(id) ON DELETE RESTRICT,
  amount NUMERIC(15,2),
  currency VARCHAR(3) DEFAULT 'USD',
  close_date DATE,
  owner_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  company_id INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open','won','lost')),
  lost_reason TEXT,
  probability INTEGER,
  notes TEXT,
  custom_fields JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Deal activities (emails sent, calls, notes, meetings)
CREATE TABLE crm_activities (
  id SERIAL PRIMARY KEY,
  activity_type VARCHAR(30) NOT NULL CHECK (activity_type IN ('note','email','call','meeting','task','system')),
  subject VARCHAR(500),
  body TEXT,
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
  deal_id INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  company_id INTEGER REFERENCES crm_companies(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Email templates
CREATE TABLE crm_email_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  body TEXT NOT NULL,
  category VARCHAR(100),
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Email campaigns
CREATE TABLE crm_campaigns (
  id SERIAL PRIMARY KEY,
  name VARCHAR(300) NOT NULL,
  template_id INTEGER REFERENCES crm_email_templates(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sending','sent','cancelled')),
  scheduled_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  stats JSONB DEFAULT '{"sent":0,"opened":0,"clicked":0,"bounced":0,"unsubscribed":0}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Campaign recipients
CREATE TABLE crm_campaign_recipients (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES crm_campaigns(id) ON DELETE CASCADE,
  contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','sent','opened','clicked','bounced','unsubscribed')),
  sent_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  UNIQUE(campaign_id, contact_id)
);

-- Lead scoring rules
CREATE TABLE crm_scoring_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  condition_type VARCHAR(50) NOT NULL,   -- 'email_opened', 'page_visited', 'form_submitted', 'deal_stage_changed', etc.
  condition_value JSONB,
  score_delta INTEGER NOT NULL,          -- positive or negative
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Quotes / Proposals
CREATE TABLE crm_quotes (
  id SERIAL PRIMARY KEY,
  quote_number VARCHAR(20) UNIQUE,
  deal_id INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
  contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  company_id INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','declined','expired')),
  valid_until DATE,
  subtotal NUMERIC(15,2) DEFAULT 0,
  discount_percent NUMERIC(5,2) DEFAULT 0,
  tax_percent NUMERIC(5,2) DEFAULT 0,
  total NUMERIC(15,2) DEFAULT 0,
  notes TEXT,
  created_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE crm_quote_line_items (
  id SERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES crm_quotes(id) ON DELETE CASCADE,
  description VARCHAR(500) NOT NULL,
  quantity NUMERIC(10,2) DEFAULT 1,
  unit_price NUMERIC(15,2) NOT NULL,
  sort_order INTEGER DEFAULT 0
);

-- CRM custom field definitions
CREATE TABLE crm_custom_fields (
  id SERIAL PRIMARY KEY,
  entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('contact','company','deal')),
  name VARCHAR(100) NOT NULL,
  field_key VARCHAR(100) NOT NULL,
  field_type VARCHAR(20) CHECK (field_type IN ('text','number','date','select','multiselect','checkbox','currency')),
  options JSONB,
  sort_order INTEGER DEFAULT 0,
  UNIQUE(entity_type, field_key)
);

-- Indexes
CREATE INDEX idx_crm_contacts_email ON crm_contacts(email);
CREATE INDEX idx_crm_contacts_company ON crm_contacts(company_id);
CREATE INDEX idx_crm_contacts_owner ON crm_contacts(owner_agent_id);
CREATE INDEX idx_crm_contacts_stage ON crm_contacts(lifecycle_stage);
CREATE INDEX idx_crm_contacts_score ON crm_contacts(lead_score DESC);
CREATE INDEX idx_crm_companies_name ON crm_companies(name);
CREATE INDEX idx_crm_deals_pipeline ON crm_deals(pipeline_id);
CREATE INDEX idx_crm_deals_stage ON crm_deals(stage_id);
CREATE INDEX idx_crm_deals_status ON crm_deals(status);
CREATE INDEX idx_crm_deals_owner ON crm_deals(owner_agent_id);
CREATE INDEX idx_crm_deals_close_date ON crm_deals(close_date);
CREATE INDEX idx_crm_activities_contact ON crm_activities(contact_id);
CREATE INDEX idx_crm_activities_deal ON crm_activities(deal_id);
CREATE INDEX idx_crm_activities_created ON crm_activities(created_at DESC);
```

### 2.2 Backend API Routes

Mounted at `/api/crm`

New files:
- `backend/src/routes/crm.routes.js`
- `backend/src/controllers/crm.controller.js` (or split into `crm-contacts.controller.js`, `crm-deals.controller.js`, `crm-campaigns.controller.js`)
- `backend/src/services/crmScoringEngine.js` -- lead scoring recalculation
- `backend/src/services/crmCampaignSender.js` -- email campaign dispatch (reuse existing Graph API mail service from `backend/src/integrations/outlook/`)

```
-- Contacts
GET    /api/crm/contacts                   -- list (search, filter by stage, company, owner)
POST   /api/crm/contacts                   -- create
GET    /api/crm/contacts/:id               -- detail with activities, deals, company
PATCH  /api/crm/contacts/:id               -- update
DELETE /api/crm/contacts/:id               -- delete
GET    /api/crm/contacts/:id/activities    -- activity timeline
POST   /api/crm/contacts/:id/activities    -- log activity (note, call, etc.)

-- Companies
GET    /api/crm/companies                  -- list
POST   /api/crm/companies                  -- create
GET    /api/crm/companies/:id              -- detail with contacts, deals
PATCH  /api/crm/companies/:id              -- update
DELETE /api/crm/companies/:id              -- delete

-- Pipelines & Stages
GET    /api/crm/pipelines                  -- list with stages
POST   /api/crm/pipelines                  -- create pipeline
PATCH  /api/crm/pipelines/:id             -- update
DELETE /api/crm/pipelines/:id             -- delete
POST   /api/crm/pipelines/:id/stages      -- add stage
PATCH  /api/crm/pipelines/:id/stages/:sid -- update stage
DELETE /api/crm/pipelines/:id/stages/:sid -- delete stage

-- Deals
GET    /api/crm/deals                      -- list (filter by pipeline, stage, owner, status)
POST   /api/crm/deals                      -- create
GET    /api/crm/deals/:id                  -- detail
PATCH  /api/crm/deals/:id                  -- update (including stage changes)
DELETE /api/crm/deals/:id                  -- delete
POST   /api/crm/deals/:id/move             -- move deal to stage (board drag)

-- Email Templates
GET    /api/crm/templates                  -- list
POST   /api/crm/templates                  -- create
PATCH  /api/crm/templates/:id             -- update
DELETE /api/crm/templates/:id             -- delete

-- Campaigns
GET    /api/crm/campaigns                  -- list
POST   /api/crm/campaigns                  -- create
GET    /api/crm/campaigns/:id             -- detail with recipient stats
PATCH  /api/crm/campaigns/:id             -- update
POST   /api/crm/campaigns/:id/send        -- trigger send
DELETE /api/crm/campaigns/:id             -- delete

-- Quotes
GET    /api/crm/quotes                     -- list
POST   /api/crm/quotes                     -- create
GET    /api/crm/quotes/:id                -- detail with line items
PATCH  /api/crm/quotes/:id               -- update
DELETE /api/crm/quotes/:id               -- delete

-- Scoring
GET    /api/crm/scoring-rules             -- list
POST   /api/crm/scoring-rules             -- create rule
PATCH  /api/crm/scoring-rules/:id        -- update
DELETE /api/crm/scoring-rules/:id        -- delete

-- Dashboards/Reports
GET    /api/crm/reports/pipeline           -- pipeline value by stage
GET    /api/crm/reports/forecast           -- deal forecast by close_date
GET    /api/crm/reports/activity           -- activity metrics
GET    /api/crm/reports/leaderboard        -- sales rep performance
```

### 2.3 Frontend Pages and Components

**Pages** (under `frontend/src/pages/crm/`):
- `CrmDashboardPage.jsx` -- overview: pipeline funnel, forecast chart, recent activities, key metrics
- `ContactsPage.jsx` -- searchable table with filters
- `ContactDetailPage.jsx` -- contact profile with timeline, deals, company
- `CompaniesPage.jsx` -- company listing
- `CompanyDetailPage.jsx` -- company profile with contacts, deals
- `DealsPage.jsx` -- deals board (Kanban) + list toggle
- `DealDetailPage.jsx` -- deal detail with activities, contacts, quotes
- `CampaignsPage.jsx` -- campaign list
- `CampaignDetailPage.jsx` -- campaign editor, recipient selector, stats
- `TemplatesPage.jsx` -- email template CRUD
- `QuotesPage.jsx` -- quote list
- `QuoteEditorPage.jsx` -- quote builder with line items
- `CrmReportsPage.jsx` -- charts: pipeline, forecast, leaderboard
- `CrmSettingsPage.jsx` -- pipelines, stages, custom fields, scoring rules

**Components** (under `frontend/src/components/crm/`):
- `PipelineBoard.jsx` -- drag-and-drop deal board (reuse same `@dnd-kit` from projects)
- `DealCard.jsx` -- card in pipeline board
- `ContactCard.jsx` -- contact summary card
- `ActivityTimeline.jsx` -- unified activity feed
- `LogActivityModal.jsx` -- log note/call/meeting/email
- `QuoteLineItemsEditor.jsx`
- `ForecastChart.jsx` -- recharts or chart.js
- `PipelineFunnel.jsx` -- funnel visualization
- `LeadScoreBadge.jsx` -- score indicator
- `CrmSearchBar.jsx` -- global CRM search across contacts/companies/deals

**API client**: `frontend/src/api/crm.js`
**Store**: `frontend/src/store/crmStore.js`

### 2.4 Navigation Integration

Add a new top-level nav section. Since CRM is a major module, it warrants its own expandable section in the sidebar (similar to how admin sections work). Add to `navItems`:

```js
{ path: '/crm', icon: Handshake, label: 'CRM' }
```

Then add a CRM sub-navigation within the CRM pages themselves (horizontal tabs at the top of each CRM page: Dashboard / Contacts / Companies / Deals / Campaigns / Reports).

Routes:
```
/crm                   -- CrmDashboardPage
/crm/contacts          -- ContactsPage
/crm/contacts/:id      -- ContactDetailPage
/crm/companies         -- CompaniesPage
/crm/companies/:id     -- CompanyDetailPage
/crm/deals             -- DealsPage (board view)
/crm/deals/:id         -- DealDetailPage
/crm/campaigns         -- CampaignsPage
/crm/campaigns/:id     -- CampaignDetailPage
/crm/templates         -- TemplatesPage
/crm/quotes            -- QuotesPage
/crm/quotes/:id        -- QuoteEditorPage
/crm/reports           -- CrmReportsPage
/crm/settings          -- CrmSettingsPage (admin only)
```

---

## PHASE 3: FreeSWITCH PBX Module (FusionPBX-like Frontend)

### 3.1 Server-Side FreeSWITCH Setup

**Important**: This requires installing and configuring FreeSWITCH on the server (or a dedicated VoIP server). This is infrastructure work beyond the app code.

**FreeSWITCH Installation (Debian/Ubuntu):**
1. Install FreeSWITCH from official packages (SignalWire repo)
2. Core modules needed: `mod_sofia` (SIP), `mod_event_socket` (ESL), `mod_xml_curl` (dynamic config from API), `mod_cdr_pg_csv` (CDR to PostgreSQL), `mod_conference`, `mod_voicemail`, `mod_dptools`, `mod_dialplan_xml`, `mod_say_en`, `mod_tone_stream`, `mod_local_stream`, `mod_loopback`, `mod_recording`, `mod_spandsp` (fax if needed)
3. Use **mod_xml_curl** to pull dialplan, directory (extensions), and configuration from the Node.js backend -- this makes the PBX fully database-driven
4. Use **mod_event_socket** (ESL) for real-time event streaming to the backend (call events, BLF/presence, live monitoring)
5. Use **mod_cdr_pg_csv** or ESL to write CDRs directly to PostgreSQL
6. **Kamailio** stays as the WebSocket-to-SIP proxy for browser softphones (already in place via the `/wss` nginx location)

**Nginx additions needed:**
- WebSocket proxy for FreeSWITCH ESL (if exposing to backend)
- The existing `/wss` location for SIP.js already works via Kamailio -> FreeSWITCH

**Key architecture decision**: The Node.js backend talks to FreeSWITCH via ESL (Event Socket Library) using the `esl` npm package. FreeSWITCH fetches its configuration from the backend via `mod_xml_curl` HTTP requests. This eliminates the need to manually edit XML config files -- everything is managed through the web UI and stored in PostgreSQL.

### 3.2 Database Schema (Migration 034)

```
-- Migration 034: FreeSWITCH PBX Module

-- SIP Extensions (replace the simple agents.sip_extension column)
CREATE TABLE pbx_extensions (
  id SERIAL PRIMARY KEY,
  extension VARCHAR(20) NOT NULL UNIQUE,
  password VARCHAR(100) NOT NULL,             -- SIP auth password (stored hashed or encrypted)
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  display_name VARCHAR(200),
  voicemail_enabled BOOLEAN DEFAULT TRUE,
  voicemail_pin VARCHAR(10),
  voicemail_email VARCHAR(255),               -- email notifications for voicemail
  call_timeout INTEGER DEFAULT 30,            -- ring timeout seconds
  forward_busy VARCHAR(50),                   -- forward-on-busy destination
  forward_noanswer VARCHAR(50),               -- forward-on-no-answer
  forward_unavailable VARCHAR(50),
  do_not_disturb BOOLEAN DEFAULT FALSE,
  call_recording VARCHAR(20) DEFAULT 'none' CHECK (call_recording IN ('none','inbound','outbound','all')),
  max_concurrent_calls INTEGER DEFAULT 2,
  outbound_caller_id VARCHAR(50),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ring Groups
CREATE TABLE pbx_ring_groups (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  extension VARCHAR(20) NOT NULL UNIQUE,       -- ring group dial number
  strategy VARCHAR(20) DEFAULT 'simultaneous' CHECK (strategy IN ('simultaneous','sequence','random','round_robin')),
  ring_timeout INTEGER DEFAULT 30,
  caller_id_prefix VARCHAR(20),
  forward_destination VARCHAR(50),             -- where to go if no answer
  forward_enabled BOOLEAN DEFAULT FALSE,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pbx_ring_group_members (
  ring_group_id INTEGER NOT NULL REFERENCES pbx_ring_groups(id) ON DELETE CASCADE,
  extension_id INTEGER NOT NULL REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0,
  delay_seconds INTEGER DEFAULT 0,
  PRIMARY KEY (ring_group_id, extension_id)
);

-- IVR Menus (auto attendant)
CREATE TABLE pbx_ivr_menus (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  extension VARCHAR(20) NOT NULL UNIQUE,
  greet_long_file VARCHAR(500),                -- path to greeting audio
  greet_short_file VARCHAR(500),
  timeout INTEGER DEFAULT 5000,                -- ms
  inter_digit_timeout INTEGER DEFAULT 2000,
  max_failures INTEGER DEFAULT 3,
  max_timeouts INTEGER DEFAULT 3,
  digit_len INTEGER DEFAULT 4,
  direct_dial BOOLEAN DEFAULT FALSE,           -- allow dialing extension directly
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pbx_ivr_menu_options (
  id SERIAL PRIMARY KEY,
  ivr_menu_id INTEGER NOT NULL REFERENCES pbx_ivr_menus(id) ON DELETE CASCADE,
  digit VARCHAR(5) NOT NULL,                   -- '1', '2', ..., '*', '#'
  action VARCHAR(50) NOT NULL,                 -- 'transfer', 'ivr', 'voicemail', 'ring_group', 'queue', 'hangup'
  destination VARCHAR(100) NOT NULL,           -- extension number or menu ID
  sort_order INTEGER DEFAULT 0,
  UNIQUE(ivr_menu_id, digit)
);

-- Call Queues (ACD)
CREATE TABLE pbx_call_queues (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  extension VARCHAR(20) NOT NULL UNIQUE,
  strategy VARCHAR(30) DEFAULT 'ring_all' CHECK (strategy IN ('ring_all','longest_idle_agent','round_robin','top_down','agent_with_least_talk_time','random','sequentially_by_agent_order')),
  moh_sound VARCHAR(500),                      -- music on hold
  max_wait_time INTEGER DEFAULT 300,           -- seconds
  max_callers INTEGER DEFAULT 20,
  timeout_action VARCHAR(50),                  -- where to route on timeout
  timeout_destination VARCHAR(100),
  announce_frequency INTEGER DEFAULT 30,       -- position announcement interval
  announce_sound VARCHAR(500),
  record_calls BOOLEAN DEFAULT FALSE,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pbx_call_queue_agents (
  queue_id INTEGER NOT NULL REFERENCES pbx_call_queues(id) ON DELETE CASCADE,
  extension_id INTEGER NOT NULL REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  tier INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  PRIMARY KEY (queue_id, extension_id)
);

-- SIP Trunks
CREATE TABLE pbx_sip_trunks (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  hostname VARCHAR(255) NOT NULL,
  port INTEGER DEFAULT 5060,
  transport VARCHAR(10) DEFAULT 'udp' CHECK (transport IN ('udp','tcp','tls')),
  username VARCHAR(100),
  password VARCHAR(200),
  register BOOLEAN DEFAULT FALSE,
  outbound_proxy VARCHAR(255),
  caller_id_in_from BOOLEAN DEFAULT TRUE,
  from_user VARCHAR(100),
  from_domain VARCHAR(255),
  channels INTEGER DEFAULT 0,                  -- 0 = unlimited
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Outbound Routes (trunk selection by pattern)
CREATE TABLE pbx_outbound_routes (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  trunk_id INTEGER NOT NULL REFERENCES pbx_sip_trunks(id) ON DELETE CASCADE,
  pattern VARCHAR(100) NOT NULL,               -- regex or prefix match, e.g. '^1\d{10}$'
  prefix_strip INTEGER DEFAULT 0,
  prefix_add VARCHAR(20),
  sort_order INTEGER DEFAULT 0,
  enabled BOOLEAN DEFAULT TRUE
);

-- Time Conditions
CREATE TABLE pbx_time_conditions (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  extension VARCHAR(20) UNIQUE,
  time_zone VARCHAR(50) DEFAULT 'America/New_York',
  conditions JSONB NOT NULL DEFAULT '[]',      -- [{wday:'1-5', hour:'9-17'}]
  match_destination VARCHAR(100),              -- route when matched
  nomatch_destination VARCHAR(100),            -- route when not matched
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Conference Bridges
CREATE TABLE pbx_conferences (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  extension VARCHAR(20) NOT NULL UNIQUE,
  moderator_pin VARCHAR(20),
  participant_pin VARCHAR(20),
  max_members INTEGER DEFAULT 20,
  record BOOLEAN DEFAULT FALSE,
  moh_sound VARCHAR(500),
  announce_count BOOLEAN DEFAULT TRUE,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Call Detail Records (CDR) -- replaces/extends existing call_logs
CREATE TABLE pbx_cdr (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_uuid VARCHAR(100) UNIQUE,
  caller_id_name VARCHAR(200),
  caller_id_number VARCHAR(50),
  destination_number VARCHAR(50),
  direction VARCHAR(10) CHECK (direction IN ('inbound','outbound','local')),
  context VARCHAR(50),
  start_stamp TIMESTAMPTZ,
  answer_stamp TIMESTAMPTZ,
  end_stamp TIMESTAMPTZ,
  duration INTEGER,                            -- total seconds
  billsec INTEGER,                             -- billable seconds (answered)
  hangup_cause VARCHAR(100),
  bridge_uuid VARCHAR(100),
  extension_id INTEGER REFERENCES pbx_extensions(id) ON DELETE SET NULL,
  agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  recording_file VARCHAR(500),
  recording_duration INTEGER,
  sip_trunk_id INTEGER REFERENCES pbx_sip_trunks(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Voicemail messages
CREATE TABLE pbx_voicemails (
  id SERIAL PRIMARY KEY,
  extension_id INTEGER NOT NULL REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  caller_id_name VARCHAR(200),
  caller_id_number VARCHAR(50),
  duration INTEGER,
  file_path VARCHAR(500) NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  transcription TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- BLF / Presence (live state -- updated via ESL events)
CREATE TABLE pbx_extension_status (
  extension_id INTEGER PRIMARY KEY REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  status VARCHAR(30) DEFAULT 'available' CHECK (status IN ('available','on_call','ringing','dnd','unavailable','offline')),
  active_call_uuid VARCHAR(100),
  talking_to VARCHAR(50),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Dialplan entries (for custom rules beyond the standard IVR/RG/Queue)
CREATE TABLE pbx_dialplan_entries (
  id SERIAL PRIMARY KEY,
  context VARCHAR(50) DEFAULT 'default',
  name VARCHAR(200) NOT NULL,
  conditions JSONB NOT NULL,                   -- [{field:'destination_number', expression:'^100$'}]
  actions JSONB NOT NULL,                      -- [{application:'bridge', data:'user/100@...'}]
  sort_order INTEGER DEFAULT 0,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_pbx_extensions_agent ON pbx_extensions(agent_id);
CREATE INDEX idx_pbx_cdr_start ON pbx_cdr(start_stamp DESC);
CREATE INDEX idx_pbx_cdr_caller ON pbx_cdr(caller_id_number);
CREATE INDEX idx_pbx_cdr_dest ON pbx_cdr(destination_number);
CREATE INDEX idx_pbx_cdr_extension ON pbx_cdr(extension_id);
CREATE INDEX idx_pbx_cdr_agent ON pbx_cdr(agent_id);
CREATE INDEX idx_pbx_cdr_direction ON pbx_cdr(direction);
CREATE INDEX idx_pbx_voicemails_ext ON pbx_voicemails(extension_id);
CREATE INDEX idx_pbx_voicemails_read ON pbx_voicemails(is_read);
```

### 3.3 Backend Architecture

**New backend files:**

- `backend/src/services/freeswitchESL.js` -- ESL (Event Socket Library) connection manager. Uses `modesl` or `esl` npm package. Maintains a persistent TCP connection to FreeSWITCH on port 8021. Listens for events: `CHANNEL_CREATE`, `CHANNEL_ANSWER`, `CHANNEL_HANGUP_COMPLETE`, `CHANNEL_BRIDGE`, `CUSTOM sofia::register`, etc. Pushes real-time updates to the frontend via SSE (Server-Sent Events) on `/api/pbx/events`.
- `backend/src/services/freeswitchXmlCurl.js` -- Handles XML curl requests from FreeSWITCH. Three endpoints: directory (returns extension auth XML), dialplan (returns routing XML), and configuration (returns module config XML). All data pulled from PostgreSQL.
- `backend/src/controllers/pbx.controller.js` -- REST API controller for PBX management
- `backend/src/routes/pbx.routes.js` -- mounted at `/api/pbx`

**API Routes:**

```
-- FreeSWITCH XML curl callbacks (unauthenticated, IP-restricted)
POST   /api/pbx/xml-curl/directory         -- extension lookup
POST   /api/pbx/xml-curl/dialplan          -- dialplan fetch
POST   /api/pbx/xml-curl/configuration     -- module config

-- SSE for real-time events
GET    /api/pbx/events                     -- SSE stream (BLF, call events)

-- Extensions
GET    /api/pbx/extensions                 -- list all
POST   /api/pbx/extensions                 -- create extension
GET    /api/pbx/extensions/:id             -- detail
PATCH  /api/pbx/extensions/:id             -- update
DELETE /api/pbx/extensions/:id             -- delete
GET    /api/pbx/extensions/status          -- BLF/presence for all extensions

-- Ring Groups
GET    /api/pbx/ring-groups                -- list
POST   /api/pbx/ring-groups               -- create
GET    /api/pbx/ring-groups/:id           -- detail with members
PATCH  /api/pbx/ring-groups/:id           -- update
DELETE /api/pbx/ring-groups/:id           -- delete

-- IVR Menus
GET    /api/pbx/ivr-menus                  -- list
POST   /api/pbx/ivr-menus                 -- create
GET    /api/pbx/ivr-menus/:id             -- detail with options
PATCH  /api/pbx/ivr-menus/:id             -- update
DELETE /api/pbx/ivr-menus/:id             -- delete

-- Call Queues
GET    /api/pbx/queues                     -- list
POST   /api/pbx/queues                    -- create
GET    /api/pbx/queues/:id                -- detail with agents
PATCH  /api/pbx/queues/:id               -- update
DELETE /api/pbx/queues/:id               -- delete

-- SIP Trunks
GET    /api/pbx/trunks                     -- list
POST   /api/pbx/trunks                    -- create
PATCH  /api/pbx/trunks/:id               -- update
DELETE /api/pbx/trunks/:id               -- delete

-- Outbound Routes
GET    /api/pbx/outbound-routes            -- list
POST   /api/pbx/outbound-routes           -- create
PATCH  /api/pbx/outbound-routes/:id       -- update
DELETE /api/pbx/outbound-routes/:id       -- delete

-- Time Conditions
GET    /api/pbx/time-conditions            -- list
POST   /api/pbx/time-conditions           -- create
PATCH  /api/pbx/time-conditions/:id       -- update
DELETE /api/pbx/time-conditions/:id       -- delete

-- Conferences
GET    /api/pbx/conferences                -- list
POST   /api/pbx/conferences               -- create
PATCH  /api/pbx/conferences/:id           -- update
DELETE /api/pbx/conferences/:id           -- delete

-- CDR / Call Detail Records
GET    /api/pbx/cdr                        -- list with filters (date range, direction, extension, number)
GET    /api/pbx/cdr/:id                   -- detail
GET    /api/pbx/cdr/stats                 -- aggregate stats for reports

-- Voicemail
GET    /api/pbx/voicemail                  -- list for current agent's extension
GET    /api/pbx/voicemail/:id             -- detail
PATCH  /api/pbx/voicemail/:id             -- mark read/unread
DELETE /api/pbx/voicemail/:id             -- delete
GET    /api/pbx/voicemail/:id/audio       -- stream audio file

-- Recordings
GET    /api/pbx/recordings                 -- list recordings
GET    /api/pbx/recordings/:id/audio       -- stream recording file
DELETE /api/pbx/recordings/:id            -- delete recording

-- Live call control (via ESL)
POST   /api/pbx/calls/originate            -- originate call from extension
POST   /api/pbx/calls/:uuid/hangup        -- hang up call
POST   /api/pbx/calls/:uuid/transfer      -- transfer call
POST   /api/pbx/calls/:uuid/hold          -- hold/unhold
POST   /api/pbx/calls/:uuid/eavesdrop     -- supervisor eavesdrop/whisper/barge
GET    /api/pbx/calls/active               -- list active calls (live monitoring)

-- Dialplan
GET    /api/pbx/dialplan                   -- list custom entries
POST   /api/pbx/dialplan                  -- create entry
PATCH  /api/pbx/dialplan/:id             -- update
DELETE /api/pbx/dialplan/:id             -- delete

-- Audio files (MOH, IVR prompts)
GET    /api/pbx/audio                      -- list uploaded audio files
POST   /api/pbx/audio                     -- upload audio file
DELETE /api/pbx/audio/:id                -- delete
```

### 3.4 Frontend Pages and Components

**Pages** (under `frontend/src/pages/pbx/`):
- `PbxDashboardPage.jsx` -- live BLF panel, active calls monitor, quick stats (total calls today, avg duration, missed calls)
- `ExtensionsPage.jsx` -- CRUD extensions table
- `RingGroupsPage.jsx` -- CRUD ring groups with member management
- `IvrMenusPage.jsx` -- IVR builder (visual tree or form-based)
- `CallQueuesPage.jsx` -- ACD queue management
- `SipTrunksPage.jsx` -- trunk configuration
- `OutboundRoutesPage.jsx` -- outbound routing rules
- `TimeConditionsPage.jsx` -- time-of-day routing
- `ConferencesPage.jsx` -- conference bridge management
- `CdrPage.jsx` -- CDR browser with search, filters, export
- `VoicemailPage.jsx` -- voicemail inbox (play, download, delete)
- `RecordingsPage.jsx` -- call recordings browser
- `LiveMonitorPage.jsx` -- real-time call monitoring (eavesdrop, whisper, barge buttons)
- `DialplanPage.jsx` -- advanced dialplan editor

**Components** (under `frontend/src/components/pbx/`):
- `BlfPanel.jsx` -- grid of extension status indicators (green/red/yellow/gray)
- `BlfExtensionCard.jsx` -- individual extension presence card
- `ActiveCallsTable.jsx` -- live calls with actions
- `CdrTable.jsx` -- CDR data table with recording playback
- `AudioPlayer.jsx` -- inline audio player for recordings/voicemail
- `IvrTreeBuilder.jsx` -- visual IVR menu builder
- `ExtensionForm.jsx` -- create/edit extension form
- `TrunkForm.jsx`
- `QueueAgentManager.jsx` -- assign agents to queue with tiers

**Update existing telephony infrastructure:**
- Update `frontend/src/lib/sipClient.js` to point registration at FreeSWITCH (via Kamailio) instead of 3CX
- Update `frontend/src/hooks/useSipRegistration.js` to fetch SIP credentials from the new `pbx_extensions` table
- Replace `backend/src/services/3cxApi.js` with `freeswitchESL.js`
- Update `backend/src/services/callNotifier.js` to consume ESL events instead of 3CX webhooks
- Deprecate/remove 3CX-specific settings from `settings` table

**API client**: `frontend/src/api/pbx.js`
**Store**: Update `frontend/src/store/telephonyStore.js` to add BLF data, active calls list

### 3.5 Navigation Integration

Add to sidebar `navItems`:
```js
{ path: '/pbx', icon: Phone, label: 'Phone System', roles: ['admin', 'super_admin'] }
```

For regular agents, the existing softphone widget and `/calls` page suffice. The PBX admin pages are for admin/super_admin only.

Add an admin section for PBX:
```js
{
  label: 'Phone System (PBX)',
  roles: ['admin', 'super_admin'],
  items: [
    { path: '/pbx', icon: LayoutDashboard, label: 'PBX Dashboard' },
    { path: '/pbx/extensions', icon: Phone, label: 'Extensions' },
    { path: '/pbx/ring-groups', icon: Users, label: 'Ring Groups' },
    { path: '/pbx/ivr', icon: GitBranch, label: 'IVR Menus' },
    { path: '/pbx/queues', icon: Filter, label: 'Call Queues' },
    { path: '/pbx/trunks', icon: Cable, label: 'SIP Trunks' },
    { path: '/pbx/outbound-routes', icon: ArrowUpRight, label: 'Outbound Routes' },
    { path: '/pbx/time-conditions', icon: Clock, label: 'Time Conditions' },
    { path: '/pbx/conferences', icon: Users, label: 'Conferences' },
    { path: '/pbx/cdr', icon: FileText, label: 'Call Records (CDR)' },
    { path: '/pbx/voicemail', icon: Voicemail, label: 'Voicemail' },
    { path: '/pbx/recordings', icon: Disc, label: 'Recordings' },
    { path: '/pbx/monitor', icon: Eye, label: 'Live Monitor' },
    { path: '/pbx/dialplan', icon: Settings, label: 'Dialplan' },
  ]
}
```

Non-admin agents get access to:
- `/calls` -- already exists, update to use `pbx_cdr` instead of `call_logs`
- `/voicemail` -- personal voicemail for their extension
- Softphone widget -- already exists, update to register with FreeSWITCH

---

## IMPLEMENTATION ORDER AND PHASES

### Phase 1: Project Management (Estimated: 3-4 weeks)
1. **Week 1**: Migration 032, backend CRUD for projects/sections/tasks, API client
2. **Week 2**: Projects list page, board view with drag-and-drop, task detail drawer
3. **Week 3**: List view, timeline/Gantt view, subtasks, dependencies, comments
4. **Week 4**: Activity feed, project settings, custom fields, polish, testing

### Phase 2: CRM (Estimated: 4-5 weeks)
1. **Week 1**: Migration 033, backend CRUD for contacts/companies/deals, pipelines/stages
2. **Week 2**: Contact/company pages, deal pipeline board (reuse board components from Phase 1)
3. **Week 3**: Activities/timeline, email templates, campaign system (leverage existing Outlook Graph API integration)
4. **Week 4**: Quotes/proposals, lead scoring engine, CRM dashboard with charts
5. **Week 5**: Reports/forecasting, CRM settings page, integration with helpdesk (link contacts to tickets), testing

### Phase 3: FreeSWITCH PBX (Estimated: 5-6 weeks)
1. **Week 1**: Install/configure FreeSWITCH on server, set up `mod_xml_curl`, `mod_event_socket`, `mod_cdr_pg_csv`. Migration 034.
2. **Week 2**: `freeswitchESL.js` service, `freeswitchXmlCurl.js` for dynamic config. Extension CRUD, SIP registration test.
3. **Week 3**: Ring groups, IVR menus, call queues, SIP trunks, outbound routes backend
4. **Week 4**: Frontend admin pages for all PBX entities. BLF panel. CDR viewer.
5. **Week 5**: Update existing softphone to register with FreeSWITCH. Voicemail page. Recordings page. Live call monitoring/eavesdrop.
6. **Week 6**: Time conditions, conference bridges, dialplan editor. Remove 3CX code. Full integration testing.

### Cross-Cutting Concerns (Ongoing)
- **Nginx config**: Add new domain `workspace.nourison.com` alongside existing `deskpro.nourison.net`, update SSL certs
- **PM2**: May need to increase instances or add a separate process for the ESL event listener (FreeSWITCH events need a persistent connection, incompatible with PM2 cluster mode where requests round-robin). Consider running ESL as a separate PM2 process.
- **New npm dependencies**: `@dnd-kit/core`, `@dnd-kit/sortable` (drag-and-drop), `modesl` (FreeSWITCH ESL), `recharts` or `chart.js` (CRM charts), possibly `gantt-task-react` or custom for timeline
- **Permissions**: All three modules need role-based access. Projects and CRM are available to all agents; PBX admin is admin+ only. Add new role checks in `authenticate` middleware or per-route guards.

---

## KEY ARCHITECTURAL DECISIONS

1. **Separate table namespaces**: `project_*` for PM, `crm_*` for CRM, `pbx_*` for PBX. Avoids name collisions and keeps migrations clean.

2. **Existing `tasks` table left untouched**: The helpdesk tasks system remains independent. A future enhancement could link `project_tasks` to helpdesk `tasks` if needed, but they serve different purposes.

3. **Existing `call_logs` table kept for backward compatibility**: `pbx_cdr` becomes the primary CDR table going forward. The old `call_logs` can be deprecated once FreeSWITCH is live.

4. **FreeSWITCH ESL as a separate PM2 process**: The ESL connection is a long-lived TCP socket that cannot be shared across PM2 cluster workers. Run it as `helpdesk-esl` in fork mode. It publishes events to Redis pub/sub, and the API workers subscribe to Redis to push SSE to connected clients.

5. **CRM email campaigns reuse the existing Outlook/Graph API integration**: The `backend/src/integrations/outlook/` service already handles sending emails via Microsoft Graph. The CRM campaign sender wraps this with batch sending and tracking pixel injection.

6. **Drag-and-drop shared between Project board and CRM deal pipeline**: Both use `@dnd-kit/core`. Build a generic `KanbanBoard` component used by both modules.

---

### Critical Files for Implementation

- `/home/jmallari/workspace/frontend/src/components/layout/Sidebar.jsx` - Navigation hub: must add new module entries (Projects, CRM, PBX) to navItems and adminSections arrays
- `/home/jmallari/workspace/frontend/src/router/index.jsx` - Route definitions: must add all new routes for the three modules with proper role guards
- `/home/jmallari/workspace/backend/server.js` - API mount point: must register new route files (`/api/projects`, `/api/crm`, `/api/pbx`) and initialize ESL service
- `/home/jmallari/workspace/backend/src/db/migrations/009_tasks_kb.sql` - Pattern reference: shows existing migration style (CREATE TABLE, indexes, triggers) to follow for migrations 032-034
- `/home/jmallari/workspace/frontend/src/lib/sipClient.js` - SIP client: must be updated to register with FreeSWITCH instead of 3CX, core integration point for Phase 3 telephony
