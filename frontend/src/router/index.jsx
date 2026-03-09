import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { AppShell } from '../components/layout/AppShell';

// ─── Pages ────────────────────────────────────────────────────────────────────
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { AllTicketsPage } from '../pages/AllTicketsPage';
import { NewTicketPage } from '../pages/NewTicketPage';
import { TicketDetailPage } from '../pages/TicketDetailPage';
import { TasksPage } from '../pages/TasksPage';
import { ReportsPage } from '../pages/ReportsPage';
import { KnowledgeBasePage } from '../pages/KnowledgeBasePage';
import { CallLogPanel } from '../components/calls/CallLogPanel';
import { CAMSPage } from '../pages/CAMSPage';
import { ProjectsPage } from '../pages/ProjectsPage';
import { ProjectDetailPage } from '../pages/ProjectDetailPage';
import { MailboxPage } from '../pages/MailboxPage';
import { CRMContactsPage } from '../pages/CRMContactsPage';
import { CRMCompaniesPage } from '../pages/CRMCompaniesPage';
import { CRMDealsPage } from '../pages/CRMDealsPage';
import { CRMDetailPage } from '../pages/CRMDetailPage';
import { PBXDashboardPage } from '../pages/PBXDashboardPage';
import { PBXExtensionsPage } from '../pages/PBXExtensionsPage';
import { PBXQueuesPage } from '../pages/PBXQueuesPage';
import { PBXRingGroupsPage } from '../pages/PBXRingGroupsPage';
import { PBXIVRPage } from '../pages/PBXIVRPage';
import { PBXCDRPage } from '../pages/PBXCDRPage';

// ─── Admin — original pages ───────────────────────────────────────────────────
import { AdminAgentsPage } from '../pages/admin/AdminAgentsPage';
import {
  AdminStatusesPage,
  AdminUrgencyPage,
  AdminLabelsPage,
  AdminDepartmentsPage,
  AdminFieldsPage,
} from '../pages/admin/AdminConfigPage';
import { AdminIntegrationsPage } from '../pages/admin/AdminIntegrationsPage';
import { AdminQueuesPage } from '../pages/admin/AdminQueuesPage';
import { AdminMacrosPage } from '../pages/admin/AdminMacrosPage';
import { AdminSnippetsPage } from '../pages/admin/AdminSnippetsPage';
import { AdminSLAsPage } from '../pages/admin/AdminSLAsPage';
import { AdminAutomationsPage } from '../pages/admin/AdminAutomationsPage';

import { AdminGeoIPPage } from '../pages/admin/AdminGeoIPPage';

// ─── Admin — extended pages (DeskPro parity) ─────────────────────────────────
import {
  AdminTeamsPage,
  AdminPermissionGroupsPage,
  AdminEscalationsPage,
  AdminBusinessHoursPage,
  AdminVacationSetsPage,
  AdminRoundRobinPage,
  AdminRoutingPage,
  AdminTicketTemplatesPage,
  AdminTicketListsPage,
  AdminSatisfactionPage,
  AdminSnippetCategoriesPage,
  AdminProblemsPage,
  AdminDeflectionPage,
  AdminApprovalsPage,
  AdminEmailChannelsPage,
  AdminEmailNotificationsPage,
  AdminAuditLogPage,
  AdminAppsPage,
  AdminWidgetsPage,
  AdminSlackTeamsPage,
  AdminGoogleAnalyticsPage,
  AdminInboundWebhooksPage,
  AdminApiKeysPage,
  AdminOAuthPage,
  AdminScimTokensPage,
  AdminZapierPage,
  AdminSystemIssuesPage,
} from '../pages/admin/AdminExtendedPages';
import { AdminApiLogsPage } from '../pages/admin/AdminApiLogsPage';
import { AdminSystemHealthPage } from '../pages/admin/AdminSystemHealthPage';

