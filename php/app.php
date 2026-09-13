<?php

declare(strict_types=1);

const CPS_PUBLIC_DIR = __DIR__ . '/public';
const CPS_STORAGE_DIR = __DIR__ . '/storage';
const CPS_ENCRYPTION_PREFIX = 'enc:v1:';
const CPS_VIDEO_MAGIC = 'CPSENC1';
const CPS_VIDEO_STREAM_MAGIC = 'CPSENC2';
const CPS_VIDEO_CHUNK_MAGIC = 'CPSENC3';
const CPS_VIDEO_STREAM_CHUNK_BYTES = 1048576;
const CPS_VIDEO_RANDOM_ACCESS_CHUNK_BYTES = 262144;
const CPS_LOCAL_KEY_FILENAME = 'app-local.key';
const CPS_AUTH_COOKIE_NAME = 'cps_auth_token';

class CpsServiceBusyException extends RuntimeException
{
}

function cps_load_env(): array
{
    static $env = null;

    if ($env !== null) {
        return $env;
    }

    $env = [];
    $files = [__DIR__ . '/.env.example', __DIR__ . '/.env'];

    foreach ($files as $file) {
        if (!is_file($file)) {
            continue;
        }

        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);

            if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
                continue;
            }

            [$key, $value] = explode('=', $line, 2);
            $env[trim($key)] = trim($value);
        }
    }

    foreach ($_ENV as $key => $value) {
        if (is_string($value)) {
            $env[$key] = $value;
        }
    }

    $systemEnv = getenv();
    if (is_array($systemEnv)) {
        foreach ($systemEnv as $key => $value) {
            if (is_string($key) && is_string($value)) {
                $env[$key] = $value;
            }
        }
    }

    return $env;
}

function cps_env(string $key, ?string $default = null): ?string
{
    $env = cps_load_env();
    return $env[$key] ?? $default;
}

function cps_env_bool(string $key, bool $default = false): bool
{
    $value = strtolower(trim(cps_env($key, $default ? 'true' : 'false') ?? ''));
    return in_array($value, ['1', 'true', 'yes', 'on'], true);
}

function cps_pdo(?string $database = null, bool $root = false): PDO
{
    $host = cps_env('DB_HOST', '127.0.0.1');
    $port = cps_env('DB_PORT', '3306');
    $db = $database ?? cps_env('DB_DATABASE', 'cps_academy');
    $user = $root ? cps_env('DB_ROOT_USERNAME', 'root') : cps_env('DB_USERNAME', 'cps_academy');
    $password = $root ? cps_env('DB_ROOT_PASSWORD', '') : cps_env('DB_PASSWORD', '');
    $dsn = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";

    if ($database === '') {
        $dsn = "mysql:host={$host};port={$port};charset=utf8mb4";
    }

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    if (!$root && cps_env_bool('DB_PERSISTENT_CONNECTIONS', true)) {
        $options[PDO::ATTR_PERSISTENT] = true;
    }

    return new PDO($dsn, $user ?? '', $password ?? '', $options);
}

function cps_json_input(): array
{
    $raw = file_get_contents('php://input');

    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function cps_send_json(mixed $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store');

    if ($status !== 204) {
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    exit;
}

function cps_send_html(string $html, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    echo $html;
    exit;
}

function cps_error(string $message, int $status = 400, string $field = 'detail'): void
{
    cps_send_json([$field => $message], $status);
}

function cps_strlen(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function cps_has_dangerous_markup(string $value): bool
{
    $patterns = [
        '/<\s*\/?\s*(script|iframe|object|embed|link|meta|style|svg|math|form|input|button)\b/i',
        '/\bon[a-z]+\s*=/i',
        '/\b(?:javascript|vbscript)\s*:/i',
        '/\bdata\s*:\s*text\/html/i',
    ];

    foreach ($patterns as $pattern) {
        if (preg_match($pattern, $value) === 1) {
            return true;
        }
    }

    return false;
}

function cps_clean_text(mixed $value, string $field, int $maxLength, bool $required = false, bool $multiline = false): string
{
    $text = str_replace(["\r\n", "\r"], "\n", (string)($value ?? ''));
    $controlPattern = $multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/';
    $text = preg_replace($controlPattern, '', $text) ?? '';

    if ($multiline) {
        $lines = array_map(
            fn(string $line): string => trim(preg_replace('/[ \t]+/', ' ', $line) ?? ''),
            explode("\n", $text)
        );
        $text = trim(preg_replace('/\n{4,}/', "\n\n\n", implode("\n", $lines)) ?? '');
    } else {
        $text = trim(preg_replace('/\s+/', ' ', $text) ?? '');
    }

    if ($required && $text === '') {
        cps_error("Preencha {$field}.");
    }

    if ($text !== '' && cps_has_dangerous_markup($text)) {
        cps_error("{$field} contem conteudo potencialmente perigoso.");
    }

    if (cps_strlen($text) > $maxLength) {
        cps_error("{$field} deve ter no maximo {$maxLength} caracteres.");
    }

    return $text;
}

function cps_clean_email(mixed $value): string
{
    $email = strtolower(cps_clean_text($value, 'o e-mail', 254, true));

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        cps_error('Informe um e-mail valido.');
    }

    return $email;
}

function cps_clean_person_name(mixed $value, string $field, int $maxLength): string
{
    $name = cps_clean_text($value, $field, $maxLength);

    if ($name !== '' && preg_match("/^[\\p{L}' -]+$/u", $name) !== 1) {
        cps_error("{$field} deve conter apenas letras e espacos.");
    }

    return $name;
}

function cps_clean_password(mixed $value): string
{
    $password = (string)($value ?? '');

    if ($password === '') {
        cps_error('Preencha a senha.');
    }

    if (preg_match('/[\x00-\x1F\x7F]/', $password) === 1 || strlen($password) > 128) {
        cps_error('Senha invalida.');
    }

    return $password;
}

function cps_clean_url(mixed $value, string $field, bool $required = false): string
{
    $url = cps_clean_text($value, $field, 2048, $required);

    if ($url === '') {
        return '';
    }

    if (!filter_var($url, FILTER_VALIDATE_URL)) {
        cps_error("{$field} invalida.");
    }

    $scheme = strtolower((string)(parse_url($url, PHP_URL_SCHEME) ?? ''));

    if (!in_array($scheme, ['http', 'https'], true)) {
        cps_error("{$field} deve comecar com http ou https.");
    }

    return $url;
}

function cps_clean_avatar_url(mixed $value): string
{
    $avatar = trim((string)($value ?? ''));

    if ($avatar === '') {
        return '';
    }

    if (strlen($avatar) > 65000 || cps_has_dangerous_markup($avatar)) {
        cps_error('Foto do perfil invalida.');
    }

    if (!preg_match('/^(data:image\/(?:png|jpeg|webp);base64,|https?:\/\/)/i', $avatar)) {
        cps_error('Foto do perfil deve ser JPG, PNG, WEBP ou URL http segura.');
    }

    return $avatar;
}

function cps_internal_error(Throwable $error): void
{
    error_log('[CPS Academy] ' . $error::class . ': ' . $error->getMessage());
    cps_error('Erro interno do servidor. Tente novamente mais tarde.', 500);
}

function cps_transient_db_error(Throwable $error, bool $includeDuplicateKey = false): bool
{
    if (!$error instanceof PDOException) {
        return false;
    }

    $sqlState = (string)$error->getCode();
    $driverCode = (int)($error->errorInfo[1] ?? 0);

    if (in_array($sqlState, ['40001', '41000'], true) || in_array($driverCode, [1205, 1213], true)) {
        return true;
    }

    return $includeDuplicateKey && $driverCode === 1062;
}

function cps_retry_delay(int $attempt): void
{
    $baseUsleep = max(1000, (int)cps_env('DB_RETRY_BASE_USLEEP', '50000'));
    $jitter = random_int(0, $baseUsleep);
    usleep(($baseUsleep * $attempt) + $jitter);
}

function cps_retry_db(callable $operation, int $attempts = 3, bool $includeDuplicateKey = false): mixed
{
    $attempts = max(1, $attempts);

    for ($attempt = 1; $attempt <= $attempts; $attempt += 1) {
        try {
            return $operation();
        } catch (Throwable $error) {
            if ($attempt >= $attempts || !cps_transient_db_error($error, $includeDuplicateKey)) {
                throw $error;
            }

            cps_retry_delay($attempt);
        }
    }

    throw new RuntimeException('Operacao de banco nao concluida.');
}

function cps_transaction(PDO $pdo, callable $operation, int $attempts = 3, bool $includeDuplicateKey = false): mixed
{
    return cps_retry_db(function () use ($pdo, $operation) {
        $pdo->beginTransaction();

        try {
            $result = $operation();
            $pdo->commit();
            return $result;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $error;
        }
    }, $attempts, $includeDuplicateKey);
}

function cps_crypto_key(): string
{
    static $key = null;

    if ($key !== null) {
        return $key;
    }

    $configured = trim(cps_env('APP_ENCRYPTION_KEY', '') ?? '');

    if (str_starts_with($configured, 'base64:')) {
        $decoded = base64_decode(substr($configured, 7), true);

        if (is_string($decoded) && strlen($decoded) === 32) {
            $key = $decoded;
            return $key;
        }

        throw new RuntimeException('APP_ENCRYPTION_KEY base64 invalida. Use exatamente 32 bytes.');
    }

    if ($configured !== '') {
        if (preg_match('/troque|change|placeholder|exemplo/i', $configured)) {
            throw new RuntimeException('APP_ENCRYPTION_KEY ainda parece ser um valor de exemplo.');
        }

        $key = hash('sha256', $configured, true);
        return $key;
    }

    if (strtolower(cps_env('APP_ENV', 'local') ?? 'local') === 'production') {
        throw new RuntimeException('APP_ENCRYPTION_KEY nao configurada em producao.');
    }

    $key = cps_local_crypto_key();
    return $key;
}

function cps_local_crypto_key(): string
{
    if (!is_dir(CPS_STORAGE_DIR)) {
        mkdir(CPS_STORAGE_DIR, 0775, true);
    }

    $path = CPS_STORAGE_DIR . '/' . CPS_LOCAL_KEY_FILENAME;
    $handle = fopen($path, 'c+');

    if ($handle === false) {
        throw new RuntimeException('Nao foi possivel abrir a chave local de criptografia.');
    }

    try {
        if (!flock($handle, LOCK_EX)) {
            throw new RuntimeException('Nao foi possivel bloquear a chave local de criptografia.');
        }

        rewind($handle);
        $stored = trim(stream_get_contents($handle) ?: '');

        if ($stored !== '') {
            if (!str_starts_with($stored, 'base64:')) {
                throw new RuntimeException('Chave local de criptografia invalida.');
            }

            $decoded = base64_decode(substr($stored, 7), true);

            if (is_string($decoded) && strlen($decoded) === 32) {
                return $decoded;
            }

            throw new RuntimeException('Chave local de criptografia corrompida.');
        }

        $generated = random_bytes(32);
        $encoded = 'base64:' . base64_encode($generated) . PHP_EOL;
        ftruncate($handle, 0);
        rewind($handle);

        if (fwrite($handle, $encoded) === false) {
            throw new RuntimeException('Nao foi possivel gravar a chave local de criptografia.');
        }

        fflush($handle);
        @chmod($path, 0600);

        return $generated;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function cps_lookup_hash(string $value): string
{
    return hash_hmac('sha256', strtolower(trim($value)), cps_crypto_key());
}

function cps_is_encrypted(?string $value): bool
{
    return is_string($value) && str_starts_with($value, CPS_ENCRYPTION_PREFIX);
}

function cps_encrypt_string(?string $value): string
{
    $plain = (string)($value ?? '');

    if ($plain === '' || cps_is_encrypted($plain)) {
        return $plain;
    }

    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plain, 'aes-256-gcm', cps_crypto_key(), OPENSSL_RAW_DATA, $iv, $tag);

    if ($cipher === false) {
        throw new RuntimeException('Falha ao criptografar dado sensivel.');
    }

    return CPS_ENCRYPTION_PREFIX . base64_encode($iv . $tag . $cipher);
}

function cps_decrypt_string(?string $value): string
{
    $encoded = (string)($value ?? '');

    if ($encoded === '' || !cps_is_encrypted($encoded)) {
        return $encoded;
    }

    $payload = base64_decode(substr($encoded, strlen(CPS_ENCRYPTION_PREFIX)), true);

    if (!is_string($payload) || strlen($payload) < 29) {
        return '';
    }

    $iv = substr($payload, 0, 12);
    $tag = substr($payload, 12, 16);
    $cipher = substr($payload, 28);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', cps_crypto_key(), OPENSSL_RAW_DATA, $iv, $tag);

    return is_string($plain) ? $plain : '';
}

function cps_email_storage(string $email): array
{
    $normalized = strtolower(trim($email));
    $lookup = cps_lookup_hash($normalized);

    return [
        'lookup' => $lookup,
        'stored' => $lookup . '@encrypted.local',
        'cipher' => cps_encrypt_string($normalized),
    ];
}

function cps_allowed_origins(): array
{
    return array_filter(array_map('trim', explode(',', cps_env('FRONTEND_ORIGINS', 'http://127.0.0.1:5520,http://localhost:5520') ?? '')));
}

function cps_backend_public_url(): string
{
    return rtrim(cps_env('BACKEND_PUBLIC_URL', 'http://127.0.0.1:8020') ?? 'http://127.0.0.1:8020', '/');
}

function cps_apply_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';

    if ($origin !== '' && in_array($origin, cps_allowed_origins(), true)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header('Vary: Origin');
        header('Access-Control-Allow-Credentials: true');
    }

    header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Requested-With');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function cps_request_origin(): string
{
    $origin = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));

    if ($origin !== '') {
        return rtrim($origin, '/');
    }

    $referer = trim((string)($_SERVER['HTTP_REFERER'] ?? ''));

    if ($referer === '') {
        return '';
    }

    $parts = parse_url($referer);

    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        return '';
    }

    $origin = strtolower((string)$parts['scheme']) . '://' . strtolower((string)$parts['host']);

    if (!empty($parts['port'])) {
        $origin .= ':' . (int)$parts['port'];
    }

    return rtrim($origin, '/');
}

function cps_enforce_trusted_origin_for_state_changes(): void
{
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

    if (!in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        return;
    }

    $origin = cps_request_origin();

    if ($origin === '') {
        if (cps_env('APP_ENV', 'local') === 'production') {
            cps_error('Origem da requisicao nao informada.', 403);
        }

        return;
    }

    if (!in_array($origin, cps_allowed_origins(), true)) {
        cps_error('Origem da requisicao nao autorizada.', 403);
    }
}

function cps_is_secure_request(): bool
{
    $https = strtolower((string)($_SERVER['HTTPS'] ?? ''));
    $forwardedProto = strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));

    return $https === 'on' || $https === '1' || $forwardedProto === 'https';
}

function cps_auth_cookie_secure(): bool
{
    if (cps_env('AUTH_COOKIE_SECURE') !== null) {
        return cps_env_bool('AUTH_COOKIE_SECURE', true);
    }

    return cps_env('APP_ENV', 'local') === 'production' || cps_is_secure_request();
}

function cps_auth_cookie_options(int $expiresAt): array
{
    $sameSite = ucfirst(strtolower(cps_env('AUTH_COOKIE_SAMESITE', 'Lax') ?? 'Lax'));

    if (!in_array($sameSite, ['Lax', 'Strict', 'None'], true)) {
        $sameSite = 'Lax';
    }

    if ($sameSite === 'None' && !cps_auth_cookie_secure()) {
        $sameSite = 'Lax';
    }

    return [
        'expires' => $expiresAt,
        'path' => '/api/v1',
        'secure' => cps_auth_cookie_secure(),
        'httponly' => true,
        'samesite' => $sameSite,
    ];
}

function cps_set_auth_cookie(string $token, int $expiresAt): void
{
    setcookie(CPS_AUTH_COOKIE_NAME, $token, cps_auth_cookie_options($expiresAt));
}

function cps_clear_auth_cookie(): void
{
    setcookie(CPS_AUTH_COOKIE_NAME, '', cps_auth_cookie_options(time() - 3600));
}

function cps_quote_identifier(string $value): string
{
    return '`' . str_replace('`', '``', $value) . '`';
}

function cps_quote_sql_string(string $value): string
{
    return "'" . str_replace(["\\", "'"], ["\\\\", "\\'"], $value) . "'";
}

function cps_storage_path(string $relativePath): string
{
    $normalized = str_replace('\\', '/', $relativePath);

    if ($normalized === '' || str_contains($normalized, '..') || str_starts_with($normalized, '/')) {
        throw new RuntimeException('Caminho de arquivo invalido.');
    }

    return CPS_STORAGE_DIR . '/' . $normalized;
}

function cps_video_storage_driver(): string
{
    $driver = strtolower(trim(cps_env('VIDEO_STORAGE_DRIVER', 'local') ?? 'local'));

    return in_array($driver, ['s3', 'r2'], true) ? 's3' : 'local';
}

function cps_is_s3_storage_path(string $relativePath): bool
{
    return str_starts_with($relativePath, 's3:');
}

function cps_s3_key_from_storage_path(string $relativePath): string
{
    $key = cps_is_s3_storage_path($relativePath) ? substr($relativePath, 3) : $relativePath;
    $key = str_replace('\\', '/', $key);

    if ($key === '' || str_contains($key, '..') || str_starts_with($key, '/')) {
        throw new RuntimeException('Caminho de objeto invalido.');
    }

    return $key;
}

