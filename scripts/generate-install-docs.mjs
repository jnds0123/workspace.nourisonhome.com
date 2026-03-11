import {
  Document, Packer, Paragraph, TextRun, HeadingLevel,
  Table, TableRow, TableCell, WidthType, BorderStyle,
  AlignmentType, ShadingType, UnderlineType
} from '../node_modules/docx/dist/index.mjs';
import { writeFileSync } from 'fs';

const date = '2026-03-10';
const borderNone = {
  top: { style: BorderStyle.NONE, size: 0 },
  bottom: { style: BorderStyle.NONE, size: 0 },
  left: { style: BorderStyle.NONE, size: 0 },
  right: { style: BorderStyle.NONE, size: 0 },
};
const borderThin = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
};

const headerShading = { type: ShadingType.SOLID, color: '2563EB', fill: '2563EB' };
const altShading   = { type: ShadingType.SOLID, color: 'EFF6FF', fill: 'EFF6FF' };

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 300, after: 150 },
    children: [new TextRun({ text, bold: true, size: 36, color: '1E3A5F' })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    children: [new TextRun({ text, bold: true, size: 26, color: '2563EB' })],
  });
}

function body(text) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text, size: 22 })],
  });
}

function bullet(text) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 22 })],
  });
}

function noteRow(label, value, alt = false) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 35, type: WidthType.PERCENTAGE },
        shading: alt ? altShading : undefined,
        borders: borderThin,
        children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 20 })] })],
      }),
      new TableCell({
        width: { size: 65, type: WidthType.PERCENTAGE },
        shading: alt ? altShading : undefined,
        borders: borderThin,
        children: [new Paragraph({ children: [new TextRun({ text: value, size: 20 })] })],
      }),
    ],
  });
}

function tableHeaderRow(cols) {
  return new TableRow({
    tableHeader: true,
    children: cols.map((col, i) => new TableCell({
      shading: headerShading,
      borders: borderThin,
      width: { size: col.width, type: WidthType.PERCENTAGE },
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: col.label, bold: true, color: 'FFFFFF', size: 20 })],
      })],
    })),
  });
}

function dataRow(cells, alt = false) {
  return new TableRow({
    children: cells.map(c => new TableCell({
      shading: alt ? altShading : undefined,
      borders: borderThin,
      children: [new Paragraph({ children: [new TextRun({ text: c, size: 20 })] })],
    })),
  });
}

// ── Component data ──────────────────────────────────────────────────────────
const components = [
  ['Node.js', '22.22.1', 'Runtime', 'NodeSource apt repo', '✓'],
  ['npm', '10.9.4', 'Runtime', 'Bundled with Node.js', '✓'],
  ['React', '19.2.0', 'Frontend', 'npm (package.json)', '✓'],
  ['Vite', '7.3.1', 'Frontend', 'npm (package.json)', '✓'],
  ['Tailwind CSS', '4.2.1', 'Frontend', 'npm (package.json)', '✓'],
  ['SIP.js', '0.21.2', 'VoIP/Frontend', 'npm (package.json)', '✓'],
  ['@azure/msal-browser', '5.4.0', 'Auth/Frontend', 'npm (package.json)', '✓'],
  ['@azure/msal-react', '5.0.6', 'Auth/Frontend', 'npm (package.json)', '✓'],
  ['@react-oauth/google', '0.13.4', 'Auth/Frontend', 'npm (package.json)', '✓'],
  ['oidc-client-ts (Yahoo OAuth)', 'latest', 'Auth/Frontend', 'npm', '✓'],
  ['Capacitor', '8.2.0', 'Mobile/Frontend', 'npm (package.json)', '✓'],
  ['vite-plugin-pwa + Workbox', '1.2.0 / 7.4.0', 'PWA/Frontend', 'npm (package.json)', '✓'],
  ['docx', '9.6.0', 'Dev Tool', 'npm (package.json)', '✓'],
  ['geoip-lite', '1.4.10', 'Backend/Frontend', 'npm (package.json)', '✓'],
  ['PHP 8.3', '8.3.6', 'Backend', 'apt (Ubuntu)', '✓'],
  ['Apache 2.4', '2.4.x', 'Backend', 'apt (Ubuntu)', '✓'],
  ['PostgreSQL', '16.x', 'Database', 'apt (Ubuntu)', '✓'],
  ['nginx', 'latest', 'Infrastructure', 'apt (Ubuntu)', '✓'],
  ['Certbot', 'latest', "Infrastructure", "apt (Ubuntu)", '✓'],
  ['Kamailio', '5.8.8', 'VoIP/Telecom', 'deb.kamailio.org', '✓'],
  ['FreeSWITCH', '1.10.12', 'VoIP/Telecom', 'Built from source', '✓'],
  ['FusionPBX', 'latest', 'VoIP/Telecom', 'GitHub (cloned)', '✓'],
  ['GitHub CLI (gh)', '2.45.0', 'Dev Tool', 'apt (cli.github.com)', '✓'],
];

