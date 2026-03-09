-- ============================================================================
-- Migration 034: FreeSWITCH PBX Module
-- Tables: pbx_extensions, pbx_ring_groups, pbx_ring_group_members,
--         pbx_call_queues, pbx_queue_agents, pbx_ivr_menus, pbx_ivr_options,
--         pbx_time_conditions, pbx_cdr, pbx_recordings, pbx_agent_status
-- ============================================================================

-- ── Extensions ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_extensions (
  id              SERIAL PRIMARY KEY,
  extension       VARCHAR(20) NOT NULL UNIQUE,
  password        VARCHAR(100),
  agent_id        INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  display_name    VARCHAR(200),
  context         VARCHAR(50) DEFAULT 'default',
  transport       VARCHAR(10) DEFAULT 'udp' CHECK (transport IN ('udp','tcp','tls','ws','wss')),
  codec_prefs     VARCHAR(200) DEFAULT 'OPUS,PCMU,PCMA',
  max_registrations INTEGER DEFAULT 3,
  voicemail_enabled BOOLEAN DEFAULT TRUE,
  voicemail_pin   VARCHAR(20),
  call_recording  VARCHAR(20) DEFAULT 'none' CHECK (call_recording IN ('none','inbound','outbound','all')),
  caller_id_name  VARCHAR(100),
  caller_id_number VARCHAR(20),
  enabled         BOOLEAN DEFAULT TRUE,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pbx_ext_agent ON pbx_extensions(agent_id);
CREATE INDEX IF NOT EXISTS idx_pbx_ext_number ON pbx_extensions(extension);

-- ── Ring Groups ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_ring_groups (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(200) NOT NULL,
  extension       VARCHAR(20) NOT NULL UNIQUE,
  strategy        VARCHAR(20) DEFAULT 'simultaneous'
    CHECK (strategy IN ('simultaneous','sequence','random','round_robin')),
  ring_timeout    INTEGER DEFAULT 30,
  caller_id_type  VARCHAR(20) DEFAULT 'caller' CHECK (caller_id_type IN ('caller','group','fixed')),
  caller_id_name  VARCHAR(100),
  caller_id_number VARCHAR(20),
  timeout_destination_type VARCHAR(20) DEFAULT 'voicemail',
  timeout_destination VARCHAR(100),
  enabled         BOOLEAN DEFAULT TRUE,
  description     TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pbx_ring_group_members (
  id            SERIAL PRIMARY KEY,
  ring_group_id INTEGER NOT NULL REFERENCES pbx_ring_groups(id) ON DELETE CASCADE,
  extension_id  INTEGER NOT NULL REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  delay_secs    INTEGER DEFAULT 0,
  sort_order    INTEGER DEFAULT 0,
  UNIQUE(ring_group_id, extension_id)
);

-- ── Call Queues (ACD) ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_call_queues (
  id                   SERIAL PRIMARY KEY,
  name                 VARCHAR(200) NOT NULL,
  extension            VARCHAR(20) NOT NULL UNIQUE,
  strategy             VARCHAR(30) DEFAULT 'longest_idle'
    CHECK (strategy IN ('ring_all','longest_idle','round_robin','top_down','agent_with_least_talk_time','random')),
  moh_sound            VARCHAR(500) DEFAULT 'local_stream://default',
  announce_sound       VARCHAR(500),
  announce_frequency   INTEGER DEFAULT 30,
  max_wait_time        INTEGER DEFAULT 300,
  max_wait_callers     INTEGER DEFAULT 20,
  tier_rules_apply     BOOLEAN DEFAULT FALSE,
  tier_rule_wait_sec   INTEGER DEFAULT 30,
  time_base_score      VARCHAR(10) DEFAULT 'queue' CHECK (time_base_score IN ('queue','system')),
  record_calls         BOOLEAN DEFAULT TRUE,
  caller_id_type       VARCHAR(20) DEFAULT 'caller',
  timeout_action       VARCHAR(100) DEFAULT 'hangup',
  enabled              BOOLEAN DEFAULT TRUE,
  description          TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);

-- ── Queue Agents ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_queue_agents (
  id            SERIAL PRIMARY KEY,
  queue_id      INTEGER NOT NULL REFERENCES pbx_call_queues(id) ON DELETE CASCADE,
  extension_id  INTEGER NOT NULL REFERENCES pbx_extensions(id) ON DELETE CASCADE,
  tier_level    INTEGER DEFAULT 1,
  tier_position INTEGER DEFAULT 0,
  UNIQUE(queue_id, extension_id)
);

-- ── IVR Menus ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_ivr_menus (
  id                  SERIAL PRIMARY KEY,
  name                VARCHAR(200) NOT NULL,
  extension           VARCHAR(20) NOT NULL UNIQUE,
  greet_long          VARCHAR(500),
  greet_short         VARCHAR(500),
  invalid_sound       VARCHAR(500),
  exit_sound          VARCHAR(500),
  timeout             INTEGER DEFAULT 5,
  max_failures        INTEGER DEFAULT 3,
  max_timeouts        INTEGER DEFAULT 3,
  digit_len           INTEGER DEFAULT 4,
  inter_digit_timeout INTEGER DEFAULT 2,
  confirm_macro       VARCHAR(200),
  enabled             BOOLEAN DEFAULT TRUE,
  description         TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pbx_ivr_options (
  id           SERIAL PRIMARY KEY,
  ivr_menu_id  INTEGER NOT NULL REFERENCES pbx_ivr_menus(id) ON DELETE CASCADE,
  digits       VARCHAR(10) NOT NULL,
  action       VARCHAR(50) NOT NULL
    CHECK (action IN ('extension','ring_group','queue','ivr_menu','voicemail','hangup','external','time_condition')),
  destination  VARCHAR(200) NOT NULL,
  label        VARCHAR(200),
  sort_order   INTEGER DEFAULT 0,
  UNIQUE(ivr_menu_id, digits)
);

-- ── Time Conditions ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_time_conditions (
  id                SERIAL PRIMARY KEY,
  name              VARCHAR(200) NOT NULL,
  extension         VARCHAR(20) UNIQUE,
  time_zone         VARCHAR(50) DEFAULT 'America/New_York',
  match_action      VARCHAR(50) DEFAULT 'extension',
  match_destination VARCHAR(200),
  nomatch_action    VARCHAR(50) DEFAULT 'extension',
  nomatch_destination VARCHAR(200),
  conditions        JSONB DEFAULT '[]',
  enabled           BOOLEAN DEFAULT TRUE,
  description       TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ── CDR (Call Detail Records) ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_cdr (
  id              SERIAL PRIMARY KEY,
  uuid            VARCHAR(100) UNIQUE,
  direction       VARCHAR(10) CHECK (direction IN ('inbound','outbound','internal')),
  caller_id_name  VARCHAR(200),
  caller_id_number VARCHAR(50),
  destination_number VARCHAR(50),
  context         VARCHAR(50),
  start_stamp     TIMESTAMPTZ NOT NULL,
  answer_stamp    TIMESTAMPTZ,
  end_stamp       TIMESTAMPTZ,
  duration        INTEGER DEFAULT 0,
  billsec         INTEGER DEFAULT 0,
  hangup_cause    VARCHAR(100),
  agent_id        INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  extension_id    INTEGER REFERENCES pbx_extensions(id) ON DELETE SET NULL,
  queue_id        INTEGER REFERENCES pbx_call_queues(id) ON DELETE SET NULL,
  ticket_id       INTEGER REFERENCES tickets(id) ON DELETE SET NULL,
  recording_path  VARCHAR(500),
  sip_hangup_disposition VARCHAR(50),
  codec           VARCHAR(50),
  remote_media_ip VARCHAR(45),
  metadata        JSONB DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pbx_cdr_start ON pbx_cdr(start_stamp DESC);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_caller ON pbx_cdr(caller_id_number);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_dest ON pbx_cdr(destination_number);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_agent ON pbx_cdr(agent_id);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_queue ON pbx_cdr(queue_id);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_uuid ON pbx_cdr(uuid);
CREATE INDEX IF NOT EXISTS idx_pbx_cdr_direction ON pbx_cdr(direction);

-- ── Recordings ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_recordings (
  id          SERIAL PRIMARY KEY,
  cdr_id      INTEGER REFERENCES pbx_cdr(id) ON DELETE CASCADE,
  file_path   VARCHAR(500) NOT NULL,
  file_size   BIGINT,
  duration    INTEGER,
  format      VARCHAR(10) DEFAULT 'wav',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pbx_recordings_cdr ON pbx_recordings(cdr_id);

-- ── Agent Status (real-time) ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pbx_agent_status (
  id            SERIAL PRIMARY KEY,
  agent_id      INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE UNIQUE,
  extension_id  INTEGER REFERENCES pbx_extensions(id) ON DELETE SET NULL,
  status        VARCHAR(30) DEFAULT 'logged_out'
    CHECK (status IN ('available','on_call','ringing','on_hold','wrap_up','break','away','logged_out')),
  status_since  TIMESTAMPTZ DEFAULT NOW(),
  current_call_uuid VARCHAR(100),
  break_reason  VARCHAR(100),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pbx_agent_status_status ON pbx_agent_status(status);

-- ── Triggers ───────────────────────────────────────────────────────────────────
CREATE TRIGGER pbx_extensions_updated_at BEFORE UPDATE ON pbx_extensions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER pbx_ring_groups_updated_at BEFORE UPDATE ON pbx_ring_groups
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER pbx_call_queues_updated_at BEFORE UPDATE ON pbx_call_queues
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER pbx_ivr_menus_updated_at BEFORE UPDATE ON pbx_ivr_menus
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER pbx_time_conditions_updated_at BEFORE UPDATE ON pbx_time_conditions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER pbx_agent_status_updated_at BEFORE UPDATE ON pbx_agent_status
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── PBX Settings ───────────────────────────────────────────────────────────────
INSERT INTO settings (grp, key, value) VALUES
  ('pbx', 'freeswitch_host', '127.0.0.1'),
  ('pbx', 'freeswitch_esl_port', '8021'),
  ('pbx', 'freeswitch_esl_password', 'ClueCon'),
  ('pbx', 'freeswitch_event_socket', 'true'),
  ('pbx', 'webrtc_enabled', 'true'),
  ('pbx', 'webrtc_ws_port', '7443'),
  ('pbx', 'default_codec', 'OPUS'),
  ('pbx', 'recording_path', '/var/lib/freeswitch/recordings'),
  ('pbx', 'voicemail_path', '/var/lib/freeswitch/voicemail'),
  ('pbx', 'moh_path', '/usr/share/freeswitch/sounds/music'),
  ('pbx', 'external_rtp_ip', 'auto'),
  ('pbx', 'external_sip_ip', 'auto')
ON CONFLICT DO NOTHING;