function cps_delete_storage_file(string $relativePath): void
{
    if ($relativePath === '') {
        return;
    }

    try {
        if (cps_is_s3_storage_path($relativePath)) {
            cps_s3_delete_object(cps_s3_key_from_storage_path($relativePath));
            return;
        }

        $path = cps_storage_path($relativePath);

        if (is_file($path)) {
            @unlink($path);
        }
    } catch (Throwable) {
    }
}

function cps_mime_from_video_path(string $path): string
{
    $lower = strtolower($path);

    return match (true) {
        str_contains($lower, '.webm.') || str_ends_with($lower, '.webm') => 'video/webm',
        str_contains($lower, '.mov.') || str_ends_with($lower, '.mov') => 'video/quicktime',
        default => 'video/mp4',
    };
}

function cps_video_dimensions(string $path): ?array
{
    if (!function_exists('exec')) {
        return null;
    }

    $ffprobe = trim(cps_env('FFPROBE_PATH', 'ffprobe') ?? 'ffprobe');
    $command = escapeshellcmd($ffprobe)
        . ' -v error -select_streams v:0 -show_entries stream=width,height -of json '
        . escapeshellarg($path);
    $output = [];
    $exitCode = 1;

    exec($command, $output, $exitCode);

    if ($exitCode !== 0) {
        return null;
    }

    $payload = json_decode(implode("\n", $output), true);
    $stream = is_array($payload['streams'] ?? null) ? ($payload['streams'][0] ?? null) : null;
    $width = (int)($stream['width'] ?? 0);
    $height = (int)($stream['height'] ?? 0);

    if ($width <= 0 || $height <= 0) {
        return null;
    }

    return ['width' => $width, 'height' => $height];
}

function cps_validate_video_dimensions(string $path): void
{
    $dimensions = cps_video_dimensions($path);

    if ($dimensions === null) {
        if (cps_env_bool('REQUIRE_VIDEO_DIMENSION_CHECK', false)) {
            cps_error('Nao foi possivel validar a proporcao do video.');
        }

        error_log('[CPS Academy] ffprobe indisponivel; proporcao do video nao validada.');
        return;
    }

    $minRatio = (float)cps_env('VIDEO_ASPECT_RATIO_MIN', '1.3');
    $maxRatio = (float)cps_env('VIDEO_ASPECT_RATIO_MAX', '2.4');
    $ratio = $dimensions['width'] / $dimensions['height'];

    if ($ratio < $minRatio || $ratio > $maxRatio) {
        cps_error(
            'Envie um video em paisagem 4:3, 16:9 ou 21:9. Proporcao detectada: '
            . $dimensions['width']
            . 'x'
            . $dimensions['height']
            . '.'
        );
    }
}

function cps_transcode_video_for_playback(string $source): string
{
    if (!cps_env_bool('VIDEO_TRANSCODE_UPLOADS', true)) {
        return $source;
    }

    if (!function_exists('exec')) {
        if (cps_env_bool('REQUIRE_VIDEO_TRANSCODE', false)) {
            cps_error('Conversao de video indisponivel no servidor.', 503);
        }

        error_log('[CPS Academy] exec indisponivel; video sera salvo sem conversao.');
        return $source;
    }

    $ffmpeg = trim(cps_env('FFMPEG_PATH', 'ffmpeg') ?? 'ffmpeg');
    $probeOutput = [];
    $probeExitCode = 1;

    exec(escapeshellcmd($ffmpeg) . ' -version', $probeOutput, $probeExitCode);

    if ($probeExitCode !== 0) {
        if (cps_env_bool('REQUIRE_VIDEO_TRANSCODE', false)) {
            cps_error('Conversao de video indisponivel no servidor.', 503);
        }

        error_log('[CPS Academy] ffmpeg indisponivel; video sera salvo sem conversao.');
        return $source;
    }

    $target = cps_temp_video_path() . '.mp4';
    register_shutdown_function(static function () use ($target): void {
        if (is_file($target)) {
            @unlink($target);
        }
    });

    $allowedPresets = ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium'];
    $preset = trim(cps_env('VIDEO_TRANSCODE_PRESET', 'veryfast') ?? 'veryfast');

    if (!in_array($preset, $allowedPresets, true)) {
        $preset = 'veryfast';
    }

    $crf = max(18, min(30, (int)cps_env('VIDEO_TRANSCODE_CRF', '23')));
    $command = escapeshellcmd($ffmpeg)
        . ' -y -hide_banner -loglevel error'
        . ' -i ' . escapeshellarg($source)
        . ' -map 0:v:0 -map 0:a?'
        . ' -vf ' . escapeshellarg('scale=trunc(iw/2)*2:trunc(ih/2)*2')
        . ' -c:v libx264 -preset ' . escapeshellarg($preset)
        . ' -crf ' . $crf
        . ' -pix_fmt yuv420p'
        . ' -c:a aac -b:a 128k'
        . ' -movflags +faststart'
        . ' -max_muxing_queue_size 1024'
        . ' ' . escapeshellarg($target)
        . ' 2>&1';
    $output = [];
    $exitCode = 1;

    exec($command, $output, $exitCode);

    if ($exitCode !== 0 || !is_file($target) || filesize($target) < 1) {
        @unlink($target);
        error_log('[CPS Academy] Video transcode failed: ' . implode(' ', $output));
        cps_error('Nao foi possivel converter o video para MP4 H.264 compativel com celulares.', 422);
    }

    return $target;
}

function cps_scan_uploaded_file(string $path): void
{
    if (!cps_env_bool('MALWARE_SCAN_ENABLED', false)) {
        return;
    }

    if (!is_file($path)) {
        cps_error('Arquivo enviado invalido.');
    }

    if (!function_exists('exec')) {
        cps_error('Varredura de malware indisponivel no servidor.', 503);
    }

    $scanner = trim(cps_env('MALWARE_SCANNER_PATH', 'clamscan') ?? 'clamscan');
    $command = escapeshellcmd($scanner) . ' --no-summary --infected ' . escapeshellarg($path);
    $output = [];
    $exitCode = 2;

    exec($command, $output, $exitCode);

    if ($exitCode === 0) {
        return;
    }

    if ($exitCode === 1) {
        cps_error('O arquivo enviado foi bloqueado pela varredura de seguranca.');
    }

    error_log('[CPS Academy] Malware scan failed: ' . implode(' ', $output));
    cps_error('Nao foi possivel concluir a varredura de seguranca do upload.', 503);
}

function cps_encrypt_file(string $source, string $target): void
{
    if (function_exists('sodium_crypto_secretbox')) {
        cps_encrypt_file_chunked($source, $target);
        return;
    }

    if (function_exists('sodium_crypto_secretstream_xchacha20poly1305_init_push')) {
        cps_encrypt_file_stream($source, $target);
        return;
    }

    cps_encrypt_file_legacy($source, $target);
}

function cps_encrypt_file_legacy(string $source, string $target): void
{
    $plain = file_get_contents($source);

    if ($plain === false) {
        throw new RuntimeException('Nao foi possivel ler o arquivo enviado.');
    }

    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plain, 'aes-256-gcm', cps_crypto_key(), OPENSSL_RAW_DATA, $iv, $tag);

    if ($cipher === false) {
        throw new RuntimeException('Nao foi possivel criptografar o arquivo enviado.');
    }

    if (file_put_contents($target, CPS_VIDEO_MAGIC . $iv . $tag . $cipher, LOCK_EX) === false) {
        throw new RuntimeException('Nao foi possivel salvar o arquivo criptografado.');
    }
}

function cps_encrypt_file_chunked(string $source, string $target): void
{
    $plainSize = filesize($source);

    if ($plainSize === false || $plainSize < 1) {
        throw new RuntimeException('Arquivo enviado invalido.');
    }

    $input = fopen($source, 'rb');

    if ($input === false) {
        throw new RuntimeException('Nao foi possivel ler o arquivo enviado.');
    }

    $output = fopen($target, 'wb');

    if ($output === false) {
        fclose($input);
        throw new RuntimeException('Nao foi possivel salvar o arquivo criptografado.');
    }

    try {
        $noncePrefix = random_bytes(16);
        $metadata = [
            'version' => 3,
            'chunk_size' => CPS_VIDEO_RANDOM_ACCESS_CHUNK_BYTES,
            'plain_size' => $plainSize,
            'nonce_prefix' => base64_encode($noncePrefix),
        ];
        $headerJson = json_encode($metadata, JSON_UNESCAPED_SLASHES);

        if (!is_string($headerJson) || $headerJson === '') {
            throw new RuntimeException('Nao foi possivel preparar metadados do video.');
        }

        cps_write_all($output, CPS_VIDEO_CHUNK_MAGIC . pack('N', strlen($headerJson)) . $headerJson);
        $index = 0;

        while (!feof($input)) {
            $chunk = fread($input, CPS_VIDEO_RANDOM_ACCESS_CHUNK_BYTES);

            if ($chunk === false) {
                throw new RuntimeException('Nao foi possivel ler o arquivo enviado.');
            }

            if ($chunk === '') {
                continue;
            }

            $encrypted = sodium_crypto_secretbox($chunk, cps_video_chunk_nonce($noncePrefix, $index), cps_crypto_key());
            cps_write_all($output, $encrypted);
            $index += 1;
        }
    } catch (Throwable $error) {
        @unlink($target);
        throw $error;
    } finally {
        fclose($input);
        fclose($output);
    }
}

function cps_encrypt_file_stream(string $source, string $target): void
{
    $input = fopen($source, 'rb');

    if ($input === false) {
        throw new RuntimeException('Nao foi possivel ler o arquivo enviado.');
    }

    $output = fopen($target, 'wb');

    if ($output === false) {
        fclose($input);
        throw new RuntimeException('Nao foi possivel salvar o arquivo criptografado.');
    }

    try {
        [$state, $header] = sodium_crypto_secretstream_xchacha20poly1305_init_push(cps_crypto_key());
        cps_write_all($output, CPS_VIDEO_STREAM_MAGIC . $header);

        while (true) {
            $chunk = fread($input, CPS_VIDEO_STREAM_CHUNK_BYTES);

            if ($chunk === false) {
                throw new RuntimeException('Nao foi possivel ler o arquivo enviado.');
            }

            $isFinal = feof($input);

            if ($chunk === '' && !$isFinal) {
                continue;
            }

            $tag = $isFinal ? SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL : 0;
            $encrypted = sodium_crypto_secretstream_xchacha20poly1305_push($state, $chunk, '', $tag);
            cps_write_all($output, $encrypted);

            if ($isFinal) {
                break;
            }
        }
    } catch (Throwable $error) {
        @unlink($target);
        throw $error;
    } finally {
        fclose($input);
        fclose($output);
    }
}

function cps_video_chunk_nonce(string $noncePrefix, int $index): string
{
    if (strlen($noncePrefix) !== 16 || $index < 0) {
        throw new RuntimeException('Metadados do video criptografado invalidos.');
    }

    $high = intdiv($index, 4294967296);
    $low = $index % 4294967296;

    return $noncePrefix . pack('N2', $high, $low);
}

function cps_write_all($handle, string $data): void
{
    $offset = 0;
    $length = strlen($data);

    while ($offset < $length) {
        $written = fwrite($handle, substr($data, $offset));

        if ($written === false || $written === 0) {
            throw new RuntimeException('Nao foi possivel gravar o arquivo.');
        }

        $offset += $written;
    }
}

function cps_read_exact($handle, int $length): string
{
    $buffer = '';

    while (strlen($buffer) < $length && !feof($handle)) {
        $chunk = fread($handle, $length - strlen($buffer));

        if ($chunk === false) {
            throw new RuntimeException('Nao foi possivel ler o arquivo.');
        }

        if ($chunk === '') {
            continue;
        }

        $buffer .= $chunk;
    }

    if (strlen($buffer) !== $length) {
        throw new RuntimeException('Arquivo incompleto.');
    }

    return $buffer;
}

function cps_s3_config(): array
{
    $bucket = trim(cps_env('S3_BUCKET', '') ?? '');
    $endpoint = rtrim(trim(cps_env('S3_ENDPOINT', '') ?? ''), '/');
    $region = trim(cps_env('S3_REGION', 'auto') ?? 'auto');
    $accessKey = trim(cps_env('S3_ACCESS_KEY_ID', '') ?? '');
    $secretKey = trim(cps_env('S3_SECRET_ACCESS_KEY', '') ?? '');

    if ($bucket === '' || $endpoint === '' || $region === '' || $accessKey === '' || $secretKey === '') {
        throw new RuntimeException('Storage S3/R2 nao configurado.');
    }

    return [
        'bucket' => $bucket,
        'endpoint' => $endpoint,
        'region' => $region,
        'access_key' => $accessKey,
        'secret_key' => $secretKey,
        'path_style' => cps_env_bool('S3_FORCE_PATH_STYLE', true),
    ];
}

function cps_s3_encode_path(string $path): string
{
    return implode('/', array_map('rawurlencode', explode('/', $path)));
}

function cps_s3_target(string $key): array
{
    $config = cps_s3_config();
    $endpoint = parse_url($config['endpoint']);

    if (!is_array($endpoint) || empty($endpoint['scheme']) || empty($endpoint['host'])) {
        throw new RuntimeException('Endpoint S3/R2 invalido.');
    }

    $scheme = strtolower((string)$endpoint['scheme']);
    $host = strtolower((string)$endpoint['host']);
    $port = isset($endpoint['port']) ? ':' . (int)$endpoint['port'] : '';
    $basePath = trim((string)($endpoint['path'] ?? ''), '/');

    if ($config['path_style']) {
        $path = '/' . cps_s3_encode_path(trim($basePath . '/' . $config['bucket'] . '/' . $key, '/'));
        return [
            'url' => "{$scheme}://{$host}{$port}{$path}",
            'host' => "{$host}{$port}",
            'canonical_uri' => $path,
            'config' => $config,
        ];
    }

    $path = '/' . cps_s3_encode_path(trim($basePath . '/' . $key, '/'));

    return [
        'url' => "{$scheme}://{$config['bucket']}.{$host}{$port}{$path}",
        'host' => "{$config['bucket']}.{$host}{$port}",
        'canonical_uri' => $path,
        'config' => $config,
    ];
}

function cps_s3_signed_headers(string $method, string $key, array $headers, string $payloadHash): array
{
    $target = cps_s3_target($key);
    $config = $target['config'];
    $amzDate = gmdate('Ymd\THis\Z');
    $date = gmdate('Ymd');
    $headers = array_change_key_case($headers, CASE_LOWER);
    $headers['host'] = $target['host'];
    $headers['x-amz-content-sha256'] = $payloadHash;
    $headers['x-amz-date'] = $amzDate;
    ksort($headers);

    $canonicalHeaders = '';
    $headerLines = [];

    foreach ($headers as $name => $value) {
        $normalizedValue = trim(preg_replace('/\s+/', ' ', (string)$value) ?? '');
        $canonicalHeaders .= strtolower($name) . ':' . $normalizedValue . "\n";
        $headerLines[] = strtolower($name) . ': ' . $normalizedValue;
    }

    $signedHeaders = implode(';', array_keys($headers));
    $canonicalRequest = implode("\n", [
        strtoupper($method),
        $target['canonical_uri'],
        '',
        $canonicalHeaders,
        $signedHeaders,
        $payloadHash,
    ]);
    $scope = "{$date}/{$config['region']}/s3/aws4_request";
    $stringToSign = implode("\n", [
        'AWS4-HMAC-SHA256',
        $amzDate,
        $scope,
        hash('sha256', $canonicalRequest),
    ]);
    $dateKey = hash_hmac('sha256', $date, 'AWS4' . $config['secret_key'], true);
    $regionKey = hash_hmac('sha256', $config['region'], $dateKey, true);
    $serviceKey = hash_hmac('sha256', 's3', $regionKey, true);
    $signingKey = hash_hmac('sha256', 'aws4_request', $serviceKey, true);
    $signature = hash_hmac('sha256', $stringToSign, $signingKey);
    $headerLines[] = 'authorization: AWS4-HMAC-SHA256 Credential=' . $config['access_key'] . '/' . $scope . ', SignedHeaders=' . $signedHeaders . ', Signature=' . $signature;

    return [$target['url'], $headerLines];
}

function cps_s3_request(string $method, string $key, array $headers = [], ?string $bodyPath = null): string
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('Extensao curl do PHP e obrigatoria para storage S3/R2.');
    }

    $payloadHash = $bodyPath ? hash_file('sha256', $bodyPath) : hash('sha256', '');

    if (!is_string($payloadHash)) {
        throw new RuntimeException('Nao foi possivel calcular hash do objeto.');
    }

    [$url, $signedHeaders] = cps_s3_signed_headers($method, $key, $headers, $payloadHash);
    $handle = curl_init($url);

    if ($handle === false) {
        throw new RuntimeException('Nao foi possivel iniciar conexao com S3/R2.');
    }

    $bodyHandle = null;

    try {
        curl_setopt($handle, CURLOPT_CUSTOMREQUEST, strtoupper($method));
        curl_setopt($handle, CURLOPT_HTTPHEADER, $signedHeaders);
        curl_setopt($handle, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($handle, CURLOPT_HEADER, false);
        curl_setopt($handle, CURLOPT_TIMEOUT, max(30, (int)cps_env('S3_REQUEST_TIMEOUT_SECONDS', '120')));

        if ($bodyPath !== null) {
            $bodyHandle = fopen($bodyPath, 'rb');

            if ($bodyHandle === false) {
                throw new RuntimeException('Nao foi possivel ler arquivo para envio ao S3/R2.');
            }

            curl_setopt($handle, CURLOPT_UPLOAD, true);
            curl_setopt($handle, CURLOPT_INFILE, $bodyHandle);
            curl_setopt($handle, CURLOPT_INFILESIZE, filesize($bodyPath));
        }

        $response = curl_exec($handle);
        $status = (int)curl_getinfo($handle, CURLINFO_RESPONSE_CODE);

        if ($response === false || $status >= 400) {
            $message = curl_error($handle) ?: (is_string($response) ? $response : '');
            throw new RuntimeException('S3/R2 respondeu HTTP ' . $status . '. ' . substr($message, 0, 300));
        }

        return is_string($response) ? $response : '';
    } finally {
        if (is_resource($bodyHandle)) {
            fclose($bodyHandle);
        }

        curl_close($handle);
    }
}

