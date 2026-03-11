<?php
/**
 * Workspace MS — Auto-login endpoint for embedded admin panel
 * Only accepts requests from workspace.jedapps.com via a pre-shared token.
 */

define('AUTOLOGIN_TOKEN', 'ws-fusion-2026-token');
define('AUTOLOGIN_USER',  'admin');
define('AUTOLOGIN_PASS',  'FusionAdmin2026@@');

// Verify token
if (empty($_GET['token']) || $_GET['token'] !== AUTOLOGIN_TOKEN) {
    http_response_code(403);
    exit('Forbidden');
}

// Expire any stale PHPSESSID cookies the browser may have from old path configs
// This covers path=/pbx/ cookies left over from earlier proxy configurations.
setcookie('PHPSESSID', '', ['expires' => 1, 'path' => '/pbx/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
setcookie('PHPSESSID', '', ['expires' => 1, 'path' => '/',     'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);

// Bootstrap FusionPBX — sets $_SESSION['domain_uuid'] and $_SESSION['domain_name']
require_once __DIR__ . '/resources/require.php';

// If already authenticated with a fresh session, go straight to dashboard
if (!empty($_SESSION['authorized']) && $_SESSION['authorized'] === true) {
    header('Location: https://fusion.jedapps.com/core/dashboard/');
    exit;
}

// Regenerate session ID to start completely fresh
if (session_status() === PHP_SESSION_ACTIVE) {
    session_regenerate_id(true);
}

// Inject credentials into $_POST/$_REQUEST so the database plugin's
// empty($_REQUEST["username"]) check passes (avoids rendering the login HTML page).
$_POST['username']    = AUTOLOGIN_USER;
$_POST['password']    = AUTOLOGIN_PASS;
$_REQUEST['username'] = AUTOLOGIN_USER;
$_REQUEST['password'] = AUTOLOGIN_PASS;

// Perform programmatic login — validate() calls create_user_session() internally
require_once __DIR__ . '/core/authentication/resources/classes/authentication.php';

ob_start(); // suppress any incidental HTML output from the auth plugin
$auth              = new authentication;
$auth->username    = AUTOLOGIN_USER;
$auth->password    = AUTOLOGIN_PASS;
// Pre-set domain so validate() skips get_domain() which needs $_SESSION['domains']
// (plural) populated — require.php only sets domain_uuid/domain_name (singular).
$auth->domain_uuid = $_SESSION['domain_uuid'] ?? null;
$auth->domain_name = $_SESSION['domain_name'] ?? null;
$result            = $auth->validate();
ob_end_clean();

if (!empty($result['authorized'])) {
    // Session already set by validate() via create_user_session()
    // Absolute URL → nginx proxy_redirect rewrites it to /core/dashboard/
    header('Location: https://fusion.jedapps.com/core/dashboard/');
} else {
    header('Location: https://fusion.jedapps.com/login.php');
}
exit;
