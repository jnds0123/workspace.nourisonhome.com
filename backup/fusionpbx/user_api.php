<?php
/**
 * Workspace User Sync API
 * POST /pbx/app/workspace/user_api.php
 */

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST')    { echo json_encode(['ok' => false, 'message' => 'Method not allowed']); exit; }

$body = json_decode(file_get_contents('php://input'), true);

$VALID_TOKEN = 'ws-fusion-2026-token';
if (empty($body['token']) || $body['token'] !== $VALID_TOKEN) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'message' => 'Unauthorized']);
    exit;
}

require $_SERVER['DOCUMENT_ROOT'] . '/resources/require.php';

$action = trim($body['action'] ?? '');

$db  = database::new();
$pdo = $db->db;

$domain_uuid = 'b49098b9-507e-4c9e-a10e-03db70076c03';
$domain = 'fusion.jedapps.com';

// Resolve admin UUID once — used by sip_provision, create, update, delete
$stmt       = $pdo->query("SELECT user_uuid FROM v_users WHERE username = 'admin' AND domain_uuid = '{$domain_uuid}' LIMIT 1");
$admin_row  = $stmt->fetch(PDO::FETCH_ASSOC);
$admin_uuid = $admin_row['user_uuid'] ?? null;

// Actions that don't require email parameter
$_ch_actions = ['call_transfer','call_channels','kick_user','profile_get','profile_save','voicemail_list','voicemail_delete','voicemail_toggle_read','voicemail_audio','voicemail_forward','ws_users_list','ws_users_auth','ws_users_save','ws_users_delete','ws_users_logout','ivr_list','ivr_get','ivr_save','ivr_delete','ring_group_list','ring_group_get','ring_group_save','ring_group_delete','queue_list','queue_get','queue_save','queue_delete','extensions_list','recordings_list','ivr_menus_brief','ring_groups_brief','agents_list','did_list','did_save','did_delete','acl_list','acl_add','acl_delete','live_status','cdr_list','cdr_detail','cdr_stats','outbound_list','outbound_get','outbound_save','outbound_delete','outbound_reorder'];

