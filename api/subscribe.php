<?php
/**
 * CYCLE OF NOW — waiting-list sign-up.
 *
 * POST /api/subscribe.php   body: {"email": "...", "website": ""}   ("website" is a honeypot)
 *
 * Sends the email to every service that has a key in .env:
 *   - Attio: upserts the Person by email, and adds them to ATTIO_LIST if set.
 *   - Brevo: adds the contact to BREVO_LIST_ID (with double opt-in if BREVO_DOI_TEMPLATE_ID is set).
 * Brevo, when configured, decides success (it sends the emails); otherwise Attio does.
 * A failure in the other service is logged and does not fail the sign-up.
 * If no service is configured, or the deciding one fails, the sign-up is appended to
 * waitlist.csv next to .env (outside the web root) instead, so nobody is lost.
 *
 * Settings come from .env, read from the folder above the web root first
 * (outside public_html, never deployed), then from the project root (local dev).
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

function load_env(): array
{
    $candidates = [dirname(__DIR__, 2) . '/.env', dirname(__DIR__) . '/.env'];
    foreach ($candidates as $file) {
        if (!is_readable($file)) {
            continue;
        }
        $env = [];
        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) {
                continue;
            }
            [$key, $value] = array_map('trim', explode('=', $line, 2));
            $env[$key] = trim($value, "\"'");
        }
        return $env;
    }
    return [];
}

function cfg(array $env, string $key): string
{
    $value = $env[$key] ?? getenv($key);
    return is_string($value) ? trim($value) : '';
}

/** The site's public address from content/site.json (one source with the handbook build), with a trailing slash. */
function site_url(): string
{
    $site = json_decode((string) @file_get_contents(dirname(__DIR__) . '/content/site.json'), true);
    $url = is_array($site) && is_string($site['url'] ?? null) ? $site['url'] : 'https://www.cycleofnow.com';
    return rtrim($url, '/') . '/';
}

/** JSON request. Returns [status, decoded body]; status 0 on network error. */
function http_json(string $method, string $url, array $headers, ?array $payload): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json', 'Accept: application/json'], $headers),
    ]);
    if ($payload !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    }
    $raw = curl_exec($ch);
    $status = $raw === false ? 0 : (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $error = $raw === false ? curl_error($ch) : '';
    $decoded = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    return [$status, is_array($decoded) ? $decoded : ['raw' => $error ?: (string) $raw]];
}

/**
 * Writes one line to the PHP error log and to waitlist-errors.log next to waitlist.csv
 * (outside the web root, readable in Hostinger's File Manager). Email addresses are masked.
 */
function waitlist_log(string $line): void
{
    $line = (string) preg_replace('/[^\s@"\'<>]+@[^\s@"\'<>]+/', '[email]', $line);
    error_log('[waitlist] ' . $line);
    $file = dirname(__DIR__, 2) . '/waitlist-errors.log';
    if (is_file($file) && filesize($file) > 1_000_000) {
        @rename($file, $file . '.1');
    }
    if (@file_put_contents($file, gmdate('Y-m-d H:i:s') . ' UTC  ' . $line . "\n", FILE_APPEND | LOCK_EX) !== false) {
        @chmod($file, 0600);
    }
}

function log_failure(string $service, int $status, array $body): void
{
    // The service's own error code and message, so the cause is readable without guessing.
    $parts = [];
    foreach (['code', 'type', 'message', 'raw'] as $key) {
        if (isset($body[$key]) && is_string($body[$key]) && $body[$key] !== '') {
            $parts[] = $key . ': ' . $body[$key];
        }
    }
    waitlist_log(sprintf('%s failed: HTTP %d %s', $service, $status, substr(implode(' | ', $parts), 0, 500)));
}

function to_attio(array $env, string $email): bool
{
    $base = rtrim(cfg($env, 'ATTIO_API_BASE') ?: 'https://api.attio.com/v2', '/');
    $auth = ['Authorization: Bearer ' . cfg($env, 'ATTIO_TOKEN')];

    [$status, $body] = http_json('PUT', $base . '/objects/people/records?matching_attribute=email_addresses', $auth, [
        'data' => ['values' => ['email_addresses' => [['email_address' => $email]]]],
    ]);
    $recordId = $body['data']['id']['record_id'] ?? null;
    if ($status !== 200 || !is_string($recordId)) {
        log_failure('Attio person', $status, $body);
        return false;
    }

    $list = cfg($env, 'ATTIO_LIST');
    if ($list === '') {
        return true;
    }
    [$status, $body] = http_json('PUT', $base . '/lists/' . rawurlencode($list) . '/entries', $auth, [
        'data' => ['parent_record_id' => $recordId, 'parent_object' => 'people', 'entry_values' => new stdClass()],
    ]);
    if ($status !== 200) {
        log_failure('Attio list entry', $status, $body);
        return false;
    }
    return true;
}

