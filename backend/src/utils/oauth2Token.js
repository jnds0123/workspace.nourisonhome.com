/**
 * OAuth2 Client Credentials flow for Office 365 IMAP access.
 *
 * Uses Azure AD app registration (AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET)
 * to get an access token scoped to Exchange Online IMAP.
 *
 * Prerequisites in Azure AD:
 * 1. App registration with API permission: Office 365 Exchange Online > IMAP.AccessAsApp (Application)
 * 2. Admin consent granted
 * 3. Service principal created and linked to the mailbox via Exchange Online PowerShell:
 *    New-ServicePrincipal -AppId <client_id> -ServiceId <object_id> -Organization <tenant_id>
 *    Add-MailboxPermission -Identity "helpdesk@nourison.com" -User <service_principal_object_id> -AccessRights FullAccess
 */

let cachedToken = null;
let tokenExpiry = 0;

async function getOAuth2Token() {
  // Return cached token if still valid (with 5 min buffer)
  if (cachedToken && Date.now() < tokenExpiry - 5 * 60 * 1000) {
    return cachedToken;
  }

  const tenantId = process.env.AZURE_TENANT_ID;
  const clientId = process.env.AZURE_CLIENT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET;

  if (!tenantId || !clientId || !clientSecret) {
    throw new Error('Missing AZURE_TENANT_ID, AZURE_CLIENT_ID, or AZURE_CLIENT_SECRET in .env');
  }

  const url = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = await res.json();

  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth2 token error: ${data.error_description || data.error || 'Unknown error'}`);
  }

  cachedToken = data.access_token;
  tokenExpiry = Date.now() + (data.expires_in || 3600) * 1000;

  return cachedToken;
}

module.exports = { getOAuth2Token };
