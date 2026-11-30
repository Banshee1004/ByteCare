<?php

require_once __DIR__ . '/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

/*
Inicio de sesión.
 */
if ($method === 'POST') {
    $data = read_json();

    $username = trim((string) ($data['username'] ?? ''));
    $password = (string) ($data['password'] ?? '');

    /*
    Antes, una contraseña de un solo espacio (' ') pasaba esta comprobación
    y cualquiera podía entrar escribiendo un espacio. Ahora se exige una
    contraseña real de al menos 8 caracteres.
     */
    if (config_missing(ADMIN_PASSWORD) || strlen(trim(ADMIN_PASSWORD)) < 8) {
        json_response([
            'ok' => false,
            'error' => 'Configura en api/config.php una contraseña de administración propia de al menos 8 caracteres.'
        ], 503);
    }

    if (
        !hash_equals(ADMIN_USERNAME, $username)
        || !hash_equals(ADMIN_PASSWORD, $password)
    ) {
        usleep(300000);

        json_response([
            'ok' => false,
            'error' => 'Usuario o contraseña incorrectos.'
        ], 401);
    }

    session_regenerate_id(true);

    $_SESSION['bytecare_admin'] = true;
    $_SESSION['bytecare_login_at'] = time();

    json_response([
        'ok' => true,
        'message' => 'Sesión iniciada.'
    ]);
}

/*
Cierre de sesión.
 */
if ($method === 'DELETE') {
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'] ?? '',
            (bool) $params['secure'],
            (bool) $params['httponly']
        );
    }

    session_destroy();

    json_response([
        'ok' => true,
        'message' => 'Sesión cerrada.'
    ]);
}

/*
Método HTTP no admitido.
 */
header('Allow: POST, DELETE');

json_response([
    'ok' => false,
    'error' => 'Método no permitido.'
], 405);