function to_brevo(array $env, string $email): bool
{
    $base = rtrim(cfg($env, 'BREVO_API_BASE') ?: 'https://api.brevo.com/v3', '/');
    $auth = ['api-key: ' . cfg($env, 'BREVO_API_KEY')];
    $listId = (int) cfg($env, 'BREVO_LIST_ID');
    $template = (int) cfg($env, 'BREVO_DOI_TEMPLATE_ID');

    if ($template > 0) {
        [$status, $body] = http_json('POST', $base . '/contacts/doubleOptinConfirmation', $auth, [
            'email' => $email,
            'includeListIds' => [$listId],
            'templateId' => $template,
            'redirectionUrl' => cfg($env, 'BREVO_DOI_REDIRECT_URL') ?: site_url(),
        ]);
    } else {
        [$status, $body] = http_json('POST', $base . '/contacts', $auth, [
            'email' => $email,
            'listIds' => $listId > 0 ? [$listId] : [],
            'updateEnabled' => true,
        ]);
    }
    if ($status < 200 || $status >= 300) {
        log_failure('Brevo', $status, $body);
        return false;
    }
    return true;
}

/**
 * Appends the sign-up to waitlist.csv (email, signed_up_at in UTC), skipping duplicates.
 * Default location: the folder above the web root, next to .env, so it is never served.
 * WAITLIST_CSV in .env overrides the path.
 */
function save_to_csv(array $env, string $email): bool
{
    $file = cfg($env, 'WAITLIST_CSV') ?: dirname(__DIR__, 2) . '/waitlist.csv';
    $fh = @fopen($file, 'c+');
    if ($fh === false) {
        waitlist_log('CSV not writable: ' . $file);
        return false;
    }
    flock($fh, LOCK_EX);
    $isNew = fstat($fh)['size'] === 0;
    $needle = strtolower($email);
    while (!$isNew && ($row = fgetcsv($fh, null, ',', '"', '')) !== false) {
        if (strtolower(ltrim((string) ($row[0] ?? ''), "'")) === $needle) {
            flock($fh, LOCK_UN);
            fclose($fh);
            return true; // already on the list
        }
    }
    fseek($fh, 0, SEEK_END);
    if ($isNew) {
        fputcsv($fh, ['email', 'signed_up_at'], ',', '"', '');
        @chmod($file, 0600);
    }
    // Neutralise spreadsheet formulas (an email may legally start with = + - @)
    $cell = preg_match('/^[=+\-@]/', $email) ? "'" . $email : $email;
    $written = fputcsv($fh, [$cell, gmdate('Y-m-d H:i:s')], ',', '"', '') !== false;
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    if (!$written) {
        waitlist_log('CSV write failed: ' . $file);
    }
    return $written;
}

/** At most 5 sign-ups per IP in 10 minutes. */
function rate_limited(): bool
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $file = sys_get_temp_dir() . '/con-waitlist-' . hash('sha256', $ip);
    $now = time();
    $hits = array_filter(
        is_readable($file) ? array_map('intval', explode(',', (string) file_get_contents($file))) : [],
        fn (int $t) => $t > $now - 600
    );
    $hits[] = $now;
    @file_put_contents($file, implode(',', $hits), LOCK_EX);
    return count($hits) > 5;
}

/* ---------- request ---------- */

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'method_not_allowed']);
}

$input = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($input)) {
    $input = $_POST;
}

// Honeypot: bots fill every field. Pretend it worked.
if (!empty($input['website'])) {
    respond(200, ['ok' => true]);
}

$email = trim((string) ($input['email'] ?? ''));
if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(422, ['ok' => false, 'error' => 'invalid_email']);
}

if (rate_limited()) {
    respond(429, ['ok' => false, 'error' => 'too_many_requests']);
}

$env = load_env();
$useAttio = cfg($env, 'ATTIO_TOKEN') !== '';
$useBrevo = cfg($env, 'BREVO_API_KEY') !== '';

$ok = false;
if ($useAttio || $useBrevo) {
    $brevoOk = $useBrevo ? to_brevo($env, $email) : null;
    $attioOk = $useAttio ? to_attio($env, $email) : null;
    $ok = $useBrevo ? $brevoOk : $attioOk;
}

// Safety net: if the sign-up didn't reach the main service (none configured yet,
// or it failed), keep it in the CSV outside the web root so nobody is lost.
if (!$ok) {
    if (!save_to_csv($env, $email)) {
        respond(503, ['ok' => false, 'error' => 'not_saved']);
    }
}

respond(200, ['ok' => true]);