function cps_s3_put_object(string $key, string $path): void
{
    cps_s3_request('PUT', $key, [
        'content-type' => 'application/octet-stream',
    ], $path);
}

function cps_s3_delete_object(string $key): void
{
    cps_s3_request('DELETE', $key);
}

function cps_s3_get_range(string $key, int $start, int $end): string
{
    if ($start < 0 || $end < $start) {
        throw new RuntimeException('Intervalo S3/R2 invalido.');
    }

    return cps_s3_request('GET', $key, [
        'range' => "bytes={$start}-{$end}",
    ]);
}

function cps_read_chunked_video_metadata_from_string(string $payload): array
{
    $minimum = strlen(CPS_VIDEO_CHUNK_MAGIC) + 4;

    if (strlen($payload) < $minimum || substr($payload, 0, strlen(CPS_VIDEO_CHUNK_MAGIC)) !== CPS_VIDEO_CHUNK_MAGIC) {
        throw new RuntimeException('Arquivo remoto de video invalido.');
    }

    $unpacked = unpack('Nlength', substr($payload, strlen(CPS_VIDEO_CHUNK_MAGIC), 4));
    $headerLength = (int)($unpacked['length'] ?? 0);

    if ($headerLength < 2 || $headerLength > 16384 || strlen($payload) < $minimum + $headerLength) {
        throw new RuntimeException('Cabecalho remoto de video invalido.');
    }

    $metadata = json_decode(substr($payload, $minimum, $headerLength), true);

    if (!is_array($metadata)) {
        throw new RuntimeException('Metadados remotos de video invalidos.');
    }

    $chunkSize = (int)($metadata['chunk_size'] ?? 0);
    $plainSize = (int)($metadata['plain_size'] ?? 0);
    $noncePrefix = base64_decode((string)($metadata['nonce_prefix'] ?? ''), true);

    if ($chunkSize < 1 || $plainSize < 1 || !is_string($noncePrefix) || strlen($noncePrefix) !== 16) {
        throw new RuntimeException('Metadados remotos de video incompletos.');
    }

    return [
        'chunk_size' => $chunkSize,
        'plain_size' => $plainSize,
        'nonce_prefix' => $noncePrefix,
        'data_offset' => $minimum + $headerLength,
    ];
}

function cps_read_chunked_video_metadata($input): array
{
    $lengthBytes = cps_read_exact($input, 4);
    $unpacked = unpack('Nlength', $lengthBytes);
    $headerLength = (int)($unpacked['length'] ?? 0);

    if ($headerLength < 2 || $headerLength > 16384) {
        throw new RuntimeException('Cabecalho de video invalido.');
    }

    $headerJson = cps_read_exact($input, $headerLength);
    $metadata = json_decode($headerJson, true);

    if (!is_array($metadata)) {
        throw new RuntimeException('Metadados de video invalidos.');
    }

    $chunkSize = (int)($metadata['chunk_size'] ?? 0);
    $plainSize = (int)($metadata['plain_size'] ?? 0);
    $noncePrefix = base64_decode((string)($metadata['nonce_prefix'] ?? ''), true);

    if ($chunkSize < 1 || $plainSize < 1 || !is_string($noncePrefix) || strlen($noncePrefix) !== 16) {
        throw new RuntimeException('Metadados de video incompletos.');
    }

    return [
        'chunk_size' => $chunkSize,
        'plain_size' => $plainSize,
        'nonce_prefix' => $noncePrefix,
        'data_offset' => strlen(CPS_VIDEO_CHUNK_MAGIC) + 4 + $headerLength,
    ];
}

function cps_decrypt_file_to_temp(string $path): string
{
    $input = fopen($path, 'rb');

    if ($input === false) {
        throw new RuntimeException('Arquivo de video invalido.');
    }

    $temp = cps_temp_video_path();

    try {
        $magic = fread($input, strlen(CPS_VIDEO_CHUNK_MAGIC));

        if ($magic === CPS_VIDEO_CHUNK_MAGIC) {
            $metadata = cps_read_chunked_video_metadata($input);
            cps_decrypt_chunked_file_to_temp($input, $metadata, $temp);
            return $temp;
        }

        rewind($input);
        $magic = fread($input, strlen(CPS_VIDEO_STREAM_MAGIC));

        if ($magic === CPS_VIDEO_STREAM_MAGIC) {
            cps_decrypt_stream_file_to_temp($input, $temp);
            return $temp;
        }

        fclose($input);
        $input = null;
        cps_decrypt_legacy_file_to_temp($path, $temp);
        return $temp;
    } catch (Throwable $error) {
        @unlink($temp);
        throw $error;
    } finally {
        if (is_resource($input)) {
            fclose($input);
        }
    }
}

function cps_decrypt_chunked_file_to_temp($input, array $metadata, string $target): void
{
    $output = fopen($target, 'wb');

    if ($output === false) {
        throw new RuntimeException('Nao foi possivel preparar o video para conversao.');
    }

    try {
        $plainSize = (int)$metadata['plain_size'];
        $chunkSize = (int)$metadata['chunk_size'];
        $noncePrefix = (string)$metadata['nonce_prefix'];
        $chunkCount = (int)ceil($plainSize / $chunkSize);

        for ($index = 0; $index < $chunkCount; $index += 1) {
            $plainOffset = $index * $chunkSize;
            $plainLength = min($chunkSize, $plainSize - $plainOffset);
            $cipher = cps_read_exact($input, $plainLength + SODIUM_CRYPTO_SECRETBOX_MACBYTES);
            $plain = sodium_crypto_secretbox_open($cipher, cps_video_chunk_nonce($noncePrefix, $index), cps_crypto_key());

            if (!is_string($plain)) {
                throw new RuntimeException('Nao foi possivel descriptografar bloco do video.');
            }

            cps_write_all($output, $plain);
            unset($cipher, $plain);
        }
    } finally {
        fclose($output);
    }
}

function cps_temp_video_path(): string
{
    $temp = tempnam(sys_get_temp_dir(), 'cps-video-');

    if ($temp === false) {
        throw new RuntimeException('Nao foi possivel criar arquivo temporario de video.');
    }

    register_shutdown_function(static function () use ($temp): void {
        if (is_file($temp)) {
            @unlink($temp);
        }
    });

    return $temp;
}

function cps_decrypt_stream_file_to_temp($input, string $target): void
{
    $header = fread($input, SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES);

    if ($header === false || strlen($header) !== SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES) {
        throw new RuntimeException('Arquivo de video invalido.');
    }

    $state = sodium_crypto_secretstream_xchacha20poly1305_init_pull($header, cps_crypto_key());
    $output = fopen($target, 'wb');

    if ($state === false || $output === false) {
        throw new RuntimeException('Nao foi possivel descriptografar o video.');
    }

    $seenFinal = false;

    try {
        while (!feof($input)) {
            $chunk = fread($input, CPS_VIDEO_STREAM_CHUNK_BYTES + SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES);

            if ($chunk === false) {
                throw new RuntimeException('Nao foi possivel ler o video criptografado.');
            }

            if ($chunk === '') {
                continue;
            }

            $result = sodium_crypto_secretstream_xchacha20poly1305_pull($state, $chunk);

            if ($result === false) {
                throw new RuntimeException('Nao foi possivel descriptografar o video.');
            }

            [$plain, $tag] = $result;
            cps_write_all($output, $plain);

            if ($tag === SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL) {
                $seenFinal = true;
                break;
            }
        }
    } finally {
        fclose($output);
    }

    if (!$seenFinal) {
        throw new RuntimeException('Video criptografado incompleto.');
    }
}

function cps_decrypt_legacy_file_to_temp(string $path, string $target): void
{
    $payload = file_get_contents($path);

    if ($payload === false || !str_starts_with($payload, CPS_VIDEO_MAGIC) || strlen($payload) < strlen(CPS_VIDEO_MAGIC) + 28) {
        throw new RuntimeException('Arquivo de video invalido.');
    }

    $offset = strlen(CPS_VIDEO_MAGIC);
    $iv = substr($payload, $offset, 12);
    $tag = substr($payload, $offset + 12, 16);
    $cipher = substr($payload, $offset + 28);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', cps_crypto_key(), OPENSSL_RAW_DATA, $iv, $tag);

    if (!is_string($plain)) {
        throw new RuntimeException('Nao foi possivel descriptografar o video.');
    }

    if (file_put_contents($target, $plain, LOCK_EX) === false) {
        throw new RuntimeException('Nao foi possivel preparar o video para streaming.');
    }
}