// ─── Role-based route wrappers ───────────────────────────────────────────────
// Supervisor+: supervisor, admin, super_admin
function SupervisorRoute({ children }) {
  return <ProtectedRoute roles={['supervisor', 'admin', 'super_admin']}>{children}</ProtectedRoute>;
}
// Admin+: admin, super_admin
function AdminRoute({ children }) {
  return <ProtectedRoute roles={['admin', 'super_admin']}>{children}</ProtectedRoute>;
}
// Super_admin only
function SuperAdminRoute({ children }) {
  return <ProtectedRoute superAdminOnly>{children}</ProtectedRoute>;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<Navigate to="/" replace />} />

          {/* CAMS terminal — full screen, opens in new window */}
          <Route path="/cams" element={<ProtectedRoute><CAMSPage /></ProtectedRoute>} />

          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            {/* ── Main navigation (all roles) ── */}
            <Route path="/" element={<DashboardPage />} />
            <Route path="/tickets" element={<AllTicketsPage />} />
            <Route path="/tickets/new" element={<NewTicketPage />} />
            <Route path="/tickets/:id" element={<TicketDetailPage />} />
            <Route path="/my-tickets" element={<AllTicketsPage myTicketsOnly />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/reports" element={<SupervisorRoute><ReportsPage /></SupervisorRoute>} />
            <Route path="/kb" element={<KnowledgeBasePage />} />
            <Route path="/calls" element={<CallLogPanel />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route path="/mailbox" element={<MailboxPage />} />
            <Route path="/crm/contacts" element={<CRMContactsPage />} />
            <Route path="/crm/companies" element={<CRMCompaniesPage />} />
            <Route path="/crm/deals" element={<CRMDealsPage />} />
            <Route path="/crm/:type/:id" element={<CRMDetailPage />} />

            {/* ── PBX / Phone System ── */}
            <Route path="/pbx" element={<AdminRoute><PBXDashboardPage /></AdminRoute>} />
            <Route path="/pbx/extensions" element={<SuperAdminRoute><PBXExtensionsPage /></SuperAdminRoute>} />
            <Route path="/pbx/queues" element={<SuperAdminRoute><PBXQueuesPage /></SuperAdminRoute>} />
            <Route path="/pbx/ring-groups" element={<SuperAdminRoute><PBXRingGroupsPage /></SuperAdminRoute>} />
            <Route path="/pbx/ivr" element={<SuperAdminRoute><PBXIVRPage /></SuperAdminRoute>} />
            <Route path="/pbx/cdr" element={<AdminRoute><PBXCDRPage /></AdminRoute>} />

            {/* ── Agents section (supervisor+) ── */}
            <Route path="/admin/agents" element={<SupervisorRoute><AdminAgentsPage /></SupervisorRoute>} />
            <Route path="/admin/teams" element={<SupervisorRoute><AdminTeamsPage /></SupervisorRoute>} />
            <Route path="/admin/permission-groups" element={<SupervisorRoute><AdminPermissionGroupsPage /></SupervisorRoute>} />

            {/* ── Business Rules (admin+) ── */}
            <Route path="/admin/queues" element={<SuperAdminRoute><AdminQueuesPage /></SuperAdminRoute>} />
            <Route path="/admin/automations" element={<AdminRoute><AdminAutomationsPage /></AdminRoute>} />
            <Route path="/admin/slas" element={<AdminRoute><AdminSLAsPage /></AdminRoute>} />
            <Route path="/admin/escalations" element={<AdminRoute><AdminEscalationsPage /></AdminRoute>} />
            <Route path="/admin/round-robin" element={<AdminRoute><AdminRoundRobinPage /></AdminRoute>} />
            <Route path="/admin/routing" element={<AdminRoute><AdminRoutingPage /></AdminRoute>} />
            <Route path="/admin/macros" element={<AdminRoute><AdminMacrosPage /></AdminRoute>} />

            {/* ── Ticket Structure (super_admin only) ── */}
            <Route path="/admin/statuses" element={<SuperAdminRoute><AdminStatusesPage /></SuperAdminRoute>} />
            <Route path="/admin/urgency" element={<SuperAdminRoute><AdminUrgencyPage /></SuperAdminRoute>} />
            <Route path="/admin/departments" element={<SuperAdminRoute><AdminDepartmentsPage /></SuperAdminRoute>} />
            <Route path="/admin/labels" element={<SuperAdminRoute><AdminLabelsPage /></SuperAdminRoute>} />
            <Route path="/admin/fields" element={<SuperAdminRoute><AdminFieldsPage /></SuperAdminRoute>} />
            <Route path="/admin/ticket-templates" element={<SuperAdminRoute><AdminTicketTemplatesPage /></SuperAdminRoute>} />
            <Route path="/admin/ticket-lists" element={<SuperAdminRoute><AdminTicketListsPage /></SuperAdminRoute>} />

            {/* ── Features (super_admin only) ── */}
            <Route path="/admin/snippets" element={<SuperAdminRoute><AdminSnippetsPage /></SuperAdminRoute>} />
            <Route path="/admin/snippet-categories" element={<SuperAdminRoute><AdminSnippetCategoriesPage /></SuperAdminRoute>} />
            <Route path="/admin/satisfaction" element={<SuperAdminRoute><AdminSatisfactionPage /></SuperAdminRoute>} />
            <Route path="/admin/problems" element={<SuperAdminRoute><AdminProblemsPage /></SuperAdminRoute>} />
            <Route path="/admin/deflection" element={<SuperAdminRoute><AdminDeflectionPage /></SuperAdminRoute>} />
            <Route path="/admin/approvals" element={<SuperAdminRoute><AdminApprovalsPage /></SuperAdminRoute>} />

            {/* ── Workforce (super_admin only) ── */}
            <Route path="/admin/business-hours" element={<SuperAdminRoute><AdminBusinessHoursPage /></SuperAdminRoute>} />
            <Route path="/admin/vacation-sets" element={<SuperAdminRoute><AdminVacationSetsPage /></SuperAdminRoute>} />

            {/* ── Apps & Integrations (admin+) ── */}
            <Route path="/admin/channels/email" element={<AdminRoute><AdminEmailChannelsPage /></AdminRoute>} />
            <Route path="/admin/email-notifications" element={<AdminRoute><AdminEmailNotificationsPage /></AdminRoute>} />
            <Route path="/admin/integrations" element={<AdminRoute><AdminIntegrationsPage /></AdminRoute>} />
            <Route path="/admin/apps" element={<AdminRoute><AdminAppsPage /></AdminRoute>} />
            <Route path="/admin/widgets" element={<AdminRoute><AdminWidgetsPage /></AdminRoute>} />
            <Route path="/admin/slack-teams" element={<AdminRoute><AdminSlackTeamsPage /></AdminRoute>} />
            <Route path="/admin/google-analytics" element={<AdminRoute><AdminGoogleAnalyticsPage /></AdminRoute>} />
            <Route path="/admin/inbound-webhooks" element={<AdminRoute><AdminInboundWebhooksPage /></AdminRoute>} />
            <Route path="/admin/api-keys" element={<AdminRoute><AdminApiKeysPage /></AdminRoute>} />
            <Route path="/admin/api-logs" element={<AdminRoute><AdminApiLogsPage /></AdminRoute>} />
            <Route path="/admin/oauth" element={<AdminRoute><AdminOAuthPage /></AdminRoute>} />
            <Route path="/admin/scim-tokens" element={<AdminRoute><AdminScimTokensPage /></AdminRoute>} />
            <Route path="/admin/zapier" element={<AdminRoute><AdminZapierPage /></AdminRoute>} />

            {/* ── System (super_admin only) ── */}
            <Route path="/admin/audit-log" element={<SuperAdminRoute><AdminAuditLogPage /></SuperAdminRoute>} />
            <Route path="/admin/system-health" element={<SuperAdminRoute><AdminSystemHealthPage /></SuperAdminRoute>} />
            <Route path="/admin/geo-ip" element={<SuperAdminRoute><AdminGeoIPPage /></SuperAdminRoute>} />
            <Route path="/admin/system-issues" element={<AdminSystemIssuesPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
