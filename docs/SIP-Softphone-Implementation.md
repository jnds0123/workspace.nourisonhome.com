# SIP Softphone Implementation Guide

**Nourison IT Helpdesk - Browser-Based WebRTC Softphone**

Date: March 5, 2026
Server: Azure VM (`20.51.210.213` / `172.18.0.4`)
Domains: `deskpro.nourison.net`, `workspace.nourison.com`

---

## Table of Contents

1. [Overview](#1-overview)
2. [The Problem: Why 3CX WebSocket Doesn't Work Directly](#2-the-problem-why-3cx-websocket-doesnt-work-directly)
3. [Architecture & Signal Flow](#3-architecture--signal-flow)
4. [Software Components](#4-software-components)
5. [Step-by-Step Setup](#5-step-by-step-setup)
   - [5.1 Nginx Configuration](#51-nginx-configuration)
   - [5.2 Kamailio SIP Proxy](#52-kamailio-sip-proxy)
   - [5.3 rtpengine Media Relay](#53-rtpengine-media-relay)
   - [5.4 3CX PBX Configuration](#54-3cx-pbx-configuration)
   - [5.5 Backend: Agent SIP Extension](#55-backend-agent-sip-extension)
   - [5.6 Frontend: SIP.js Client & UI](#56-frontend-sipjs-client--ui)
6. [Configuration Files Reference](#6-configuration-files-reference)
7. [Frontend Component Architecture](#7-frontend-component-architecture)
8. [How SIP Registration Works](#8-how-sip-registration-works)
9. [How a Call Works (End-to-End)](#9-how-a-call-works-end-to-end)
10. [Security Considerations](#10-security-considerations)
11. [Troubleshooting](#11-troubleshooting)
12. [Known Limitations](#12-known-limitations)

---

## 1. Overview

The helpdesk application includes a browser-based SIP softphone that allows agents to make and receive phone calls directly from the web interface, without needing the 3CX desktop application or a physical IP phone.

The softphone appears as a **floating widget** (bottom-right corner) on all pages. When an agent enters their SIP credentials, the browser registers as a SIP endpoint with the 3CX PBX server (`ccs.nourison.net`) through a local proxy chain.

### Key Technologies

| Component | Version | Role |
|-----------|---------|------|
| SIP.js | 0.21.2 | Browser SIP/WebRTC library |
| Nginx | 1.24.0 | TLS termination, WebSocket proxy |
| Kamailio | 5.7.4 | SIP proxy (WebSocket-to-TCP bridge) |
| rtpengine | 11.5.1 | Media relay (DTLS-SRTP to RTP bridge) |
| 3CX | v20 | PBX server (SIP TCP on port 5060) |
| Node.js | 20.20.0 | Backend API server |
| React + Zustand | - | Frontend UI and state management |

---

## 2. The Problem: Why 3CX WebSocket Doesn't Work Directly

3CX v20 does **NOT** expose standard SIP over WebSocket. Its built-in web client at `/webclient` uses a **proprietary protocol**:

- Connects to `wss://ccs.nourison.net/ws/webclient?pass=...&sessionId=...`
- Uses **Protocol Buffers (protobuf)** encoded binary messages, not SIP text
- Has its own message IDs: Login (100), LoginInfo (200), WebRTC registration (163), WebRTC call (164), MakeCall (119), etc.
- Requires session authentication via the 3CX API, not standard SIP REGISTER

This means **SIP.js cannot connect directly to 3CX's WebSocket endpoint**. Any attempt results in a WebSocket error code 1006 (abnormal closure) because 3CX expects protobuf messages, not SIP.

### The Solution: SIP Proxy Architecture

We deploy **Kamailio** as an intermediary that:
1. Accepts standard SIP over WebSocket from the browser (SIP.js)
2. Translates and relays SIP messages to 3CX via standard SIP over TCP (port 5060)
3. Uses **rtpengine** to bridge the media (audio) between WebRTC's DTLS-SRTP and 3CX's plain RTP

This lets the browser use standard SIP.js while 3CX receives standard SIP TCP — both sides speak their native protocol.

---

## 3. Architecture & Signal Flow

```
+------------------+       +------------------+       +-------------------+       +------------------+
|                  |  WSS  |                  |  WS   |                   |  TCP  |                  |
|  Browser         |------>|  Nginx           |------>|  Kamailio         |------>|  3CX PBX         |
|  (SIP.js)        |  :443 |  (TLS termination|  :8080|  (SIP proxy)      |  :5060|  (ccs.nourison)  |
|                  |  /wss |  + WS proxy)     |       |                   |       |                  |
+------------------+       +------------------+       +-------------------+       +------------------+
        |                                                     |                           |
        |  DTLS-SRTP (WebRTC)                                 |                           |
        |                                                     |                           |
        +---------------------------------------------------->|                           |
                                                     +--------+--------+                  |
                                                     |                 |  RTP             |
                                                     |  rtpengine      |---------------->|
                                                     |  (media relay)  |  :30000-40000    |
                                                     |  :30000-40000   |                  |
                                                     +-----------------+                  |
```

### Signaling Path (SIP messages)

```
Browser  --(SIP over WSS)-->  Nginx :443/wss  --(WS proxy)-->  Kamailio :8080
Kamailio --(SIP over TCP)-->  3CX ccs.nourison.net:5060
3CX     --(SIP over TCP)-->  Kamailio :5060
Kamailio --(SIP over WS)--->  Browser (via Nginx WSS)
```

### Media Path (audio/RTP)

```
Browser  --(DTLS-SRTP/WebRTC)--->  rtpengine :30000-40000 (public IP 20.51.210.213)
rtpengine --(plain RTP)--------->  3CX (RTP ports)
```

rtpengine sits in the middle and translates between:
- **DTLS-SRTP** (encrypted WebRTC audio from the browser)
- **Plain RTP** (unencrypted audio that 3CX expects)

It also handles ICE negotiation removal and SDP rewriting.

---

## 4. Software Components

### 4.1 Nginx (TLS + WebSocket Proxy)

**Purpose:** Terminates TLS for the `wss://` connection and proxies the raw WebSocket to Kamailio on port 8080.

- Listens on port 443 with SSL certificates (Let's Encrypt)
- `/wss` location block proxies to `http://172.18.0.4:8080`
- Sets WebSocket upgrade headers (`Upgrade`, `Connection`)
- Long timeouts (3600s) to keep SIP WebSocket connections alive

### 4.2 Kamailio (SIP Proxy)

**Purpose:** Bridges SIP over WebSocket (from browser) to SIP over TCP (to 3CX).

- Listens on TCP port 8080 for WebSocket connections from browsers
- Listens on TCP/UDP port 5060 for SIP from 3CX
- Handles SIP REGISTER, INVITE, BYE, CANCEL, ACK, etc.
- Manages NAT traversal for WebSocket clients (`fix_nated_register`, `fix_nated_contact`)
- Routes all SIP requests to `ccs.nourison.net:5060` via TCP
- Integrates with rtpengine for SDP manipulation (media bridging)
- Validates WebSocket Origin header (must contain `nourison.net` or `nourison.com`)
- Transaction management via `tm` module for reliable SIP relaying

### 4.3 rtpengine (Media Relay)

**Purpose:** Bridges DTLS-SRTP (WebRTC) audio to plain RTP audio.

- Listens for control commands on `localhost:2223` (ng protocol, used by Kamailio)
- Allocates media ports in range 30000-40000
- Configured with dual interfaces:
  - Internal: `172.18.0.4` (for communication with Kamailio)
  - External: `172.18.0.4` advertised as `20.51.210.213` (public IP, for browser ICE candidates)
- Rewrites SDP in SIP messages to insert its own media relay addresses
- For browser->3CX direction: strips DTLS/ICE/SRTP, outputs plain RTP (`RTP/AVP`)
- For 3CX->browser direction: adds DTLS/ICE, outputs SRTP (`RTP/SAVPF`)
- Runs in userspace mode (`table = -1`)

### 4.4 SIP.js (Browser SIP Library)

**Purpose:** Implements the SIP protocol in the browser using WebSocket transport and WebRTC for media.

- Creates a SIP UserAgent that connects via `wss://{host}/wss` to Kamailio
- Registers as a SIP endpoint using the agent's extension and authentication credentials
- Uses WebRTC `getUserMedia()` for microphone access
- Handles incoming calls via `ua.delegate.onInvite`
- Makes outgoing calls by creating an `Inviter` session
- DTMF sent via SIP INFO method
- STUN servers: `stun.l.google.com:19302`, `stun1.l.google.com:19302`

---

## 5. Step-by-Step Setup

### 5.1 Nginx Configuration

**File:** `/etc/nginx/snippets/helpdesk-common.conf`

Two changes were required:

#### A. Permissions-Policy Header (Line 6)

The default policy blocked microphone access. Changed from:
```
microphone=()
```
To:
```
microphone=(self)
```

Without this, the browser blocks `getUserMedia()` and the softphone cannot access the microphone.

#### B. WebSocket Proxy Location Block (Lines 28-40)

Added a new location block **before** the API proxy:

```nginx
# SIP WebSocket proxy (browser SIP.js -> Kamailio)
location /wss {
    proxy_pass http://172.18.0.4:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "Upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
```

Key details:
- `proxy_pass http://172.18.0.4:8080` — points to Kamailio's WebSocket listener
- `proxy_http_version 1.1` — required for WebSocket upgrade
- `Upgrade` and `Connection` headers — required for WebSocket handshake
- `proxy_read_timeout 3600s` — keeps the WebSocket alive for 1 hour (SIP keepalives happen every 30 seconds)

#### C. Content-Security-Policy (Line 8)

Added `wss://ccs.nourison.net` to the `connect-src` directive to allow WebSocket connections.

After changes: `sudo nginx -t && sudo systemctl reload nginx`

---

### 5.2 Kamailio SIP Proxy

**Install:**
```bash
sudo apt install kamailio kamailio-websocket-modules kamailio-tls-modules kamailio-utils-modules kamailio-xml-modules
```

**Config file:** `/etc/kamailio/kamailio.cfg`

#### Listening Interfaces

```
listen=udp:172.18.0.4:5060    # For SIP UDP (responses from 3CX)
listen=tcp:172.18.0.4:5060    # For SIP TCP (responses from 3CX)
listen=tcp:172.18.0.4:8080    # For WebSocket (browser connections via nginx)
```

Port 8080 is used for WebSocket because the `websocket` module handles the HTTP Upgrade on TCP listeners. The `xhttp` module processes the WebSocket handshake in the `event_route[xhttp:request]` block.

#### Key Modules

| Module | Purpose |
|--------|---------|
| `websocket.so` | WebSocket protocol support |
| `xhttp.so` | HTTP request handling (for WS handshake) |
| `tm.so` | SIP transaction management |
| `rr.so` | Record-Route for SIP dialogs |
| `nathelper.so` | NAT traversal for WebSocket clients |
| `rtpengine.so` | Integration with rtpengine for media |
| `sdpops.so` | SDP body manipulation |
| `corex.so` | Core extensions |

#### Routing Logic

1. **WebSocket Handshake** (`event_route[xhttp:request]`):
   - Validates the `Origin` header matches `nourison.(net|com)`
   - Calls `ws_handle_handshake()` to upgrade HTTP to WebSocket
   - Returns 403 for non-WebSocket requests

2. **REGISTER** (`request_route`):
   - Detected via `is_method("REGISTER")`
   - NAT handling: `fix_nated_register()` for WebSocket clients
   - Relayed to 3CX via `route[TO_3CX]`

3. **INVITE and other requests**:
   - Record-Route added for dialog tracking
   - SDP processed through `route[RTPMANAGE]` for media relay
   - Forwarded to 3CX via TCP

4. **In-dialog requests** (BYE, ACK, re-INVITE):
   - Handled via `loose_route()` using Record-Route headers
   - Media management applied for requests with SDP body

5. **TO_3CX route**:
   - Sets destination: `sip:ccs.nourison.net:5060;transport=tcp`
   - Uses `t_relay_to_tcp()` to force TCP transport
   - Registers reply and failure routes

6. **RTPMANAGE route** (media handling):
   - For browser->3CX (WebSocket detected via `nat_uac_test("64")`):
     ```
     rtpengine_manage("replace-origin replace-session-connection ICE=remove RTP/AVP")
     ```
     Strips ICE candidates, converts DTLS-SRTP to plain RTP
   - For 3CX->browser (reply route):
     ```
     rtpengine_manage("replace-origin replace-session-connection DTLS=passive SDES-off ICE=force RTP/SAVPF")
     ```
     Adds ICE candidates, converts plain RTP to DTLS-SRTP

**Start/manage:**
```bash
sudo systemctl enable kamailio
sudo systemctl start kamailio
sudo systemctl status kamailio
# View logs:
sudo journalctl -u kamailio -f
```

---

### 5.3 rtpengine Media Relay

**Install:**
```bash
sudo apt install rtpengine
```

**Config file:** `/etc/rtpengine/rtpengine.conf`

#### Key Settings

```ini
[rtpengine]
table = -1                    # Userspace forwarding (no kernel module)

# Dual interface for NAT traversal
interface = internal/172.18.0.4;external/172.18.0.4!20.51.210.213

listen-ng = localhost:2223    # Control socket (Kamailio connects here)
listen-http = localhost:2225  # HTTP interface for monitoring
listen-cli = localhost:2224   # CLI interface

timeout = 60                  # Session timeout (seconds)
silent-timeout = 3600         # Silent session timeout

port-min = 30000              # RTP port range start
port-max = 40000              # RTP port range end

recording-dir = /var/spool/rtpengine
recording-method = proc
```

#### Interface Configuration Explained

```
interface = internal/172.18.0.4;external/172.18.0.4!20.51.210.213
```

- `internal/172.18.0.4` — Used for RTP to/from 3CX (private network)
- `external/172.18.0.4!20.51.210.213` — Binds to local IP `172.18.0.4` but advertises public IP `20.51.210.213` in SDP. This is critical for NAT traversal — the browser needs to send media to the public IP.

#### Azure NSG Firewall

The Azure Network Security Group must allow inbound UDP on ports **30000-40000** for RTP media traffic. Without this, the browser can establish the SIP call (signaling works) but there will be no audio (media blocked).

**Start/manage:**
```bash
sudo systemctl enable rtpengine
sudo systemctl start rtpengine
sudo systemctl status rtpengine
# Test connectivity:
echo 'd7:command4:pingi' | nc -u localhost 2223
```

---

### 5.4 3CX PBX Configuration

The 3CX PBX server (`ccs.nourison.net`) requires two configuration changes:

#### A. IP Whitelisting

3CX has built-in anti-hacking that silently drops SIP traffic from unknown IP addresses. The helpdesk server's public IP must be whitelisted:

1. Go to **3CX Dashboard** > **Security** > **IP Blacklist**
2. Add `20.51.210.213` with action **Allow**
3. This prevents 3CX from blacklisting the server after failed authentication attempts

Without this, SIP REGISTER messages from Kamailio receive no response at all — they are silently dropped.

#### B. Transport Protocol

3CX v20 was found to only respond to **SIP over TCP** on port 5060. SIP over UDP to port 5060 gets no response. This was verified by raw socket testing:

- UDP SIP OPTIONS to `ccs.nourison.net:5060` — **no response**
- TCP SIP OPTIONS to `ccs.nourison.net:5060` — **200 OK response**
- TCP SIP REGISTER to `ccs.nourison.net:5060` — **407 Proxy Authentication Required** (correct — means 3CX is processing it)

This is why Kamailio is configured with `t_relay_to_tcp()` and `$du` with `transport=tcp`.

#### C. Extension Setup

Each agent who will use the softphone needs a 3CX extension with:
- An **Extension Number** (e.g., 1000)
- An **Authentication ID** (e.g., `of7wMbC0UI`) — different from the extension number
- A **SIP Password**

These credentials are found in 3CX under the extension's **IP Phone provisioning** settings.

---

### 5.5 Backend: Agent SIP Extension

**Migration:** `backend/src/db/migrations/028_agent_sip_extension.sql`
```sql
ALTER TABLE agents ADD COLUMN sip_extension VARCHAR(20);
```

**Agent Controller:** `backend/src/controllers/agents.controller.js`
- `sip_extension` added to SELECT queries in `list` and `getOne`
- Accepted in `create` and `update` handlers
- Returned in the `/api/auth/me` endpoint so the frontend has it

**Admin UI:** `frontend/src/pages/admin/AdminAgentsPage.jsx`
- "SIP Extension" text input added to the agent edit modal
- Admin assigns extension numbers to agents (e.g., "1000")

---

### 5.6 Frontend: SIP.js Client & UI

**Install:**
```bash
cd frontend && npm install sip.js
```

Package: `sip.js@^0.21.2`

---

## 6. Configuration Files Reference

| File | Location | Purpose |
|------|----------|---------|
| Nginx main config | `/etc/nginx/sites-enabled/helpdesk` | Server blocks for both domains |
| Nginx shared config | `/etc/nginx/snippets/helpdesk-common.conf` | Headers, locations, proxies |
| Kamailio config | `/etc/kamailio/kamailio.cfg` | SIP proxy routing logic |
| Kamailio backup | `/etc/kamailio/kamailio.cfg.orig` | Original default config |
| rtpengine config | `/etc/rtpengine/rtpengine.conf` | Media relay settings |
| SIP client | `frontend/src/lib/sipClient.js` | SIP.js wrapper |
| Telephony store | `frontend/src/store/telephonyStore.js` | Zustand state store |
| Registration hook | `frontend/src/hooks/useSipRegistration.js` | Auto-register on login |
| Phone widget | `frontend/src/components/telephony/PhoneWidget.jsx` | Main widget container |
| Dialer | `frontend/src/components/telephony/Dialer.jsx` | Keypad UI |
| Active call | `frontend/src/components/telephony/ActiveCallView.jsx` | In-call controls |
| Incoming call | `frontend/src/components/telephony/IncomingCallView.jsx` | Ring/answer UI |
| Credentials form | `frontend/src/components/telephony/SipCredentialsForm.jsx` | Auth ID + password entry |
| App shell | `frontend/src/components/layout/AppShell.jsx` | Mounts PhoneWidget |

---

## 7. Frontend Component Architecture

### State Management (Zustand)

**Store:** `frontend/src/store/telephonyStore.js`

```
telephonyStore
├── registrationState: 'unregistered' | 'registering' | 'registered' | 'error'
├── registrationError: string | null
├── callState: 'idle' | 'ringing_in' | 'ringing_out' | 'active' | 'on_hold'
├── callDirection: 'inbound' | 'outbound' | null
├── remoteNumber: string | null
├── remoteDisplayName: string | null
├── callStartedAt: number | null (timestamp)
├── isMuted: boolean
├── isOnHold: boolean
├── widgetExpanded: boolean
├── activeTab: 'dialer' | 'recent'
├── dialerInput: string
├── showDtmfPad: boolean
└── recentCalls: Array<{ number, name, direction, duration, timestamp }>
```

### Component Tree

```
AppShell
├── useSipRegistration()          — auto-registers on page load if credentials saved
└── PhoneWidget
    ├── [collapsed] FloatingButton — 48px circle with status dot
    └── [expanded] Card
        ├── Header (status, extension, disconnect)
        ├── SipCredentialsForm     — shown when unregistered
        ├── Dialer                 — keypad + call button
        ├── RecentCallsTab         — call history list
        ├── IncomingCallView       — answer/reject incoming
        └── ActiveCallView         — mute, hold, DTMF, hangup
```

### SIP Client API

**File:** `frontend/src/lib/sipClient.js`

| Method | Description |
|--------|-------------|
| `register({ extension, authId, password, serverUrl })` | Initialize UserAgent, connect to WSS, send SIP REGISTER |
| `unregister()` | Send SIP UNREGISTER, stop UserAgent, clean up |
| `makeCall(number)` | Create SIP INVITE to the given number |
| `answer()` | Accept an incoming SIP INVITE |
| `reject()` | Reject an incoming call (486 Busy) |
| `hangup()` | Send BYE (active) or CANCEL (ringing) |
| `toggleMute()` | Enable/disable local audio track |
| `toggleHold()` | Enable/disable audio senders |
| `sendDtmf(digit)` | Send SIP INFO with DTMF relay body |

### Credential Storage

SIP credentials are stored in the browser's `localStorage` (never sent to the server):

- `sip_authid_{agentId}` — 3CX Authentication ID
- `sip_pwd_{agentId}` — 3CX SIP password

The `useSipRegistration` hook reads these on page load and auto-registers if present, along with:
- 3CX settings from the backend (`server_url`, `enabled`)
- The agent's `sipExtension` from the auth context

---

## 8. How SIP Registration Works

Step-by-step flow when an agent clicks "Connect" in the widget:

1. **Agent enters credentials** — Authentication ID and password in `SipCredentialsForm`
2. **Credentials saved** — Stored in `localStorage` for auto-reconnect
3. **SIP.js UserAgent created** with:
   - URI: `sip:{extension}@{3cx-domain}` (e.g., `sip:1000@ccs.nourison.net`)
   - Transport: `wss://{current-host}/wss` (e.g., `wss://deskpro.nourison.net/wss`)
   - Auth username: the Authentication ID (not the extension number)
   - Auth password: the SIP password
4. **WebSocket connects** — Browser opens WSS to nginx
5. **Nginx proxies** — Forwards to Kamailio port 8080 as plain WS
6. **Kamailio handshake** — `xhttp:request` event handles WS upgrade, validates Origin header
7. **SIP REGISTER sent** — SIP.js sends REGISTER through the WebSocket
8. **Kamailio relays** — Routes REGISTER to `ccs.nourison.net:5060` via TCP
9. **3CX responds 407** — Proxy Authentication Required (challenge)
10. **SIP.js authenticates** — Sends REGISTER again with auth credentials (digest auth)
11. **3CX responds 200 OK** — Registration successful
12. **Kamailio relays 200** — Back through WebSocket to browser
13. **SIP.js Registerer** — State changes to `Registered`
14. **Store updates** — `registrationState: 'registered'`, green dot appears
15. **Keepalive** — SIP.js sends WebSocket pings every 30 seconds; REGISTER refreshes every 300 seconds

---

## 9. How a Call Works (End-to-End)

### Outbound Call

1. Agent types number in Dialer, clicks Call
2. `sipClient.makeCall(number)` creates a SIP `Inviter`
3. SIP INVITE sent through WebSocket → nginx → Kamailio
4. Kamailio's `RTPMANAGE` route processes the SDP:
   - Calls rtpengine: strips ICE/DTLS, converts to plain RTP
   - rtpengine allocates port pair (e.g., 30001/30002)
   - Rewrites SDP with rtpengine's IP/port
5. Kamailio forwards INVITE to 3CX via TCP
6. 3CX processes the call (rings the destination phone)
7. 3CX sends 180 Ringing → Kamailio → Browser (store: `ringing_out`)
8. Destination answers → 3CX sends 200 OK with SDP
9. Kamailio's `REPLY_FROM_3CX` route processes the response SDP:
   - Calls rtpengine: adds ICE/DTLS, converts to SRTP
   - Rewrites SDP for browser compatibility
10. 200 OK relayed to browser → SIP.js sends ACK
11. **Media flows:**
    - Browser sends DTLS-SRTP audio → rtpengine (public IP, allocated port)
    - rtpengine decrypts → sends plain RTP to 3CX
    - 3CX sends plain RTP → rtpengine
    - rtpengine encrypts → sends DTLS-SRTP to browser
12. Store: `callState: 'active'`, timer starts
13. Remote audio attached to hidden `<audio>` element via `attachRemoteAudio()`

### Inbound Call

1. External caller dials the agent's extension
2. 3CX sends SIP INVITE to Kamailio (TCP port 5060)
3. Kamailio detects it's for a registered WebSocket client
4. `RTPMANAGE` processes SDP (RTP → DTLS-SRTP conversion)
5. INVITE relayed to browser through WebSocket
6. SIP.js fires `ua.delegate.onInvite` callback
7. Store: `callState: 'ringing_in'`, widget auto-expands, shows IncomingCallView
8. Agent clicks Answer → `sipClient.answer()` → SIP.js sends 200 OK
9. Media path established (same as outbound, step 11)
10. If agent clicks Reject → `sipClient.reject()` → SIP.js sends 486 Busy

---

## 10. Security Considerations

### Credential Handling
- SIP passwords are stored **only in the browser** (`localStorage`)
- Credentials are **never sent to the helpdesk backend server**
- Credentials are cleared on explicit disconnect or logout
- Authentication ID is separate from the extension number for security

### Transport Security
- Browser-to-nginx: **WSS (TLS-encrypted WebSocket)**
- nginx-to-Kamailio: Plain WS on localhost (same machine, no exposure)
- Kamailio-to-3CX: SIP over TCP (no TLS — standard for internal SIP trunks)
- Browser-to-rtpengine: **DTLS-SRTP (encrypted media)**
- rtpengine-to-3CX: Plain RTP (standard for internal media)

### Origin Validation
- Kamailio validates the WebSocket `Origin` header must contain `nourison.net` or `nourison.com`
- Rejects all other origins with 403 Forbidden

### Nginx Headers
- `Permissions-Policy: microphone=(self)` — only the helpdesk origin can access the microphone
- Content-Security-Policy restricts `connect-src` to known WebSocket endpoints
- All standard security headers (HSTS, X-Frame-Options, etc.) remain in place

---

## 11. Troubleshooting

### Registration Fails with WebSocket 1006
- Check if Kamailio is running: `systemctl status kamailio`
- Check nginx proxy: `curl -v https://deskpro.nourison.net/wss` (should get 400 or upgrade response)
- Check Kamailio logs: `journalctl -u kamailio -f`

### Registration Fails (No Response from 3CX)
- Verify IP `20.51.210.213` is whitelisted in 3CX Security > IP Blacklist
- Test TCP connectivity: `nc -zv ccs.nourison.net 5060`
- Check Kamailio is relaying: look for "Relaying REGISTER to 3CX" in logs

### Registration Gets 403 or 401
- Verify the **Authentication ID** (not extension number) is entered correctly
- Verify the SIP password is correct
- Check in 3CX that the extension is active and not locked

### No Audio After Call Connects
- Verify rtpengine is running: `systemctl status rtpengine`
- Check Azure NSG allows UDP 30000-40000 inbound
- Check rtpengine control: `echo 'd7:command4:pingi' | nc -u localhost 2223`
- Verify browser microphone permission is granted
- Check browser console for WebRTC errors

### Widget Not Appearing
- Verify 3CX is enabled in Admin > Settings > 3CX: `enabled = true`, `server_url` set
- Verify agent has a SIP extension assigned in Admin > Agents

### Kamailio Won't Start
- Syntax check: `kamailio -c /etc/kamailio/kamailio.cfg`
- Check port conflicts: `ss -tlnp | grep -E '5060|8080'`
- Review logs: `journalctl -u kamailio --no-pager -n 50`

### Service Management Commands

```bash
# Nginx
sudo nginx -t && sudo systemctl reload nginx

# Kamailio
sudo systemctl restart kamailio
sudo journalctl -u kamailio -f

# rtpengine
sudo systemctl restart rtpengine
sudo journalctl -u rtpengine -f

# Check all services
systemctl status nginx kamailio rtpengine
```

---

## 12. Known Limitations

1. **Single tab registration** — If the agent has the helpdesk open in multiple tabs, only the last tab's SIP registration is active. This is standard SIP behavior.

2. **No TURN server** — Currently only STUN is configured. Agents behind very restrictive NATs or corporate firewalls may not get media through. A TURN server could be added to the ICE configuration if needed.

3. **Hold implementation** — Hold is implemented by disabling local audio tracks rather than SIP re-INVITE with `sendonly`. The remote party may not see a "hold" indication on their phone, but audio stops flowing.

4. **No call transfer** — Blind/attended transfer is not implemented in v1. Agents need to use the 3CX app or phone for transfers.

5. **No voicemail indicator** — The softphone does not show MWI (Message Waiting Indicator).

6. **Media port range** — rtpengine uses ports 30000-40000 (10,000 ports). Each call uses 2 ports. This supports up to ~5,000 concurrent calls, which is far more than needed.

7. **SIP over TCP to 3CX** — All SIP signaling to 3CX is over TCP, not UDP. This is because 3CX v20 was found to only respond on TCP port 5060.

8. **Debug logging** — `traceSip: true` is currently enabled in sipClient.js for development. This should be disabled for production to reduce browser console noise.