// ── LIST ──────────────────────────────────────────────────────────────────────
if ($action === 'list') {
    $stmt = $pdo->query("
        SELECT u.user_uuid, u.username, u.user_email, u.user_enabled, u.add_user,
               string_agg(ug.group_name, ',' ORDER BY ug.group_name) AS groups
        FROM v_users u
        LEFT JOIN v_user_groups ug ON ug.user_uuid = u.user_uuid
        WHERE u.domain_uuid = '{$domain_uuid}'
        GROUP BY u.user_uuid, u.username, u.user_email, u.user_enabled, u.add_user
        ORDER BY u.insert_date ASC NULLS FIRST
    ");
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $group_priority = ['superadmin' => 6, 'admin' => 5, 'agent' => 4, 'fax' => 3, 'user' => 2, 'public' => 1];
    $users = [];
    foreach ($rows as $r) {
        $groups   = $r['groups'] ? explode(',', $r['groups']) : [];
        $best     = 'user';
        $bestPrio = 0;
        foreach ($groups as $g) {
            $g = trim($g);
            if (isset($group_priority[$g]) && $group_priority[$g] > $bestPrio) {
                $bestPrio = $group_priority[$g];
                $best     = $g;
            }
        }
        $name = $r['add_user'] ?? '';
        if (!$name || preg_match('/^[0-9a-f\-]{36}$/', $name)) {
            $name = $r['username'];
        }
        $users[] = [
            'user_uuid' => $r['user_uuid'],
            'username'  => $r['username'],
            'email'     => $r['user_email'] ?: $r['username'],
            'name'      => $name,
            'role'      => $best,
            'enabled'   => (bool)$r['user_enabled'],
            'groups'    => $groups,
        ];
    }
    echo json_encode(['ok' => true, 'users' => $users]);
    exit;
}

// ── GATEWAY STATUS ────────────────────────────────────────────────────────────
if ($action === 'gateway_status') {
    $stmt = $pdo->prepare("SELECT gateway_uuid, gateway, profile FROM v_gateways WHERE domain_uuid = ?");
    $stmt->execute([$domain_uuid]);
    $gateways = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $statuses = [];
    foreach ($gateways as $gw) {
        $uuid = strtolower($gw['gateway_uuid']);
        $output = shell_exec("fs_cli -x \"sofia status gateway {$uuid}\" 2>/dev/null");
        $state  = 'UNKNOWN';
        if (preg_match('/^State\s+(\S+)/m', $output, $m)) $state = $m[1];
        $statuses[$gw['gateway_uuid']] = $state;
    }
    echo json_encode(['ok' => true, 'statuses' => $statuses]);
    exit;
}

// ── GATEWAY LIST ──────────────────────────────────────────────────────────────
if ($action === 'gateway_list') {
    $stmt = $pdo->prepare("
        SELECT gateway_uuid, gateway, username, password, auth_username, realm,
               from_user, from_domain, proxy, register_proxy, outbound_proxy,
               expire_seconds, register, register_transport, retry_seconds,
               context, profile, enabled, description, channels,
               caller_id_in_from, sip_cid_type, extension, ping,
               codec_prefs, extension_in_contact, hostname,
               distinct_to, contact_params, ping_min, ping_max, contact_in_ping, supress_cng
        FROM v_gateways
        WHERE domain_uuid = ?
        ORDER BY gateway
    ");
    $stmt->execute([$domain_uuid]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $did_stmt = $pdo->prepare("SELECT destination_number FROM v_destinations WHERE domain_uuid = ? AND destination_description LIKE ? ORDER BY destination_number");
    foreach ($rows as &$gw) {
        $did_stmt->execute([$domain_uuid, 'GW:' . $gw['gateway_uuid'] . '%']);
        $dids = $did_stmt->fetchAll(PDO::FETCH_COLUMN);
        $gw['did_numbers'] = implode("\n", $dids);
    }
    unset($gw);

    echo json_encode(['ok' => true, 'gateways' => $rows]);
    exit;
}

// ── GATEWAY DELETE ────────────────────────────────────────────────────────────
if ($action === 'gateway_delete') {
    $gw_uuid = trim($body['gateway_uuid'] ?? '');
    if (!$gw_uuid) { echo json_encode(['ok' => false, 'message' => 'gateway_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_gateways WHERE gateway_uuid = ? AND domain_uuid = ?")->execute([$gw_uuid, $domain_uuid]);
        // Reload sofia profile
        shell_exec('fs_cli -x "sofia profile external rescan" 2>/dev/null');
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        foreach (glob('/var/cache/fusionpbx/directory.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'Gateway deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── GATEWAY SAVE ──────────────────────────────────────────────────────────────
if ($action === 'gateway_save') {
    $gw_uuid    = trim($body['gateway_uuid'] ?? '');
    $gw_name    = trim($body['gateway']      ?? '');
    $proxy      = trim($body['proxy']        ?? '');
    $register   = (($body['register'] ?? 'false') === 'true' || $body['register'] === true);
    $enabled    = (($body['enabled']  ?? 'true')  === 'true' || $body['enabled']  === true);

    if (!$gw_name || !$proxy) {
        echo json_encode(['ok' => false, 'message' => 'Gateway name and proxy are required']);
        exit;
    }

    $fields = [
        'gateway'              => $gw_name,
        'username'             => trim($body['username']           ?? ''),
        'password'             => trim($body['password']           ?? ''),
        'auth_username'        => trim($body['auth_username']      ?? ''),
        'realm'                => trim($body['realm']              ?? ''),
        'from_user'            => trim($body['from_user']          ?? ''),
        'from_domain'          => trim($body['from_domain']        ?? ''),
        'proxy'                => $proxy,
        'register_proxy'       => trim($body['register_proxy']    ?? ''),
        'outbound_proxy'       => trim($body['outbound_proxy']    ?? ''),
        'expire_seconds'       => (int)($body['expire_seconds']   ?? 800),
        'register'             => $register ? 't' : 'f',
        'register_transport'   => trim($body['register_transport'] ?? 'udp'),
        'retry_seconds'        => (int)($body['retry_seconds']    ?? 30),
        'context'              => trim($body['context']           ?? 'public'),
        'profile'              => trim($body['profile']           ?? 'external'),
        'enabled'              => $enabled ? 't' : 'f',
        'description'          => trim($body['description']       ?? ''),
        'channels'             => ($body['channels'] ?? '') !== '' ? (int)$body['channels'] : null,
        'caller_id_in_from'    => (($body['caller_id_in_from'] ?? 'false') === 'true' || $body['caller_id_in_from'] === true) ? 't' : 'f',
        'sip_cid_type'         => trim($body['sip_cid_type']      ?? ''),
        'extension'            => trim($body['extension']          ?? ''),
        'ping'                 => ($body['ping'] ?? '') !== '' ? (int)$body['ping'] : null,
        'codec_prefs'          => trim($body['codec_prefs']        ?? ''),
        'extension_in_contact' => trim($body['extension_in_contact'] ?? ''),
        'hostname'             => trim($body['hostname']           ?? ''),
        'distinct_to'          => (($body['distinct_to'] ?? 'false') === 'true' || $body['distinct_to'] === true) ? 't' : 'f',
        'contact_params'       => trim($body['contact_params']      ?? ''),
        'ping_min'             => trim($body['ping_min']            ?? ''),
        'ping_max'             => trim($body['ping_max']            ?? ''),
        'contact_in_ping'      => (($body['contact_in_ping'] ?? 'false') === 'true' || $body['contact_in_ping'] === true) ? 't' : 'f',
        'supress_cng'          => (($body['supress_cng'] ?? 'false') === 'true' || $body['supress_cng'] === true) ? 't' : 'f',
    ];

    $pdo->beginTransaction();
    try {
        if ($gw_uuid) {
            // Update existing gateway
            $sets = [];
            $vals = [];
            foreach ($fields as $col => $val) {
                $sets[] = "$col = ?";
                $vals[] = $val;
            }
            $sets[] = "update_date = now()";
            $sets[] = "update_user = ?::uuid";
            $vals[] = $admin_uuid;
            $vals[] = $gw_uuid;
            $vals[] = $domain_uuid;
            $pdo->prepare("UPDATE v_gateways SET " . implode(', ', $sets) . " WHERE gateway_uuid = ? AND domain_uuid = ?")->execute($vals);
        } else {
            // Create new gateway
            $gw_uuid = uuid();
            $cols = ['gateway_uuid', 'domain_uuid'];
            $placeholders = ['?', '?'];
            $vals = [$gw_uuid, $domain_uuid];
            foreach ($fields as $col => $val) {
                $cols[] = $col;
                $placeholders[] = '?';
                $vals[] = $val;
            }
            $cols[] = 'insert_date';
            $placeholders[] = 'now()';
            $cols[] = 'insert_user';
            $placeholders[] = '?::uuid';
            $vals[] = $admin_uuid;
            $pdo->prepare("INSERT INTO v_gateways (" . implode(', ', $cols) . ") VALUES (" . implode(', ', $placeholders) . ")")->execute($vals);
        }

        // Handle DID numbers
        $did_numbers = trim($body['did_numbers'] ?? '');
        if ($did_numbers !== '') {
            // Remove old DID mappings for this gateway
            $pdo->prepare("DELETE FROM v_destinations WHERE domain_uuid = ? AND destination_description LIKE ?")->execute([$domain_uuid, 'GW:' . $gw_uuid . '%']);
            // Add new DID numbers
            $dids = array_filter(array_map('trim', preg_split('/[\n,]+/', $did_numbers)));
            foreach ($dids as $did) {
                $did_uuid = uuid();
                $pdo->prepare("
                    INSERT INTO v_destinations (destination_uuid, domain_uuid, destination_number, destination_context, destination_enabled, destination_description, insert_date, insert_user)
                    VALUES (?, ?, ?, 'public', true, ?, now(), ?::uuid)
                ")->execute([$did_uuid, $domain_uuid, $did, 'GW:' . $gw_uuid, $admin_uuid]);
            }
        }

        $pdo->commit();

        // Reload sofia profile
        $profile = trim($body['profile'] ?? 'external');
        shell_exec("fs_cli -x \"sofia profile {$profile} rescan\" 2>/dev/null");
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        foreach (glob('/var/cache/fusionpbx/directory.*') as $f) @unlink($f);

        echo json_encode(['ok' => true, 'gateway_uuid' => $gw_uuid, 'message' => 'Gateway saved.']);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── SIP PROFILES ──────────────────────────────────────────────────────────────
if ($action === 'sip_profiles') {
    $output = shell_exec('fs_cli -x "sofia status" 2>/dev/null');
    $profiles = [];
    if (preg_match_all('/^(\S+)\s+sip:mod_sofia@[^\s]+\s+(\S+)/m', $output, $matches, PREG_SET_ORDER)) {
        foreach ($matches as $m) {
            $profiles[] = ['name' => $m[1], 'status' => $m[2]];
        }
    }
    if (empty($profiles)) {
        $profiles = [['name' => 'internal', 'status' => 'RUNNING'], ['name' => 'external', 'status' => 'RUNNING']];
    }
    echo json_encode(['ok' => true, 'profiles' => $profiles]);
    exit;
}

// ── SIP INIT ──────────────────────────────────────────────────────────────────
if ($action === 'sip_init') {
    $email = trim($body['email'] ?? '');
    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    $wss_url    = 'wss://workspace.jedapps.com/wss';
    $sip_domain = 'fusion.jedapps.com';
    try {
        $cfg = $pdo->query("SELECT key, value FROM ws_settings");
        while ($row = $cfg->fetch(PDO::FETCH_ASSOC)) {
            if ($row['key'] === 'sip_wss_url') $wss_url    = $row['value'];
            if ($row['key'] === 'sip_domain')  $sip_domain = $row['value'];
        }
    } catch (Exception $e) { /* use defaults */ }

    $ext = null;
    try {
        $stmt = $pdo->prepare("
            SELECT e.extension, e.password AS sip_password
            FROM ws_user_extensions wue
            JOIN v_extensions e ON e.extension = wue.extension AND e.domain_uuid = ? AND e.enabled = true
            WHERE wue.workspace_email = ?
            LIMIT 1
        ");
        $stmt->execute([$domain_uuid, $email]);
        $ext = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    } catch (Exception $e) { /* fall through */ }

    if (!$ext) {
        $stmt = $pdo->prepare("
            SELECT e.extension, e.password AS sip_password
            FROM v_extensions e
            JOIN v_extension_users eu ON eu.extension_uuid = e.extension_uuid
            JOIN v_users u            ON u.user_uuid = eu.user_uuid
            WHERE u.username = ? AND u.domain_uuid = ?
            AND e.enabled = true
            LIMIT 1
        ");
        $stmt->execute([$email, $domain_uuid]);
        $ext = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    echo json_encode([
        'ok'           => true,
        'wss_url'      => $wss_url,
        'sip_domain'   => $sip_domain,
        'extension'    => $ext['extension']    ?? null,
        'sip_password' => $ext['sip_password'] ?? null,
    ]);
    exit;
}

// ── SIP NEXT EXT ──────────────────────────────────────────────────────────────
if ($action === 'sip_next_ext') {
    try {
        $stmt = $pdo->prepare("
            SELECT COALESCE(MAX(extension::integer), 1000) + 1 AS next_ext
            FROM v_extensions
            WHERE domain_uuid = ? AND extension ~ '^10[0-9]{2}$'
        ");
        $stmt->execute([$domain_uuid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        echo json_encode(['ok' => true, 'extension' => (string)$row['next_ext']]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── SIP REGISTRATIONS ─────────────────────────────────────────────────────────
if ($action === 'sip_registrations') {
    $raw = shell_exec('fs_cli -x "show registrations as json" 2>/dev/null');
    $data = $raw ? json_decode($raw, true) : null;
    if (!$data || !isset($data['rows'])) {
        echo json_encode(['ok' => true, 'registered' => []]);
        exit;
    }
    $registered = array_values(array_unique(array_column($data['rows'], 'reg_user')));
    echo json_encode(['ok' => true, 'registered' => $registered]);
    exit;
}

// ── SIP PROVISION ─────────────────────────────────────────────────────────────
if ($action === 'sip_provision') {
    $email     = trim($body['email']      ?? '');
    $user_name = trim($body['name']       ?? '');
    $extension = trim($body['extension']  ?? '');
    $create_voicemail = !empty($body['create_voicemail']);
    $create_agent     = !empty($body['create_agent']);

    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    try {
        if (!$extension) {
            $stmt = $pdo->prepare("SELECT COALESCE(MAX(extension::integer), 1000) + 1 AS next_ext FROM v_extensions WHERE domain_uuid = ? AND extension ~ '^10[0-9]{2}$'");
            $stmt->execute([$domain_uuid]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            $extension = (string)$row['next_ext'];
        }

        $stmt = $pdo->prepare("SELECT extension_uuid, password FROM v_extensions WHERE extension = ? AND domain_uuid = ?");
        $stmt->execute([$extension, $domain_uuid]);
        $existing_ext = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existing_ext) {
            $sip_pwd = $existing_ext['password'];
            $ext_uuid = $existing_ext['extension_uuid'];
        } else {
            $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
            $sip_pwd = '';
            for ($i = 0; $i < 16; $i++) $sip_pwd .= $chars[random_int(0, strlen($chars) - 1)];

            $pdo->beginTransaction();
            $ext_uuid = uuid();
            $name_parts = explode(' ', trim($user_name ?: $extension), 2);
            $first_name = $name_parts[0];
            $last_name  = $name_parts[1] ?? '';

            $pdo->prepare("
                INSERT INTO v_extensions (
                    extension_uuid, domain_uuid, extension, password,
                    effective_caller_id_name, effective_caller_id_number,
                    outbound_caller_id_name, outbound_caller_id_number,
                    directory_first_name, directory_last_name,
                    directory_visible, directory_exten_visible,
                    user_context, call_timeout,
                    max_registrations, limit_max,
                    do_not_disturb, enabled, description,
                    insert_date, insert_user
                ) VALUES (
                    ?, ?, ?, ?,
                    ?, ?,
                    ?, ?,
                    ?, ?,
                    true, true,
                    ?, 30,
                    '5', '5',
                    'false', true, ?,
                    now(), ?::uuid
                )
            ")->execute([
                $ext_uuid, $domain_uuid, $extension, $sip_pwd,
                $user_name ?: $extension, $extension,
                $user_name ?: $extension, $extension,
                $first_name, $last_name,
                $domain,
                $user_name ?: $extension,
                $admin_uuid
            ]);
            $pdo->commit();
        }

        // Create voicemail if requested
        if ($create_voicemail) {
            $vm_check = $pdo->prepare("SELECT voicemail_uuid FROM v_voicemails WHERE voicemail_id = ? AND domain_uuid = ?");
            $vm_check->execute([$extension, $domain_uuid]);
            if (!$vm_check->fetch()) {
                $vm_uuid = uuid();
                $pdo->prepare("
                    INSERT INTO v_voicemails (voicemail_uuid, domain_uuid, voicemail_id, voicemail_password, voicemail_enabled, voicemail_mail_to, voicemail_attach_file, voicemail_local_after_email, voicemail_description, insert_date, insert_user)
                    VALUES (?, ?, ?, ?, true, ?, 'true', true, ?, now(), ?::uuid)
                ")->execute([$vm_uuid, $domain_uuid, $extension, $extension, $email, $user_name ?: $extension, $admin_uuid]);
            }
        }

        // Create call center agent if requested
        if ($create_agent) {
            $ag_check = $pdo->prepare("SELECT call_center_agent_uuid FROM v_call_center_agents WHERE agent_name = ? AND domain_uuid = ?");
            $agent_name_full = ($user_name ?: $extension) . '@' . $domain;
            $ag_check->execute([$agent_name_full, $domain_uuid]);
            if (!$ag_check->fetch()) {
                $ag_uuid = uuid();
                $agent_contact = "user/{$extension}@{$domain}";
                $pdo->prepare("
                    INSERT INTO v_call_center_agents (call_center_agent_uuid, domain_uuid, agent_name, agent_type, agent_call_timeout, agent_contact, agent_status, agent_max_no_answer, agent_wrap_up_time, agent_reject_delay_time, agent_busy_delay_time, insert_date, insert_user)
                    VALUES (?, ?, ?, 'callback', 20, ?, 'Available', 3, 10, 10, 10, now(), ?::uuid)
                ")->execute([$ag_uuid, $domain_uuid, $agent_name_full, $agent_contact, $admin_uuid]);
            }
        }

        // Upsert ws_user_extensions mapping
        $pdo->prepare("
            INSERT INTO ws_user_extensions (workspace_email, extension)
            VALUES (?, ?)
            ON CONFLICT (workspace_email) DO UPDATE SET extension = EXCLUDED.extension
        ")->execute([$email, $extension]);

        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        foreach (glob('/var/cache/fusionpbx/directory.*') as $f) @unlink($f);

        echo json_encode(['ok' => true, 'extension' => $extension, 'sip_password' => $sip_pwd, 'message' => "Extension $extension provisioned for $email."]);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── SIP ASSIGN ────────────────────────────────────────────────────────────────
if ($action === 'sip_assign') {
    $email     = trim($body['email']        ?? '');
    $extension = trim($body['extension']    ?? '');
    $sip_pwd   = trim($body['sip_password'] ?? '');
    $user_name = trim($body['name']         ?? '');
    $create_voicemail = !empty($body['create_voicemail']);
    $create_agent     = !empty($body['create_agent']);

    if (!$email || !$extension) {
        echo json_encode(['ok' => false, 'message' => 'Email and extension are required']);
        exit;
    }

    try {
        // 1. Upsert ws_user_extensions mapping
        $pdo->prepare("
            INSERT INTO ws_user_extensions (workspace_email, extension)
            VALUES (?, ?)
            ON CONFLICT (workspace_email) DO UPDATE SET extension = EXCLUDED.extension
        ")->execute([$email, $extension]);

        // 2. If a new SIP password was provided, update v_extensions
        if ($sip_pwd) {
            $pdo->prepare("UPDATE v_extensions SET password = ? WHERE extension = ? AND domain_uuid = ?")->execute([$sip_pwd, $extension, $domain_uuid]);
        }

        // 3. Name sync — update v_extensions name fields if name provided
        if ($user_name) {
            $name_parts = explode(' ', $user_name, 2);
            $first_name = $name_parts[0];
            $last_name  = $name_parts[1] ?? '';
            $pdo->prepare("
                UPDATE v_extensions SET
                    effective_caller_id_name = ?, outbound_caller_id_name = ?,
                    directory_first_name = ?, directory_last_name = ?, description = ?
                WHERE extension = ? AND domain_uuid = ?
            ")->execute([$user_name, $user_name, $first_name, $last_name, $user_name, $extension, $domain_uuid]);

            // Update call center agent name
            $old_agent = $pdo->prepare("SELECT call_center_agent_uuid, agent_name FROM v_call_center_agents WHERE agent_contact = ? AND domain_uuid = ?");
            $old_agent->execute(["user/{$extension}@{$domain}", $domain_uuid]);
            $ag = $old_agent->fetch(PDO::FETCH_ASSOC);
            if ($ag) {
                $new_agent_name = $user_name . '@' . $domain;
                $pdo->prepare("UPDATE v_call_center_agents SET agent_name = ?, update_date = now() WHERE call_center_agent_uuid = ?")->execute([$new_agent_name, $ag['call_center_agent_uuid']]);
                // Update tiers too
                $pdo->prepare("UPDATE v_call_center_tiers SET agent_name = ? WHERE call_center_agent_uuid = ?")->execute([$new_agent_name, $ag['call_center_agent_uuid']]);
            }
        }

        // 4. Create voicemail if requested
        if ($create_voicemail) {
            $vm_check = $pdo->prepare("SELECT voicemail_uuid FROM v_voicemails WHERE voicemail_id = ? AND domain_uuid = ?");
            $vm_check->execute([$extension, $domain_uuid]);
            if (!$vm_check->fetch()) {
                $vm_uuid = uuid();
                $pdo->prepare("
                    INSERT INTO v_voicemails (voicemail_uuid, domain_uuid, voicemail_id, voicemail_password, voicemail_enabled, voicemail_mail_to, voicemail_attach_file, voicemail_local_after_email, voicemail_description, insert_date, insert_user)
                    VALUES (?, ?, ?, ?, true, ?, 'true', true, ?, now(), ?::uuid)
                ")->execute([$vm_uuid, $domain_uuid, $extension, $extension, $email, $user_name ?: $extension, $admin_uuid]);
            }
        }

        // 5. Create agent if requested
        if ($create_agent) {
            $agent_name_full = ($user_name ?: $extension) . '@' . $domain;
            $agent_contact = "user/{$extension}@{$domain}";
            $ag_check = $pdo->prepare("SELECT call_center_agent_uuid FROM v_call_center_agents WHERE agent_contact = ? AND domain_uuid = ?");
            $ag_check->execute([$agent_contact, $domain_uuid]);
            if (!$ag_check->fetch()) {
                $ag_uuid = uuid();
                $pdo->prepare("
                    INSERT INTO v_call_center_agents (call_center_agent_uuid, domain_uuid, agent_name, agent_type, agent_call_timeout, agent_contact, agent_status, agent_max_no_answer, agent_wrap_up_time, agent_reject_delay_time, agent_busy_delay_time, insert_date, insert_user)
                    VALUES (?, ?, ?, 'callback', 20, ?, 'Available', 3, 10, 10, 10, now(), ?::uuid)
                ")->execute([$ag_uuid, $domain_uuid, $agent_name_full, $agent_contact, $admin_uuid]);
            }
        }

        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        foreach (glob('/var/cache/fusionpbx/directory.*') as $f) @unlink($f);

        echo json_encode(['ok' => true, 'message' => "Extension $extension mapped to $email."]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── FUSION GET USER ───────────────────────────────────────────────────────────
if ($action === 'fusion_get_user') {
    $email = trim($body['email'] ?? '');
    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    $stmt = $pdo->prepare("
        SELECT u.user_uuid, u.username, u.user_email, u.user_enabled, u.user_type,
               string_agg(ug.group_name, ',' ORDER BY ug.group_name) AS groups
        FROM v_users u
        LEFT JOIN v_user_groups ug ON ug.user_uuid = u.user_uuid
        WHERE (u.username = ? OR u.user_email = ?) AND u.domain_uuid = ?
        GROUP BY u.user_uuid, u.username, u.user_email, u.user_enabled, u.user_type
        LIMIT 1
    ");
    $stmt->execute([$email, $email, $domain_uuid]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;

    $ext = null;
    if ($user) {
        $stmt2 = $pdo->prepare("
            SELECT e.extension, e.password AS sip_password,
                   e.effective_caller_id_name, e.effective_caller_id_number,
                   e.outbound_caller_id_name, e.outbound_caller_id_number,
                   e.directory_first_name, e.directory_last_name,
                   e.enabled, e.call_timeout,
                   e.max_registrations, e.do_not_disturb, e.user_context
            FROM v_extensions e
            JOIN v_extension_users eu ON eu.extension_uuid = e.extension_uuid
            WHERE eu.user_uuid = ? AND e.domain_uuid = ?
            LIMIT 1
        ");
        $stmt2->execute([$user['user_uuid'], $domain_uuid]);
        $ext = $stmt2->fetch(PDO::FETCH_ASSOC) ?: null;
    }
    if (!$ext) {
        $stmt3 = $pdo->prepare("
            SELECT e.extension, e.password AS sip_password,
                   e.effective_caller_id_name, e.effective_caller_id_number,
                   e.outbound_caller_id_name, e.outbound_caller_id_number,
                   e.directory_first_name, e.directory_last_name,
                   e.enabled, e.call_timeout,
                   e.max_registrations, e.do_not_disturb, e.user_context
            FROM ws_user_extensions wue
            JOIN v_extensions e ON e.extension = wue.extension AND e.domain_uuid = ?
            WHERE wue.workspace_email = ?
            LIMIT 1
        ");
        $stmt3->execute([$domain_uuid, $email]);
        $ext = $stmt3->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    echo json_encode(['ok' => true, 'user' => $user, 'extension' => $ext]);
    exit;
}

// ── DEVICE VENDORS ────────────────────────────────────────────────────────────
if ($action === 'device_vendors') {
    $stmt = $pdo->query("SELECT device_vendor_uuid, name FROM v_device_vendors WHERE enabled = true ORDER BY name");
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(['ok' => true, 'vendors' => $rows]);
    exit;
}

// ── DEVICE GET ────────────────────────────────────────────────────────────────
if ($action === 'device_get') {
    $email = trim($body['email'] ?? '');
    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    $ext_stmt = $pdo->prepare("
        SELECT wue.extension, e.password AS sip_password,
               e.effective_caller_id_name, e.extension AS ext_number
        FROM ws_user_extensions wue
        JOIN v_extensions e ON e.extension = wue.extension AND e.domain_uuid = ?
        WHERE wue.workspace_email = ?
        LIMIT 1
    ");
    $ext_stmt->execute([$domain_uuid, $email]);
    $ext = $ext_stmt->fetch(PDO::FETCH_ASSOC) ?: null;

    $device = null;
    $line   = null;
    $user_stmt = $pdo->prepare("SELECT user_uuid FROM v_users WHERE (username = ? OR user_email = ?) AND domain_uuid = ? LIMIT 1");
    $user_stmt->execute([$email, $email, $domain_uuid]);
    $fu = $user_stmt->fetch(PDO::FETCH_ASSOC);
    if ($fu) {
        $d_stmt = $pdo->prepare("SELECT * FROM v_devices WHERE device_user_uuid = ? AND domain_uuid = ? ORDER BY insert_date DESC LIMIT 1");
        $d_stmt->execute([$fu['user_uuid'], $domain_uuid]);
        $device = $d_stmt->fetch(PDO::FETCH_ASSOC) ?: null;
        if ($device) {
            $l_stmt = $pdo->prepare("SELECT * FROM v_device_lines WHERE device_uuid = ? ORDER BY line_number LIMIT 1");
            $l_stmt->execute([$device['device_uuid']]);
            $line = $l_stmt->fetch(PDO::FETCH_ASSOC) ?: null;
        }
    }

    echo json_encode(['ok' => true, 'extension' => $ext, 'device' => $device, 'line' => $line]);
    exit;
}

// ── DEVICE SAVE ───────────────────────────────────────────────────────────────
if ($action === 'device_save') {
    $email       = trim($body['email']       ?? '');
    $mac         = strtolower(preg_replace('/[^a-fA-F0-9]/', '', $body['mac'] ?? ''));
    $label       = trim($body['label']       ?? '');
    $vendor      = trim($body['vendor']      ?? '');
    $model       = trim($body['model']       ?? '');
    $description = trim($body['description'] ?? '');
    $server_addr = trim($body['server_address']    ?? 'fusion.jedapps.com');
    $display     = trim($body['display_name']      ?? '');
    $user_id     = trim($body['user_id']           ?? '');
    $auth_id     = trim($body['auth_id']           ?? '');
    $sip_pwd     = trim($body['password']          ?? '');
    $port        = (int)($body['sip_port']         ?? 5060);
    $transport   = trim($body['sip_transport']     ?? 'TCP');
    $expires     = (int)($body['register_expires'] ?? 120);
    $device_uuid = trim($body['device_uuid']       ?? '');

    if (!$email || !$mac) { echo json_encode(['ok' => false, 'message' => 'Email and MAC address are required']); exit; }

    $user_stmt = $pdo->prepare("SELECT user_uuid FROM v_users WHERE (username = ? OR user_email = ?) AND domain_uuid = ? LIMIT 1");
    $user_stmt->execute([$email, $email, $domain_uuid]);
    $fu = $user_stmt->fetch(PDO::FETCH_ASSOC);
    $fusion_user_uuid = $fu['user_uuid'] ?? null;

    $pdo->beginTransaction();
    try {
        if ($device_uuid) {
            $pdo->prepare("
                UPDATE v_devices SET
                    device_address = ?, device_label = ?, device_vendor = ?,
                    device_model = ?, device_description = ?,
                    device_user_uuid = ?::uuid, update_date = now(), update_user = ?::uuid
                WHERE device_uuid = ? AND domain_uuid = ?
            ")->execute([$mac, $label, $vendor, $model, $description, $fusion_user_uuid, $admin_uuid, $device_uuid, $domain_uuid]);

            $pdo->prepare("
                UPDATE v_device_lines SET
                    server_address = ?, display_name = ?, user_id = ?, auth_id = ?,
                    password = ?, sip_port = ?, sip_transport = ?, register_expires = ?,
                    enabled = true, update_date = now(), update_user = ?::uuid
                WHERE device_uuid = ? AND line_number = '1'
            ")->execute([$server_addr, $display, $user_id, $auth_id, $sip_pwd, $port, $transport, $expires, $admin_uuid, $device_uuid]);
        } else {
            $device_uuid = uuid();
            $pdo->prepare("
                INSERT INTO v_devices (
                    device_uuid, domain_uuid, device_address, device_label,
                    device_vendor, device_model, device_description,
                    device_enabled, device_user_uuid, insert_date, insert_user
                ) VALUES (?, ?, ?, ?, ?, ?, ?, true, ?::uuid, now(), ?::uuid)
            ")->execute([$device_uuid, $domain_uuid, $mac, $label, $vendor, $model, $description, $fusion_user_uuid, $admin_uuid]);

            $line_uuid = uuid();
            $pdo->prepare("
                INSERT INTO v_device_lines (
                    device_line_uuid, domain_uuid, device_uuid, line_number,
                    server_address, display_name, user_id, auth_id, password,
                    sip_port, sip_transport, register_expires, enabled,
                    insert_date, insert_user
                ) VALUES (?, ?, ?, '1', ?, ?, ?, ?, ?, ?, ?, ?, true, now(), ?::uuid)
            ")->execute([$line_uuid, $domain_uuid, $device_uuid, $server_addr, $display, $user_id, $auth_id, $sip_pwd, $port, $transport, $expires, $admin_uuid]);
        }
        $pdo->commit();
        echo json_encode(['ok' => true, 'device_uuid' => $device_uuid, 'message' => 'Device saved.']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── DEVICE DELETE ─────────────────────────────────────────────────────────────
if ($action === 'device_delete') {
    $device_uuid = trim($body['device_uuid'] ?? '');
    if (!$device_uuid) { echo json_encode(['ok' => false, 'message' => 'device_uuid required']); exit; }
    $pdo->beginTransaction();
    try {
        $pdo->prepare("DELETE FROM v_device_lines WHERE device_uuid = ?")->execute([$device_uuid]);
        $pdo->prepare("DELETE FROM v_devices WHERE device_uuid = ? AND domain_uuid = ?")->execute([$device_uuid, $domain_uuid]);
        $pdo->commit();
        echo json_encode(['ok' => true, 'message' => 'Device deleted.']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── CALL TRANSFER ─────────────────────────────────────────────────────────────
if ($action === 'call_transfer') {
    $from_ext = trim($body['from_extension'] ?? '');
    $to_ext   = trim($body['to_extension']   ?? '');
    $mode     = trim($body['mode']           ?? 'blind');

    if (!$from_ext || !$to_ext) {
        echo json_encode(['ok' => false, 'message' => 'from_extension and to_extension required']);
        exit;
    }

    // Determine target type: extension, ring_group, or queue
    $target_type = 'extension';
    $target_queue_ext = null;

    // Check if target is a ring group extension
    $rg_stmt = $pdo->prepare("SELECT ring_group_uuid FROM v_ring_groups WHERE ring_group_extension = ? AND domain_uuid = ?");
    $rg_stmt->execute([$to_ext, $domain_uuid]);
    if ($rg_stmt->fetch()) {
        $target_type = 'ring_group';
    }

    // Check if target is a queue extension
    $q_stmt = $pdo->prepare("SELECT call_center_queue_uuid, queue_name FROM v_call_center_queues WHERE queue_extension = ? AND domain_uuid = ?");
    $q_stmt->execute([$to_ext, $domain_uuid]);
    if ($q_stmt->fetch()) {
        $target_type = 'queue';
    }

    // If target is an extension, check its availability
    $ext_available = true;
    $fallback_queue_ext = null;
    if ($target_type === 'extension') {
        // Check extension status (DND, busy, etc.)
        $ext_stmt = $pdo->prepare("SELECT extension, do_not_disturb, forward_all_enabled, forward_all_destination FROM v_extensions WHERE extension = ? AND domain_uuid = ?");
        $ext_stmt->execute([$to_ext, $domain_uuid]);
        $ext_row = $ext_stmt->fetch(PDO::FETCH_ASSOC);
        if ($ext_row) {
            $dnd = strtolower($ext_row['do_not_disturb'] ?? 'false');
            // Get user_status from ws_users (not in v_extensions)
            $us_stmt = $pdo->prepare("SELECT user_status FROM ws_users WHERE sip_extension = ? LIMIT 1");
            $us_stmt->execute([$to_ext]);
            $us_row = $us_stmt->fetch(PDO::FETCH_ASSOC);
            $status = strtolower($us_row['user_status'] ?? 'available');
            if ($dnd === 'true' || $dnd === true || $status === 'dnd' || $status === 'busy') {
                $ext_available = false;
            }
        }

        // Check if extension is registered (SIP registration)
        if ($ext_available) {
            $reg_output = shell_exec("fs_cli -x 'sofia status profile internal reg' 2>/dev/null") ?: '';
            if (strpos($reg_output, "User:       \t{$to_ext}@") === false &&
                strpos($reg_output, "User:\t{$to_ext}@") === false &&
                strpos($reg_output, "{$to_ext}@{$domain}") === false) {
                // Not registered — check if the string appears anywhere
                if (strpos($reg_output, $to_ext . '@') === false) {
                    $ext_available = false;
                }
            }
        }

        // If not available, find fallback: queue → ring group → voicemail
        if (!$ext_available) {
            // 1) Check explicit primary_queue_uuid in ws_user_extensions
            $pq_stmt = $pdo->prepare("SELECT primary_queue_uuid FROM ws_user_extensions WHERE extension = ?");
            $pq_stmt->execute([$to_ext]);
            $pq_row = $pq_stmt->fetch(PDO::FETCH_ASSOC);
            $primary_q_uuid = $pq_row['primary_queue_uuid'] ?? null;

            if ($primary_q_uuid) {
                $q2 = $pdo->prepare("SELECT queue_extension FROM v_call_center_queues WHERE call_center_queue_uuid = ? AND domain_uuid = ?");
                $q2->execute([$primary_q_uuid, $domain_uuid]);
                $q2_row = $q2->fetch(PDO::FETCH_ASSOC);
                $fallback_queue_ext = $q2_row['queue_extension'] ?? null;
            }

            // 2) Fallback: find queue via call center tiers (lowest tier_level = primary)
            if (!$fallback_queue_ext) {
                $tier_stmt = $pdo->prepare("
                    SELECT q.queue_extension
                    FROM v_call_center_tiers t
                    JOIN v_call_center_agents a ON a.call_center_agent_uuid = t.call_center_agent_uuid
                    JOIN v_call_center_queues q ON q.call_center_queue_uuid = t.call_center_queue_uuid
                    WHERE a.agent_contact LIKE ? AND t.domain_uuid = ?
                    ORDER BY t.tier_level ASC, t.tier_position ASC
                    LIMIT 1
                ");
                $tier_stmt->execute(['%/' . $to_ext . '@%', $domain_uuid]);
                $tier_row = $tier_stmt->fetch(PDO::FETCH_ASSOC);
                $fallback_queue_ext = $tier_row['queue_extension'] ?? null;
            }

            // 3) If not in any queue, check ring groups
            $fallback_rg_ext = null;
            if (!$fallback_queue_ext) {
                $rg_stmt = $pdo->prepare("
                    SELECT rg.ring_group_extension
                    FROM v_ring_group_destinations rgd
                    JOIN v_ring_groups rg ON rg.ring_group_uuid = rgd.ring_group_uuid
                    WHERE rgd.destination_number = ? AND rg.domain_uuid = ? AND rg.ring_group_enabled = 'true'
                    ORDER BY rg.ring_group_extension ASC
                    LIMIT 1
                ");
                $rg_stmt->execute([$to_ext, $domain_uuid]);
                $rg_row = $rg_stmt->fetch(PDO::FETCH_ASSOC);
                $fallback_rg_ext = $rg_row['ring_group_extension'] ?? null;
            }
        }
    }

    // Determine the transfer destination and announcement type
    $transfer_dest = $to_ext;
    $announcement = 'extension'; // extension | representative | unavailable
    $fallback_info = null;

    if (!$ext_available && $fallback_queue_ext) {
        // Extension unavailable — route to their queue
        $transfer_dest = $fallback_queue_ext;
        $announcement = 'unavailable';
        $target_type = 'queue_fallback';
        $fallback_info = 'queue:' . $fallback_queue_ext;
    } elseif (!$ext_available && $fallback_rg_ext) {
        // Extension unavailable, not in queue — route to their ring group
        $transfer_dest = $fallback_rg_ext;
        $announcement = 'unavailable';
        $target_type = 'ring_group_fallback';
        $fallback_info = 'ring_group:' . $fallback_rg_ext;
    } elseif (!$ext_available) {
        // Extension unavailable, not in queue or ring group — will go to voicemail via dialplan
        $announcement = 'unavailable';
        $fallback_info = 'voicemail';
    } elseif ($target_type === 'ring_group' || $target_type === 'queue') {
        $announcement = 'representative';
    }

    // Find the active channels for this call
    $channels_raw = shell_exec('fs_cli -x "show channels as json" 2>/dev/null');
    $channels_data = $channels_raw ? json_decode($channels_raw, true) : null;
    $from_uuid = null;
    $other_uuid = null;
    $call_uuid = null;

    if ($channels_data && isset($channels_data['rows'])) {
        // Find the from_extension's channel
        foreach ($channels_data['rows'] as $ch) {
            $cid_num = $ch['cid_num'] ?? '';
            $dest = $ch['dest'] ?? '';
            $name = $ch['name'] ?? '';
            if ($cid_num === $from_ext || $dest === $from_ext || preg_match("/\/{$from_ext}@/", $name)) {
                $from_uuid = $ch['uuid'] ?? null;
                $call_uuid = $ch['call_uuid'] ?? null;
                break;
            }
        }
        // Find the other leg
        if ($call_uuid) {
            foreach ($channels_data['rows'] as $ch) {
                if (($ch['call_uuid'] ?? '') === $call_uuid && ($ch['uuid'] ?? '') !== $from_uuid) {
                    $other_uuid = $ch['uuid'] ?? null;
                    break;
                }
            }
        }
    }

    if (!$from_uuid) {
        echo json_encode(['ok' => false, 'message' => 'No active channel found for extension ' . $from_ext]);
        exit;
    }

    if ($other_uuid) {
        // Transfer the other party to workspace_transfer dialplan
        // Set variables so the dialplan knows which announcement to play and where to route
        shell_exec("fs_cli -x \"uuid_break {$other_uuid}\" 2>/dev/null");
        shell_exec("fs_cli -x \"uuid_setvar {$other_uuid} ws_transfer_dest {$transfer_dest}\" 2>/dev/null");
        shell_exec("fs_cli -x \"uuid_setvar {$other_uuid} ws_transfer_type {$announcement}\" 2>/dev/null");
        shell_exec("fs_cli -x \"uuid_setvar {$other_uuid} ws_domain {$domain}\" 2>/dev/null");

        // Set fallback queue for when target extension doesn't answer
        // Look up the queue the target extension belongs to (lowest tier_level = primary)
        $fb_queue_ext = $fallback_queue_ext;
        if (!$fb_queue_ext && $target_type === 'extension') {
            $fb_stmt = $pdo->prepare("
                SELECT q.queue_extension
                FROM v_call_center_tiers t
                JOIN v_call_center_agents a ON a.call_center_agent_uuid = t.call_center_agent_uuid
                JOIN v_call_center_queues q ON q.call_center_queue_uuid = t.call_center_queue_uuid
                WHERE a.agent_contact LIKE ? AND t.domain_uuid = ?
                ORDER BY t.tier_level ASC, t.tier_position ASC LIMIT 1
            ");
            $fb_stmt->execute(['%/' . $to_ext . '@%', $domain_uuid]);
            $fb_row = $fb_stmt->fetch(PDO::FETCH_ASSOC);
            $fb_queue_ext = $fb_row['queue_extension'] ?? null;
        }
        if ($fb_queue_ext) {
            shell_exec("fs_cli -x \"uuid_setvar {$other_uuid} ws_fallback_queue {$fb_queue_ext}\" 2>/dev/null");
        }
        // First, unbridge the two legs so the transfer doesn't cascade a hangup
        shell_exec("fs_cli -x \"uuid_setvar {$from_uuid} hangup_after_bridge false\" 2>/dev/null");
        shell_exec("fs_cli -x \"uuid_setvar {$other_uuid} hangup_after_bridge false\" 2>/dev/null");

        // Transfer the other party to the workspace_transfer dialplan
        $cmd = "uuid_transfer {$other_uuid} ws_xfer_{$transfer_dest} XML {$domain}";
        $result = shell_exec("fs_cli -x \"{$cmd}\" 2>/dev/null");

        // Now safely hang up the agent's leg after transfer has detached the other party
        usleep(300000); // 300ms for transfer to take effect
        shell_exec("fs_cli -x \"uuid_kill {$from_uuid} NORMAL_CLEARING\" 2>/dev/null");
    } else {
        // Fallback: transfer with -bleg
        $cmd = "uuid_transfer {$from_uuid} -bleg {$transfer_dest} XML {$domain}";
        $result = shell_exec("fs_cli -x \"{$cmd}\" 2>/dev/null");
    }

    echo json_encode([
        'ok' => true,
        'message' => 'Transfer initiated',
        'target_type' => $target_type,
        'announcement' => $announcement,
        'transfer_dest' => $transfer_dest,
        'ext_available' => $ext_available,
        'fallback' => $fallback_info,
        'result' => trim($result ?? '')
    ]);
    exit;
}


// ── CALL CHANNELS ─────────────────────────────────────────────────────────────
if ($action === 'call_channels') {
    $raw = shell_exec('fs_cli -x "show channels as json" 2>/dev/null');
    $data = $raw ? json_decode($raw, true) : null;
    echo json_encode(['ok' => true, 'channels' => $data['rows'] ?? [], 'count' => $data['row_count'] ?? 0]);
    exit;
}

// ── KICK USER ─────────────────────────────────────────────────────────────────
if ($action === 'kick_user') {
    $id = trim($body['id'] ?? '');
    if (!$id) { echo json_encode(['ok' => false, 'message' => 'id required']); exit; }

    try {
        // Get user's extension from ws_users
        $stmt = $pdo->prepare("SELECT email, sip_extension FROM ws_users WHERE id = ?");
        $stmt->execute([$id]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$user) { echo json_encode(['ok' => false, 'message' => 'User not found']); exit; }

        // Flush SIP registration if extension exists
        $ext = $user['sip_extension'];
        if (!$ext) {
            $we = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we->execute([$user['email']]);
            $row = $we->fetch(PDO::FETCH_ASSOC);
            $ext = $row['extension'] ?? null;
        }
        if ($ext) {
            shell_exec("fs_cli -x \"sofia profile internal flush_inbound_reg {$ext}@{$domain}\" 2>/dev/null");
        }

        // Clear logged_in_at
        $pdo->prepare("UPDATE ws_users SET logged_in_at = NULL WHERE id = ?")->execute([$id]);

        echo json_encode(['ok' => true, 'message' => 'User kicked.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => 'Error: ' . $e->getMessage()]);
    }
    exit;
}

// ── PROFILE GET ───────────────────────────────────────────────────────────────
if ($action === 'profile_get') {
    $email = trim($body['email'] ?? '');
    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    try {
        // Get ws_users profile
        $stmt = $pdo->prepare("SELECT id, name, email, mobile, role, twofa, user_status, sip_extension, created_at FROM ws_users WHERE email = ?");
        $stmt->execute([$email]);
        $profile = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$profile) { echo json_encode(['ok' => false, 'message' => 'User not found']); exit; }

        // Get extension details
        $ext_num = $profile['sip_extension'];
        if (!$ext_num) {
            $we = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we->execute([$email]);
            $row = $we->fetch(PDO::FETCH_ASSOC);
            $ext_num = $row['extension'] ?? null;
        }

        $ext = [];
        if ($ext_num) {
            $es = $pdo->prepare("SELECT extension, password, effective_caller_id_name, effective_caller_id_number, outbound_caller_id_name, outbound_caller_id_number, directory_first_name, directory_last_name, call_timeout, max_registrations, do_not_disturb, forward_all_enabled, forward_all_destination, forward_busy_enabled, forward_busy_destination, forward_no_answer_enabled, forward_no_answer_destination FROM v_extensions WHERE extension = ? AND domain_uuid = ?");
            $es->execute([$ext_num, $domain_uuid]);
            $ext = $es->fetch(PDO::FETCH_ASSOC) ?: [];
        }

        // Get voicemail settings
        $vm = [];
        if ($ext_num) {
            $vs = $pdo->prepare("SELECT voicemail_password, voicemail_enabled, voicemail_mail_to, voicemail_attach_file, voicemail_local_after_email FROM v_voicemails WHERE voicemail_id = ? AND domain_uuid = ?");
            $vs->execute([$ext_num, $domain_uuid]);
            $vm = $vs->fetch(PDO::FETCH_ASSOC) ?: [];
        }

        $profile['ext'] = $ext_num;

        // Get primary queue for this extension
        $primary_queue_uuid = null;
        if ($ext_num) {
            $pq = $pdo->prepare("SELECT primary_queue_uuid FROM ws_user_extensions WHERE extension = ?");
            $pq->execute([$ext_num]);
            $pq_row = $pq->fetch(PDO::FETCH_ASSOC);
            $primary_queue_uuid = $pq_row['primary_queue_uuid'] ?? null;
        }
        $profile['primary_queue_uuid'] = $primary_queue_uuid;

        // Get list of queues this extension is a member of
        $my_queues = [];
        if ($ext_num) {
            $mq = $pdo->prepare("
                SELECT q.call_center_queue_uuid, q.queue_name, q.queue_extension
                FROM v_call_center_tiers t
                JOIN v_call_center_agents a ON a.call_center_agent_uuid = t.call_center_agent_uuid
                JOIN v_call_center_queues q ON q.call_center_queue_uuid = t.call_center_queue_uuid
                WHERE a.agent_contact LIKE ? AND t.domain_uuid = ?
                ORDER BY t.tier_level ASC
            ");
            $mq->execute(['%/' . $ext_num . '@%', $domain_uuid]);
            $my_queues = $mq->fetchAll(PDO::FETCH_ASSOC);
        }

        echo json_encode(['ok' => true, 'profile' => $profile, 'ext' => $ext, 'voicemail' => $vm, 'my_queues' => $my_queues]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── PROFILE SAVE ──────────────────────────────────────────────────────────────
if ($action === 'profile_save') {
    $email = trim($body['email'] ?? '');
    if (!$email) { echo json_encode(['ok' => false, 'message' => 'Email required']); exit; }

    try {
        // Update ws_users fields
        $updates = [];
        $vals = [];
        if (isset($body['user_status'])) { $updates[] = "user_status = ?"; $vals[] = $body['user_status']; }
        if (isset($body['mobile']))      { $updates[] = "mobile = ?"; $vals[] = $body['mobile']; }
        if (!empty($body['new_password'])) {
            $updates[] = "password = ?";
            $vals[] = password_hash($body['new_password'], PASSWORD_BCRYPT);
        }
        if (!empty($updates)) {
            $updates[] = "updated_at = now()";
            $vals[] = $email;
            $pdo->prepare("UPDATE ws_users SET " . implode(', ', $updates) . " WHERE email = ?")->execute($vals);
        }

        // Update extension settings
        if (isset($body['ext']) && is_array($body['ext'])) {
            $ext_data = $body['ext'];
            // Resolve extension number
            $ext_num = null;
            $we = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we->execute([$email]);
            $row = $we->fetch(PDO::FETCH_ASSOC);
            $ext_num = $row['extension'] ?? null;

            if (!$ext_num) {
                $ws = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws->execute([$email]);
                $row = $ws->fetch(PDO::FETCH_ASSOC);
                $ext_num = $row['sip_extension'] ?? null;
            }

            if ($ext_num) {
                $ext_sets = [];
                $ext_vals = [];
                $allowed = ['effective_caller_id_name','effective_caller_id_number','outbound_caller_id_name','outbound_caller_id_number','call_timeout','max_registrations','do_not_disturb','forward_all_enabled','forward_all_destination','forward_busy_enabled','forward_busy_destination','forward_no_answer_enabled','forward_no_answer_destination'];
                foreach ($allowed as $col) {
                    if (isset($ext_data[$col])) {
                        $ext_sets[] = "$col = ?";
                        $ext_vals[] = $ext_data[$col];
                    }
                }
                if (!empty($ext_sets)) {
                    $ext_vals[] = $ext_num;
                    $ext_vals[] = $domain_uuid;
                    $pdo->prepare("UPDATE v_extensions SET " . implode(', ', $ext_sets) . " WHERE extension = ? AND domain_uuid = ?")->execute($ext_vals);
                }

                // Update SIP password if provided
                if (!empty($body['new_sip_password'])) {
                    $pdo->prepare("UPDATE v_extensions SET password = ? WHERE extension = ? AND domain_uuid = ?")->execute([$body['new_sip_password'], $ext_num, $domain_uuid]);
                }
            }
        }

        // Update voicemail settings
        if (isset($body['voicemail']) && is_array($body['voicemail'])) {
            $vm_data = $body['voicemail'];
            $ext_num = null;
            $we = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we->execute([$email]);
            $row = $we->fetch(PDO::FETCH_ASSOC);
            $ext_num = $row['extension'] ?? null;

            if ($ext_num) {
                $vm_sets = [];
                $vm_vals = [];
                $vm_allowed = ['voicemail_password','voicemail_enabled','voicemail_mail_to','voicemail_attach_file','voicemail_local_after_email'];
                foreach ($vm_allowed as $col) {
                    if (isset($vm_data[$col])) {
                        $vm_sets[] = "$col = ?";
                        $vm_vals[] = $vm_data[$col];
                    }
                }
                if (!empty($vm_sets)) {
                    $vm_vals[] = $ext_num;
                    $vm_vals[] = $domain_uuid;
                    $pdo->prepare("UPDATE v_voicemails SET " . implode(', ', $vm_sets) . " WHERE voicemail_id = ? AND domain_uuid = ?")->execute($vm_vals);
                }
            }
        }

        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        foreach (glob('/var/cache/fusionpbx/directory.*') as $f) @unlink($f);

        echo json_encode(['ok' => true, 'message' => 'Profile saved.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── VOICEMAIL LIST ────────────────────────────────────────────────────────────
if ($action === 'voicemail_list') {
    $extension = trim($body['extension'] ?? '');
    if (!$extension) { echo json_encode(['ok' => false, 'message' => 'Extension required']); exit; }

    try {
        $stmt = $pdo->prepare("
            SELECT vm.voicemail_message_uuid AS id, vm.created_epoch, vm.read_epoch,
                   vm.caller_id_name, vm.caller_id_number, vm.message_length,
                   vm.message_status, vm.message_transcription
            FROM v_voicemail_messages vm
            JOIN v_voicemails v ON v.voicemail_uuid = vm.voicemail_uuid
            WHERE v.voicemail_id = ? AND v.domain_uuid = ?
            ORDER BY vm.created_epoch DESC
        ");
        $stmt->execute([$extension, $domain_uuid]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $messages = [];
        foreach ($rows as $r) {
            $messages[] = [
                'id'              => $r['id'],
                'created'         => (float)$r['created_epoch'],
                'read'            => $r['read_epoch'] ? (float)$r['read_epoch'] : null,
                'caller_name'     => $r['caller_id_name'],
                'caller_number'   => $r['caller_id_number'],
                'duration'        => (int)$r['message_length'],
                'status'          => $r['message_status'] ?: ($r['read_epoch'] ? 'saved' : 'new'),
                'transcription'   => $r['message_transcription'],
            ];
        }

        echo json_encode(['ok' => true, 'messages' => $messages]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── VOICEMAIL AUDIO ───────────────────────────────────────────────────────────
if ($action === 'voicemail_audio') {
    $extension  = trim($body['extension']  ?? '');
    $message_id = trim($body['message_id'] ?? '');
    if (!$extension || !$message_id) { echo json_encode(['ok' => false, 'message' => 'Extension and message_id required']); exit; }

    try {
        $stmt = $pdo->prepare("
            SELECT vm.message_base64
            FROM v_voicemail_messages vm
            JOIN v_voicemails v ON v.voicemail_uuid = vm.voicemail_uuid
            WHERE vm.voicemail_message_uuid = ? AND v.voicemail_id = ? AND v.domain_uuid = ?
        ");
        $stmt->execute([$message_id, $extension, $domain_uuid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row || !$row['message_base64']) {
            // Try reading from filesystem
            $vm_dir = "/var/lib/freeswitch/storage/voicemail/default/{$domain}/{$extension}";
            $file = $vm_dir . "/msg_" . $message_id . ".wav";
            if (!file_exists($file)) $file = $vm_dir . "/msg_" . $message_id . ".mp3";
            if (file_exists($file)) {
                $audio = base64_encode(file_get_contents($file));
                $fmt = pathinfo($file, PATHINFO_EXTENSION);
                echo json_encode(['ok' => true, 'audio_base64' => $audio, 'format' => $fmt]);
                exit;
            }
            echo json_encode(['ok' => false, 'message' => 'Audio not found']);
            exit;
        }

        echo json_encode(['ok' => true, 'audio_base64' => $row['message_base64'], 'format' => 'wav']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── VOICEMAIL TOGGLE READ ─────────────────────────────────────────────────────
if ($action === 'voicemail_toggle_read') {
    $extension  = trim($body['extension']  ?? '');
    $message_id = trim($body['message_id'] ?? '');
    if (!$extension || !$message_id) { echo json_encode(['ok' => false, 'message' => 'Extension and message_id required']); exit; }

    try {
        $stmt = $pdo->prepare("
            SELECT vm.read_epoch
            FROM v_voicemail_messages vm
            JOIN v_voicemails v ON v.voicemail_uuid = vm.voicemail_uuid
            WHERE vm.voicemail_message_uuid = ? AND v.voicemail_id = ? AND v.domain_uuid = ?
        ");
        $stmt->execute([$message_id, $extension, $domain_uuid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) { echo json_encode(['ok' => false, 'message' => 'Message not found']); exit; }

        $now_epoch = time();
        if ($row['read_epoch']) {
            // Mark as unread
            $pdo->prepare("UPDATE v_voicemail_messages SET read_epoch = NULL, message_status = 'new' WHERE voicemail_message_uuid = ?")->execute([$message_id]);
            echo json_encode(['ok' => true, 'read' => false, 'read_epoch' => null]);
        } else {
            // Mark as read
            $pdo->prepare("UPDATE v_voicemail_messages SET read_epoch = ?, message_status = 'saved' WHERE voicemail_message_uuid = ?")->execute([$now_epoch, $message_id]);
            echo json_encode(['ok' => true, 'read' => true, 'read_epoch' => $now_epoch]);
        }
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── VOICEMAIL DELETE ──────────────────────────────────────────────────────────
if ($action === 'voicemail_delete') {
    $extension  = trim($body['extension']  ?? '');
    $message_id = trim($body['message_id'] ?? '');
    if (!$extension || !$message_id) { echo json_encode(['ok' => false, 'message' => 'Extension and message_id required']); exit; }

    try {
        $pdo->prepare("
            DELETE FROM v_voicemail_messages
            WHERE voicemail_message_uuid = ?
            AND voicemail_uuid IN (SELECT voicemail_uuid FROM v_voicemails WHERE voicemail_id = ? AND domain_uuid = ?)
        ")->execute([$message_id, $extension, $domain_uuid]);

        // Also remove audio file from disk
        $vm_dir = "/var/lib/freeswitch/storage/voicemail/default/{$domain}/{$extension}";
        foreach (['wav','mp3'] as $fmt) {
            $file = $vm_dir . "/msg_" . $message_id . ".{$fmt}";
            if (file_exists($file)) @unlink($file);
        }

        echo json_encode(['ok' => true, 'message' => 'Voicemail deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── VOICEMAIL FORWARD ─────────────────────────────────────────────────────────
if ($action === 'voicemail_forward') {
    $extension    = trim($body['extension']        ?? '');
    $message_id   = trim($body['message_id']       ?? '');
    $target_ext   = trim($body['target_extension'] ?? '');
    if (!$extension || !$message_id || !$target_ext) {
        echo json_encode(['ok' => false, 'message' => 'extension, message_id, and target_extension required']);
        exit;
    }

    try {
        // Get source message
        $stmt = $pdo->prepare("
            SELECT vm.*
            FROM v_voicemail_messages vm
            JOIN v_voicemails v ON v.voicemail_uuid = vm.voicemail_uuid
            WHERE vm.voicemail_message_uuid = ? AND v.voicemail_id = ? AND v.domain_uuid = ?
        ");
        $stmt->execute([$message_id, $extension, $domain_uuid]);
        $src = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$src) { echo json_encode(['ok' => false, 'message' => 'Source message not found']); exit; }

        // Find target voicemail box
        $tv = $pdo->prepare("SELECT voicemail_uuid FROM v_voicemails WHERE voicemail_id = ? AND domain_uuid = ?");
        $tv->execute([$target_ext, $domain_uuid]);
        $target_vm = $tv->fetch(PDO::FETCH_ASSOC);
        if (!$target_vm) { echo json_encode(['ok' => false, 'message' => 'Target voicemail box not found']); exit; }

        // Copy message
        $new_uuid = uuid();
        $pdo->prepare("
            INSERT INTO v_voicemail_messages (voicemail_message_uuid, domain_uuid, voicemail_uuid, created_epoch, caller_id_name, caller_id_number, message_length, message_status, message_base64, message_transcription, insert_date, insert_user)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, now(), ?::uuid)
        ")->execute([$new_uuid, $domain_uuid, $target_vm['voicemail_uuid'], time(), $src['caller_id_name'], $src['caller_id_number'], $src['message_length'], $src['message_base64'], $src['message_transcription'], $admin_uuid]);

        // Copy audio file if exists on disk
        $src_dir = "/var/lib/freeswitch/storage/voicemail/default/{$domain}/{$extension}";
        $dst_dir = "/var/lib/freeswitch/storage/voicemail/default/{$domain}/{$target_ext}";
        if (!is_dir($dst_dir)) @mkdir($dst_dir, 0775, true);
        foreach (['wav','mp3'] as $fmt) {
            $sf = $src_dir . "/msg_" . $message_id . ".{$fmt}";
            if (file_exists($sf)) {
                @copy($sf, $dst_dir . "/msg_" . $new_uuid . ".{$fmt}");
            }
        }

        echo json_encode(['ok' => true, 'message' => 'Voicemail forwarded.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── WS_USERS_LIST ─────────────────────────────────────────────────────────────
if ($action === 'ws_users_list') {
    try {
        $stmt = $pdo->query("SELECT id, name, email, mobile, role, twofa, sync_fusion, enabled, sip_extension, logged_in_at, created_at, updated_at, user_status FROM ws_users ORDER BY created_at");
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        // Hide admin account (1001)
        $rows = array_values(array_filter($rows, fn($r) => $r['sip_extension'] !== '1001'));

        // Get SIP registrations to detect stale sessions
        $regExts = [];
        $regOutput = shell_exec("fs_cli -x 'sofia status profile internal reg' 2>/dev/null") ?: '';
        if (preg_match_all('/User:\s+(\d+)@/m', $regOutput, $m)) {
            $regExts = $m[1];
        }

        // Mark stale sessions: user has logged_in_at > 5 min ago but SIP ext is not registered
        $staleIds = [];
        $now = time();
        foreach ($rows as &$r) {
            if ($r['logged_in_at'] && $r['sip_extension']) {
                $isRegistered = in_array($r['sip_extension'], $regExts);
                if ($isRegistered) {
                    // SIP is active — session is valid, keep logged_in_at
                    continue;
                }
                // Not registered — check if logged_in_at is older than 5 minutes
                $loginAge = $now - strtotime($r['logged_in_at']);
                if ($loginAge > 300) {
                    // Stale: logged in > 5 min ago but no SIP registration
                    $r['logged_in_at'] = null;
                    $staleIds[] = $r['id'];
                }
                // else: recently logged in, SIP may still be connecting — keep it
            }
        }
        unset($r);
        // Clear stale sessions in DB
        if (!empty($staleIds)) {
            $placeholders = implode(',', array_fill(0, count($staleIds), '?'));
            $pdo->prepare("UPDATE ws_users SET logged_in_at = NULL WHERE id IN ($placeholders)")->execute($staleIds);
        }

        echo json_encode(['ok' => true, 'users' => $rows]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── WS_USERS_AUTH ─────────────────────────────────────────────────────────────
if ($action === 'ws_users_auth') {
    $email    = trim($body['email']    ?? '');
    $password = $body['password']      ?? '';
    if (!$email || !$password) { echo json_encode(['ok' => false, 'message' => 'Email and password required']); exit; }

    try {
        $stmt = $pdo->prepare("SELECT id, name, email, mobile, role, password, enabled FROM ws_users WHERE LOWER(email) = LOWER(?)");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$user) { echo json_encode(['ok' => false, 'message' => 'Invalid credentials']); exit; }
        if (!$user['enabled']) { echo json_encode(['ok' => false, 'message' => 'Account disabled']); exit; }
        if ($password !== $user['password']) {
            echo json_encode(['ok' => false, 'message' => 'Invalid credentials']);
            exit;
        }
        // Update logged_in_at
        $pdo->prepare("UPDATE ws_users SET logged_in_at = now() WHERE id = ?")->execute([$user['id']]);
        unset($user['password']);
        echo json_encode(['ok' => true, 'user' => $user]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── WS_USERS_SAVE ─────────────────────────────────────────────────────────────
if ($action === 'ws_users_save') {
    $id       = trim($body['id']       ?? '');
    $name     = trim($body['name']     ?? '');
    $email    = trim($body['email']    ?? '');
    $mobile   = trim($body['mobile']   ?? '');
    $role     = trim($body['role']     ?? 'user');
    $password = $body['password']      ?? '';
    $twofa    = !empty($body['twofa']);
    $sync_fusion = isset($body['sync_fusion']) ? (bool)$body['sync_fusion'] : true;
    $enabled  = isset($body['enabled']) ? (bool)$body['enabled'] : true;
    $sip_ext  = trim($body['sip_extension'] ?? '');
    $original_email = trim($body['original_email'] ?? '');

    if (!$name || !$email) { echo json_encode(['ok' => false, 'message' => 'Name and email are required']); exit; }

    try {
        if ($id) {
            // Update
            $sets = ["name = ?", "email = ?", "mobile = ?", "role = ?", "twofa = ?", "sync_fusion = ?", "enabled = ?", "sip_extension = ?", "updated_at = now()"];
            $vals = [$name, $email, $mobile, $role, $twofa ? 't' : 'f', $sync_fusion ? 't' : 'f', $enabled ? 't' : 'f', $sip_ext ?: null];
            if ($password) {
                $sets[] = "password = ?";
                $vals[] = password_hash($password, PASSWORD_BCRYPT);
            }
            $vals[] = $id;
            $pdo->prepare("UPDATE ws_users SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals);

            // If email changed, update ws_user_extensions
            if ($original_email && strtolower($original_email) !== strtolower($email)) {
                $pdo->prepare("UPDATE ws_user_extensions SET workspace_email = ? WHERE workspace_email = ?")->execute([$email, $original_email]);
            }
        } else {
            // Create
            if (!$password) { echo json_encode(['ok' => false, 'message' => 'Password required for new user']); exit; }
            $hashed = password_hash($password, PASSWORD_BCRYPT);
            $new_id = uuid();
            $pdo->prepare("
                INSERT INTO ws_users (id, name, email, mobile, role, password, twofa, sync_fusion, enabled, sip_extension, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), now())
            ")->execute([$new_id, $name, $email, $mobile, $role, $hashed, $twofa ? 't' : 'f', $sync_fusion ? 't' : 'f', $enabled ? 't' : 'f', $sip_ext ?: null]);
        }
        echo json_encode(['ok' => true, 'message' => $id ? 'User updated.' : 'User created.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── WS_USERS_DELETE ───────────────────────────────────────────────────────────
if ($action === 'ws_users_delete') {
    $id = trim($body['id'] ?? '');
    if (!$id) { echo json_encode(['ok' => false, 'message' => 'id required']); exit; }
    try {
        // Get email for cleanup
        $stmt = $pdo->prepare("SELECT email FROM ws_users WHERE id = ?");
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            $pdo->prepare("DELETE FROM ws_user_extensions WHERE workspace_email = ?")->execute([$row['email']]);
        }
        $pdo->prepare("DELETE FROM ws_users WHERE id = ?")->execute([$id]);
        echo json_encode(['ok' => true, 'message' => 'User deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── WS_USERS_LOGOUT ──────────────────────────────────────────────────────────
if ($action === 'ws_users_logout') {
    $email = trim($body['email'] ?? '');
    if ($email) {
        try {
            $pdo->prepare("UPDATE ws_users SET logged_in_at = NULL WHERE LOWER(email) = LOWER(?)")->execute([$email]);
        } catch (Exception $e) { /* silent */ }
    }
    echo json_encode(['ok' => true]);
    exit;
}

// ── IVR LIST ──────────────────────────────────────────────────────────────────
if ($action === 'ivr_list') {
    try {
        $stmt = $pdo->prepare("SELECT ivr_menu_uuid, ivr_menu_name, ivr_menu_extension, ivr_menu_enabled, ivr_menu_description FROM v_ivr_menus WHERE domain_uuid = ? ORDER BY ivr_menu_name");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'ivr_menus' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── IVR GET ───────────────────────────────────────────────────────────────────
if ($action === 'ivr_get') {
    $uuid = trim($body['ivr_menu_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'ivr_menu_uuid required']); exit; }
    try {
        $stmt = $pdo->prepare("SELECT * FROM v_ivr_menus WHERE ivr_menu_uuid = ? AND domain_uuid = ?");
        $stmt->execute([$uuid, $domain_uuid]);
        $menu = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$menu) { echo json_encode(['ok' => false, 'message' => 'IVR menu not found']); exit; }

        $opts = $pdo->prepare("SELECT * FROM v_ivr_menu_options WHERE ivr_menu_uuid = ? AND domain_uuid = ? ORDER BY ivr_menu_option_order");
        $opts->execute([$uuid, $domain_uuid]);
        $menu['options'] = $opts->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['ok' => true, 'ivr_menu' => $menu]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── IVR SAVE ──────────────────────────────────────────────────────────────────
if ($action === 'ivr_save') {
    $uuid = trim($body['ivr_menu_uuid'] ?? '');
    $name = trim($body['ivr_menu_name'] ?? '');
    $ext  = trim($body['ivr_menu_extension'] ?? '');
    if (!$name) { echo json_encode(['ok' => false, 'message' => 'IVR name is required']); exit; }

    $ivr_fields = [
        'ivr_menu_name', 'ivr_menu_extension', 'ivr_menu_greet_long', 'ivr_menu_greet_short',
        'ivr_menu_invalid_sound', 'ivr_menu_exit_sound', 'ivr_menu_timeout',
        'ivr_menu_inter_digit_timeout', 'ivr_menu_max_failures', 'ivr_menu_max_timeouts',
        'ivr_menu_digit_len', 'ivr_menu_direct_dial', 'ivr_menu_ringback',
        'ivr_menu_cid_prefix', 'ivr_menu_pin_number',
        'ivr_menu_exit_app', 'ivr_menu_exit_data',
        'ivr_menu_language', 'ivr_menu_dialect', 'ivr_menu_voice',
        'ivr_menu_tts_engine', 'ivr_menu_tts_voice',
        'ivr_menu_confirm_attempts', 'ivr_menu_confirm_macro', 'ivr_menu_confirm_key',
        'ivr_menu_context', 'ivr_menu_enabled', 'ivr_menu_description',
    ];

    $pdo->beginTransaction();
    try {
        $cols_data = [];
        foreach ($ivr_fields as $col) {
            if (isset($body[$col])) {
                $val = $body[$col];
                if ($col === 'ivr_menu_direct_dial' || $col === 'ivr_menu_enabled') {
                    $val = ($val === true || $val === 'true') ? 't' : 'f';
                }
                $cols_data[$col] = $val;
            }
        }

        if ($uuid) {
            // Update
            $sets = [];
            $vals = [];
            foreach ($cols_data as $col => $val) {
                $sets[] = "$col = ?";
                $vals[] = $val;
            }
            $sets[] = "update_date = now()";
            $sets[] = "update_user = ?::uuid";
            $vals[] = $admin_uuid;
            $vals[] = $uuid;
            $vals[] = $domain_uuid;
            $pdo->prepare("UPDATE v_ivr_menus SET " . implode(', ', $sets) . " WHERE ivr_menu_uuid = ? AND domain_uuid = ?")->execute($vals);
        } else {
            // Create
            $uuid = uuid();
            $cols_data['ivr_menu_uuid'] = $uuid;
            $cols_data['domain_uuid'] = $domain_uuid;
            $col_names = array_keys($cols_data);
            $col_names[] = 'insert_date';
            $col_names[] = 'insert_user';
            $placeholders = array_fill(0, count($cols_data), '?');
            $placeholders[] = 'now()';
            $placeholders[] = '?::uuid';
            $vals = array_values($cols_data);
            $vals[] = $admin_uuid;
            $pdo->prepare("INSERT INTO v_ivr_menus (" . implode(', ', $col_names) . ") VALUES (" . implode(', ', $placeholders) . ")")->execute($vals);
        }

        // Sync options: delete old, insert new
        $pdo->prepare("DELETE FROM v_ivr_menu_options WHERE ivr_menu_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $options = $body['options'] ?? [];
        foreach ($options as $idx => $opt) {
            $opt_uuid = uuid();
            $pdo->prepare("
                INSERT INTO v_ivr_menu_options (ivr_menu_option_uuid, ivr_menu_uuid, domain_uuid, ivr_menu_option_digits, ivr_menu_option_action, ivr_menu_option_param, ivr_menu_option_order, ivr_menu_option_description, ivr_menu_option_enabled, insert_date, insert_user)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, now(), ?::uuid)
            ")->execute([
                $opt_uuid, $uuid, $domain_uuid,
                $opt['ivr_menu_option_digits'] ?? '',
                $opt['ivr_menu_option_action'] ?? 'menu-exec-app',
                $opt['ivr_menu_option_param'] ?? '',
                $opt['ivr_menu_option_order'] ?? $idx,
                $opt['ivr_menu_option_description'] ?? '',
                ($opt['ivr_menu_option_enabled'] === true || $opt['ivr_menu_option_enabled'] === 'true') ? 't' : 'f',
                $admin_uuid,
            ]);
        }

        $pdo->commit();
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'ivr_menu_uuid' => $uuid, 'message' => 'IVR menu saved.']);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── IVR DELETE ────────────────────────────────────────────────────────────────
if ($action === 'ivr_delete') {
    $uuid = trim($body['ivr_menu_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'ivr_menu_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_ivr_menu_options WHERE ivr_menu_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $pdo->prepare("DELETE FROM v_ivr_menus WHERE ivr_menu_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'IVR menu deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── RING GROUP LIST ───────────────────────────────────────────────────────────
if ($action === 'ring_group_list') {
    try {
        $stmt = $pdo->prepare("
            SELECT rg.ring_group_uuid, rg.ring_group_name, rg.ring_group_extension,
                   rg.ring_group_strategy, rg.ring_group_enabled, rg.ring_group_description,
                   COUNT(rd.ring_group_destination_uuid) AS destination_count
            FROM v_ring_groups rg
            LEFT JOIN v_ring_group_destinations rd ON rd.ring_group_uuid = rg.ring_group_uuid
            WHERE rg.domain_uuid = ?
            GROUP BY rg.ring_group_uuid
            ORDER BY rg.ring_group_name
        ");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'ring_groups' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── RING GROUP GET ────────────────────────────────────────────────────────────
if ($action === 'ring_group_get') {
    $uuid = trim($body['ring_group_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'ring_group_uuid required']); exit; }
    try {
        $stmt = $pdo->prepare("SELECT * FROM v_ring_groups WHERE ring_group_uuid = ? AND domain_uuid = ?");
        $stmt->execute([$uuid, $domain_uuid]);
        $rg = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$rg) { echo json_encode(['ok' => false, 'message' => 'Ring group not found']); exit; }

        $ds = $pdo->prepare("SELECT * FROM v_ring_group_destinations WHERE ring_group_uuid = ? AND domain_uuid = ? ORDER BY destination_delay, destination_number");
        $ds->execute([$uuid, $domain_uuid]);
        $rg['destinations'] = $ds->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['ok' => true, 'ring_group' => $rg]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── RING GROUP SAVE ───────────────────────────────────────────────────────────
if ($action === 'ring_group_save') {
    $uuid = trim($body['ring_group_uuid'] ?? '');
    $name = trim($body['ring_group_name'] ?? '');
    if (!$name) { echo json_encode(['ok' => false, 'message' => 'Ring group name is required']); exit; }

    $rg_fields = [
        'ring_group_name','ring_group_extension','ring_group_strategy','ring_group_call_timeout',
        'ring_group_greeting','ring_group_ringback','ring_group_timeout_app','ring_group_timeout_data',
        'ring_group_caller_id_name','ring_group_caller_id_number',
        'ring_group_cid_name_prefix','ring_group_cid_number_prefix',
        'ring_group_distinctive_ring','ring_group_exit_key',
        'ring_group_forward_enabled','ring_group_forward_destination',
        'ring_group_call_forward_enabled','ring_group_follow_me_enabled',
        'ring_group_call_screen_enabled',
        'ring_group_missed_call_app','ring_group_missed_call_data',
        'ring_group_context','ring_group_enabled','ring_group_description',
    ];
    $bool_cols = ['ring_group_enabled','ring_group_forward_enabled','ring_group_call_forward_enabled','ring_group_follow_me_enabled','ring_group_call_screen_enabled'];

    $pdo->beginTransaction();
    try {
        $cols_data = [];
        foreach ($rg_fields as $col) {
            if (isset($body[$col])) {
                $val = $body[$col];
                if (in_array($col, $bool_cols)) $val = ($val === true || $val === 'true') ? 't' : 'f';
                $cols_data[$col] = $val;
            }
        }

        if ($uuid) {
            $sets = [];
            $vals = [];
            foreach ($cols_data as $col => $val) { $sets[] = "$col = ?"; $vals[] = $val; }
            $sets[] = "update_date = now()";
            $sets[] = "update_user = ?::uuid";
            $vals[] = $admin_uuid;
            $vals[] = $uuid;
            $vals[] = $domain_uuid;
            $pdo->prepare("UPDATE v_ring_groups SET " . implode(', ', $sets) . " WHERE ring_group_uuid = ? AND domain_uuid = ?")->execute($vals);
        } else {
            $uuid = uuid();
            $cols_data['ring_group_uuid'] = $uuid;
            $cols_data['domain_uuid'] = $domain_uuid;
            $col_names = array_keys($cols_data);
            $col_names[] = 'insert_date';
            $col_names[] = 'insert_user';
            $placeholders = array_fill(0, count($cols_data), '?');
            $placeholders[] = 'now()';
            $placeholders[] = '?::uuid';
            $vals = array_values($cols_data);
            $vals[] = $admin_uuid;
            $pdo->prepare("INSERT INTO v_ring_groups (" . implode(', ', $col_names) . ") VALUES (" . implode(', ', $placeholders) . ")")->execute($vals);
        }

        // Sync destinations
        $pdo->prepare("DELETE FROM v_ring_group_destinations WHERE ring_group_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $destinations = $body['destinations'] ?? [];
        foreach ($destinations as $d) {
            $d_uuid = uuid();
            $pdo->prepare("
                INSERT INTO v_ring_group_destinations (ring_group_destination_uuid, domain_uuid, ring_group_uuid, destination_number, destination_delay, destination_timeout, destination_enabled, destination_prompt, destination_description, insert_date, insert_user)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, now(), ?::uuid)
            ")->execute([
                $d_uuid, $domain_uuid, $uuid,
                $d['destination_number'] ?? '',
                (int)($d['destination_delay'] ?? 0),
                (int)($d['destination_timeout'] ?? 30),
                ($d['destination_enabled'] === true || $d['destination_enabled'] === 'true') ? 't' : 'f',
                (int)($d['destination_prompt'] ?? 0),
                $d['destination_description'] ?? '',
                $admin_uuid,
            ]);
        }

        $pdo->commit();
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'ring_group_uuid' => $uuid, 'message' => 'Ring group saved.']);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── RING GROUP DELETE ─────────────────────────────────────────────────────────
if ($action === 'ring_group_delete') {
    $uuid = trim($body['ring_group_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'ring_group_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_ring_group_destinations WHERE ring_group_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $pdo->prepare("DELETE FROM v_ring_groups WHERE ring_group_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'Ring group deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── QUEUE LIST ────────────────────────────────────────────────────────────────
if ($action === 'queue_list') {
    try {
        $stmt = $pdo->prepare("
            SELECT q.call_center_queue_uuid, q.queue_name, q.queue_extension,
                   q.queue_strategy, q.queue_description,
                   COUNT(t.call_center_tier_uuid) AS tier_count
            FROM v_call_center_queues q
            LEFT JOIN v_call_center_tiers t ON t.call_center_queue_uuid = q.call_center_queue_uuid
            WHERE q.domain_uuid = ?
            GROUP BY q.call_center_queue_uuid
            ORDER BY q.queue_name
        ");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'queues' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── QUEUE GET ─────────────────────────────────────────────────────────────────
if ($action === 'queue_get') {
    $uuid = trim($body['call_center_queue_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'call_center_queue_uuid required']); exit; }
    try {
        $stmt = $pdo->prepare("SELECT * FROM v_call_center_queues WHERE call_center_queue_uuid = ? AND domain_uuid = ?");
        $stmt->execute([$uuid, $domain_uuid]);
        $queue = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$queue) { echo json_encode(['ok' => false, 'message' => 'Queue not found']); exit; }

        $ts = $pdo->prepare("SELECT t.*, a.agent_name FROM v_call_center_tiers t LEFT JOIN v_call_center_agents a ON a.call_center_agent_uuid = t.call_center_agent_uuid WHERE t.call_center_queue_uuid = ? AND t.domain_uuid = ? ORDER BY t.tier_level, t.tier_position");
        $ts->execute([$uuid, $domain_uuid]);
        $queue['tiers'] = $ts->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['ok' => true, 'queue' => $queue]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── QUEUE SAVE ────────────────────────────────────────────────────────────────
if ($action === 'queue_save') {
    $uuid = trim($body['call_center_queue_uuid'] ?? '');
    $qname = trim($body['queue_name'] ?? '');
    if (!$qname) { echo json_encode(['ok' => false, 'message' => 'Queue name is required']); exit; }

    // Append @domain if not already present
    $queue_name_full = (strpos($qname, '@') === false) ? $qname . '@' . $domain : $qname;

    $q_fields = [
        'queue_name','queue_extension','queue_strategy','queue_greeting','queue_moh_sound',
        'queue_record_template','queue_language','queue_dialect','queue_voice',
        'queue_limit','queue_max_wait_time',
        'queue_max_wait_time_with_no_agent','queue_max_wait_time_with_no_agent_time_reached',
        'queue_tier_rules_apply','queue_tier_rule_wait_second',
        'queue_tier_rule_no_agent_no_wait','queue_tier_rule_wait_multiply_level',
        'queue_timeout_action','queue_discard_abandoned_after','queue_abandoned_resume_allowed',
        'queue_cid_prefix','queue_outbound_caller_id_name','queue_outbound_caller_id_number',
        'queue_announce_position','queue_announce_sound','queue_announce_frequency',
        'queue_cc_exit_keys','queue_email_address',
        'queue_time_base_score','queue_time_base_score_sec',
        'queue_context','queue_description',
    ];
    $bool_cols = ['queue_tier_rules_apply','queue_tier_rule_no_agent_no_wait','queue_tier_rule_wait_multiply_level','queue_abandoned_resume_allowed'];

    $pdo->beginTransaction();
    try {
        $cols_data = [];
        foreach ($q_fields as $col) {
            if (isset($body[$col])) {
                $val = $body[$col];
                if ($col === 'queue_name') $val = $queue_name_full;
                if (in_array($col, $bool_cols)) $val = ($val === true || $val === 'true') ? 't' : 'f';
                $cols_data[$col] = $val;
            }
        }
        // Ensure queue_name is set
        $cols_data['queue_name'] = $queue_name_full;

        if ($uuid) {
            $sets = [];
            $vals = [];
            foreach ($cols_data as $col => $val) { $sets[] = "$col = ?"; $vals[] = $val; }
            $sets[] = "update_date = now()";
            $sets[] = "update_user = ?::uuid";
            $vals[] = $admin_uuid;
            $vals[] = $uuid;
            $vals[] = $domain_uuid;
            $pdo->prepare("UPDATE v_call_center_queues SET " . implode(', ', $sets) . " WHERE call_center_queue_uuid = ? AND domain_uuid = ?")->execute($vals);
        } else {
            $uuid = uuid();
            $cols_data['call_center_queue_uuid'] = $uuid;
            $cols_data['domain_uuid'] = $domain_uuid;
            $col_names = array_keys($cols_data);
            $col_names[] = 'insert_date';
            $col_names[] = 'insert_user';
            $placeholders = array_fill(0, count($cols_data), '?');
            $placeholders[] = 'now()';
            $placeholders[] = '?::uuid';
            $vals = array_values($cols_data);
            $vals[] = $admin_uuid;
            $pdo->prepare("INSERT INTO v_call_center_queues (" . implode(', ', $col_names) . ") VALUES (" . implode(', ', $placeholders) . ")")->execute($vals);
        }

        // Sync tiers
        $pdo->prepare("DELETE FROM v_call_center_tiers WHERE call_center_queue_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $tiers = $body['tiers'] ?? [];
        foreach ($tiers as $t) {
            $t_uuid = uuid();
            $agent_uuid = $t['call_center_agent_uuid'] ?? '';
            if (!$agent_uuid) continue;
            // Resolve agent_name
            $an = $pdo->prepare("SELECT agent_name FROM v_call_center_agents WHERE call_center_agent_uuid = ?");
            $an->execute([$agent_uuid]);
            $agent_row = $an->fetch(PDO::FETCH_ASSOC);
            $agent_name = $agent_row['agent_name'] ?? ($t['agent_name'] ?? '');
            $pdo->prepare("
                INSERT INTO v_call_center_tiers (call_center_tier_uuid, domain_uuid, call_center_queue_uuid, call_center_agent_uuid, agent_name, queue_name, tier_level, tier_position, insert_date, insert_user)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, now(), ?::uuid)
            ")->execute([
                $t_uuid, $domain_uuid, $uuid, $agent_uuid, $agent_name, $queue_name_full,
                (int)($t['tier_level'] ?? 1), (int)($t['tier_position'] ?? 1), $admin_uuid,
            ]);
        }

        $pdo->commit();

        // Reload call center in FreeSWITCH
        shell_exec('fs_cli -x "callcenter_config queue reload all" 2>/dev/null');
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);

        echo json_encode(['ok' => true, 'call_center_queue_uuid' => $uuid, 'message' => 'Queue saved.']);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── QUEUE DELETE ──────────────────────────────────────────────────────────────
if ($action === 'queue_delete') {
    $uuid = trim($body['call_center_queue_uuid'] ?? '');
    if (!$uuid) { echo json_encode(['ok' => false, 'message' => 'call_center_queue_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_call_center_tiers WHERE call_center_queue_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        $pdo->prepare("DELETE FROM v_call_center_queues WHERE call_center_queue_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        shell_exec('fs_cli -x "callcenter_config queue reload all" 2>/dev/null');
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'Queue deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── EXTENSIONS LIST (helper) ──────────────────────────────────────────────────
if ($action === 'extensions_list') {
    try {
        $stmt = $pdo->prepare("
            SELECT extension, effective_caller_id_name, outbound_caller_id_name,
                   directory_first_name, directory_last_name, description, enabled
            FROM v_extensions
            WHERE domain_uuid = ? AND extension != '1001'
            ORDER BY extension
        ");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'extensions' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── RECORDINGS LIST (helper) ─────────────────────────────────────────────────
if ($action === 'recordings_list') {
    $rec_dir = "/var/lib/freeswitch/recordings/{$domain}";
    $files = [];
    if (is_dir($rec_dir)) {
        foreach (scandir($rec_dir) as $f) {
            if ($f === '.' || $f === '..' || is_dir($rec_dir . '/' . $f)) continue;
            $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
            if (in_array($ext, ['wav','mp3','ogg'])) {
                $files[] = ['filename' => $f, 'path' => $rec_dir . '/' . $f];
            }
        }
    }
    usort($files, fn($a, $b) => strcmp($a['filename'], $b['filename']));
    echo json_encode(['ok' => true, 'recordings' => $files]);
    exit;
}

// ── IVR MENUS BRIEF (helper) ─────────────────────────────────────────────────
if ($action === 'ivr_menus_brief') {
    try {
        $stmt = $pdo->prepare("SELECT ivr_menu_uuid, ivr_menu_name, ivr_menu_extension FROM v_ivr_menus WHERE domain_uuid = ? ORDER BY ivr_menu_name");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'ivr_menus' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── RING GROUPS BRIEF (helper) ────────────────────────────────────────────────
if ($action === 'ring_groups_brief') {
    try {
        $stmt = $pdo->prepare("SELECT ring_group_uuid, ring_group_name, ring_group_extension FROM v_ring_groups WHERE domain_uuid = ? ORDER BY ring_group_name");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'ring_groups' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── AGENTS LIST (helper) ─────────────────────────────────────────────────────
if ($action === 'agents_list') {
    try {
        $stmt = $pdo->prepare("SELECT call_center_agent_uuid, agent_name, agent_contact, agent_status FROM v_call_center_agents WHERE domain_uuid = ? ORDER BY agent_name");
        $stmt->execute([$domain_uuid]);
        echo json_encode(['ok' => true, 'agents' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── DID LIST ──────────────────────────────────────────────────────────────────
if ($action === 'did_list') {
    try {
        $stmt = $pdo->prepare("
            SELECT d.destination_uuid, d.destination_number, d.destination_app, d.destination_data,
                   d.destination_enabled, d.destination_description, d.destination_caller_id_name, d.destination_caller_id_number,
                   g.gateway AS provider_gateway, g.proxy AS provider_proxy, g.description AS provider_description
            FROM v_destinations d
            LEFT JOIN v_gateways g ON d.destination_description LIKE 'GW:' || CAST(g.gateway_uuid AS text) || '%'
            WHERE d.domain_uuid = ?
            ORDER BY d.destination_number
        ");
        $stmt->execute([$domain_uuid]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            // Build provider label: description > proxy hostname > gateway name > null
            $r['provider'] = $r['provider_description'] ?: ($r['provider_proxy'] ? preg_replace('/^sip\\./', '', explode(':', $r['provider_proxy'])[0]) : ($r['provider_gateway'] ?: null));
            unset($r['provider_gateway'], $r['provider_proxy'], $r['provider_description']);
        }
        echo json_encode(['ok' => true, 'destinations' => $rows]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── DID SAVE ──────────────────────────────────────────────────────────────────
if ($action === 'did_save') {
    $did_uuid = trim($body['destination_uuid'] ?? '');
    if (!$did_uuid) { echo json_encode(['ok' => false, 'message' => 'destination_uuid required']); exit; }
    try {
        $sets = [];
        $vals = [];
        if (isset($body['destination_app']))     { $sets[] = "destination_app = ?"; $vals[] = $body['destination_app']; }
        if (isset($body['destination_data']))    { $sets[] = "destination_data = ?"; $vals[] = $body['destination_data']; }
        if (isset($body['destination_enabled'])) { $sets[] = "destination_enabled = ?"; $vals[] = ($body['destination_enabled'] === true || $body['destination_enabled'] === 'true') ? 't' : 'f'; }
        if (!empty($sets)) {
            $sets[] = "update_date = now()";
            $sets[] = "update_user = ?::uuid";
            $vals[] = $admin_uuid;
            $vals[] = $did_uuid;
            $vals[] = $domain_uuid;
            $pdo->prepare("UPDATE v_destinations SET " . implode(', ', $sets) . " WHERE destination_uuid = ? AND domain_uuid = ?")->execute($vals);
        }
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'DID updated.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── DID DELETE ────────────────────────────────────────────────────────────────
if ($action === 'did_delete') {
    $did_uuid = trim($body['destination_uuid'] ?? '');
    if (!$did_uuid) { echo json_encode(['ok' => false, 'message' => 'destination_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_destinations WHERE destination_uuid = ? AND domain_uuid = ?")->execute([$did_uuid, $domain_uuid]);
        // Update primary queue
        if (isset($body['primary_queue_uuid'])) {
            $pq_uuid = $body['primary_queue_uuid'] ?: null;
            $ext_num_pq = null;
            $we_pq = $pdo->prepare("SELECT extension FROM ws_user_extensions WHERE workspace_email = ?");
            $we_pq->execute([$email]);
            $row_pq = $we_pq->fetch(PDO::FETCH_ASSOC);
            $ext_num_pq = $row_pq['extension'] ?? null;
            if (!$ext_num_pq) {
                $ws_pq = $pdo->prepare("SELECT sip_extension FROM ws_users WHERE email = ?");
                $ws_pq->execute([$email]);
                $row_pq = $ws_pq->fetch(PDO::FETCH_ASSOC);
                $ext_num_pq = $row_pq['sip_extension'] ?? null;
            }
            if ($ext_num_pq) {
                $pdo->prepare("UPDATE ws_user_extensions SET primary_queue_uuid = ? WHERE extension = ?")->execute([$pq_uuid, $ext_num_pq]);
            }
        }

        foreach (glob('/var/cache/fusionpbx/dialplan.*') as $f) @unlink($f);
        echo json_encode(['ok' => true, 'message' => 'DID deleted.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── ACL LIST ──────────────────────────────────────────────────────────────────
if ($action === 'acl_list') {
    $acl_uuid = '0ead6df1-8e3d-4420-9d03-303b2cf69f61';
    try {
        $stmt = $pdo->prepare("SELECT access_control_node_uuid, node_type, node_cidr, node_description FROM v_access_control_nodes WHERE access_control_uuid = ? ORDER BY node_cidr");
        $stmt->execute([$acl_uuid]);
        echo json_encode(['ok' => true, 'nodes' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── ACL ADD ───────────────────────────────────────────────────────────────────
if ($action === 'acl_add') {
    $acl_uuid = '0ead6df1-8e3d-4420-9d03-303b2cf69f61';
    $cidr = trim($body['cidr'] ?? '');
    $desc = trim($body['description'] ?? '');
    if (!$cidr) { echo json_encode(['ok' => false, 'message' => 'CIDR required']); exit; }
    // Auto-append /32 if no mask specified
    if (strpos($cidr, '/') === false) $cidr .= '/32';
    try {
        $node_uuid = uuid();
        $pdo->prepare("
            INSERT INTO v_access_control_nodes (access_control_node_uuid, access_control_uuid, node_type, node_cidr, node_description, insert_date, insert_user)
            VALUES (?, ?, 'allow', ?, ?, now(), ?::uuid)
        ")->execute([$node_uuid, $acl_uuid, $cidr, $desc, $admin_uuid]);
        // Reload ACL in FreeSWITCH
        shell_exec('fs_cli -x "reloadacl" 2>/dev/null');
        echo json_encode(['ok' => true, 'message' => "IP $cidr added to whitelist."]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── ACL DELETE ─────────────────────────────────────────────────────────────────
if ($action === 'acl_delete') {
    $node_uuid = trim($body['node_uuid'] ?? '');
    if (!$node_uuid) { echo json_encode(['ok' => false, 'message' => 'node_uuid required']); exit; }
    try {
        $pdo->prepare("DELETE FROM v_access_control_nodes WHERE access_control_node_uuid = ?")->execute([$node_uuid]);
        shell_exec('fs_cli -x "reloadacl" 2>/dev/null');
        echo json_encode(['ok' => true, 'message' => 'IP removed from whitelist.']);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── LIVE STATUS ───────────────────────────────────────────────────────────────
if ($action === 'live_status') {
    try {
        // Registrations
        $reg_raw = shell_exec('fs_cli -x "show registrations as json" 2>/dev/null');
        $reg_data = $reg_raw ? json_decode($reg_raw, true) : null;
        $registrations = $reg_data['rows'] ?? [];

        // Extensions (exclude admin 1001)
        $ext_stmt = $pdo->prepare("
            SELECT extension, effective_caller_id_name, outbound_caller_id_name, description, enabled
            FROM v_extensions
            WHERE domain_uuid = ? AND extension != '1001' AND enabled = true
            ORDER BY extension
        ");
        $ext_stmt->execute([$domain_uuid]);
        $extensions = $ext_stmt->fetchAll(PDO::FETCH_ASSOC);

        // Add user_status from ws_users
        foreach ($extensions as &$e) {
            $ws = $pdo->prepare("SELECT user_status FROM ws_users WHERE sip_extension = ?");
            $ws->execute([$e['extension']]);
            $row = $ws->fetch(PDO::FETCH_ASSOC);
            $e['user_status'] = $row['user_status'] ?? 'available';
        }
        unset($e);

        // Active calls — parse show channels
        $ch_raw = shell_exec('fs_cli -x "show channels as json" 2>/dev/null');
        $ch_data = $ch_raw ? json_decode($ch_raw, true) : null;
        $channels = $ch_data['rows'] ?? [];

        // Pair calls by call_uuid
        $call_map = [];
        foreach ($channels as $ch) {
            $call_uuid = $ch['call_uuid'] ?? $ch['uuid'] ?? '';
            if (!$call_uuid) continue;
            if (!isset($call_map[$call_uuid])) $call_map[$call_uuid] = [];
            $call_map[$call_uuid][] = $ch;
        }
        $call_pairs = [];
        foreach ($call_map as $cu => $legs) {
            if (count($legs) >= 2) {
                $caller = $legs[0];
                $callee = $legs[1];
                $call_pairs[] = [
                    'call_uuid'   => $cu,
                    'caller_ext'  => $caller['cid_num'] ?? $caller['caller_id_number'] ?? '',
                    'caller_name' => $caller['cid_name'] ?? $caller['caller_id_name'] ?? '',
                    'callee_ext'  => $callee['dest'] ?? $callee['destination'] ?? '',
                    'callee_name' => $callee['cid_name'] ?? '',
                    'duration'    => $caller['callstate'] ?? '',
                    'created'     => $caller['created_epoch'] ?? '',
                    'direction'   => $caller['direction'] ?? '',
                ];
            } elseif (count($legs) === 1) {
                $ch = $legs[0];
                $call_pairs[] = [
                    'call_uuid'   => $cu,
                    'caller_ext'  => $ch['cid_num'] ?? '',
                    'caller_name' => $ch['cid_name'] ?? '',
                    'callee_ext'  => $ch['dest'] ?? '',
                    'callee_name' => '',
                    'duration'    => $ch['callstate'] ?? '',
                    'created'     => $ch['created_epoch'] ?? '',
                    'direction'   => $ch['direction'] ?? '',
                ];
            }
        }

        // Gateways
        $gw_stmt = $pdo->prepare("SELECT gateway_uuid, gateway, enabled, description, profile, channels FROM v_gateways WHERE domain_uuid = ?");
        $gw_stmt->execute([$domain_uuid]);
        $gateways_db = $gw_stmt->fetchAll(PDO::FETCH_ASSOC);

        $sofia_raw = shell_exec('fs_cli -x "sofia status" 2>/dev/null');
        $gateways = [];
        $gw_online = 0;
        foreach ($gateways_db as $gw) {
            $uuid_lower = strtolower($gw['gateway_uuid']);
            $state = 'UNKNOWN';
            if ($sofia_raw && preg_match('/' . preg_quote($uuid_lower, '/') . '\s+gateway\s+\S+\s+(\S+)/i', $sofia_raw, $sm)) {
                $state = $sm[1];
            }
            if (strtoupper($state) === 'REGED' || strtoupper($state) === 'NOREG') $gw_online++;
            $gateways[] = [
                'gateway_uuid' => $gw['gateway_uuid'],
                'gateway'      => $gw['gateway'],
                'enabled'      => $gw['enabled'],
                'state'        => $state,
                'description'  => $gw['description'],
                'channels'     => $gw['channels'] ? (int)$gw['channels'] : null,
            ];
        }

        // Queues
        $q_stmt = $pdo->prepare("SELECT queue_name, queue_extension, queue_strategy, queue_description FROM v_call_center_queues WHERE domain_uuid = ? ORDER BY queue_name");
        $q_stmt->execute([$domain_uuid]);
        $queues = $q_stmt->fetchAll(PDO::FETCH_ASSOC);

        // Queue stats from FreeSWITCH
        $queued_total = 0;
        foreach ($queues as &$q) {
            $q_name = $q['queue_name'];
            $waiting = shell_exec("fs_cli -x \"callcenter_config queue list members {$q_name}\" 2>/dev/null");
            $q["waiting"] = ($waiting && trim($waiting) !== "+OK") ? max(0, substr_count($waiting, "\n") - 1) : 0;
            if ($q['waiting'] < 0) $q['waiting'] = 0;
            $queued_total += $q['waiting'];
        }
        unset($q);

        // System stats
        $fs_version = trim(shell_exec('fs_cli -x "version" 2>/dev/null') ?: '');
        $uptime = trim(shell_exec('fs_cli -x "uptime s" 2>/dev/null') ?: '');

        // Count inbound/outbound calls
        $calls_in = 0;
        $calls_out = 0;
        foreach ($channels as $ch) {
            $dir = $ch['direction'] ?? '';
            if ($dir === 'inbound') $calls_in++;
            elseif ($dir === 'outbound') $calls_out++;
        }

        // Disk usage
        $disk_output = shell_exec("df / --output=pcent 2>/dev/null | tail -1");
        $disk_pct = $disk_output ? (int)trim($disk_output, " %\n") : 0;

        echo json_encode([
            'ok'                  => true,
            'registrations'       => $registrations,
            'registrations_count' => count($registrations),
            'extensions'          => $extensions,
            'extensions_total'    => count($extensions),
            'call_pairs'          => $call_pairs,
            'active_calls'        => count($call_pairs),
            'gateways'            => $gateways,
            'gateways_online'     => $gw_online,
            'gateways_total'      => count($gateways),
            'queues'              => $queues,
            'queued_total'        => $queued_total,
            'system'              => [
                'fs_version' => $fs_version,
                'uptime'     => $uptime,
                'disk_pct'   => $disk_pct,
                'calls_in'   => $calls_in,
                'calls_out'  => $calls_out,
            ],
        ]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── CDR LIST ──────────────────────────────────────────────────────────────────
if ($action === 'cdr_list') {
    $page     = max(1, (int)($body['page'] ?? 1));
    $per_page = max(1, min(100, (int)($body['per_page'] ?? 25)));
    $offset   = ($page - 1) * $per_page;
    $search   = trim($body['search'] ?? '');
    $direction = trim($body['direction'] ?? '');

    try {
        $where = "domain_uuid = ?";
        $params = [$domain_uuid];

        if ($search) {
            $where .= " AND (caller_id_name ILIKE ? OR caller_id_number ILIKE ? OR destination_number ILIKE ?)";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
        }
        if ($direction) {
            $where .= " AND direction = ?";
            $params[] = $direction;
        }

        // Count total
        $count_stmt = $pdo->prepare("SELECT COUNT(*) FROM v_xml_cdr WHERE {$where}");
        $count_stmt->execute($params);
        $total = (int)$count_stmt->fetchColumn();

        // Fetch page
        $params[] = $per_page;
        $params[] = $offset;
        $stmt = $pdo->prepare("
            SELECT xml_cdr_uuid, direction, caller_id_name, caller_id_number,
                   destination_number, start_stamp, answer_stamp, end_stamp,
                   duration, billsec, hangup_cause, record_name, record_path,
                   missed_call, voicemail_message, cc_queue, leg
            FROM v_xml_cdr
            WHERE {$where}
            ORDER BY start_stamp DESC
            LIMIT ? OFFSET ?
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'ok'       => true,
            'records'  => $rows,
            'total'    => $total,
            'page'     => $page,
            'per_page' => $per_page,
            'pages'    => ceil($total / $per_page),
        ]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── CDR DETAIL ────────────────────────────────────────────────────────────────
if ($action === 'cdr_detail') {
    $cdr_uuid = trim($body['xml_cdr_uuid'] ?? '');
    if (!$cdr_uuid) { echo json_encode(['ok' => false, 'message' => 'xml_cdr_uuid required']); exit; }
    try {
        $stmt = $pdo->prepare("SELECT * FROM v_xml_cdr WHERE xml_cdr_uuid = ? AND domain_uuid = ?");
        $stmt->execute([$cdr_uuid, $domain_uuid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) { echo json_encode(['ok' => false, 'message' => 'CDR record not found']); exit; }
        echo json_encode(['ok' => true, 'record' => $row]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}

// ── CDR STATS ─────────────────────────────────────────────────────────────────
if ($action === 'cdr_stats') {
    $days = max(1, (int)($body['days'] ?? 7));
    try {
        $since = date('Y-m-d H:i:s', strtotime("-{$days} days"));
        $stmt = $pdo->prepare("
            SELECT direction, COUNT(*) as count,
                   SUM(duration) as total_duration,
                   SUM(billsec) as total_billsec,
                   AVG(duration) as avg_duration,
                   SUM(CASE WHEN missed_call = true THEN 1 ELSE 0 END) as missed,
                   SUM(CASE WHEN voicemail_message = true THEN 1 ELSE 0 END) as voicemail
            FROM v_xml_cdr
            WHERE domain_uuid = ? AND start_stamp >= ?
            GROUP BY direction
        ");
        $stmt->execute([$domain_uuid, $since]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Daily breakdown
        $daily = $pdo->prepare("
            SELECT DATE(start_stamp) as date, direction, COUNT(*) as count
            FROM v_xml_cdr
            WHERE domain_uuid = ? AND start_stamp >= ?
            GROUP BY DATE(start_stamp), direction
            ORDER BY date
        ");
        $daily->execute([$domain_uuid, $since]);

        echo json_encode([
            'ok'      => true,
            'summary' => $rows,
            'daily'   => $daily->fetchAll(PDO::FETCH_ASSOC),
            'days'    => $days,
        ]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'message' => $e->getMessage()]);
    }
    exit;
}


// ── OUTBOUND RULES: LIST ─────────────────────────────────────────────────────
if ($action === 'outbound_list') {
    $app_uuid = '8c914ec3-9fc0-8ab5-4cda-6c9288bdc9a3';
    $stmt = $pdo->prepare("
        SELECT dp.*,
          (SELECT json_agg(row_to_json(dd.*) ORDER BY dd.dialplan_detail_group, dd.dialplan_detail_order)
           FROM v_dialplan_details dd WHERE dd.dialplan_uuid = dp.dialplan_uuid) as details
        FROM v_dialplans dp
        WHERE dp.domain_uuid = ? AND dp.app_uuid = ? AND dp.dialplan_context = 'fusion.jedapps.com'
        ORDER BY dp.dialplan_order, dp.dialplan_name
    ");
    $stmt->execute([$domain_uuid, $app_uuid]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $gw_stmt = $pdo->prepare("SELECT gateway_uuid, gateway FROM v_gateways WHERE domain_uuid = ?");
    $gw_stmt->execute([$domain_uuid]);
    $gw_map = [];
    foreach ($gw_stmt->fetchAll(PDO::FETCH_ASSOC) as $gw) {
        $gw_map[$gw['gateway_uuid']] = $gw['gateway'];
    }

    $routes = [];
    foreach ($rows as $r) {
        $details = $r['details'] ? json_decode($r['details'], true) : [];
        $expression = '';
        $prefix = '';
        $call_from_ext = '';
        $length = '';
        $gateways = [];

        foreach ($details as $d) {
            if ($d['dialplan_detail_tag'] === 'condition' && $d['dialplan_detail_type'] === 'destination_number') {
                $expression = $d['dialplan_detail_data'] ?? '';
            }
            if ($d['dialplan_detail_tag'] === 'condition' && $d['dialplan_detail_type'] === 'caller_id_number') {
                $call_from_ext = $d['dialplan_detail_data'] ?? '';
            }
            if ($d['dialplan_detail_tag'] === 'action' && $d['dialplan_detail_type'] === 'bridge') {
                $bridge = $d['dialplan_detail_data'] ?? '';
                if (strtolower($bridge) === 'blocked') {
                    $gateways[] = ['value' => 'blocked', 'label' => 'Blocked'];
                } elseif (preg_match('/sofia\/gateway\/([^\/]+)/', $bridge, $m)) {
                    $gw_uuid = $m[1];
                    $gw_name = $gw_map[$gw_uuid] ?? $gw_uuid;
                    $gateways[] = ['value' => $gw_uuid, 'label' => $gw_name];
                }
            }
        }

        if (preg_match('/^\^(\d+)/', $expression, $pm)) {
            $prefix = $pm[1];
        }
        if (preg_match('/\\\\d\{(\d+)\}/', $expression, $lm)) {
            $length = $lm[1];
        } elseif (preg_match('/\\\\d\{(\d+),(\d+)\}/', $expression, $lm)) {
            $length = $lm[1] . '-' . $lm[2];
        }

        $routes[] = [
            'dialplan_uuid' => $r['dialplan_uuid'],
            'dialplan_name' => $r['dialplan_name'],
            'dialplan_number' => $r['dialplan_number'],
            'dialplan_order' => (int)$r['dialplan_order'],
            'dialplan_enabled' => (bool)$r['dialplan_enabled'],
            'dialplan_continue' => (bool)$r['dialplan_continue'],
            'dialplan_description' => $r['dialplan_description'],
            'expression' => $expression,
            'prefix' => $prefix,
            'call_from_ext' => $call_from_ext,
            'length' => $length,
            'gateways' => $gateways,
            'details' => $details,
        ];
    }
    echo json_encode(['ok' => true, 'routes' => $routes]);
    exit;
}

// ── OUTBOUND RULES: GET ──────────────────────────────────────────────────────
if ($action === 'outbound_get') {
    $dialplan_uuid = trim($body['dialplan_uuid'] ?? '');
    if (!$dialplan_uuid) { echo json_encode(['ok' => false, 'message' => 'dialplan_uuid required']); exit; }

    $stmt = $pdo->prepare("SELECT * FROM v_dialplans WHERE dialplan_uuid = ? AND domain_uuid = ?");
    $stmt->execute([$dialplan_uuid, $domain_uuid]);
    $route = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$route) { echo json_encode(['ok' => false, 'message' => 'Route not found']); exit; }

    $det_stmt = $pdo->prepare("SELECT * FROM v_dialplan_details WHERE dialplan_uuid = ? ORDER BY dialplan_detail_group, dialplan_detail_order");
    $det_stmt->execute([$dialplan_uuid]);
    $route['details'] = $det_stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'route' => $route]);
    exit;
}

// ── OUTBOUND RULES: SAVE ─────────────────────────────────────────────────────
if ($action === 'outbound_save') {
    $app_uuid = '8c914ec3-9fc0-8ab5-4cda-6c9288bdc9a3';
    $dialplan_uuid = trim($body['dialplan_uuid'] ?? '');
    $ob_name = trim($body['name'] ?? '');
    $expression = trim($body['expression'] ?? '');
    $ob_prefix = trim($body['prefix'] ?? '');
    $gw_list = $body['gateways'] ?? [];
    $order = (int)($body['order'] ?? 900);
    $enabled = isset($body['enabled']) ? ($body['enabled'] ? 'true' : 'false') : 'true';
    $continue_val = isset($body['continue']) ? ($body['continue'] ? 'true' : 'false') : 'false';
    $description = trim($body['description'] ?? '');
    // call_from_ext: accept array of extensions or string
    $call_from_ext_raw = $body['call_from_ext'] ?? '';
    $call_from_ext = '';
    if (is_array($call_from_ext_raw) && !empty($call_from_ext_raw)) {
        $exts = array_map('trim', $call_from_ext_raw);
        $exts = array_filter($exts, fn($e) => preg_match('/^\d+$/', $e));
        if (!empty($exts)) {
            $call_from_ext = '^(' . implode('|', $exts) . ')$';
        }
    } elseif (is_string($call_from_ext_raw)) {
        $call_from_ext = trim($call_from_ext_raw);
    }

    if (!$ob_name) { echo json_encode(['ok' => false, 'message' => 'Route name required']); exit; }
    if (!$expression) { echo json_encode(['ok' => false, 'message' => 'Expression required']); exit; }

    $pdo->beginTransaction();
    try {
        $is_new = false;
        if (!$dialplan_uuid) {
            $is_new = true;
            $dialplan_uuid = $pdo->query("SELECT gen_random_uuid()::text")->fetchColumn();
        }

        if ($is_new) {
            $stmt = $pdo->prepare("INSERT INTO v_dialplans (dialplan_uuid, domain_uuid, app_uuid, dialplan_context, dialplan_name, dialplan_number, dialplan_order, dialplan_enabled, dialplan_continue, dialplan_description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$dialplan_uuid, $domain_uuid, $app_uuid, $domain, $ob_name, $expression, $order, $enabled, $continue_val, $description]);
        } else {
            $stmt = $pdo->prepare("UPDATE v_dialplans SET dialplan_name = ?, dialplan_number = ?, dialplan_order = ?, dialplan_enabled = ?, dialplan_continue = ?, dialplan_description = ? WHERE dialplan_uuid = ? AND domain_uuid = ?");
            $stmt->execute([$ob_name, $expression, $order, $enabled, $continue_val, $description, $dialplan_uuid, $domain_uuid]);
        }

        $pdo->prepare("DELETE FROM v_dialplan_details WHERE dialplan_uuid = ?")->execute([$dialplan_uuid]);

        $group = 0;
        $detail_order = 0;

        $det_uuid = $pdo->query("SELECT gen_random_uuid()::text")->fetchColumn();
        $ins = $pdo->prepare("INSERT INTO v_dialplan_details (dialplan_detail_uuid, dialplan_uuid, domain_uuid, dialplan_detail_tag, dialplan_detail_type, dialplan_detail_data, dialplan_detail_group, dialplan_detail_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $ins->execute([$det_uuid, $dialplan_uuid, $domain_uuid, 'condition', 'destination_number', $expression, $group, $detail_order++]);

        if ($call_from_ext) {
            $det_uuid = $pdo->query("SELECT gen_random_uuid()::text")->fetchColumn();
            $ins->execute([$det_uuid, $dialplan_uuid, $domain_uuid, 'condition', 'caller_id_number', $call_from_ext, $group, $detail_order++]);
        }

        foreach ($gw_list as $gw) {
            $gw_uuid = trim($gw ?? '');
            if (!$gw_uuid) continue;
            $det_uuid = $pdo->query("SELECT gen_random_uuid()::text")->fetchColumn();
            if (strtolower($gw_uuid) === 'blocked') {
                $ins->execute([$det_uuid, $dialplan_uuid, $domain_uuid, 'action', 'bridge', 'blocked', $group, $detail_order++]);
            } else {
                $bridge_data = "sofia/gateway/{$gw_uuid}/" . ($ob_prefix ? $ob_prefix : '') . '$1';
                $ins->execute([$det_uuid, $dialplan_uuid, $domain_uuid, 'action', 'bridge', $bridge_data, $group, $detail_order++]);
            }
        }

        // Generate dialplan_xml
        $xml_lines = [];
        $cont_attr = $continue_val === 'true' ? 'true' : 'false';
        $xml_lines[] = '<extension name="' . htmlspecialchars($ob_name) . '" continue="' . $cont_attr . '" uuid="' . $dialplan_uuid . '">';
        if ($call_from_ext) {
            $xml_lines[] = '  <condition field="caller_id_number" expression="' . htmlspecialchars($call_from_ext) . '"/>';
        }
        $xml_lines[] = '  <condition field="destination_number" expression="' . htmlspecialchars($expression) . '">';
        $xml_lines[] = '    <action application="set" data="call_direction=outbound" inline="true"/>';
        $xml_lines[] = '    <action application="set" data="hangup_after_bridge=true"/>';
        foreach ($gw_list as $gw) {
            $gw_uuid_x = trim($gw ?? '');
            if (!$gw_uuid_x) continue;
            if (strtolower($gw_uuid_x) === 'blocked') {
                $xml_lines[] = '    <action application="hangup" data="CALL_REJECTED"/>';
            } else {
                $bd = 'sofia/gateway/' . $gw_uuid_x . '/' . ($ob_prefix ?: '') . '$1';
                $xml_lines[] = '    <action application="bridge" data="' . htmlspecialchars($bd) . '"/>';
            }
        }
        $xml_lines[] = '  </condition>';
        $xml_lines[] = '</extension>';
        $dialplan_xml = implode("
", $xml_lines);

        $pdo->prepare("UPDATE v_dialplans SET dialplan_xml = ? WHERE dialplan_uuid = ?")->execute([$dialplan_xml, $dialplan_uuid]);

        $pdo->commit();
        shell_exec("sudo rm -f /var/cache/fusionpbx/dialplan.* /var/cache/freeswitch/* 2>/dev/null");
        shell_exec("fs_cli -x 'reloadxml' 2>/dev/null");

        echo json_encode(['ok' => true, 'message' => $is_new ? 'Outbound route created.' : 'Outbound route updated.', 'dialplan_uuid' => $dialplan_uuid]);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── OUTBOUND RULES: DELETE ───────────────────────────────────────────────────
if ($action === 'outbound_delete') {
    $uuids = $body['dialplan_uuids'] ?? [];
    if (!is_array($uuids) || empty($uuids)) {
        $single = trim($body['dialplan_uuid'] ?? '');
        if ($single) $uuids = [$single];
    }
    if (empty($uuids)) { echo json_encode(['ok' => false, 'message' => 'dialplan_uuid(s) required']); exit; }

    $pdo->beginTransaction();
    try {
        foreach ($uuids as $uuid) {
            $uuid = trim($uuid);
            $pdo->prepare("DELETE FROM v_dialplan_details WHERE dialplan_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
            $pdo->prepare("DELETE FROM v_dialplans WHERE dialplan_uuid = ? AND domain_uuid = ?")->execute([$uuid, $domain_uuid]);
        }
        $pdo->commit();
        shell_exec("sudo rm -f /var/cache/fusionpbx/dialplan.* 2>/dev/null");
        shell_exec("fs_cli -x 'reloadxml' 2>/dev/null");

        echo json_encode(['ok' => true, 'message' => count($uuids) . ' route(s) deleted.']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── OUTBOUND RULES: REORDER ─────────────────────────────────────────────────
if ($action === 'outbound_reorder') {
    $items = $body['items'] ?? [];
    if (!is_array($items) || empty($items)) { echo json_encode(['ok' => false, 'message' => 'items array required']); exit; }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("UPDATE v_dialplans SET dialplan_order = ? WHERE dialplan_uuid = ? AND domain_uuid = ?");
        foreach ($items as $item) {
            $stmt->execute([(int)$item['dialplan_order'], $item['dialplan_uuid'], $domain_uuid]);
        }
        $pdo->commit();
        shell_exec("sudo rm -f /var/cache/fusionpbx/dialplan.* 2>/dev/null");
        shell_exec("fs_cli -x 'reloadxml' 2>/dev/null");

        echo json_encode(['ok' => true, 'message' => 'Order updated.']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }
    exit;
}

// ── All other actions require email ───────────────────────────────────────────
$email    = trim($body['email']    ?? '');
$name     = trim($body['name']     ?? '');
$password = $body['password']      ?? '';
$role     = trim($body['role']     ?? 'user');
$mobile   = trim($body['mobile']   ?? '');

if (!$email || !$action) {
    echo json_encode(['ok' => false, 'message' => 'Missing required fields']);
    exit;
}

$role_map = [
    'superadmin' => ['superadmin', 'user'],
    'admin'      => ['admin', 'user'],
    'user'       => ['user'],
    'agent'      => ['agent', 'user'],
    'fax'        => ['fax', 'user'],
    'public'     => ['public'],
];
$groups = $role_map[$role] ?? ['user'];

if (!$admin_uuid) {
    echo json_encode(['ok' => false, 'message' => 'Admin user not found in FusionPBX']);
    exit;
}

// ── CREATE / UPDATE ───────────────────────────────────────────────────────────
if ($action === 'create' || $action === 'update') {
    if (!$password) { echo json_encode(['ok' => false, 'message' => 'Password is required']); exit; }

    $hashed = password_hash($password, PASSWORD_BCRYPT);
    $stmt   = $pdo->prepare("SELECT user_uuid FROM v_users WHERE username = ? AND domain_uuid = ?");
    $stmt->execute([$email, $domain_uuid]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC);

    $pdo->beginTransaction();
    try {
        if ($existing) {
            $user_uuid = $existing['user_uuid'];
            $pdo->prepare("UPDATE v_users SET password = ?, user_email = ?, add_user = ?, update_date = now() WHERE user_uuid = ?")
                ->execute([$hashed, $email, $name, $user_uuid]);
            $pdo->prepare("DELETE FROM v_user_groups WHERE user_uuid = ?")->execute([$user_uuid]);
        } else {
            $user_uuid = uuid();
            $pdo->prepare(
                "INSERT INTO v_users (user_uuid, domain_uuid, username, password, user_email, user_type, user_enabled, add_user, add_date, insert_date, insert_user)
                 VALUES (?,?,?,?,?,'default',true,?,now(),now(),?::uuid)"
            )->execute([$user_uuid, $domain_uuid, $email, $hashed, $email, $name, $admin_uuid]);
        }
        foreach ($groups as $group_name) {
            $gs = $pdo->prepare("SELECT group_uuid FROM v_groups WHERE group_name = ? LIMIT 1");
            $gs->execute([$group_name]);
            $g = $gs->fetch(PDO::FETCH_ASSOC);
            if (!$g) continue;
            $pdo->prepare(
                "INSERT INTO v_user_groups (user_group_uuid, domain_uuid, group_name, group_uuid, user_uuid, insert_date, insert_user)
                 VALUES (?,?,?,?,?,now(),?::uuid)"
            )->execute([uuid(), $domain_uuid, $group_name, $g['group_uuid'], $user_uuid, $admin_uuid]);
        }
        $pdo->commit();
        echo json_encode(['ok' => true, 'message' => $existing ? 'User updated in FusionPBX.' : 'User created in FusionPBX.', 'user_uuid' => $user_uuid]);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }

// ── DELETE ────────────────────────────────────────────────────────────────────
} elseif ($action === 'delete') {
    $stmt = $pdo->prepare("SELECT user_uuid, username FROM v_users WHERE username = ? AND domain_uuid = ?");
    $stmt->execute([$email, $domain_uuid]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$existing) { echo json_encode(['ok' => false, 'message' => 'User not found in FusionPBX.']); exit; }
    if ($existing['username'] === 'admin') { echo json_encode(['ok' => false, 'message' => 'The admin account is protected.']); exit; }

    $pdo->beginTransaction();
    try {
        $pdo->prepare("DELETE FROM v_user_groups WHERE user_uuid = ?")->execute([$existing['user_uuid']]);
        $pdo->prepare("DELETE FROM v_users       WHERE user_uuid = ?")->execute([$existing['user_uuid']]);
        $pdo->commit();
        echo json_encode(['ok' => true, 'message' => 'User deleted from FusionPBX.']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['ok' => false, 'message' => 'DB error: ' . $e->getMessage()]);
    }



} else {
    echo json_encode(['ok' => false, 'message' => 'Unknown action: ' . $action]);
}
