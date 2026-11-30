<?php

declare(strict_types=1);

require_once __DIR__ . '/config.php';

/*
Zona horaria de Panamá: el servidor de InfinityFree usa otra zona,
y sin esto las cotizaciones hechas de noche quedarían con la fecha del día siguiente.
 */
date_default_timezone_set('America/Panama');

/*
InfinityFree (plan gratuito) bloquea los métodos PUT y DELETE.
El frontend los envía como POST con ?_method=PUT o ?_method=DELETE,
y aquí se restaura el método original para que cada archivo funcione igual.
 */
if (
    ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST'
    && isset($_GET['_method'])
    && in_array(strtoupper((string) $_GET['_method']), ['PUT', 'DELETE'], true)
) {
    $_SERVER['REQUEST_METHOD'] = strtoupper((string) $_GET['_method']);
}

/*
Indica si un valor de config.php sigue vacío o con el texto de ejemplo.
 */
function config_missing(string $value): bool
{
    return trim($value) === '' || str_starts_with($value, 'PON_AQUI');
}

/*
Encabezados comunes de la API.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');

/*
Configuración e inicio de sesión.
 */
if (session_status() !== PHP_SESSION_ACTIVE) {
    ini_set('session.use_strict_mode', '1');

    $isHttps = (
        isset($_SERVER['HTTPS'])
        && $_SERVER['HTTPS'] !== ''
        && strtolower((string) $_SERVER['HTTPS']) !== 'off'
    );

    session_name('bytecare_session');

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax'
    ]);

    session_start();
}

/*
Envía una respuesta JSON y finaliza la ejecución.
 */
function json_response(array $payload, int $status = 200): never
{
    http_response_code($status);

    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );

    exit;
}

/*
Comprueba si el método HTTP está permitido.
 */
function require_method(array $allowed): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if (!in_array($method, $allowed, true)) {
        header('Allow: ' . implode(', ', $allowed));

        json_response([
            'ok' => false,
            'error' => 'Método no permitido.'
        ], 405);
    }
}

/*
Lee y valida el cuerpo JSON de la solicitud.
 */
function read_json(): array
{
    $raw = file_get_contents('php://input');

    $data = json_decode($raw ?: '{}', true);

    if (!is_array($data)) {
        json_response([
            'ok' => false,
            'error' => 'El cuerpo de la solicitud no contiene JSON válido.'
        ], 400);
    }

    return $data;
}

/*
Exige que exista una sesión de administrador.
 */
function require_admin(): void
{
    if (empty($_SESSION['bytecare_admin'])) {
        json_response([
            'ok' => false,
            'error' => 'La sesión no está iniciada. Entra al panel de ByteCare.'
        ], 401);
    }
}

/*
Abre una conexión reutilizable con MySQL mediante PDO.
 */
function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    if (config_missing(DB_PASS)) {
        json_response([
            'ok' => false,
            'error' => 'Falta configurar la contraseña de MySQL en api/config.php.'
        ], 503);
    }

    try {
        $dsn = (
            'mysql:host=' . DB_HOST
            . ';dbname=' . DB_NAME
            . ';charset=utf8mb4'
        );

        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]);

        return $pdo;
    } catch (Throwable $error) {
        error_log(
            '[ByteCare] No se pudo conectar a MySQL: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo conectar con MySQL. Revisa el host, el nombre de la base de datos, el usuario y la contraseña en api/config.php.'
        ], 503);
    }
}

/*
Valida un campo de texto obligatorio y su longitud máxima.
 */
function required_text(
    mixed $value,
    string $label,
    int $maxLength
): string {
    $text = trim((string) ($value ?? ''));

    if ($text === '') {
        json_response([
            'ok' => false,
            'error' => "El campo {$label} es obligatorio."
        ], 422);
    }

    $length = function_exists('mb_strlen')
        ? mb_strlen($text, 'UTF-8')
        : strlen($text);

    if ($length > $maxLength) {
        json_response([
            'ok' => false,
            'error' => "El campo {$label} no puede superar {$maxLength} caracteres."
        ], 422);
    }

    return $text;
}

/*
Valida un entero positivo.
 */
function positive_int(mixed $value, string $label): int
{
    $validated = filter_var($value, FILTER_VALIDATE_INT);

    if ($validated === false || $validated < 1) {
        json_response([
            'ok' => false,
            'error' => "{$label} debe ser un entero mayor que cero."
        ], 422);
    }

    return (int) $validated;
}