const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: 'Calibri', size: 22 },
      },
    },
  },
  sections: [{
    children: [
      // ── Title ──
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({ text: 'jedapps.workspace', bold: true, size: 52, color: '1E3A5F' }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun({ text: 'Installation & Dependency Documentation', size: 28, color: '2563EB' })],
      }),
      new Paragraph({
        spacing: { after: 300 },
        children: [new TextRun({ text: `Date: ${date}  |  Platform: Azure VM — Ubuntu 24.04 (Noble)  |  Prepared by: jnds0123`, size: 20, color: '666666' })],
      }),

      // ── 1. Overview ──
      h1('1. Overview'),
      body('This document records all software dependencies and infrastructure components installed for the jedapps.workspace project on an Azure Ubuntu 24.04 VM. The stack spans a React 19 / Vite 7 frontend, VoIP/Telecom middleware, a PHP/PostgreSQL backend API, and an nginx-based reverse proxy layer.'),

      // ── 2. Architecture ──
      h1('2. Architecture Summary'),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          tableHeaderRow([
            { label: 'Layer', width: 20 },
            { label: 'Technology', width: 40 },
            { label: 'Role', width: 40 },
          ]),
          dataRow(['Frontend', 'React 19 + Vite 7 + Tailwind CSS 4', 'SPA served via Vite dev / production build']),
          dataRow(['Mobile', 'Capacitor 8', 'iOS / Android wrapper'], true),
          dataRow(['PWA', 'vite-plugin-pwa + Workbox', 'Offline-capable progressive web app']),
          dataRow(['VoIP Client', 'SIP.js 0.21.2', 'WebRTC softphone in browser'], true),
          dataRow(['SIP Proxy', 'Kamailio 5.8 (port 5060 UDP/TCP, 8088 WS)', 'SIP routing and WebSocket transport']),
          dataRow(['Media Server', 'FreeSWITCH 1.10 (built from source)', 'PBX engine, RTP/media handling'], true),
          dataRow(['PBX Admin', 'FusionPBX', 'Web GUI + Lua XML handler scripts']),
          dataRow(['Auth', 'MSAL (Azure AD) + Google OAuth + Yahoo OAuth (OIDC)', 'Single Sign-On'], true),
          dataRow(['Backend API', 'PHP 8.3 on Apache (port 8080)', 'user_api.php endpoints']),
          dataRow(['Database', 'PostgreSQL 16', 'FusionPBX native tables + app data'], true),
          dataRow(['Reverse Proxy', 'nginx (port 80/443)', 'SSL termination, WSS proxy, Vite proxy']),
          dataRow(['SSL', 'Let\'s Encrypt via Certbot', 'Auto-renewing HTTPS certificates'], true),
          dataRow(['Infrastructure', 'Azure VM — Ubuntu 24.04', 'Host environment']),
        ],
      }),

      // ── 3. Full Component List ──
      h1('3. Installed Components'),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          tableHeaderRow([
            { label: 'Component', width: 22 },
            { label: 'Version', width: 13 },
            { label: 'Category', width: 18 },
            { label: 'Source', width: 32 },
            { label: 'Status', width: 15 },
          ]),
          ...components.map((c, i) => dataRow(c, i % 2 === 1)),
        ],
      }),

      // ── 4. Frontend npm Packages ──
      h1('4. Frontend npm Packages'),
      h2('4.1 Dependencies'),
      ...([
        '@azure/msal-browser ^5.4.0 — Microsoft Authentication (browser)',
        '@azure/msal-react ^5.0.6 — Microsoft Authentication (React)',
        '@capacitor/android ^8.2.0 — Capacitor Android platform',
        '@capacitor/cli ^8.2.0 — Capacitor CLI',
        '@capacitor/core ^8.2.0 — Capacitor core runtime',
        '@capacitor/ios ^8.2.0 — Capacitor iOS platform',
        '@react-oauth/google ^0.13.4 — Google OAuth for React',
        'geoip-lite ^1.4.10 — IP geolocation',
        'oidc-client-ts latest — Generic OIDC/OAuth2 (used for Yahoo)',
        'react ^19.2.0 — UI library',
        'react-dom ^19.2.0 — React DOM renderer',
        'sip.js ^0.21.2 — SIP/WebRTC softphone',
      ].map(t => bullet(t))),

      h2('4.2 Dev Dependencies'),
      ...([
        '@eslint/js ^9.39.1, eslint ^9.39.1, eslint-plugin-react-hooks, eslint-plugin-react-refresh — Linting',
        '@tailwindcss/vite ^4.2.1, tailwindcss ^4.2.1 — CSS framework',
        '@types/react ^19.2.7, @types/react-dom ^19.2.3 — TypeScript types',
        '@vitejs/plugin-react ^5.1.1, vite ^7.3.1 — Build toolchain',
        'docx ^9.6.0 — Word document generation',
        'exceljs ^4.4.0 — Excel file generation',
        'globals ^16.5.0 — ESLint globals',
        'vite-plugin-pwa ^1.2.0, workbox-window ^7.4.0 — PWA support',
      ].map(t => bullet(t))),

      // ── 5. VoIP/Telecom ──
      h1('5. VoIP / Telecom Stack'),
      h2('5.1 Kamailio 5.8'),
      ...([
        'Installed from: deb.kamailio.org/kamailio58 (noble)',
        'Version: 5.8.8+ubuntu24.04',
        'Modules: kamailio-postgres-modules, kamailio-websocket-modules, kamailio-tls-modules',
        'Ports: 5060 UDP/TCP (SIP), 8088 (WebSocket)',
      ].map(t => bullet(t))),

      h2('5.2 FreeSWITCH 1.10'),
      ...([
        'Version: 1.10.12-release (git a88d069, 2024-08-02)',
        'Built from source (SignalWire token required for pre-built packages)',
        'Install path: /usr/local/freeswitch/',
        'Systemd service: freeswitch.service (enabled)',
        'PostgreSQL support: enabled (--enable-core-pgsql-support)',
        'Dependencies built from source: spandsp3, sofia-sip 1.13.x, libks',
        'Disabled modules: mod_spandsp (API mismatch), mod_verto (requires libks2), mod_signalwire',
      ].map(t => bullet(t))),

      h2('5.3 FusionPBX'),
      ...([
        'Cloned from: github.com/fusionpbx/fusionpbx',
        'Web root: /var/www/fusionpbx/',
        'Web server: Apache 2.4 on port 8080 (proxied via nginx on port 80)',
        'PHP extensions: php-pgsql, php-curl, php-mbstring, php-xml, php-zip, php-gd',
        'Complete setup: visit server IP in browser to run web installer',
      ].map(t => bullet(t))),

      // ── 6. Infrastructure ──
      h1('6. Infrastructure'),
      h2('6.1 nginx'),
      ...([
        'Listens on port 80 (and 443 after SSL certificate issued)',
        'Proxies / → Apache:8080 (FusionPBX)',
        'Proxies /ws → FreeSWITCH:8088 (WebSocket/WSS)',
        'Proxies /vite/ → Vite dev server:5173',
        'Config: /etc/nginx/sites-available/fusionpbx.conf',
      ].map(t => bullet(t))),

      h2('6.2 Apache'),
      ...([
        'Listens on port 8080 (moved from 80 to allow nginx on port 80)',
        'mod_rewrite, mod_ssl, mod_headers enabled',
        'Virtual host: /etc/apache2/sites-available/fusionpbx.conf',
      ].map(t => bullet(t))),

      h2('6.3 PostgreSQL'),
      ...([
        'Version: 16.x (Ubuntu noble)',
        'Systemd service: postgresql.service (enabled)',
        'Used by: FusionPBX (native tables) and PHP backend API',
      ].map(t => bullet(t))),

      h2('6.4 Let\'s Encrypt / Certbot'),
      ...([
        'certbot + python3-certbot-nginx installed',
        'To issue certificate: sudo certbot --nginx -d yourdomain.com',
      ].map(t => bullet(t))),

      // ── 7. Git / Source Control ──
      h1('7. Source Control'),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          tableHeaderRow([{ label: 'Item', width: 30 }, { label: 'Value', width: 70 }]),
          noteRow('GitHub CLI', 'gh 2.45.0', false),
          noteRow('SSH Key', '~/.ssh/id_ed25519 (ED25519)', true),
          noteRow('GitHub Account', 'jnds0123', false),
          noteRow('Repository', 'git@github.com:jnds0123/jedapps.workspace.git', true),
          noteRow('Local Clone', '/home/jmallari/jedapps.workspace/', false),
          noteRow('Git User', 'jnds0123 <jnds0123@github.com>', true),
        ],
      }),

      // ── 8. Quick Start ──
      h1('8. Quick Start Commands'),
      h2('Frontend Dev Server'),
      new Paragraph({ children: [new TextRun({ text: 'cd ~/jedapps.workspace && npm run dev', font: 'Courier New', size: 20, shading: { type: ShadingType.SOLID, color: 'F3F4F6', fill: 'F3F4F6' } })] }),
      h2('Start All Services'),
      ...([
        'sudo systemctl start postgresql apache2 nginx freeswitch',
        'sudo systemctl start kamailio',
      ].map(t => new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: t, font: 'Courier New', size: 20 })] }))),
      h2('FusionPBX Web Installer'),
      body('Navigate to http://<server-ip>/ in a browser to complete the FusionPBX setup wizard (database credentials, admin user, etc.).'),

      new Paragraph({ spacing: { before: 400 }, children: [new TextRun({ text: `Generated: ${date}  |  jedapps.workspace`, size: 18, color: '999999' })] }),
    ],
  }],
});

Packer.toBuffer(doc).then(buffer => {
  writeFileSync('/home/jmallari/jedapps.workspace/docs/installation-documentation.docx', buffer);
  console.log('Word document written.');
});
