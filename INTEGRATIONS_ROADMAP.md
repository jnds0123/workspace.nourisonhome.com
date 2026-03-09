# Nourison IT Workspace — Integrations Roadmap

**Document Version:** 1.0
**Date:** 2026-03-06
**Status:** Planning

---

## 1. Overview

This document outlines the planned third-party integrations for the Nourison IT Workspace (DeskPro replacement). The goal is to connect the helpdesk with business tools used across the organization to streamline workflows, reduce manual data entry, and improve visibility.

---

## 2. Integration Architecture

### 2.1 Proposed Backend Structure

```
backend/src/
  integrations/
    hubspot/
      hubspot.service.js      # API client & business logic
      hubspot.controller.js   # Route handlers
      hubspot.routes.js       # Express routes
      hubspot.webhook.js      # Incoming webhook handler
    asana/
      asana.service.js
      asana.controller.js
      asana.routes.js
      asana.webhook.js
    salesforce/
      salesforce.service.js
      salesforce.controller.js
      salesforce.routes.js
      salesforce.webhook.js
    slack/
      slack.service.js
      slack.controller.js
      slack.routes.js
      slack.webhook.js
    outlook/
      outlook.service.js      # Graph API mail client (read, send, folders)
      outlook.controller.js   # Route handlers
      outlook.routes.js       # Express routes
    teams/
      (already partially exists as teamsNotifier.js)
    common/
      oauth.helper.js         # Shared OAuth2 flow helpers
      webhook.verify.js       # Webhook signature verification
      sync.queue.js           # Background sync job queue
```

### 2.2 Database Changes (New Tables)

| Table | Purpose |
|-------|---------|
| `integrations` | Stores enabled integrations, credentials (encrypted), status |
| `integration_mappings` | Maps helpdesk entities (tickets, users) to external IDs |
| `integration_sync_log` | Audit trail of sync events (direction, status, errors) |
| `integration_webhooks` | Registered webhook endpoints and secrets |

### 2.3 Frontend Changes

```
frontend/src/
  pages/admin/
    AdminIntegrationsPage.jsx     # List all integrations, enable/disable
    AdminIntegrationConfigPage.jsx # Per-integration settings (API keys, mapping rules)
  components/integrations/
    IntegrationCard.jsx            # Card UI for each integration
    IntegrationStatus.jsx          # Connection status indicator
    SyncLogTable.jsx               # View sync history
    FieldMappingEditor.jsx         # Map helpdesk fields to external fields
```

---

## 3. Integrations

### 3.1 HubSpot (CRM)

**Priority:** High
**API:** HubSpot REST API v3 + OAuth2

| Feature | Direction | Description |
|---------|-----------|-------------|
| Contact sync | HubSpot -> Workspace | Auto-populate ticket requester info from HubSpot contacts |
| Company sync | HubSpot -> Workspace | Link organizations to HubSpot companies |
| Ticket -> Activity | Workspace -> HubSpot | Log helpdesk ticket activity on HubSpot contact timeline |
| Deal context | HubSpot -> Workspace | Show active deals/subscriptions on ticket sidebar |
| Webhook events | Bidirectional | Contact updated, deal stage changed triggers |

**Auth:** OAuth2 (app install flow) or private app token
**Env vars:** `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET`, `HUBSPOT_ACCESS_TOKEN`

---

### 3.2 Asana (Project Management)

**Priority:** High
**API:** Asana REST API v1 + OAuth2 / PAT

| Feature | Direction | Description |
|---------|-----------|-------------|
| Create task from ticket | Workspace -> Asana | Agents can create an Asana task linked to a ticket |
| Status sync | Bidirectional | Asana task completion updates ticket; ticket closure completes Asana task |
| Project mapping | Config | Map helpdesk departments/queues to Asana projects |
| Comments sync | Bidirectional | Ticket notes sync as Asana task comments and vice versa |
| Webhook events | Asana -> Workspace | Task status changes, new comments |

**Auth:** OAuth2 or Personal Access Token
**Env vars:** `ASANA_CLIENT_ID`, `ASANA_CLIENT_SECRET`, `ASANA_ACCESS_TOKEN`

---

### 3.3 Salesforce (CRM / Sales)

**Priority:** Medium
**API:** Salesforce REST API + OAuth2 (Web Server Flow)

