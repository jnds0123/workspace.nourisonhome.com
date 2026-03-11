<?php
/**
 * Workspace Recordings API
 * Handles file upload, download, delete, and listing for IVR greetings
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$VALID_TOKEN = 'ws-fusion-2026-token';
$DOMAIN      = 'fusion.jedapps.com';
$DOMAIN_UUID = 'b49098b9-507e-4c9e-a10e-03db70076c03';
$REC_DIR     = '/var/lib/freeswitch/recordings/' . $DOMAIN;

// Token check - from query string for GET (download), from POST body or header otherwise
$token = $_GET['token'] ?? $_POST['token'] ?? '';
if (!$token) {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/Bearer\s+(.+)/i', $authHeader, $m)) $token = $m[1];
}
if ($token !== $VALID_TOKEN) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'message' => 'Unauthorized']);
    exit;
}

$action = $_GET['action'] ?? $_POST['action'] ?? '';

// ── LIST recordings (files on disk + DB records) ──────────────────────────────
if ($action === 'list') {
    header('Content-Type: application/json');
    $files = [];
    if (is_dir($REC_DIR)) {
        foreach (scandir($REC_DIR) as $f) {
            if ($f === '.' || $f === '..' || is_dir($REC_DIR . '/' . $f)) continue;
            $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
            if (!in_array($ext, ['wav', 'mp3', 'ogg'])) continue;
            $full = $REC_DIR . '/' . $f;
            $files[] = [
                'filename'  => $f,
                'path'      => $full,
                'size'      => filesize($full),
                'modified'  => date('Y-m-d H:i:s', filemtime($full)),
            ];
        }
    }
    usort($files, fn($a, $b) => strcmp($a['filename'], $b['filename']));
    echo json_encode(['ok' => true, 'recordings' => $files, 'rec_dir' => $REC_DIR]);

// ── UPLOAD recording ──────────────────────────────────────────────────────────
} elseif ($action === 'upload') {
    header('Content-Type: application/json');
    if (empty($_FILES['file'])) {
        echo json_encode(['ok' => false, 'message' => 'No file uploaded']);
        exit;
    }
    $file = $_FILES['file'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        echo json_encode(['ok' => false, 'message' => 'Upload error: ' . $file['error']]);
        exit;
    }
    // Validate extension
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['wav', 'mp3', 'ogg'])) {
        echo json_encode(['ok' => false, 'message' => 'Invalid file type. Allowed: wav, mp3, ogg']);
        exit;
    }
    // Sanitize filename
    $safeName = preg_replace('/[^a-zA-Z0-9_\-\.]/', '_', basename($file['name']));
    if (!$safeName) $safeName = 'recording_' . time() . '.' . $ext;

    // Ensure directory exists
    if (!is_dir($REC_DIR)) mkdir($REC_DIR, 0755, true);

    $dest = $REC_DIR . '/' . $safeName;
    // If WAV, convert to 8kHz 16-bit mono for FreeSWITCH compatibility
    if ($ext === 'wav') {
        $tmp = $file['tmp_name'];
        $converted = '/tmp/ws_convert_' . uniqid() . '.wav';
        exec('sox ' . escapeshellarg($tmp) . ' -r 8000 -c 1 -b 16 ' . escapeshellarg($converted) . ' 2>&1', $out, $rc);
        if ($rc === 0 && file_exists($converted)) {
            rename($converted, $dest);
        } else {
            // Fallback: move as-is
            move_uploaded_file($tmp, $dest);
        }
        @unlink($converted);
    } elseif ($ext === 'mp3') {
        // Convert MP3 to WAV for FreeSWITCH
        $tmp = $file['tmp_name'];
        $wavName = preg_replace('/\.mp3$/i', '.wav', $safeName);
        $wavDest = $REC_DIR . '/' . $wavName;
        $converted = '/tmp/ws_convert_' . uniqid() . '.wav';
        exec('sox ' . escapeshellarg($tmp) . ' -r 8000 -c 1 -b 16 ' . escapeshellarg($converted) . ' 2>&1', $out, $rc);
        if ($rc === 0 && file_exists($converted)) {
            rename($converted, $wavDest);
            $safeName = $wavName;
            $dest = $wavDest;
        } else {
            move_uploaded_file($tmp, $dest);
        }
        @unlink($converted);
    } else {
        move_uploaded_file($file['tmp_name'], $dest);
    }

    chmod($dest, 0644);
    echo json_encode([
        'ok'       => true,
        'message'  => 'Recording uploaded successfully',
        'filename' => $safeName,
        'path'     => $dest,
        'size'     => filesize($dest),
    ]);

// ── DOWNLOAD recording ────────────────────────────────────────────────────────
} elseif ($action === 'download') {
    $filename = basename($_GET['filename'] ?? '');
    if (!$filename) { http_response_code(400); echo 'Missing filename'; exit; }
    $path = $REC_DIR . '/' . $filename;
    if (!file_exists($path)) { http_response_code(404); echo 'File not found'; exit; }

    $mime = 'application/octet-stream';
    $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    if ($ext === 'wav') $mime = 'audio/wav';
    elseif ($ext === 'mp3') $mime = 'audio/mpeg';
    elseif ($ext === 'ogg') $mime = 'audio/ogg';

    header('Content-Type: ' . $mime);
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;

// ── DELETE recording ──────────────────────────────────────────────────────────
} elseif ($action === 'delete') {
    header('Content-Type: application/json');
    $filename = basename($_POST['filename'] ?? '');
    if (!$filename) {
        echo json_encode(['ok' => false, 'message' => 'Missing filename']);
        exit;
    }
    $path = $REC_DIR . '/' . $filename;
    if (!file_exists($path)) {
        echo json_encode(['ok' => false, 'message' => 'File not found']);
        exit;
    }
    unlink($path);
    echo json_encode(['ok' => true, 'message' => 'Recording deleted']);

// ── GENERATE TTS greeting ─────────────────────────────────────────────────────
} elseif ($action === 'generate_tts') {
    header('Content-Type: application/json');
    $text = trim($_POST['text'] ?? '');
    $name = trim($_POST['filename'] ?? '');
    if (!$text) { echo json_encode(['ok' => false, 'message' => 'Text is required']); exit; }
    if (!$name) $name = 'greeting_' . time();
    $safeName = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $name) . '.wav';

    $mp3Tmp = '/tmp/ws_tts_' . uniqid() . '.mp3';
    $wavTmp = '/tmp/ws_tts_' . uniqid() . '.wav';

    // Use gtts-cli
    $escaped = escapeshellarg($text);
    exec('/home/jmallari/.local/bin/gtts-cli ' . $escaped . ' -o ' . escapeshellarg($mp3Tmp) . ' 2>&1', $out, $rc);
    if ($rc !== 0 || !file_exists($mp3Tmp)) {
        echo json_encode(['ok' => false, 'message' => 'TTS generation failed: ' . implode("\n", $out)]);
        exit;
    }
    exec('sox ' . escapeshellarg($mp3Tmp) . ' -r 8000 -c 1 -b 16 ' . escapeshellarg($wavTmp) . ' 2>&1', $out2, $rc2);
    if ($rc2 !== 0 || !file_exists($wavTmp)) {
        @unlink($mp3Tmp);
        echo json_encode(['ok' => false, 'message' => 'WAV conversion failed']);
        exit;
    }
    if (!is_dir($REC_DIR)) mkdir($REC_DIR, 0755, true);
    $dest = $REC_DIR . '/' . $safeName;
    rename($wavTmp, $dest);
    chmod($dest, 0644);
    @unlink($mp3Tmp);

    echo json_encode([
        'ok'       => true,
        'message'  => 'Greeting generated successfully',
        'filename' => $safeName,
        'path'     => $dest,
        'size'     => filesize($dest),
    ]);

} else {
    header('Content-Type: application/json');
    echo json_encode(['ok' => false, 'message' => 'Unknown action: ' . $action]);
}