function cps_setup_database(): void
{
    $database = cps_env('DB_DATABASE', 'cps_academy') ?? 'cps_academy';
    $username = cps_env('DB_USERNAME', 'cps_academy') ?? 'cps_academy';
    $password = cps_env('DB_PASSWORD', '') ?? '';
    $host = cps_env('DB_HOST', '127.0.0.1') ?? '127.0.0.1';

    if (!cps_env_bool('DB_MANAGED', false)) {
        $root = cps_pdo('', true);
        $root->exec('CREATE DATABASE IF NOT EXISTS ' . cps_quote_identifier($database) . ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        foreach (array_unique([$host, 'localhost', '%']) as $accountHost) {
            $account = cps_quote_sql_string($username) . '@' . cps_quote_sql_string($accountHost);
            $root->exec('CREATE USER IF NOT EXISTS ' . $account . ' IDENTIFIED BY ' . cps_quote_sql_string($password));
            $root->exec('ALTER USER ' . $account . ' IDENTIFIED BY ' . cps_quote_sql_string($password));
            $root->exec('GRANT ALL PRIVILEGES ON ' . cps_quote_identifier($database) . '.* TO ' . $account);
        }
        $root->exec('FLUSH PRIVILEGES');
    }

    $pdo = cps_pdo($database);

    foreach (cps_schema_statements() as $statement) {
        $pdo->exec($statement);
    }

    cps_migrate_schema($pdo);
    if (cps_env_bool('SEED_DEMO_USERS', true)) {
        cps_seed_demo_data($pdo);
    }
    cps_migrate_uploaded_videos($pdo);
}

function cps_schema_statements(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS users (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(254) NOT NULL UNIQUE,
            email_lookup CHAR(64) NULL UNIQUE,
            email_cipher TEXT NULL,
            password_hash VARCHAR(255) NOT NULL,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            role ENUM('student','teacher') NOT NULL DEFAULT 'student',
            avatar_url TEXT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS auth_tokens (
            token CHAR(64) PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NULL DEFAULT NULL,
            CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS login_attempts (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            email_lookup CHAR(64) NOT NULL,
            ip_lookup CHAR(64) NOT NULL,
            successful TINYINT(1) NOT NULL DEFAULT 0,
            attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_login_attempts_window (email_lookup, ip_lookup, successful, attempted_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS categories (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(80) NOT NULL UNIQUE,
            slug VARCHAR(120) NOT NULL UNIQUE,
            description TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS courses (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            category_id BIGINT UNSIGNED NOT NULL,
            instructor_id BIGINT UNSIGNED NULL,
            title VARCHAR(180) NOT NULL,
            slug VARCHAR(160) NOT NULL UNIQUE,
            summary VARCHAR(240) NOT NULL,
            description TEXT NOT NULL,
            level ENUM('beginner','intermediate','advanced') NOT NULL,
            duration_hours SMALLINT UNSIGNED NOT NULL,
            cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
            published TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_courses_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
            CONSTRAINT fk_courses_instructor FOREIGN KEY (instructor_id) REFERENCES users(id) ON DELETE SET NULL,
            INDEX idx_courses_instructor (instructor_id),
            INDEX idx_courses_published_level (published, level)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS course_modules (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            course_id BIGINT UNSIGNED NOT NULL,
            title VARCHAR(180) NOT NULL,
            position SMALLINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            UNIQUE KEY unique_course_module_position (course_id, position),
            INDEX idx_modules_course_title (course_id, title)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS lessons (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            module_id BIGINT UNSIGNED NOT NULL,
            created_by_id BIGINT UNSIGNED NULL,
            title VARCHAR(180) NOT NULL,
            description TEXT NULL,
            video_url VARCHAR(500) NOT NULL DEFAULT '',
            video_file_path VARCHAR(500) NOT NULL DEFAULT '',
            caption_pt_text TEXT NULL,
            caption_en_text TEXT NULL,
            caption_es_text TEXT NULL,
            duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
            position SMALLINT UNSIGNED NOT NULL,
            published TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_lessons_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE,
            CONSTRAINT fk_lessons_created_by FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE SET NULL,
            UNIQUE KEY unique_module_lesson_position (module_id, position),
            INDEX idx_lessons_created_by (created_by_id),
            INDEX idx_lessons_module_published_position (module_id, published, position)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS course_enrollments (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            student_id BIGINT UNSIGNED NOT NULL,
            course_id BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_enrollments_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            UNIQUE KEY unique_student_course_enrollment (student_id, course_id),
            INDEX idx_enrollments_course_student (course_id, student_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS lesson_progress (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            enrollment_id BIGINT UNSIGNED NOT NULL,
            lesson_id BIGINT UNSIGNED NOT NULL,
            watched_seconds INT UNSIGNED NOT NULL DEFAULT 0,
            completed TINYINT(1) NOT NULL DEFAULT 0,
            completed_at TIMESTAMP NULL DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_progress_enrollment FOREIGN KEY (enrollment_id) REFERENCES course_enrollments(id) ON DELETE CASCADE,
            CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
            UNIQUE KEY unique_enrollment_lesson_progress (enrollment_id, lesson_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS assessments (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            course_id BIGINT UNSIGNED NOT NULL,
            student_id BIGINT UNSIGNED NOT NULL,
            teacher_id BIGINT UNSIGNED NOT NULL,
            score DECIMAL(4,1) NOT NULL,
            status ENUM('approved','failed','pending','review') NOT NULL DEFAULT 'pending',
            feedback TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_assessments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            CONSTRAINT fk_assessments_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_assessments_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE RESTRICT,
            UNIQUE KEY unique_student_course_assessment (student_id, course_id),
            INDEX idx_assessments_teacher_updated (teacher_id, updated_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS support_tickets (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            student_id BIGINT UNSIGNED NOT NULL,
            course_id BIGINT UNSIGNED NULL,
            assigned_to_id BIGINT UNSIGNED NULL,
            subject TEXT NOT NULL,
            status ENUM('open','in_progress','answered','resolved') NOT NULL DEFAULT 'open',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_tickets_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_tickets_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
            CONSTRAINT fk_tickets_assigned FOREIGN KEY (assigned_to_id) REFERENCES users(id) ON DELETE SET NULL,
            INDEX idx_tickets_student_updated (student_id, updated_at),
            INDEX idx_tickets_assigned_updated (assigned_to_id, updated_at),
            INDEX idx_tickets_course_updated (course_id, updated_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS support_messages (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            ticket_id BIGINT UNSIGNED NOT NULL,
            author_id BIGINT UNSIGNED NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_messages_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
            CONSTRAINT fk_messages_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_messages_ticket_created (ticket_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

function cps_column_exists(PDO $pdo, string $table, string $column): bool
{
    $row = cps_fetch_one($pdo, 'SELECT COUNT(*) total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$table, $column]);
    return (int)($row['total'] ?? 0) > 0;
}

function cps_index_exists(PDO $pdo, string $table, string $index): bool
{
    $row = cps_fetch_one($pdo, 'SELECT COUNT(*) total FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?', [$table, $index]);
    return (int)($row['total'] ?? 0) > 0;
}

function cps_ensure_index(PDO $pdo, string $table, string $index, string $sql): void
{
    if (!cps_index_exists($pdo, $table, $index)) {
        $pdo->exec($sql);
    }
}

function cps_migrate_schema(PDO $pdo): void
{
    if (!cps_column_exists($pdo, 'users', 'email_lookup')) {
        $pdo->exec('ALTER TABLE users ADD COLUMN email_lookup CHAR(64) NULL AFTER email');
    }

    if (!cps_column_exists($pdo, 'users', 'email_cipher')) {
        $pdo->exec('ALTER TABLE users ADD COLUMN email_cipher TEXT NULL AFTER email_lookup');
    }

    $pdo->exec('ALTER TABLE users MODIFY first_name TEXT NOT NULL');
    $pdo->exec('ALTER TABLE users MODIFY last_name TEXT NOT NULL');
    $pdo->exec('ALTER TABLE users MODIFY avatar_url TEXT NULL');
    $pdo->exec('ALTER TABLE support_tickets MODIFY subject TEXT NOT NULL');

    if (!cps_column_exists($pdo, 'auth_tokens', 'expires_at')) {
        $pdo->exec('ALTER TABLE auth_tokens ADD COLUMN expires_at TIMESTAMP NULL DEFAULT NULL AFTER created_at');
    }

    if (!cps_column_exists($pdo, 'assessments', 'status')) {
        $pdo->exec("ALTER TABLE assessments ADD COLUMN status ENUM('approved','failed','pending','review') NOT NULL DEFAULT 'pending' AFTER score");
    }

    if (!cps_index_exists($pdo, 'users', 'email_lookup')) {
        $pdo->exec('CREATE UNIQUE INDEX email_lookup ON users (email_lookup)');
    }

    cps_ensure_index($pdo, 'courses', 'idx_courses_instructor', 'CREATE INDEX idx_courses_instructor ON courses (instructor_id)');
    cps_ensure_index($pdo, 'course_modules', 'idx_modules_course_title', 'CREATE INDEX idx_modules_course_title ON course_modules (course_id, title)');
    cps_ensure_index($pdo, 'lessons', 'idx_lessons_created_by', 'CREATE INDEX idx_lessons_created_by ON lessons (created_by_id)');
    cps_ensure_index($pdo, 'lessons', 'idx_lessons_module_published_position', 'CREATE INDEX idx_lessons_module_published_position ON lessons (module_id, published, position)');
    cps_ensure_index($pdo, 'course_enrollments', 'idx_enrollments_course_student', 'CREATE INDEX idx_enrollments_course_student ON course_enrollments (course_id, student_id)');
    cps_ensure_index($pdo, 'assessments', 'idx_assessments_teacher_updated', 'CREATE INDEX idx_assessments_teacher_updated ON assessments (teacher_id, updated_at)');
    cps_ensure_index($pdo, 'support_tickets', 'idx_tickets_student_updated', 'CREATE INDEX idx_tickets_student_updated ON support_tickets (student_id, updated_at)');
    cps_ensure_index($pdo, 'support_tickets', 'idx_tickets_assigned_updated', 'CREATE INDEX idx_tickets_assigned_updated ON support_tickets (assigned_to_id, updated_at)');
    cps_ensure_index($pdo, 'support_tickets', 'idx_tickets_course_updated', 'CREATE INDEX idx_tickets_course_updated ON support_tickets (course_id, updated_at)');
    cps_ensure_index($pdo, 'support_messages', 'idx_messages_ticket_created', 'CREATE INDEX idx_messages_ticket_created ON support_messages (ticket_id, created_at)');

    cps_encrypt_existing_users($pdo);
    cps_encrypt_existing_content($pdo);
}

function cps_encrypt_existing_users(PDO $pdo): void
{
    cps_each_by_id($pdo, 'id, email, email_lookup, email_cipher, first_name, last_name, avatar_url', 'users', '', [], function (array $user) use ($pdo) {
        $email = cps_decrypt_string($user['email_cipher'] ?? '');

        if ($email === '' && !str_ends_with((string)$user['email'], '@encrypted.local')) {
            $email = (string)$user['email'];
        }

        if ($email === '') {
            return;
        }

        $emailData = cps_email_storage($email);
        $pdo->prepare('UPDATE users SET email = ?, email_lookup = ?, email_cipher = ?, first_name = ?, last_name = ?, avatar_url = ? WHERE id = ?')
            ->execute([
                $emailData['stored'],
                $emailData['lookup'],
                $emailData['cipher'],
                cps_encrypt_string($user['first_name'] ?? ''),
                cps_encrypt_string($user['last_name'] ?? ''),
                cps_encrypt_string($user['avatar_url'] ?? ''),
                $user['id'],
            ]);
    });
}

function cps_encrypt_existing_content(PDO $pdo): void
{
    cps_each_by_id($pdo, 'id, description, caption_pt_text, caption_en_text, caption_es_text', 'lessons', '', [], function (array $lesson) use ($pdo) {
        $pdo->prepare('UPDATE lessons SET description = ?, caption_pt_text = ?, caption_en_text = ?, caption_es_text = ? WHERE id = ?')
            ->execute([
                cps_encrypt_string($lesson['description'] ?? ''),
                cps_encrypt_string($lesson['caption_pt_text'] ?? ''),
                cps_encrypt_string($lesson['caption_en_text'] ?? ''),
                cps_encrypt_string($lesson['caption_es_text'] ?? ''),
                $lesson['id'],
            ]);
    });

    cps_each_by_id($pdo, 'id, feedback', 'assessments', '', [], function (array $assessment) use ($pdo) {
        $pdo->prepare('UPDATE assessments SET feedback = ? WHERE id = ?')
            ->execute([cps_encrypt_string($assessment['feedback'] ?? ''), $assessment['id']]);
    });

    cps_each_by_id($pdo, 'id, subject', 'support_tickets', '', [], function (array $ticket) use ($pdo) {
        $pdo->prepare('UPDATE support_tickets SET subject = ? WHERE id = ?')
            ->execute([cps_encrypt_string($ticket['subject'] ?? ''), $ticket['id']]);
    });

    cps_each_by_id($pdo, 'id, content', 'support_messages', '', [], function (array $message) use ($pdo) {
        $pdo->prepare('UPDATE support_messages SET content = ? WHERE id = ?')
            ->execute([cps_encrypt_string($message['content'] ?? ''), $message['id']]);
    });
}

function cps_seed_demo_data(PDO $pdo): void
{
    $teacherPassword = cps_env('SEED_TEACHER_PASSWORD', 'etec2026') ?? 'etec2026';
    $studentPassword = cps_env('SEED_STUDENT_PASSWORD', '2026') ?? '2026';

    cps_upsert_user($pdo, 'professor.cps@etec.sp.gov.br', $teacherPassword, 'Marina', 'CPS', 'teacher');
    cps_upsert_user($pdo, 'aluno.cps@etec.sp.gov.br', $studentPassword, 'Ana', 'Silva', 'student');

    $teacher = cps_user_by_email($pdo, 'professor.cps@etec.sp.gov.br');
    $student = cps_user_by_email($pdo, 'aluno.cps@etec.sp.gov.br');

    $categories = [
        'front-end' => ['Front-end', 'Interfaces web, responsividade e experiencia do usuario.'],
        'back-end' => ['Back-end', 'APIs, persistencia de dados e aplicacoes web.'],
        'design' => ['Design', 'Pesquisa, prototipacao e experiencia do usuario.'],
    ];
    $categoryIds = [];

    foreach ($categories as $slug => [$name, $description]) {
        $pdo->prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)')->execute([$name, $slug, $description]);
        $categoryIds[$slug] = (int)cps_fetch_one($pdo, 'SELECT id FROM categories WHERE slug = ?', [$slug])['id'];
    }

    $courses = cps_seed_courses();

    foreach ($courses as $course) {
        $pdo->prepare('INSERT INTO courses (category_id, instructor_id, title, slug, summary, description, level, duration_hours, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE category_id = VALUES(category_id), instructor_id = VALUES(instructor_id), title = VALUES(title), summary = VALUES(summary), description = VALUES(description), level = VALUES(level), duration_hours = VALUES(duration_hours), published = 1')
            ->execute([$categoryIds[$course['category']], $teacher['id'], $course['title'], $course['slug'], $course['summary'], $course['description'], $course['level'], $course['duration_hours']]);

        $courseRow = cps_fetch_one($pdo, 'SELECT id FROM courses WHERE slug = ?', [$course['slug']]);
        $courseId = (int)$courseRow['id'];

        foreach ($course['topics'] as $index => $topic) {
            $position = $index + 1;
            $pdo->prepare('INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title)')->execute([$courseId, $topic, $position]);
        }

        $pdo->prepare('INSERT IGNORE INTO course_enrollments (student_id, course_id) VALUES (?, ?)')->execute([$student['id'], $courseId]);
    }
}

function cps_seed_courses(): array
{
    return [
        ['slug' => 'html-css-completo', 'category' => 'front-end', 'title' => 'HTML & CSS Completo', 'summary' => 'Base essencial para construir interfaces web modernas.', 'description' => 'Do HTML semantico ao CSS responsivo com boas praticas de acessibilidade.', 'level' => 'beginner', 'duration_hours' => 40, 'topics' => ['Introducao ao HTML e CSS', 'HTML Semantico', 'CSS Posicionamento e Layout', 'Flexbox na pratica', 'CSS Grid completo', 'Projeto Final Landing Page']],
        ['slug' => 'javascript-do-zero-ao-avancado', 'category' => 'front-end', 'title' => 'JavaScript do Zero ao Avancado', 'summary' => 'Linguagem universal da web com DOM, eventos e APIs.', 'description' => 'Aprenda JavaScript moderno com ES6+, async/await e manipulacao do DOM.', 'level' => 'intermediate', 'duration_hours' => 50, 'topics' => ['Fundamentos do JavaScript', 'Funcoes e Escopo', 'DOM e eventos', 'Fetch API e Promises', 'Projeto final']],
        ['slug' => 'react-typescript', 'category' => 'front-end', 'title' => 'React & TypeScript', 'summary' => 'Componentes robustos, hooks e tipagem para interfaces.', 'description' => 'Construa aplicacoes robustas com React, Hooks e TypeScript.', 'level' => 'advanced', 'duration_hours' => 60, 'topics' => ['Componentes e props', 'Hooks essenciais', 'TypeScript no React', 'Estado global']],
        ['slug' => 'node-js-express', 'category' => 'back-end', 'title' => 'Node.js & Express', 'summary' => 'APIs REST profissionais com Node.js e Express.', 'description' => 'Crie APIs REST profissionais com Node.js, Express e MongoDB.', 'level' => 'intermediate', 'duration_hours' => 45, 'topics' => ['Criando APIs REST', 'Rotas e middlewares', 'Autenticacao', 'Persistencia de dados']],
        ['slug' => 'python-django', 'category' => 'back-end', 'title' => 'Python & Django', 'summary' => 'Aplicacoes web completas com Python e Django.', 'description' => 'Desenvolva aplicacoes web completas com Python e Django.', 'level' => 'intermediate', 'duration_hours' => 48, 'topics' => ['Models e migrations', 'Views e rotas', 'Django REST Framework', 'Deploy']],
        ['slug' => 'banco-de-dados-sql-nosql', 'category' => 'back-end', 'title' => 'Banco de Dados SQL & NoSQL', 'summary' => 'Modelagem, consultas e bancos relacionais e documentais.', 'description' => 'Domine PostgreSQL, MySQL e MongoDB para qualquer projeto.', 'level' => 'beginner', 'duration_hours' => 38, 'topics' => ['Modelagem de dados', 'Consultas SQL', 'PostgreSQL e MySQL', 'MongoDB na pratica']],
        ['slug' => 'figma-para-developers', 'category' => 'design', 'title' => 'Figma para Developers', 'summary' => 'Prototipos, componentes e handoff para desenvolvimento.', 'description' => 'Aprenda a criar prototipos e design systems profissionais.', 'level' => 'beginner', 'duration_hours' => 30, 'topics' => ['Interface do Figma', 'Componentes e estilos', 'Prototipos navegaveis', 'Design handoff']],
        ['slug' => 'ui-ux-design-avancado', 'category' => 'design', 'title' => 'UI/UX Design Avancado', 'summary' => 'Pesquisa, usabilidade e design systems em profundidade.', 'description' => 'Aprofunde pesquisa, usabilidade e design systems.', 'level' => 'advanced', 'duration_hours' => 42, 'topics' => ['Pesquisa com usuarios', 'Arquitetura da informacao', 'Prototipos no Figma', 'Design system']],
        ['slug' => 'tailwind-css-masterclass', 'category' => 'front-end', 'title' => 'Tailwind CSS Masterclass', 'summary' => 'Interfaces modernas com utility-first CSS.', 'description' => 'Estilize interfaces modernas com utility-first CSS.', 'level' => 'intermediate', 'duration_hours' => 28, 'topics' => ['Fundamentos utility-first', 'Layout responsivo', 'Componentes com Tailwind', 'Customizacao do tema']],
    ];
}

function cps_upsert_user(PDO $pdo, string $email, string $password, string $firstName, string $lastName, string $role): void
{
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $emailData = cps_email_storage($email);
    $pdo->prepare('INSERT INTO users (email, email_lookup, email_cipher, password_hash, first_name, last_name, role, avatar_url, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE email_cipher = VALUES(email_cipher), password_hash = VALUES(password_hash), first_name = VALUES(first_name), last_name = VALUES(last_name), role = VALUES(role), is_active = 1')
        ->execute([
            $emailData['stored'],
            $emailData['lookup'],
            $emailData['cipher'],
            $hash,
            cps_encrypt_string($firstName),
            cps_encrypt_string($lastName),
            $role,
            cps_encrypt_string(''),
        ]);
}

function cps_user_by_email(PDO $pdo, string $email): ?array
{
    return cps_fetch_one($pdo, 'SELECT * FROM users WHERE email_lookup = ? AND is_active = 1', [cps_lookup_hash($email)]);
}

function cps_fetch_one(PDO $pdo, string $sql, array $params = []): ?array
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

function cps_fetch_all(PDO $pdo, string $sql, array $params = []): array
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function cps_each_by_id(PDO $pdo, string $columns, string $table, string $where, array $params, callable $callback): void
{
    $batchSize = max(50, min(1000, (int)cps_env('DB_BATCH_SIZE', '200')));
    $lastId = 0;
    $where = trim($where);
    $whereSql = $where === '' ? 'id > ?' : '(' . $where . ') AND id > ?';

    do {
        $rows = cps_fetch_all(
            $pdo,
            "SELECT {$columns} FROM {$table} WHERE {$whereSql} ORDER BY id LIMIT {$batchSize}",
            array_merge($params, [$lastId])
        );

        foreach ($rows as $row) {
            $lastId = (int)$row['id'];
            $callback($row);
        }
    } while (count($rows) === $batchSize);
}

function cps_run_api(): void
{
    cps_apply_cors();

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $path = rtrim($path, '/') . '/';

    if ($path === '/api/docs/') {
        cps_docs();
    }

    if (!str_starts_with($path, '/api/v1/')) {
        cps_error('Rota nao encontrada.', 404);
    }

    cps_enforce_trusted_origin_for_state_changes();

    $route = substr($path, strlen('/api/v1/'));
    $segments = array_values(array_filter(explode('/', trim($route, '/')), fn($segment) => $segment !== ''));
    $pdo = cps_pdo();

    try {
        cps_dispatch($pdo, $method, $segments);
    } catch (PDOException $error) {
        cps_internal_error($error);
    } catch (Throwable $error) {
        cps_internal_error($error);
    }
}

function cps_docs(): void
{
    cps_send_html('<!doctype html><meta charset="utf-8"><title>CPS Academy PHP API</title><body style="font-family:Arial,sans-serif;margin:40px"><h1>CPS Academy PHP API</h1><p>Backend PHP + MySQL ativo.</p><ul><li>POST /api/v1/auth/register/</li><li>POST /api/v1/auth/login/</li><li>GET /api/v1/learning/courses/</li><li>GET /api/v1/learning/courses/{slug}/</li><li>GET/POST /api/v1/learning/lessons/</li><li>GET /api/v1/teaching/students/</li><li>GET/POST /api/v1/teaching/assessments/</li><li>GET/POST /api/v1/teaching/support-tickets/</li></ul></body>');
}

function cps_dispatch(PDO $pdo, string $method, array $segments): void
{
    if (($segments[0] ?? '') === 'auth') {
        cps_auth_routes($pdo, $method, array_slice($segments, 1));
    }

    if (($segments[0] ?? '') === 'learning') {
        cps_learning_routes($pdo, $method, array_slice($segments, 1));
    }

    if (($segments[0] ?? '') === 'teaching') {
        cps_teaching_routes($pdo, $method, array_slice($segments, 1));
    }

    cps_error('Rota nao encontrada.', 404);
}

function cps_auth_routes(PDO $pdo, string $method, array $segments): void
{
    $action = $segments[0] ?? '';

    if ($method === 'POST' && $action === 'register') {
        $payload = cps_json_input();
        $email = cps_clean_email($payload['email'] ?? '');
        $password = cps_clean_password($payload['password'] ?? '');
        $passwordConfirm = (string)($payload['password_confirm'] ?? $password);
        $firstName = cps_clean_person_name($payload['first_name'] ?? '', 'o nome', 60);
        $lastName = cps_clean_person_name($payload['last_name'] ?? '', 'o sobrenome', 80);

        if ($firstName === '') {
            cps_error('Preencha o nome.');
        }

        if (strlen($password) < 4) {
            cps_error('A senha deve ter pelo menos 4 caracteres.');
        }

        if ($password !== $passwordConfirm) {
            cps_error('As senhas informadas nao conferem.');
        }

        if (cps_fetch_one($pdo, 'SELECT id FROM users WHERE email_lookup = ?', [cps_lookup_hash($email)])) {
            cps_error('Este e-mail ja tem cadastro.', 409);
        }

        $emailData = cps_email_storage($email);
        $pdo->prepare('INSERT INTO users (email, email_lookup, email_cipher, password_hash, first_name, last_name, role, avatar_url, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)')
            ->execute([
                $emailData['stored'],
                $emailData['lookup'],
                $emailData['cipher'],
                password_hash($password, PASSWORD_DEFAULT),
                cps_encrypt_string($firstName),
                cps_encrypt_string($lastName),
                'student',
                cps_encrypt_string(''),
            ]);

        $user = cps_fetch_one($pdo, 'SELECT * FROM users WHERE id = ?', [$pdo->lastInsertId()]);

        if (!$user) {
            cps_error('Cadastro criado, mas nao foi possivel iniciar a sessao.', 500);
        }

        cps_send_json(cps_issue_auth_token($pdo, $user), 201);
    }

    if ($method === 'POST' && $action === 'login') {
        $payload = cps_json_input();
        $email = cps_clean_email($payload['email'] ?? '');
        $password = cps_clean_password($payload['password'] ?? '');

        cps_assert_login_allowed($pdo, $email);
        $user = cps_user_by_email($pdo, $email);

        if (!$user || !password_verify($password, $user['password_hash'])) {
            cps_record_login_attempt($pdo, $email, false);
            cps_send_json(['non_field_errors' => ['E-mail ou senha invalidos.']], 400);
        }

        cps_record_login_attempt($pdo, $email, true);
        cps_send_json(cps_issue_auth_token($pdo, $user));
    }

    if ($method === 'POST' && $action === 'logout') {
        $auth = cps_require_user($pdo);
        $pdo->prepare('DELETE FROM auth_tokens WHERE token = ?')->execute([$auth['token']]);
        cps_clear_auth_cookie();
        cps_send_json(null, 204);
    }

    if ($action === 'me') {
        $auth = cps_require_user($pdo);

        if ($method === 'GET') {
            cps_send_json(cps_user($auth['user']));
        }

        if ($method === 'PATCH') {
            $payload = cps_json_input();
            $pdo->prepare('UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name), avatar_url = COALESCE(?, avatar_url) WHERE id = ?')
                ->execute([
                    array_key_exists('first_name', $payload) ? cps_encrypt_string(cps_clean_person_name($payload['first_name'], 'o nome', 60)) : null,
                    array_key_exists('last_name', $payload) ? cps_encrypt_string(cps_clean_person_name($payload['last_name'], 'o sobrenome', 80)) : null,
                    array_key_exists('avatar_url', $payload) ? cps_encrypt_string(cps_clean_avatar_url($payload['avatar_url'])) : null,
                    $auth['user']['id'],
                ]);
            cps_send_json(cps_user(cps_fetch_one($pdo, 'SELECT * FROM users WHERE id = ?', [$auth['user']['id']])));
        }
    }

    cps_error('Rota de autenticacao nao encontrada.', 404);
}

function cps_learning_routes(PDO $pdo, string $method, array $segments): void
{
    $resource = $segments[0] ?? '';

    if ($method === 'GET' && $resource === 'categories') {
        cps_send_json(['results' => array_map(fn($row) => cps_category($row), cps_fetch_all($pdo, 'SELECT * FROM categories ORDER BY name'))]);
    }

    if ($resource === 'courses') {
        cps_course_routes($pdo, $method, array_slice($segments, 1));
    }

    if ($resource === 'enrollments' && $method === 'GET') {
        $auth = cps_require_role($pdo, 'student');
        cps_send_json(['results' => cps_enrollments($pdo, (int)$auth['user']['id'])]);
    }

    if ($resource === 'lessons') {
        cps_lesson_routes($pdo, $method, array_slice($segments, 1));
    }

    cps_error('Rota learning nao encontrada.', 404);
}

function cps_course_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $auth = cps_optional_user($pdo);
        $courses = cps_fetch_all($pdo, 'SELECT c.*, cat.name category_name, cat.slug category_slug, cat.description category_description, u.email instructor_email, u.email_cipher instructor_email_cipher, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.published = 1 ORDER BY c.title');
        $user = $auth['user'] ?? null;
        $progressByCourse = $user && $user['role'] === 'student'
            ? cps_course_progress_map($pdo, (int)$user['id'], array_map(fn($row) => (int)$row['id'], $courses))
            : [];
        cps_send_json(['results' => array_map(fn($row) => cps_course_list($pdo, $row, $user, $progressByCourse[(int)$row['id']] ?? null), $courses)]);
    }

    $slug = $segments[0] ?? '';

    if ($slug === '') {
        cps_error('Curso nao encontrado.', 404);
    }

    if (($segments[1] ?? '') === 'enroll' && $method === 'POST') {
        $auth = cps_require_role($pdo, 'student');
        $course = cps_course_by_slug($pdo, $slug);

        if (!$course) {
            cps_error('Curso nao encontrado.', 404);
        }

        $pdo->prepare('INSERT IGNORE INTO course_enrollments (student_id, course_id) VALUES (?, ?)')->execute([$auth['user']['id'], $course['id']]);
        $enrollment = cps_fetch_one($pdo, 'SELECT * FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$auth['user']['id'], $course['id']]);
        cps_send_json(cps_enrollment($pdo, $enrollment), 201);
    }

    if ($method === 'GET') {
        $auth = cps_optional_user($pdo);
        $course = cps_course_by_slug($pdo, $slug);

        if (!$course) {
            cps_error('Curso nao encontrado.', 404);
        }

        cps_send_json(cps_course_detail($pdo, $course, $auth['user'] ?? null));
    }

    cps_error('Metodo de curso nao permitido.', 405);
}

function cps_lesson_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $mine = ($_GET['mine'] ?? '') !== '';
        $params = [];
        $where = 'WHERE l.published = 1';

        if ($mine) {
            $auth = cps_require_role($pdo, 'teacher');
            $where .= ' AND l.created_by_id = ?';
            $params[] = $auth['user']['id'];
        }

        $rows = cps_fetch_all($pdo, cps_lesson_select_sql() . " {$where} ORDER BY l.updated_at DESC", $params);
        cps_send_json(['results' => array_map(fn($row) => cps_lesson($row), $rows)]);
    }

    if ($method === 'POST' && count($segments) === 0) {
        $auth = cps_require_role($pdo, 'teacher');
        cps_create_lesson($pdo, $auth['user']);
    }

    $id = (int)($segments[0] ?? 0);

    if ($id <= 0) {
        cps_error('Aula nao encontrada.', 404);
    }

    if (($segments[1] ?? '') === 'video' && $method === 'GET') {
        cps_stream_lesson_video($pdo, $id);
    }

    if (($segments[1] ?? '') === 'video' && ($segments[2] ?? '') === 'normalize' && $method === 'POST') {
        $auth = cps_require_role($pdo, 'teacher');
        cps_normalize_lesson_video($pdo, $id, $auth['user']);
    }

    if (($segments[1] ?? '') === 'progress' && in_array($method, ['PUT', 'PATCH'], true)) {
        cps_update_progress($pdo, $id);
    }

    if (($segments[1] ?? '') === 'captions' && $method === 'POST') {
        cps_require_user($pdo);
        $payload = cps_json_input();
        $language = strtolower((string)($payload['language'] ?? 'pt'));
        $column = in_array($language, ['pt', 'en', 'es'], true) ? "caption_{$language}_text" : 'caption_pt_text';
        $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$id]);

        if (!$lesson) {
            cps_error('Aula nao encontrada.', 404);
        }

        $caption = cps_decrypt_string($lesson[$column] ?? '') ?: 'Legenda automatica indisponivel no backend PHP local.';
        cps_send_json(['language' => $language, 'caption_text' => $caption, 'lesson' => cps_lesson($lesson)]);
    }

    if ($method === 'PATCH') {
        $auth = cps_require_role($pdo, 'teacher');
        cps_update_lesson($pdo, $id, $auth['user']);
    }

    if ($method === 'DELETE') {
        $auth = cps_require_role($pdo, 'teacher');
        $lesson = cps_fetch_one($pdo, 'SELECT l.* FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = ? AND (c.instructor_id = ? OR l.created_by_id = ?)', [$id, $auth['user']['id'], $auth['user']['id']]);

        if (!$lesson) {
            cps_error('Aula nao encontrada.', 404);
        }

        $videoFilePath = (string)($lesson['video_file_path'] ?? '');
        $pdo->prepare('DELETE FROM lessons WHERE id = ?')->execute([$id]);

        cps_delete_storage_file($videoFilePath);

        cps_send_json(null, 204);
    }

    cps_error('Metodo de aula nao permitido.', 405);
}

function cps_teaching_routes(PDO $pdo, string $method, array $segments): void
{
    $resource = $segments[0] ?? '';

    if ($resource === 'support-tickets') {
        cps_support_routes($pdo, $method, array_slice($segments, 1));
    }

    if ($resource === 'students') {
        cps_teacher_students_routes($pdo, $method, array_slice($segments, 1));
    }

    if ($resource === 'assessments') {
        cps_assessment_routes($pdo, $method, array_slice($segments, 1));
    }

    cps_error('Rota teaching nao encontrada.', 404);
}

function cps_teacher_students_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method !== 'GET' || count($segments) !== 0) {
        cps_error('Metodo de alunos nao permitido.', 405);
    }

    $auth = cps_require_role($pdo, 'teacher');
    cps_send_json(['results' => cps_teacher_students($pdo, $auth['user'])]);
}

function cps_support_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $auth = cps_require_user($pdo);
        $limit = max(1, min(100, (int)($_GET['limit'] ?? 60)));
        $page = max(1, (int)($_GET['page'] ?? 1));
        cps_send_json([
            'results' => cps_support_tickets($pdo, $auth['user'], $limit, ($page - 1) * $limit),
            'pagination' => [
                'page' => $page,
                'limit' => $limit,
            ],
        ]);
    }

    if ($method === 'POST' && count($segments) === 0) {
        $auth = cps_require_role($pdo, 'student');
        $payload = cps_json_input();
        $courseId = isset($payload['course']) ? (int)$payload['course'] : null;
        $subject = cps_clean_text($payload['subject'] ?? '', 'o titulo da duvida', 120);
        $content = cps_clean_text($payload['content'] ?? '', 'a mensagem da duvida', 2000, true, true);

        if ($subject === '') {
            $subject = 'Duvida do aluno';
        }

        if ($courseId) {
            $enrollment = cps_fetch_one($pdo, 'SELECT id FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$auth['user']['id'], $courseId]);

            if (!$enrollment) {
                cps_error('Matricule-se no curso antes de abrir um chamado sobre ele.', 403);
            }
        }

        $ticketId = (int)cps_transaction($pdo, function () use ($pdo, $auth, $courseId, $subject, $content) {
            $pdo->prepare('INSERT INTO support_tickets (student_id, course_id, subject) VALUES (?, ?, ?)')
                ->execute([$auth['user']['id'], $courseId ?: null, cps_encrypt_string($subject)]);
            $ticketId = (int)$pdo->lastInsertId();
            $pdo->prepare('INSERT INTO support_messages (ticket_id, author_id, content) VALUES (?, ?, ?)')
                ->execute([$ticketId, $auth['user']['id'], cps_encrypt_string($content)]);
            return $ticketId;
        });
        cps_send_json(cps_support_ticket($pdo, $ticketId), 201);
    }

    $id = (int)($segments[0] ?? 0);

    if ($id > 0 && ($segments[1] ?? '') === 'reply' && $method === 'POST') {
        $auth = cps_require_user($pdo);
        $payload = cps_json_input();
        $content = cps_clean_text($payload['content'] ?? '', 'a resposta', 2000, true, true);

        $ticket = cps_support_ticket_row($pdo, $id);

        if (!$ticket) {
            cps_error('Chamado nao encontrado.', 404);
        }

        if (!cps_can_access_ticket($pdo, $ticket, $auth['user'])) {
            cps_error('Voce nao tem acesso a este chamado.', 403);
        }

        $messageId = (int)cps_transaction($pdo, function () use ($pdo, $auth, $id, $content) {
            if ($auth['user']['role'] === 'teacher') {
                $pdo->prepare("UPDATE support_tickets SET assigned_to_id = ?, status = 'answered' WHERE id = ?")
                    ->execute([$auth['user']['id'], $id]);
            } else {
                $pdo->prepare("UPDATE support_tickets SET status = 'open' WHERE id = ?")
                    ->execute([$id]);
            }

            $pdo->prepare('INSERT INTO support_messages (ticket_id, author_id, content) VALUES (?, ?, ?)')
                ->execute([$id, $auth['user']['id'], cps_encrypt_string($content)]);
            return (int)$pdo->lastInsertId();
        });
        cps_send_json(cps_support_message($pdo, $messageId), 201);
    }

    if ($id > 0 && count($segments) === 1 && $method === 'DELETE') {
        $auth = cps_require_user($pdo);
        $ticket = cps_support_ticket_row($pdo, $id);

        if (!$ticket) {
            cps_error('Chamado nao encontrado.', 404);
        }

        if (!cps_can_access_ticket($pdo, $ticket, $auth['user'])) {
            cps_error('Voce nao tem acesso a este chamado.', 403);
        }

        $pdo->prepare('DELETE FROM support_tickets WHERE id = ?')->execute([$id]);
        cps_send_json(['deleted' => true]);
    }

    cps_error('Metodo de suporte nao permitido.', 405);
}

function cps_default_assessment_status(float $score): string
{
    if ($score >= 6.0) {
        return 'approved';
    }

    if ($score < 5.0) {
        return 'failed';
    }

    return 'review';
}

function cps_clean_assessment_status(mixed $value, float $score): string
{
    $status = cps_clean_text($value, 'o status da avaliacao', 30);

    if ($status === '') {
        return cps_default_assessment_status($score);
    }

    if (!in_array($status, ['approved', 'failed', 'pending', 'review'], true)) {
        cps_error('Status da avaliacao invalido.');
    }

    return $status;
}

function cps_assessment_routes(PDO $pdo, string $method, array $segments): void
{
    $auth = cps_require_user($pdo);

    if ($method === 'GET') {
        if (count($segments) !== 0) {
            cps_error('Avaliacao nao encontrada.', 404);
        }

        $where = $auth['user']['role'] === 'teacher' ? 'a.teacher_id = ?' : 'a.student_id = ?';
        $rows = cps_fetch_all($pdo, 'SELECT a.* FROM assessments a WHERE ' . $where . ' ORDER BY a.updated_at DESC', [$auth['user']['id']]);
        cps_send_json(['results' => array_map(fn($row) => cps_assessment($row), $rows)]);
    }

    if ($method === 'POST') {
        if (count($segments) !== 0) {
            cps_error('Avaliacao nao encontrada.', 404);
        }

        $teacher = cps_require_role($pdo, 'teacher');
        $payload = cps_json_input();
        $courseId = (int)($payload['course'] ?? 0);
        $studentId = (int)($payload['student'] ?? 0);

        if (!cps_teacher_owns_course($pdo, $teacher['user'], $courseId)) {
            cps_error('Curso nao encontrado para este professor.', 404);
        }

        if (!cps_student_enrolled($pdo, $studentId, $courseId)) {
            cps_error('Aluno nao esta matriculado neste curso.', 403);
        }

        $scoreRaw = $payload['score'] ?? null;

        if (!is_numeric($scoreRaw)) {
            cps_error('Informe uma nota entre 0 e 10.');
        }

        $score = (float)$scoreRaw;

        if ($score < 0 || $score > 10) {
            cps_error('Informe uma nota entre 0 e 10.');
        }
        $status = cps_clean_assessment_status($payload['status'] ?? '', $score);
        $feedback = cps_encrypt_string(cps_clean_text($payload['feedback'] ?? '', 'o feedback da avaliacao', 1200, false, true));
        $assessment = cps_retry_db(function () use ($pdo, $courseId, $studentId, $teacher, $score, $status, $feedback) {
            $pdo->prepare('INSERT INTO assessments (course_id, student_id, teacher_id, score, status, feedback) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id), score = VALUES(score), status = VALUES(status), feedback = VALUES(feedback)')
                ->execute([
                    $courseId,
                    $studentId,
                    $teacher['user']['id'],
                    $score,
                    $status,
                    $feedback,
                ]);
            return cps_fetch_one($pdo, 'SELECT * FROM assessments WHERE course_id = ? AND student_id = ?', [$courseId, $studentId]);
        });

        if (!$assessment) {
            cps_error('A avaliacao foi gravada, mas nao pode ser carregada.', 500);
        }

        cps_send_json(cps_assessment($assessment), 201);
    }

    if ($method === 'DELETE' && count($segments) === 1) {
        $teacher = cps_require_role($pdo, 'teacher');
        $assessmentId = (int)$segments[0];

        $assessment = cps_fetch_one(
            $pdo,
            'SELECT a.id FROM assessments a JOIN courses c ON c.id = a.course_id WHERE a.id = ? AND c.instructor_id = ?',
            [$assessmentId, $teacher['user']['id']]
        );

        if (!$assessment) {
            cps_error('Avaliacao nao encontrada.', 404);
        }

        $pdo->prepare('DELETE FROM assessments WHERE id = ?')->execute([$assessmentId]);
        cps_send_json(null, 204);
    }

    cps_error('Metodo de avaliacao nao permitido.', 405);
}

function cps_teacher_students(PDO $pdo, array $teacher): array
{
    $rows = cps_fetch_all(
        $pdo,
        'SELECT e.id enrollment_id, e.student_id, e.course_id, e.created_at enrollment_created_at, e.updated_at enrollment_updated_at,
            c.title course_title, c.slug course_slug,
            u.email student_email, u.email_cipher student_email_cipher, u.first_name student_first_name, u.last_name student_last_name, u.role student_role, u.avatar_url student_avatar_url, u.created_at student_created_at,
            a.id assessment_id, a.teacher_id assessment_teacher_id, a.score assessment_score, a.status assessment_status, a.feedback assessment_feedback, a.created_at assessment_created_at, a.updated_at assessment_updated_at,
            COUNT(DISTINCT CASE WHEN l.published = 1 AND (l.video_url <> \'\' OR l.video_file_path <> \'\') THEN l.id END) total_lessons,
            COUNT(DISTINCT CASE WHEN lp.completed = 1 THEN lp.lesson_id END) completed_lessons
        FROM course_enrollments e
        JOIN courses c ON c.id = e.course_id
        JOIN users u ON u.id = e.student_id
        LEFT JOIN assessments a ON a.course_id = e.course_id AND a.student_id = e.student_id
        LEFT JOIN course_modules m ON m.course_id = e.course_id
        LEFT JOIN lessons l ON l.module_id = m.id
        LEFT JOIN lesson_progress lp ON lp.enrollment_id = e.id AND lp.lesson_id = l.id
        WHERE c.instructor_id = ?
        GROUP BY e.id, e.student_id, e.course_id, e.created_at, e.updated_at, c.title, c.slug,
            u.email, u.email_cipher, u.first_name, u.last_name, u.role, u.avatar_url, u.created_at,
            a.id, a.teacher_id, a.score, a.status, a.feedback, a.created_at, a.updated_at
        ORDER BY c.title, u.first_name, u.last_name',
        [$teacher['id']]
    );

    return array_map(function (array $row): array {
        $student = cps_user([
            'id' => $row['student_id'],
            'email' => $row['student_email'],
            'email_cipher' => $row['student_email_cipher'],
            'first_name' => $row['student_first_name'],
            'last_name' => $row['student_last_name'],
            'role' => $row['student_role'],
            'avatar_url' => $row['student_avatar_url'],
            'created_at' => $row['student_created_at'],
        ]);

        $assessment = null;

        if (!empty($row['assessment_id'])) {
            $assessment = cps_assessment([
                'id' => $row['assessment_id'],
                'course_id' => $row['course_id'],
                'student_id' => $row['student_id'],
                'teacher_id' => $row['assessment_teacher_id'],
                'score' => $row['assessment_score'],
                'status' => $row['assessment_status'],
                'feedback' => $row['assessment_feedback'],
                'created_at' => $row['assessment_created_at'],
                'updated_at' => $row['assessment_updated_at'],
            ]);
        }

        return [
            'student' => $student,
            'course' => [
                'id' => (int)$row['course_id'],
                'title' => $row['course_title'],
                'slug' => $row['course_slug'],
            ],
            'enrollment' => [
                'id' => (int)$row['enrollment_id'],
                'progress_percentage' => (int)$row['total_lessons'] > 0 ? (int)round(((int)$row['completed_lessons'] / (int)$row['total_lessons']) * 100) : 0,
                'created_at' => cps_iso($row['enrollment_created_at']),
                'updated_at' => cps_iso($row['enrollment_updated_at']),
            ],
            'assessment' => $assessment,
        ];
    }, $rows);
}

function cps_student_enrolled(PDO $pdo, int $studentId, int $courseId): bool
{
    if ($studentId <= 0 || $courseId <= 0) {
        return false;
    }

    return cps_fetch_one($pdo, 'SELECT id FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$studentId, $courseId]) !== null;
}

function cps_teacher_owns_course(PDO $pdo, array $teacher, int $courseId): bool
{
    if ($courseId <= 0) {
        return false;
    }

    return cps_fetch_one($pdo, 'SELECT id FROM courses WHERE id = ? AND instructor_id = ?', [$courseId, $teacher['id']]) !== null;
}

function cps_can_access_ticket(PDO $pdo, array $ticket, array $user): bool
{
    if ($user['role'] === 'student') {
        return (int)$ticket['student_id'] === (int)$user['id'];
    }

    if ($user['role'] !== 'teacher') {
        return false;
    }

    if ((int)($ticket['assigned_to_id'] ?? 0) === (int)$user['id']) {
        return true;
    }

    if (empty($ticket['course_id'])) {
        return true;
    }

    return cps_teacher_owns_course($pdo, $user, (int)$ticket['course_id']);
}

function cps_assessment(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'course_id' => (int)$row['course_id'],
        'student_id' => (int)$row['student_id'],
        'teacher_id' => (int)$row['teacher_id'],
        'score' => (float)$row['score'],
        'status' => $row['status'] ?? cps_default_assessment_status((float)$row['score']),
        'feedback' => cps_decrypt_string($row['feedback'] ?? ''),
        'created_at' => cps_iso($row['created_at'] ?? null),
        'updated_at' => cps_iso($row['updated_at'] ?? null),
    ];
}

function cps_client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
}

function cps_assert_login_allowed(PDO $pdo, string $email): void
{
    $windowSeconds = (int)cps_env('LOGIN_RATE_LIMIT_WINDOW_SECONDS', '900');
    $maxAttempts = (int)cps_env('LOGIN_RATE_LIMIT_MAX_ATTEMPTS', '5');
    $row = cps_fetch_one(
        $pdo,
        'SELECT COUNT(*) total FROM login_attempts WHERE email_lookup = ? AND ip_lookup = ? AND successful = 0 AND attempted_at >= DATE_SUB(NOW(), INTERVAL ? SECOND)',
        [cps_lookup_hash($email), cps_lookup_hash(cps_client_ip()), $windowSeconds]
    );

    if ((int)($row['total'] ?? 0) >= $maxAttempts) {
        cps_error('Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.', 429);
    }
}

function cps_record_login_attempt(PDO $pdo, string $email, bool $successful): void
{
    $pdo->prepare('INSERT INTO login_attempts (email_lookup, ip_lookup, successful) VALUES (?, ?, ?)')
        ->execute([cps_lookup_hash($email), cps_lookup_hash(cps_client_ip()), $successful ? 1 : 0]);
    $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < DATE_SUB(NOW(), INTERVAL 1 DAY)');
}

function cps_issue_auth_token(PDO $pdo, array $user): array
{
    $token = bin2hex(random_bytes(32));
    $expiresAtTimestamp = time() + (int)cps_env('AUTH_TOKEN_TTL_SECONDS', '28800');
    $expiresAt = date('Y-m-d H:i:s', $expiresAtTimestamp);
    $pdo->prepare('DELETE FROM auth_tokens WHERE user_id = ?')->execute([$user['id']]);
    $pdo->prepare('INSERT INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, ?)')->execute([$token, $user['id'], $expiresAt]);
    cps_set_auth_cookie($token, $expiresAtTimestamp);

    return [
        'expires_at' => cps_iso($expiresAt),
        'user' => cps_user($user),
    ];
}

function cps_require_user(PDO $pdo): array
{
    $auth = cps_optional_user($pdo);

    if (!$auth) {
        if (!empty($_COOKIE[CPS_AUTH_COOKIE_NAME])) {
            cps_clear_auth_cookie();
        }

        cps_error('Sessao expirada. Faca login novamente.', 401);
    }

    return $auth;
}

function cps_require_role(PDO $pdo, string $role): array
{
    $auth = cps_require_user($pdo);

    if ($auth['user']['role'] !== $role) {
        cps_error('Esta operacao nao pertence ao seu perfil.', 403);
    }

    return $auth;
}

function cps_optional_user(PDO $pdo): ?array
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    $token = '';

    if (preg_match('/^Token\s+([a-f0-9]{64})$/i', $header, $matches)) {
        $token = strtolower($matches[1]);
    } elseif (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $header, $matches)) {
        $token = strtolower($matches[1]);
    } elseif (preg_match('/^[a-f0-9]{64}$/i', (string)($_COOKIE[CPS_AUTH_COOKIE_NAME] ?? ''))) {
        $token = strtolower((string)$_COOKIE[CPS_AUTH_COOKIE_NAME]);
    } else {
        return null;
    }

    $row = cps_fetch_one($pdo, 'SELECT u.*, t.token FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ? AND t.expires_at > NOW() AND u.is_active = 1', [$token]);

    if (!$row) {
        return null;
    }

    return ['token' => $token, 'user' => $row];
}

function cps_user(array $row): array
{
    $email = cps_decrypt_string($row['email_cipher'] ?? '') ?: (str_ends_with((string)$row['email'], '@encrypted.local') ? '' : (string)$row['email']);
    $firstName = cps_decrypt_string($row['first_name'] ?? '');
    $lastName = cps_decrypt_string($row['last_name'] ?? '');
    $avatarUrl = cps_decrypt_string($row['avatar_url'] ?? '');

    return [
        'id' => (int)$row['id'],
        'email' => $email,
        'first_name' => $firstName,
        'last_name' => $lastName,
        'full_name' => trim($firstName . ' ' . $lastName) ?: $email,
        'role' => $row['role'],
        'avatar_url' => $avatarUrl,
        'date_joined' => cps_iso($row['created_at'] ?? null),
    ];
}

function cps_public_user(?array $row, string $prefix = ''): ?array
{
    if (!$row || !isset($row[$prefix . 'id'])) {
        return null;
    }

    $email = cps_decrypt_string($row[$prefix . 'email_cipher'] ?? '') ?: (str_ends_with((string)($row[$prefix . 'email'] ?? ''), '@encrypted.local') ? '' : (string)($row[$prefix . 'email'] ?? ''));
    $firstName = cps_decrypt_string($row[$prefix . 'first_name'] ?? '');
    $lastName = cps_decrypt_string($row[$prefix . 'last_name'] ?? '');
    $avatarUrl = cps_decrypt_string($row[$prefix . 'avatar_url'] ?? '');

    return [
        'id' => (int)$row[$prefix . 'id'],
        'first_name' => $firstName,
        'last_name' => $lastName,
        'full_name' => trim($firstName . ' ' . $lastName) ?: $email,
        'role' => $row[$prefix . 'role'] ?? '',
        'avatar_url' => $avatarUrl,
    ];
}

function cps_category(array $row): array
{
    return ['id' => (int)$row['id'], 'name' => $row['name'], 'slug' => $row['slug'], 'description' => $row['description'] ?? ''];
}

function cps_course_by_slug(PDO $pdo, string $slug): ?array
{
    return cps_fetch_one($pdo, 'SELECT c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.email_cipher instructor_email_cipher, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.slug = ? AND c.published = 1', [$slug]);
}

function cps_course_list(PDO $pdo, array $row, ?array $user = null, ?int $enrollmentProgress = null): array
{
    return [
        'id' => (int)$row['id'],
        'title' => $row['title'],
        'slug' => $row['slug'],
        'summary' => $row['summary'],
        'level' => $row['level'],
        'duration_hours' => (int)$row['duration_hours'],
        'cover_image_url' => $row['cover_image_url'] ?? '',
        'category' => ['id' => (int)$row['category_id'], 'name' => $row['category_name'], 'slug' => $row['category_slug'], 'description' => $row['category_description'] ?? ''],
        'instructor' => cps_public_user($row, 'instructor_'),
        'enrollment_progress' => $user && $user['role'] === 'student' ? ($enrollmentProgress ?? cps_course_progress($pdo, (int)$user['id'], (int)$row['id'])) : null,
    ];
}

function cps_course_detail(PDO $pdo, array $row, ?array $user = null): array
{
    $course = cps_course_list($pdo, $row, $user);
    $course['description'] = $row['description'];
    $modules = cps_fetch_all($pdo, 'SELECT * FROM course_modules WHERE course_id = ? ORDER BY position', [$row['id']]);
    $lessons = cps_fetch_all($pdo, cps_lesson_select_sql() . ' WHERE m.course_id = ? AND l.published = 1 ORDER BY m.position, l.position', [$row['id']]);
    $lessonsByModule = [];

    foreach ($lessons as $lesson) {
        $moduleId = (int)$lesson['module_id'];
        $lessonsByModule[$moduleId][] = cps_lesson($lesson);
    }

    $course['modules'] = array_map(function (array $module) use ($lessonsByModule) {
        $moduleId = (int)$module['id'];

        return [
            'id' => $moduleId,
            'title' => $module['title'],
            'position' => (int)$module['position'],
            'lessons' => $lessonsByModule[$moduleId] ?? [],
        ];
    }, $modules);
    return $course;
}

function cps_enrollments(PDO $pdo, int $studentId): array
{
    $rows = cps_fetch_all($pdo, 'SELECT e.id enrollment_id, e.student_id, e.course_id, e.created_at enrollment_created_at, e.updated_at enrollment_updated_at, c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.email_cipher instructor_email_cipher, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM course_enrollments e JOIN courses c ON c.id = e.course_id JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE e.student_id = ? ORDER BY c.title', [$studentId]);
    $courseIds = array_map(fn($row) => (int)$row['course_id'], $rows);
    $enrollmentIds = array_map(fn($row) => (int)$row['enrollment_id'], $rows);
    $progressByCourse = cps_course_progress_map($pdo, $studentId, $courseIds);
    $lessonProgressByEnrollment = cps_lesson_progress_map($pdo, $enrollmentIds);

    return array_map(
        fn($row) => cps_enrollment(
            $pdo,
            $row,
            $progressByCourse[(int)$row['course_id']] ?? 0,
            $lessonProgressByEnrollment[(int)$row['enrollment_id']] ?? [],
        ),
        $rows,
    );
}

function cps_enrollment(PDO $pdo, array $row, ?int $courseProgress = null, ?array $lessonProgress = null): array
{
    $enrollmentId = (int)($row['enrollment_id'] ?? $row['id']);
    $studentId = (int)$row['student_id'];
    $courseId = (int)$row['course_id'];
    $progressPercentage = $courseProgress ?? cps_course_progress($pdo, $studentId, $courseId);
    $course = isset($row['title'])
        ? cps_course_list($pdo, $row, ['id' => $studentId, 'role' => 'student'], $progressPercentage)
        : cps_course_list($pdo, cps_course_by_id($pdo, $courseId), ['id' => $studentId, 'role' => 'student'], $progressPercentage);
    $progress = $lessonProgress ?? cps_fetch_all($pdo, 'SELECT lp.*, l.id lesson_id, l.title lesson_title FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE lp.enrollment_id = ?', [$enrollmentId]);

    return [
        'id' => $enrollmentId,
        'course' => $course,
        'created_at' => cps_iso($row['enrollment_created_at'] ?? $row['created_at']),
        'progress_percentage' => $progressPercentage,
        'lesson_progress' => array_map(fn($item) => [
            'lesson' => ['id' => (int)$item['lesson_id'], 'title' => $item['lesson_title']],
            'watched_seconds' => (int)$item['watched_seconds'],
            'completed' => (bool)$item['completed'],
            'completed_at' => cps_iso($item['completed_at']),
            'updated_at' => cps_iso($item['updated_at']),
        ], $progress),
    ];
}

function cps_lesson_progress_map(PDO $pdo, array $enrollmentIds): array
{
    $enrollmentIds = array_values(array_unique(array_filter(array_map('intval', $enrollmentIds), fn($id) => $id > 0)));

    if (!$enrollmentIds) {
        return [];
    }

    $placeholders = implode(', ', array_fill(0, count($enrollmentIds), '?'));
    $rows = cps_fetch_all(
        $pdo,
        "SELECT lp.*, l.id lesson_id, l.title lesson_title
        FROM lesson_progress lp
        JOIN lessons l ON l.id = lp.lesson_id
        WHERE lp.enrollment_id IN ({$placeholders})
        ORDER BY lp.enrollment_id, l.id",
        $enrollmentIds,
    );
    $progressByEnrollment = [];

    foreach ($rows as $row) {
        $progressByEnrollment[(int)$row['enrollment_id']][] = $row;
    }

    return $progressByEnrollment;
}

function cps_course_by_id(PDO $pdo, int $id): ?array
{
    return cps_fetch_one($pdo, 'SELECT c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.email_cipher instructor_email_cipher, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.id = ?', [$id]);
}

function cps_course_progress(PDO $pdo, int $studentId, int $courseId): int
{
    $progress = cps_fetch_one(
        $pdo,
        "SELECT
            ce.id enrollment_id,
            COUNT(DISTINCT CASE WHEN l.published = 1 AND (l.video_url <> '' OR l.video_file_path <> '') THEN l.id END) total_lessons,
            COUNT(DISTINCT CASE WHEN lp.completed = 1 THEN lp.lesson_id END) completed_lessons
        FROM course_enrollments ce
        LEFT JOIN course_modules m ON m.course_id = ce.course_id
        LEFT JOIN lessons l ON l.module_id = m.id
        LEFT JOIN lesson_progress lp ON lp.enrollment_id = ce.id AND lp.lesson_id = l.id
        WHERE ce.student_id = ? AND ce.course_id = ?
        GROUP BY ce.id",
        [$studentId, $courseId],
    );

    if (!$progress) {
        return 0;
    }

    $total = (int)$progress['total_lessons'];

    if ($total === 0) {
        return 0;
    }

    $done = (int)$progress['completed_lessons'];
    return (int)round($done * 100 / $total);
}

function cps_course_progress_map(PDO $pdo, int $studentId, array $courseIds): array
{
    $courseIds = array_values(array_unique(array_filter(array_map('intval', $courseIds), fn($id) => $id > 0)));

    if (!$courseIds) {
        return [];
    }

    $placeholders = implode(', ', array_fill(0, count($courseIds), '?'));
    $rows = cps_fetch_all(
        $pdo,
        "SELECT
            ce.course_id,
            COUNT(DISTINCT CASE WHEN l.published = 1 AND (l.video_url <> '' OR l.video_file_path <> '') THEN l.id END) total_lessons,
            COUNT(DISTINCT CASE WHEN lp.completed = 1 THEN lp.lesson_id END) completed_lessons
        FROM course_enrollments ce
        LEFT JOIN course_modules m ON m.course_id = ce.course_id
        LEFT JOIN lessons l ON l.module_id = m.id
        LEFT JOIN lesson_progress lp ON lp.enrollment_id = ce.id AND lp.lesson_id = l.id
        WHERE ce.student_id = ? AND ce.course_id IN ({$placeholders})
        GROUP BY ce.course_id",
        array_merge([$studentId], $courseIds),
    );
    $progressByCourse = [];

    foreach ($rows as $row) {
        $total = (int)$row['total_lessons'];
        $progressByCourse[(int)$row['course_id']] = $total > 0 ? (int)round(((int)$row['completed_lessons'] * 100) / $total) : 0;
    }

    foreach ($courseIds as $courseId) {
        $progressByCourse[$courseId] ??= 0;
    }

    return $progressByCourse;
}

function cps_lesson_select_sql(): string
{
    return 'SELECT l.*, m.title topic, c.slug course_slug, c.title course_title, u.id created_by_id, u.email created_by_email, u.email_cipher created_by_email_cipher, u.first_name created_by_first_name, u.last_name created_by_last_name, u.role created_by_role, u.avatar_url created_by_avatar_url FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id LEFT JOIN users u ON u.id = l.created_by_id';
}

function cps_lesson(array $row): array
{
    $filePath = $row['video_file_path'] ?? '';
    $lessonId = (int)$row['id'];
    return [
        'id' => $lessonId,
        'title' => $row['title'],
        'description' => cps_decrypt_string($row['description'] ?? ''),
        'created_by' => cps_public_user($row, 'created_by_'),
        'video_url' => $row['video_url'] ?? '',
        'video_file' => $filePath !== '' ? 'protected' : '',
        'video_source_url' => $filePath !== '' ? cps_backend_public_url() . '/api/v1/learning/lessons/' . $lessonId . '/video/' : ($row['video_url'] ?? ''),
        'caption_pt_text' => cps_decrypt_string($row['caption_pt_text'] ?? ''),
        'caption_en_text' => cps_decrypt_string($row['caption_en_text'] ?? ''),
        'caption_es_text' => cps_decrypt_string($row['caption_es_text'] ?? ''),
        'course_slug' => $row['course_slug'],
        'course_title' => $row['course_title'],
        'topic' => $row['topic'],
        'duration_seconds' => (int)$row['duration_seconds'],
        'position' => (int)$row['position'],
        'published' => (bool)$row['published'],
        'created_at' => cps_iso($row['created_at']),
        'updated_at' => cps_iso($row['updated_at']),
    ];
}

function cps_lesson_access_row(PDO $pdo, int $lessonId): ?array
{
    return cps_fetch_one($pdo, 'SELECT l.*, m.course_id, c.instructor_id FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = ?', [$lessonId]);
}

function cps_user_can_access_lesson(PDO $pdo, array $user, array $lesson): bool
{
    if ($user['role'] === 'teacher') {
        return (int)($lesson['created_by_id'] ?? 0) === (int)$user['id'] || (int)($lesson['instructor_id'] ?? 0) === (int)$user['id'];
    }

    if ($user['role'] === 'student') {
        return cps_student_enrolled($pdo, (int)$user['id'], (int)$lesson['course_id']);
    }

    return false;
}

function cps_stream_lesson_video(PDO $pdo, int $lessonId): void
{
    $auth = cps_require_user($pdo);
    $lesson = cps_lesson_access_row($pdo, $lessonId);

    if (!$lesson || ($lesson['video_file_path'] ?? '') === '') {
        cps_error('Video nao encontrado.', 404);
    }

    if (!cps_user_can_access_lesson($pdo, $auth['user'], $lesson)) {
        cps_error('Voce nao tem acesso a este video.', 403);
    }

    $storagePath = (string)$lesson['video_file_path'];

    if (cps_is_s3_storage_path($storagePath)) {
        cps_stream_s3_encrypted_video_response($storagePath, cps_mime_from_video_path($storagePath));
    }

    $path = cps_storage_path($storagePath);

    if (!is_file($path)) {
        cps_error('Arquivo de video nao encontrado.', 404);
    }

    cps_stream_encrypted_video_response($path, cps_mime_from_video_path($path));
}

function cps_normalize_lesson_video(PDO $pdo, int $lessonId, array $user): void
{
    $lesson = cps_lesson_access_row($pdo, $lessonId);

    if (!$lesson || ($lesson['video_file_path'] ?? '') === '') {
        cps_error('Video nao encontrado.', 404);
    }

    if (!cps_user_can_access_lesson($pdo, $user, $lesson)) {
        cps_error('Voce nao tem acesso a este video.', 403);
    }

    $oldStoragePath = (string)$lesson['video_file_path'];

    if (cps_is_s3_storage_path($oldStoragePath)) {
        cps_error('Normalizacao de video remoto ainda precisa ser feita por novo upload.', 422);
    }

    $oldEncryptedPath = cps_storage_path($oldStoragePath);

    if (!is_file($oldEncryptedPath)) {
        cps_error('Arquivo de video nao encontrado.', 404);
    }

    $plainPath = cps_decrypt_file_to_temp($oldEncryptedPath);
    $normalizedPath = cps_transcode_video_for_playback($plainPath);
    $newRelativePath = 'private/videos/' . bin2hex(random_bytes(16)) . '.mp4.enc';
    $target = cps_video_storage_driver() === 's3' ? cps_temp_video_path() : cps_storage_path($newRelativePath);

    try {
        cps_validate_video_dimensions($normalizedPath);

        if (cps_video_storage_driver() !== 's3') {
            $dir = dirname($target);

            if (!is_dir($dir)) {
                mkdir($dir, 0775, true);
            }
        }

        cps_encrypt_file($normalizedPath, $target);

        if (cps_video_storage_driver() === 's3') {
            cps_s3_put_object($newRelativePath, $target);
            @unlink($target);
            $newRelativePath = 's3:' . $newRelativePath;
        }

        $pdo->prepare('UPDATE lessons SET video_file_path = ?, updated_at = NOW() WHERE id = ?')->execute([$newRelativePath, $lessonId]);
        cps_delete_storage_file($oldStoragePath);
    } catch (Throwable $error) {
        @unlink($target);
        throw $error;
    } finally {
        if ($normalizedPath !== $plainPath) {
            @unlink($normalizedPath);
        }

        @unlink($plainPath);
    }

    $updatedLesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$lessonId]);
    cps_send_json(cps_lesson($updatedLesson));
}

function cps_stream_s3_encrypted_video_response(string $storagePath, string $mime): void
{
    try {
        $key = cps_s3_key_from_storage_path($storagePath);
        $minimum = strlen(CPS_VIDEO_CHUNK_MAGIC) + 4;
        $prefix = cps_s3_get_range($key, 0, $minimum - 1);

        if (substr($prefix, 0, strlen(CPS_VIDEO_CHUNK_MAGIC)) !== CPS_VIDEO_CHUNK_MAGIC) {
            throw new RuntimeException('Videos remotos precisam estar no formato criptografado com acesso aleatorio.');
        }

        $unpacked = unpack('Nlength', substr($prefix, strlen(CPS_VIDEO_CHUNK_MAGIC), 4));
        $headerLength = (int)($unpacked['length'] ?? 0);

        if ($headerLength < 2 || $headerLength > 16384) {
            throw new RuntimeException('Cabecalho remoto de video invalido.');
        }

        $headerPayload = cps_s3_get_range($key, 0, $minimum + $headerLength - 1);
        $metadata = cps_read_chunked_video_metadata_from_string($headerPayload);
        cps_stream_s3_chunked_video_response($key, $metadata, $mime);
    } catch (Throwable $error) {
        cps_internal_error($error);
    }
}

function cps_stream_encrypted_video_response(string $path, string $mime): void
{
    $input = fopen($path, 'rb');

    if ($input === false) {
        cps_error('Arquivo de video invalido.', 500);
    }

    try {
        $magic = cps_read_exact($input, strlen(CPS_VIDEO_CHUNK_MAGIC));

        if ($magic === CPS_VIDEO_CHUNK_MAGIC) {
            $metadata = cps_read_chunked_video_metadata($input);
            cps_stream_chunked_video_response($input, $metadata, $mime);
        }
    } catch (Throwable $error) {
        fclose($input);
        cps_internal_error($error);
    }

    fclose($input);
    $plainPath = cps_decrypt_file_to_temp($path);
    cps_stream_file_response($plainPath, $mime);
}

function cps_video_range(int $size): array
{
    $start = 0;
    $end = $size - 1;
    $status = 200;
    $range = trim($_SERVER['HTTP_RANGE'] ?? '');

    if ($range !== '') {
        if (!preg_match('/^bytes=(\d*)-(\d*)$/', $range, $matches) || ($matches[1] === '' && $matches[2] === '')) {
            cps_send_range_not_satisfiable($size);
        }

        if ($matches[1] === '') {
            $suffixLength = (int)$matches[2];

            if ($suffixLength <= 0) {
                cps_send_range_not_satisfiable($size);
            }

            $start = max(0, $size - $suffixLength);
        } else {
            $start = (int)$matches[1];
        }

        if ($matches[2] !== '') {
            $end = min((int)$matches[2], $size - 1);
        }

        if ($start > $end || $start >= $size) {
            cps_send_range_not_satisfiable($size);
        }

        $status = 206;
    }

    return [$start, $end, $status];
}

function cps_prepare_stream_response(): void
{
    while (ob_get_level() > 0) {
        if (!@ob_end_clean()) {
            break;
        }
    }
}

function cps_send_video_headers(string $mime, int $size, int $start, int $end, int $status): void
{
    cps_prepare_stream_response();
    $length = $end - $start + 1;
    http_response_code($status);
    header('Content-Type: ' . $mime);
    header('Accept-Ranges: bytes');
    header('Content-Length: ' . $length);
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Accel-Buffering: no');

    if ($status === 206) {
        header("Content-Range: bytes {$start}-{$end}/{$size}");
    }
}

function cps_stream_file_response(string $path, string $mime): void
{
    $size = filesize($path);

    if ($size === false || $size < 1) {
        cps_error('Arquivo de video invalido.', 500);
    }

    [$start, $end, $status] = cps_video_range((int)$size);
    cps_send_video_headers($mime, (int)$size, $start, $end, $status);
    $length = $end - $start + 1;
    $handle = fopen($path, 'rb');

    if ($handle === false) {
        cps_error('Nao foi possivel abrir o video.', 500);
    }

    if (fseek($handle, $start) !== 0) {
        fclose($handle);
        cps_error('Nao foi possivel posicionar o video.', 500);
    }

    $remaining = $length;

    while ($remaining > 0 && !feof($handle)) {
        $chunk = fread($handle, min(65536, $remaining));

        if ($chunk === false || $chunk === '') {
            break;
        }

        echo $chunk;
        $remaining -= strlen($chunk);

        if (connection_status() !== CONNECTION_NORMAL) {
            break;
        }
    }

    fclose($handle);
    exit;
}

function cps_stream_chunked_video_response($input, array $metadata, string $mime): void
{
    $size = (int)$metadata['plain_size'];

    if ($size < 1) {
        cps_error('Arquivo de video invalido.', 500);
    }

    [$start, $end, $status] = cps_video_range($size);
    cps_send_video_headers($mime, $size, $start, $end, $status);

    $chunkSize = (int)$metadata['chunk_size'];
    $noncePrefix = (string)$metadata['nonce_prefix'];
    $dataOffset = (int)$metadata['data_offset'];
    $firstChunk = intdiv($start, $chunkSize);
    $lastChunk = intdiv($end, $chunkSize);

    for ($chunkIndex = $firstChunk; $chunkIndex <= $lastChunk; $chunkIndex += 1) {
        $plainChunkStart = $chunkIndex * $chunkSize;
        $plainLength = min($chunkSize, $size - $plainChunkStart);
        $cipherLength = $plainLength + SODIUM_CRYPTO_SECRETBOX_MACBYTES;
        $cipherOffset = $dataOffset + ($chunkIndex * ($chunkSize + SODIUM_CRYPTO_SECRETBOX_MACBYTES));

        if (fseek($input, $cipherOffset) !== 0) {
            cps_error('Nao foi possivel posicionar o video.', 500);
        }

        $cipher = cps_read_exact($input, $cipherLength);
        $plain = sodium_crypto_secretbox_open($cipher, cps_video_chunk_nonce($noncePrefix, $chunkIndex), cps_crypto_key());

        if (!is_string($plain)) {
            throw new RuntimeException('Nao foi possivel descriptografar bloco do video.');
        }

        $sliceStart = max(0, $start - $plainChunkStart);
        $sliceEnd = min($plainLength - 1, $end - $plainChunkStart);
        echo substr($plain, $sliceStart, $sliceEnd - $sliceStart + 1);

        unset($cipher, $plain);

        if (connection_status() !== CONNECTION_NORMAL) {
            break;
        }
    }

    fclose($input);
    exit;
}

function cps_stream_s3_chunked_video_response(string $key, array $metadata, string $mime): void
{
    $size = (int)$metadata['plain_size'];

    if ($size < 1) {
        cps_error('Arquivo de video invalido.', 500);
    }

    [$start, $end, $status] = cps_video_range($size);
    cps_send_video_headers($mime, $size, $start, $end, $status);

    $chunkSize = (int)$metadata['chunk_size'];
    $noncePrefix = (string)$metadata['nonce_prefix'];
    $dataOffset = (int)$metadata['data_offset'];
    $firstChunk = intdiv($start, $chunkSize);
    $lastChunk = intdiv($end, $chunkSize);

    for ($chunkIndex = $firstChunk; $chunkIndex <= $lastChunk; $chunkIndex += 1) {
        $plainChunkStart = $chunkIndex * $chunkSize;
        $plainLength = min($chunkSize, $size - $plainChunkStart);
        $cipherLength = $plainLength + SODIUM_CRYPTO_SECRETBOX_MACBYTES;
        $cipherOffset = $dataOffset + ($chunkIndex * ($chunkSize + SODIUM_CRYPTO_SECRETBOX_MACBYTES));
        $cipher = cps_s3_get_range($key, $cipherOffset, $cipherOffset + $cipherLength - 1);
        $plain = sodium_crypto_secretbox_open($cipher, cps_video_chunk_nonce($noncePrefix, $chunkIndex), cps_crypto_key());

        if (!is_string($plain)) {
            throw new RuntimeException('Nao foi possivel descriptografar bloco remoto do video.');
        }

        $sliceStart = max(0, $start - $plainChunkStart);
        $sliceEnd = min($plainLength - 1, $end - $plainChunkStart);
        echo substr($plain, $sliceStart, $sliceEnd - $sliceStart + 1);

        unset($cipher, $plain);

        if (connection_status() !== CONNECTION_NORMAL) {
            break;
        }
    }

    exit;
}

function cps_send_range_not_satisfiable(int $size): void
{
    http_response_code(416);
    header("Content-Range: bytes */{$size}");
    header('Accept-Ranges: bytes');
    header('Content-Type: text/plain; charset=UTF-8');
    echo 'Intervalo de video invalido.';
    exit;
}

function cps_mysql_lock_name(string $scope, array $parts): string
{
    return substr('cps_' . $scope . '_' . hash('sha256', implode('|', array_map('strval', $parts))), 0, 64);
}

function cps_with_mysql_lock(PDO $pdo, string $name, int $timeoutSeconds, callable $operation): mixed
{
    $row = cps_fetch_one($pdo, 'SELECT GET_LOCK(?, ?) locked', [$name, max(1, $timeoutSeconds)]);

    if ((int)($row['locked'] ?? 0) !== 1) {
        throw new CpsServiceBusyException('Recurso temporariamente ocupado.');
    }

    try {
        return $operation();
    } finally {
        cps_fetch_one($pdo, 'SELECT RELEASE_LOCK(?) released', [$name]);
    }
}

function cps_course_module_by_topic(PDO $pdo, int $courseId, string $topic): ?array
{
    return cps_fetch_one($pdo, 'SELECT * FROM course_modules WHERE course_id = ? AND title = ? ORDER BY id LIMIT 1', [$courseId, $topic]);
}

function cps_find_or_create_course_module(PDO $pdo, int $courseId, string $topic): array
{
    $module = cps_course_module_by_topic($pdo, $courseId, $topic);

    if ($module) {
        return $module;
    }

    $attempts = max(2, (int)cps_env('DB_RETRY_ATTEMPTS', '4'));
    $lockName = cps_mysql_lock_name('course_module', [$courseId, $topic]);
    $lockTimeout = max(1, (int)cps_env('DB_NAMED_LOCK_TIMEOUT_SECONDS', '5'));

    return cps_with_mysql_lock($pdo, $lockName, $lockTimeout, function () use ($pdo, $courseId, $topic, $attempts) {
        return cps_retry_db(function () use ($pdo, $courseId, $topic) {
            $module = cps_course_module_by_topic($pdo, $courseId, $topic);

            if ($module) {
                return $module;
            }

            $modulePosition = (int)cps_fetch_one($pdo, 'SELECT COALESCE(MAX(position), 0) + 1 next_position FROM course_modules WHERE course_id = ?', [$courseId])['next_position'];
            $pdo->prepare('INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?)')
                ->execute([$courseId, $topic, $modulePosition]);

            $module = cps_fetch_one($pdo, 'SELECT * FROM course_modules WHERE id = ?', [$pdo->lastInsertId()]);

            if (!$module) {
                throw new RuntimeException('Modulo criado, mas nao pode ser carregado.');
            }

            return $module;
        }, $attempts, true);
    });
}

function cps_insert_lesson_record(PDO $pdo, int $courseId, int $moduleId, int $teacherId, array $lessonData): int
{
    $attempts = max(2, (int)cps_env('DB_RETRY_ATTEMPTS', '4'));

    return (int)cps_transaction($pdo, function () use ($pdo, $courseId, $moduleId, $teacherId, $lessonData) {
        $module = cps_fetch_one(
            $pdo,
            'SELECT m.id FROM course_modules m JOIN courses c ON c.id = m.course_id WHERE m.id = ? AND m.course_id = ? AND c.instructor_id = ?',
            [$moduleId, $courseId, $teacherId]
        );

        if (!$module) {
            throw new RuntimeException('Modulo nao encontrado para este professor.');
        }

        $lessonPosition = (int)cps_fetch_one($pdo, 'SELECT COALESCE(MAX(position), 0) + 1 next_position FROM lessons WHERE module_id = ?', [$moduleId])['next_position'];
        $pdo->prepare('INSERT INTO lessons (module_id, created_by_id, title, description, video_url, video_file_path, caption_pt_text, caption_en_text, caption_es_text, position, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([
                $moduleId,
                $teacherId,
                $lessonData['title'],
                $lessonData['description'],
                $lessonData['video_url'],
                $lessonData['video_file_path'],
                $lessonData['caption_pt_text'],
                $lessonData['caption_en_text'],
                $lessonData['caption_es_text'],
                $lessonPosition,
                $lessonData['published'],
            ]);

        return (int)$pdo->lastInsertId();
    }, $attempts, true);
}

function cps_create_lesson(PDO $pdo, array $teacher): void
{
    $courseId = (int)($_POST['course'] ?? 0);
    $topic = cps_clean_text($_POST['topic'] ?? '', 'o topico da aula', 120, true);
    $title = cps_clean_text($_POST['title'] ?? '', 'o titulo da aula', 120, true);
    $course = cps_fetch_one($pdo, 'SELECT * FROM courses WHERE id = ? AND instructor_id = ?', [$courseId, $teacher['id']]);

    if (!$course) {
        cps_error('Curso nao encontrado para este professor.', 404);
    }

    $videoFilePath = cps_save_video_upload();
    $videoUrl = cps_clean_url($_POST['video_url'] ?? '', 'a URL do video');

    if ($videoUrl !== '' && !cps_env_bool('ALLOW_EXTERNAL_VIDEO_URLS', false)) {
        cps_delete_storage_file($videoFilePath);
        cps_error('Por seguranca, envie o arquivo de video para criptografia. URLs externas estao desativadas.');
    }

    if ($videoUrl === '' && $videoFilePath === '') {
        cps_error('Informe uma URL ou envie um arquivo de video.');
    }

    $description = cps_encrypt_string(cps_clean_text($_POST['description'] ?? '', 'a descricao da aula', 1000, false, true));
    $captionPt = cps_encrypt_string(cps_clean_text($_POST['caption_pt_text'] ?? '', 'a legenda em portugues', 20000, false, true));
    $captionEn = cps_encrypt_string(cps_clean_text($_POST['caption_en_text'] ?? '', 'a legenda em ingles', 20000, false, true));
    $captionEs = cps_encrypt_string(cps_clean_text($_POST['caption_es_text'] ?? '', 'a legenda em espanhol', 20000, false, true));
    $published = ($_POST['published'] ?? 'true') !== 'false' ? 1 : 0;

    try {
        $module = cps_find_or_create_course_module($pdo, $courseId, $topic);
        $lessonId = cps_insert_lesson_record($pdo, $courseId, (int)$module['id'], (int)$teacher['id'], [
            'title' => $title,
            'description' => $description,
            'video_url' => $videoUrl,
            'video_file_path' => $videoFilePath,
            'caption_pt_text' => $captionPt,
            'caption_en_text' => $captionEn,
            'caption_es_text' => $captionEs,
            'published' => $published,
        ]);
    } catch (CpsServiceBusyException) {
        cps_delete_storage_file($videoFilePath);
        cps_error('Servidor ocupado publicando aula. Tente novamente em alguns segundos.', 503);
    } catch (Throwable $error) {
        cps_delete_storage_file($videoFilePath);
        throw $error;
    }

    $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$lessonId]);
    cps_send_json(cps_lesson($lesson), 201);
}

function cps_save_video_upload(): string
{
    if (!isset($_FILES['video_file']) || ($_FILES['video_file']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return '';
    }

    if ($_FILES['video_file']['error'] !== UPLOAD_ERR_OK) {
        cps_error('Nao foi possivel receber o video.');
    }

    $maxBytes = (int)cps_env('MAX_VIDEO_UPLOAD_BYTES', '209715200');

    if ((int)($_FILES['video_file']['size'] ?? 0) > $maxBytes) {
        cps_error('Video acima do limite permitido de ' . floor($maxBytes / 1024 / 1024) . ' MB.');
    }

    $extension = strtolower(pathinfo($_FILES['video_file']['name'] ?? '', PATHINFO_EXTENSION));

    if (!in_array($extension, ['mp4', 'm4v', 'mov', 'webm'], true)) {
        cps_error('Envie um video em MP4, M4V, MOV ou WEBM.');
    }

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($_FILES['video_file']['tmp_name']) ?: '';

    if ($mime !== '' && !in_array($mime, ['video/mp4', 'video/quicktime', 'video/webm', 'application/octet-stream'], true)) {
        cps_error('Tipo de arquivo de video nao permitido.');
    }

    cps_scan_uploaded_file($_FILES['video_file']['tmp_name']);
    cps_validate_video_dimensions($_FILES['video_file']['tmp_name']);

    $relativeDir = 'private/videos';
    $videoSource = cps_transcode_video_for_playback($_FILES['video_file']['tmp_name']);
    $filename = bin2hex(random_bytes(16)) . '.mp4.enc';
    $relativePath = $relativeDir . '/' . $filename;
    $target = cps_video_storage_driver() === 's3' ? cps_temp_video_path() : cps_storage_path($relativePath);

    try {
        cps_validate_video_dimensions($videoSource);

        if (cps_video_storage_driver() !== 's3') {
            $dir = dirname($target);

            if (!is_dir($dir)) {
                mkdir($dir, 0775, true);
            }
        }

        cps_encrypt_file($videoSource, $target);

        if (cps_video_storage_driver() === 's3') {
            cps_s3_put_object($relativePath, $target);
            @unlink($target);
            return 's3:' . $relativePath;
        }
    } catch (Throwable $error) {
        @unlink($target);
        error_log('[CPS Academy] Video upload encryption failed: ' . $error->getMessage());
        cps_error('Nao foi possivel salvar o video.');
    } finally {
        if ($videoSource !== ($_FILES['video_file']['tmp_name'] ?? '')) {
            @unlink($videoSource);
        }
    }

    return $relativePath;
}

function cps_migrate_uploaded_videos(PDO $pdo): void
{
    cps_each_by_id($pdo, 'id, video_file_path', 'lessons', "video_file_path <> '' AND video_file_path NOT LIKE 'private/%'", [], function (array $lesson) use ($pdo) {
        $oldRelative = (string)$lesson['video_file_path'];
        $oldPath = CPS_PUBLIC_DIR . '/' . str_replace('\\', '/', $oldRelative);

        if (!is_file($oldPath)) {
            return;
        }

        $extension = strtolower(pathinfo($oldPath, PATHINFO_EXTENSION)) ?: 'mp4';
        $newRelative = 'private/videos/' . bin2hex(random_bytes(16)) . '.' . $extension . '.enc';
        $newPath = cps_storage_path($newRelative);
        $newDir = dirname($newPath);

        if (!is_dir($newDir)) {
            mkdir($newDir, 0775, true);
        }

        cps_encrypt_file($oldPath, $newPath);
        $pdo->prepare('UPDATE lessons SET video_file_path = ? WHERE id = ?')->execute([$newRelative, $lesson['id']]);
        @unlink($oldPath);
    });
}

function cps_update_lesson(PDO $pdo, int $id, array $teacher): void
{
    $lesson = cps_fetch_one($pdo, 'SELECT l.* FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = ? AND (c.instructor_id = ? OR l.created_by_id = ?)', [$id, $teacher['id'], $teacher['id']]);

    if (!$lesson) {
        cps_error('Aula nao encontrada.', 404);
    }

    $payload = cps_json_input();
    $pdo->prepare('UPDATE lessons SET caption_pt_text = COALESCE(?, caption_pt_text), caption_en_text = COALESCE(?, caption_en_text), caption_es_text = COALESCE(?, caption_es_text) WHERE id = ?')
        ->execute([
            array_key_exists('caption_pt_text', $payload) ? cps_encrypt_string(cps_clean_text($payload['caption_pt_text'], 'a legenda em portugues', 20000, false, true)) : null,
            array_key_exists('caption_en_text', $payload) ? cps_encrypt_string(cps_clean_text($payload['caption_en_text'], 'a legenda em ingles', 20000, false, true)) : null,
            array_key_exists('caption_es_text', $payload) ? cps_encrypt_string(cps_clean_text($payload['caption_es_text'], 'a legenda em espanhol', 20000, false, true)) : null,
            $id,
        ]);
    cps_send_json(cps_lesson(cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$id])));
}

function cps_update_progress(PDO $pdo, int $lessonId): void
{
    $auth = cps_require_role($pdo, 'student');
    $payload = cps_json_input();
    $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$lessonId]);

    if (!$lesson) {
        cps_error('Aula nao encontrada.', 404);
    }

    $enrollment = cps_fetch_one(
        $pdo,
        'SELECT e.* FROM course_enrollments e JOIN course_modules m ON m.course_id = e.course_id JOIN lessons l ON l.module_id = m.id WHERE e.student_id = ? AND l.id = ?',
        [$auth['user']['id'], $lessonId]
    );

    if (!$enrollment) {
        cps_error('Matricule-se no curso antes de registrar progresso.', 403);
    }

    $watched = isset($payload['watched_seconds']) ? max(0, (int)$payload['watched_seconds']) : 0;
    $completed = array_key_exists('completed', $payload) ? (bool)$payload['completed'] : false;
    $completedAt = $completed ? date('Y-m-d H:i:s') : null;

    try {
        $progress = cps_retry_db(function () use ($pdo, $enrollment, $lessonId, $watched, $completed, $completedAt) {
            $pdo->prepare('INSERT INTO lesson_progress (enrollment_id, lesson_id, watched_seconds, completed, completed_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE watched_seconds = GREATEST(watched_seconds, VALUES(watched_seconds)), completed = VALUES(completed), completed_at = VALUES(completed_at)')
                ->execute([$enrollment['id'], $lessonId, $watched, $completed ? 1 : 0, $completedAt]);
            return cps_fetch_one($pdo, 'SELECT * FROM lesson_progress WHERE enrollment_id = ? AND lesson_id = ?', [$enrollment['id'], $lessonId]);
        });
    } catch (PDOException $error) {
        if ((string)$error->getCode() === '23000' && str_contains($error->getMessage(), 'fk_progress_lesson')) {
            cps_error('A aula foi removida antes de registrar o progresso. Atualize a pagina.', 409);
        }

        throw $error;
    }

    if (!$progress) {
        cps_error('O progresso foi gravado, mas nao pode ser carregado.', 500);
    }

    cps_send_json(['lesson' => cps_lesson($lesson), 'watched_seconds' => (int)$progress['watched_seconds'], 'completed' => (bool)$progress['completed'], 'completed_at' => cps_iso($progress['completed_at']), 'updated_at' => cps_iso($progress['updated_at'])]);
}

function cps_support_tickets(PDO $pdo, array $user, int $limit = 60, int $offset = 0): array
{
    $select = 'SELECT st.*,
        s.email student_email, s.email_cipher student_email_cipher, s.first_name student_first_name, s.last_name student_last_name, s.role student_role, s.avatar_url student_avatar_url,
        a.id assigned_id, a.email assigned_email, a.email_cipher assigned_email_cipher, a.first_name assigned_first_name, a.last_name assigned_last_name, a.role assigned_role, a.avatar_url assigned_avatar_url,
        c.title course_title, c.slug course_slug, c.summary course_summary, c.level course_level, c.duration_hours course_duration_hours, c.cover_image_url course_cover_image_url,
        cat.id course_category_id, cat.name course_category_name, cat.slug course_category_slug, cat.description course_category_description,
        i.id course_instructor_id, i.email course_instructor_email, i.email_cipher course_instructor_email_cipher, i.first_name course_instructor_first_name, i.last_name course_instructor_last_name, i.role course_instructor_role, i.avatar_url course_instructor_avatar_url
        FROM support_tickets st
        JOIN users s ON s.id = st.student_id
        LEFT JOIN users a ON a.id = st.assigned_to_id
        LEFT JOIN courses c ON c.id = st.course_id
        LEFT JOIN categories cat ON cat.id = c.category_id
        LEFT JOIN users i ON i.id = c.instructor_id';

    if ($user['role'] === 'teacher') {
        $rows = cps_fetch_all(
            $pdo,
            $select . ' WHERE st.assigned_to_id = ? OR (st.assigned_to_id IS NULL AND (c.instructor_id = ? OR st.course_id IS NULL)) ORDER BY st.updated_at DESC LIMIT ' . (int)$limit . ' OFFSET ' . (int)$offset,
            [$user['id'], $user['id']]
        );
    } else {
        $rows = cps_fetch_all(
            $pdo,
            $select . ' WHERE st.student_id = ? ORDER BY st.updated_at DESC LIMIT ' . (int)$limit . ' OFFSET ' . (int)$offset,
            [$user['id']]
        );
    }

    $ticketIds = array_map(fn($row) => (int)$row['id'], $rows);
    $messagesByTicket = [];

    if ($ticketIds) {
        $placeholders = implode(', ', array_fill(0, count($ticketIds), '?'));
        $messages = cps_fetch_all(
            $pdo,
            'SELECT sm.*, u.id author_id, u.email author_email, u.email_cipher author_email_cipher, u.first_name author_first_name, u.last_name author_last_name, u.role author_role, u.avatar_url author_avatar_url
            FROM support_messages sm
            JOIN users u ON u.id = sm.author_id
            WHERE sm.ticket_id IN (' . $placeholders . ')
            ORDER BY sm.ticket_id, sm.created_at',
            $ticketIds,
        );

        foreach ($messages as $message) {
            $messagesByTicket[(int)$message['ticket_id']][] = $message;
        }
    }

    return array_map(fn($row) => cps_support_ticket_from_row($row, $messagesByTicket[(int)$row['id']] ?? []), $rows);
}

function cps_support_ticket_from_row(array $ticket, array $messages): array
{
    $course = null;

    if (!empty($ticket['course_id'])) {
        $course = [
            'id' => (int)$ticket['course_id'],
            'title' => $ticket['course_title'],
            'slug' => $ticket['course_slug'],
            'summary' => $ticket['course_summary'],
            'level' => $ticket['course_level'],
            'duration_hours' => (int)$ticket['course_duration_hours'],
            'cover_image_url' => $ticket['course_cover_image_url'] ?? '',
            'category' => [
                'id' => (int)$ticket['course_category_id'],
                'name' => $ticket['course_category_name'],
                'slug' => $ticket['course_category_slug'],
                'description' => $ticket['course_category_description'] ?? '',
            ],
            'instructor' => cps_public_user($ticket, 'course_instructor_'),
            'enrollment_progress' => null,
        ];
    }

    return [
        'id' => (int)$ticket['id'],
        'student' => cps_public_user($ticket, 'student_'),
        'course' => $course,
        'assigned_to' => cps_public_user($ticket, 'assigned_'),
        'subject' => cps_decrypt_string($ticket['subject'] ?? ''),
        'status' => $ticket['status'],
        'messages' => array_map(fn($message) => cps_support_message_row($message), $messages),
        'created_at' => cps_iso($ticket['created_at']),
        'updated_at' => cps_iso($ticket['updated_at']),
    ];
}

function cps_support_ticket_row(PDO $pdo, int $id): ?array
{
    return cps_fetch_one($pdo, 'SELECT * FROM support_tickets WHERE id = ?', [$id]);
}

function cps_support_ticket(PDO $pdo, int $id): array
{
    $ticket = cps_fetch_one($pdo, 'SELECT st.*, s.email student_email, s.email_cipher student_email_cipher, s.first_name student_first_name, s.last_name student_last_name, s.role student_role, s.avatar_url student_avatar_url, a.email assigned_email, a.email_cipher assigned_email_cipher, a.first_name assigned_first_name, a.last_name assigned_last_name, a.role assigned_role, a.avatar_url assigned_avatar_url FROM support_tickets st JOIN users s ON s.id = st.student_id LEFT JOIN users a ON a.id = st.assigned_to_id WHERE st.id = ?', [$id]);
    $course = $ticket['course_id'] ? cps_course_by_id($pdo, (int)$ticket['course_id']) : null;
    $messages = cps_fetch_all($pdo, 'SELECT sm.*, u.id author_id, u.email author_email, u.email_cipher author_email_cipher, u.first_name author_first_name, u.last_name author_last_name, u.role author_role, u.avatar_url author_avatar_url FROM support_messages sm JOIN users u ON u.id = sm.author_id WHERE sm.ticket_id = ? ORDER BY sm.created_at', [$id]);
    return [
        'id' => (int)$ticket['id'],
        'student' => cps_public_user($ticket, 'student_'),
        'course' => $course ? cps_course_list($pdo, $course) : null,
        'assigned_to' => cps_public_user($ticket, 'assigned_'),
        'subject' => cps_decrypt_string($ticket['subject'] ?? ''),
        'status' => $ticket['status'],
        'messages' => array_map(fn($message) => cps_support_message_row($message), $messages),
        'created_at' => cps_iso($ticket['created_at']),
        'updated_at' => cps_iso($ticket['updated_at']),
    ];
}

function cps_support_message(PDO $pdo, int $id): array
{
    $message = cps_fetch_one($pdo, 'SELECT sm.*, u.id author_id, u.email author_email, u.email_cipher author_email_cipher, u.first_name author_first_name, u.last_name author_last_name, u.role author_role, u.avatar_url author_avatar_url FROM support_messages sm JOIN users u ON u.id = sm.author_id WHERE sm.id = ?', [$id]);
    return cps_support_message_row($message);
}

function cps_support_message_row(array $message): array
{
    return [
        'id' => (int)$message['id'],
        'author' => cps_public_user($message, 'author_'),
        'content' => cps_decrypt_string($message['content'] ?? ''),
        'created_at' => cps_iso($message['created_at']),
    ];
}

function cps_iso(?string $value): ?string
{
    if (!$value) {
        return null;
    }

    return date(DATE_ATOM, strtotime($value));
}