| Feature | Direction | Description |
|---------|-----------|-------------|
| Contact/Account sync | Salesforce -> Workspace | Auto-populate requester info from Salesforce contacts/accounts |
| Case creation | Workspace -> Salesforce | Create Salesforce cases from helpdesk tickets |
| Case status sync | Bidirectional | Salesforce case updates reflect on ticket; ticket closure updates case |
| Opportunity context | Salesforce -> Workspace | Show active opportunities/contracts on ticket sidebar |
| Activity logging | Workspace -> Salesforce | Log ticket interactions as Salesforce activities |
| Webhook events | Salesforce -> Workspace | Outbound messages via Salesforce Workflow Rules or Platform Events |

**Auth:** OAuth2 (Connected App — Web Server Flow)
**Env vars:** `SALESFORCE_CLIENT_ID`, `SALESFORCE_CLIENT_SECRET`, `SALESFORCE_LOGIN_URL`, `SALESFORCE_REDIRECT_URI`

---

### 3.4 Slack (Communication)

**Priority:** Medium
**API:** Slack Web API + Events API

| Feature | Direction | Description |
|---------|-----------|-------------|
| Ticket notifications | Workspace -> Slack | Post to channel when ticket created/updated/escalated |
| Create ticket from Slack | Slack -> Workspace | Slash command or message action to create a ticket |
| Thread sync | Bidirectional | Slack thread replies become ticket messages |
| Agent alerts | Workspace -> Slack | DM agents on assignment, SLA breach |
| Status updates | Workspace -> Slack | Ticket resolved/closed notifications |

**Auth:** Slack App (Bot token + Event subscriptions)
**Env vars:** `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_APP_ID`

---

### 3.5 Microsoft Teams (Communication)

**Priority:** High (already partially implemented via teamsNotifier.js)
**API:** Microsoft Graph API + Bot Framework

| Feature | Direction | Description |
|---------|-----------|-------------|
| Ticket notifications | Workspace -> Teams | Adaptive cards in Teams channels |
| Create ticket from Teams | Teams -> Workspace | Bot command or message extension |
| Agent alerts | Workspace -> Teams | DM agents on assignment |
| Approval workflows | Bidirectional | Approve/reject actions directly in Teams |

**Auth:** Azure AD app registration (already in place)
**Env vars:** `TEAMS_BOT_ID`, `TEAMS_BOT_SECRET`, existing Azure AD vars

---

### 3.6 Outlook Webmail (Email Client)

**Priority:** High (foundation already exists via emailIngestion.js)
**API:** Microsoft Graph API v1.0 (Mail endpoints)

| Feature | Direction | Description |
|---------|-----------|-------------|
| Inbox view | Graph -> Workspace | Browse inbox, sent, drafts, and custom folders per shared mailbox |
| Read emails | Graph -> Workspace | View full email with HTML rendering, inline images, and attachments |
| Compose & send | Workspace -> Graph | Compose new emails with rich text editor, attachments, CC/BCC |
| Reply / Reply All / Forward | Workspace -> Graph | Reply to emails directly from Workspace, maintaining thread |
| Send from ticket | Workspace -> Graph | Send email replies to requester from ticket detail page |
| Folder management | Bidirectional | Create, rename, move emails between folders |
| Search | Graph -> Workspace | Full-text search across mailbox messages |
| Signature management | Config | Per-agent or per-channel email signatures |
| Email templates | Config | Predefined response templates for common replies |
| Shared mailbox support | Config | Multiple shared mailboxes (e.g., support@, info@, billing@) |

**Auth:** Azure AD (already in place — extend with `Mail.Send`, `Mail.ReadWrite` permissions)
**Existing code:** `backend/src/services/emailIngestion.js` (polling + ticket creation), `email_channels` table
**Env vars:** Uses existing Azure AD credentials (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`)

**Frontend components:**
```
frontend/src/
  pages/
    MailboxPage.jsx              # Main email client view (inbox, folders, reading pane)
    ComposeEmailPage.jsx         # New email composition
  components/mail/
    MailboxSidebar.jsx           # Folder tree (Inbox, Sent, Drafts, custom)
    EmailList.jsx                # Email list with preview, search, pagination
    EmailViewer.jsx              # Full email render (HTML safe, inline images)
    ComposeEditor.jsx            # Rich text editor with attachments
    SignatureEditor.jsx          # Manage email signatures
```

---

### 3.7 3CX (Phone System)

**Priority:** High (already in progress)
**API:** 3CX API + Call Control API

| Feature | Direction | Description |
|---------|-----------|-------------|
| Call logging | 3CX -> Workspace | Auto-log calls as ticket activities |
| Click-to-call | Workspace -> 3CX | Initiate calls from ticket/contact |
| Caller lookup | 3CX -> Workspace | Screen pop with caller's open tickets |
| Call recording link | 3CX -> Workspace | Attach recording URL to ticket |

**Existing files:** `backend/src/services/3cxApi.js`, `calls.controller.js`, `calls.routes.js`
**Status:** Partially implemented

---

## 4. Implementation Phases

> **Team:** Solo developer + AI assistant (Claude)
> **Total estimated duration:** 13-17 weeks
> **Recommended start order:** Foundation -> Outlook -> Teams/3CX -> HubSpot/Asana -> Salesforce/Slack -> Polish
> Phases are ordered by existing code leverage and daily agent impact.

### Phase 1 — Foundation (Week 1)
**Estimated effort:** 1 week | **Risk:** Low
**Rationale:** Migration patterns and admin page patterns already established in codebase. Scaffold and go.

- [ ] Create `integrations` database migration (tables listed in 2.2)
- [ ] Build integration framework (`common/` helpers: OAuth, webhook verify, sync queue)
- [ ] Build Admin Integrations UI (list, enable/disable, configure)
- [ ] Encrypted credential storage for API keys/tokens

### Phase 2 — Outlook Webmail (Week 2-4)
**Estimated effort:** 2-3 weeks | **Risk:** Low-Medium
**Rationale:** Highest agent productivity win. Graph API auth and email ingestion already exist — extend, don't rebuild. The bulk of the work is the frontend email client UI.

- [ ] Add `Mail.Send` and `Mail.ReadWrite` permissions to Azure AD app
- [ ] Build Graph API mail service (list messages, get message, send, reply, forward)
- [ ] Build folder listing and navigation endpoints
- [ ] Build MailboxPage UI with folder sidebar, email list, and reading pane
- [ ] Build ComposeEditor with rich text, attachments, CC/BCC
- [ ] Reply / Reply All / Forward from email viewer
- [ ] Send-from-ticket integration on TicketDetailPage
- [ ] Email search endpoint and UI
- [ ] Signature management (per-agent and per-channel)
- [ ] Email templates for common responses

### Phase 3 — Teams Enhancement + 3CX Completion (Week 5-6)
**Estimated effort:** 1-2 weeks | **Risk:** Low
**Rationale:** Both have partial implementations already. Teams notifier exists, 3CX service/routes exist. Finish what's started before adding new integrations.

- [ ] Extend existing Teams notifier to full bot integration
- [ ] Teams adaptive cards with action buttons
- [ ] Complete 3CX call logging and screen pop
- [ ] Click-to-call from ticket detail

### Phase 4 — HubSpot + Asana (Week 7-10)
**Estimated effort:** 3-4 weeks | **Risk:** Medium
**Rationale:** Two entirely new integrations from scratch. OAuth flows, API clients, bidirectional sync, webhook handlers, and UI components all need building. HubSpot API is well-documented; Asana webhooks require careful handling.

- [ ] HubSpot OAuth2 flow and connection test
- [ ] HubSpot contact/company sync (inbound)
- [ ] HubSpot ticket activity logging (outbound)
- [ ] HubSpot webhook handler
- [ ] Asana OAuth2 flow and connection test
- [ ] Asana task creation from ticket
- [ ] Asana bidirectional status sync
- [ ] Asana webhook handler and comment sync

### Phase 5 — Salesforce + Slack (Week 11-14)
**Estimated effort:** 3-4 weeks | **Risk:** Medium-High
**Rationale:** Salesforce API is the most complex integration (SOQL queries, bulk API, metadata). Slack is straightforward but requires Slack app review if distributed. Both are new from scratch.

- [ ] Salesforce Connected App setup and OAuth2 flow
- [ ] Salesforce contact/account sync (inbound)
- [ ] Salesforce case creation and bidirectional status sync
- [ ] Salesforce activity logging (outbound)
- [ ] Slack app setup and ticket notification channels
- [ ] Slack slash command for ticket creation
- [ ] Slack thread-to-ticket sync

### Phase 6 — Polish + Admin Controls (Week 15-17)
**Estimated effort:** 1-2 weeks | **Risk:** Low
**Rationale:** Cross-cutting concerns that improve all integrations. Can be partially done during earlier phases as patterns emerge.

- [ ] Field mapping editor (map helpdesk fields to external fields)
- [ ] Sync log viewer and error reporting
- [ ] Per-integration toggle and health check dashboard
- [ ] Rate limiting and retry logic for all integrations
- [ ] Documentation and agent training materials

---

## 4.1 Timeline Summary

| Phase | Integration | Weeks | Effort | Risk | Existing Code |
|-------|------------|-------|--------|------|---------------|
| 1 | Foundation | 1 | 1 week | Low | Migration + admin patterns |
| 2 | Outlook Webmail | 2-4 | 2-3 weeks | Low-Med | Graph API auth, emailIngestion.js |
| 3 | Teams + 3CX | 5-6 | 1-2 weeks | Low | teamsNotifier.js, 3cxApi.js |
| 4 | HubSpot + Asana | 7-10 | 3-4 weeks | Medium | None (new) |
| 5 | Salesforce + Slack | 11-14 | 3-4 weeks | Med-High | None (new) |
| 6 | Polish | 15-17 | 1-2 weeks | Low | Built during phases 1-5 |
| | **Total** | | **13-17 weeks** | | |

**Best case:** 13 weeks (~3 months)
**Realistic case:** 15 weeks (~3.5 months)
**Worst case:** 17 weeks (~4 months) — accounts for external blockers (API access, app approvals, credential delays)

---

## 5. Shared Requirements

| Requirement | Details |
|-------------|---------|
| **Auth** | All OAuth tokens stored encrypted in DB; refresh handled automatically |
| **Webhooks** | Signature verification on all incoming webhooks; replay protection |
| **Sync** | Background job queue (node-cron or Bull) for retries and batch sync |
| **Logging** | All sync events logged to `integration_sync_log` for auditing |
| **Error handling** | Graceful degradation — integration failure must not break core helpdesk |
| **Rate limits** | Respect API rate limits; exponential backoff on 429 responses |
| **Admin UI** | Enable/disable per integration; test connection button; view sync status |
| **Permissions** | Only admin role can configure integrations |

---

## 6. Environment Variables Summary

```env
# HubSpot
HUBSPOT_CLIENT_ID=
HUBSPOT_CLIENT_SECRET=
HUBSPOT_ACCESS_TOKEN=

# Asana
ASANA_CLIENT_ID=
ASANA_CLIENT_SECRET=
ASANA_ACCESS_TOKEN=

# Salesforce
SALESFORCE_CLIENT_ID=
SALESFORCE_CLIENT_SECRET=
SALESFORCE_LOGIN_URL=
SALESFORCE_REDIRECT_URI=

# Slack
SLACK_BOT_TOKEN=
SLACK_SIGNING_SECRET=
SLACK_APP_ID=

# Teams (extend existing)
TEAMS_BOT_ID=
TEAMS_BOT_SECRET=

# 3CX (existing)
CX3_API_URL=
CX3_API_KEY=
```

---

## 7. Open Questions

1. Which HubSpot instance/portal will be used? (needed for OAuth app setup)
2. Asana — which workspace and projects should map to which departments?
3. Salesforce — which org (Production/Sandbox)? Which objects to sync (Contacts, Accounts, Cases, Opportunities)?
4. Slack — dedicated channel per department or single helpdesk channel?
5. Teams — which teams/channels for notifications?
6. Outlook — which shared mailboxes should be available? (e.g., support@, info@, billing@)
7. Outlook — should agents see only their assigned mailboxes or all shared mailboxes?
8. Priority order if timeline is compressed — which integrations are must-have vs. nice-to-have?

---

## 8. Dependencies

- Node.js packages needed: `@hubspot/api-client`, `asana`, `jsforce` (Salesforce), `@slack/web-api`, `@slack/events-api`, `botbuilder` (Teams), `bull` or `node-cron` (job queue)
- Azure AD app registration updates: add `Mail.Send`, `Mail.ReadWrite` permissions (for Outlook webmail) and Bot registration (for Teams)
- Frontend: rich text editor package (e.g., `@tiptap/react` or `react-quill`) for email compose
- Frontend: HTML email sanitizer (e.g., `dompurify`) for safe email rendering
- External admin access to HubSpot, Asana, Salesforce, Slack workspaces for app creation/OAuth setup
