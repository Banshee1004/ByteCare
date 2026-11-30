<?php

require_once __DIR__ . '/bootstrap.php';

require_admin();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = db();

/*
Reglas de validación de clientes (las mismas que aplica js/clientes.js).
Se usan al crear y al editar.
  - Nombre: 3 a 20 caracteres, sin números, máximo 4 espacios.
            Se permiten letras (con tildes y ñ), espacios y . , & ' -
  - Correo: formato nombre@dominio.ext, máximo 30 caracteres, sin espacios.
  - Teléfono: formato 0000-0000 (8 dígitos con guion), sin iniciar en 0.
  - Correo y teléfono no pueden repetirse en otro cliente.
 */
function client_error(string $message, int $status = 422): never
{
    json_response([
        'ok' => false,
        'error' => $message
    ], $status);
}

function validate_client(array $data, PDO $pdo, ?int $excludeId = null): array
{
    // Se quitan los espacios de los extremos y los espacios dobles
    $nombre = preg_replace('/\s+/u', ' ', trim((string) ($data['nombre'] ?? '')));
    $correo = strtolower(trim((string) ($data['correo'] ?? '')));
    $telefono = trim((string) ($data['telefono'] ?? ''));

    if ($nombre === '' || $correo === '' || $telefono === '') {
        client_error('Completa todos los campos antes de guardar.');
    }

    /* Nombre o razón social */
    if (preg_match('/\d/u', $nombre)) {
        client_error('El nombre no puede contener números.');
    }

    if (!preg_match("/^[\\p{L}.,&'\\- ]+$/u", $nombre)) {
        client_error("El nombre solo puede tener letras, espacios y los signos . , & ' -");
    }

    if (!preg_match('/^.{3,20}$/u', $nombre)) {
        client_error('El nombre debe tener entre 3 y 20 caracteres.');
    }

    if (substr_count($nombre, ' ') > 4) {
        client_error('El nombre puede tener como máximo 4 espacios.');
    }

    /* Correo electrónico */
    if (preg_match('/\s/', $correo)) {
        client_error('El correo no puede contener espacios.');
    }

    if (strlen($correo) > 30) {
        client_error('El correo puede tener como máximo 30 caracteres.');
    }

    if (
        !filter_var($correo, FILTER_VALIDATE_EMAIL)
        || !preg_match('/^[a-z0-9._%+\-]+@([a-z0-9\-]+\.)+[a-z]{2,}$/', $correo)
    ) {
        client_error('Introduce un correo válido con dominio completo, por ejemplo nombre@gmail.com.');
    }

    /* Teléfono */
    if (!preg_match('/^\d{4}-\d{4}$/', $telefono)) {
        client_error('El teléfono debe tener el formato 0000-0000 (8 números con guion).');
    }

    if ($telefono[0] === '0') {
        client_error('El teléfono no puede iniciar con 0.');
    }

    /* Correo o teléfono ya registrados en otro cliente */
    $check = $pdo->prepare(
        'SELECT correo, telefono
         FROM clientes
         WHERE (correo = :correo OR telefono = :telefono)
           AND id <> :id
         LIMIT 1'
    );

    $check->execute([
        'correo' => $correo,
        'telefono' => $telefono,
        'id' => $excludeId ?? 0
    ]);

    $existing = $check->fetch();

    if ($existing) {
        if (strtolower($existing['correo']) === $correo) {
            client_error('Ya existe un cliente con ese correo electrónico.', 409);
        }

        client_error('Ya existe un cliente con ese número de teléfono.', 409);
    }

    return [$nombre, $correo, $telefono];
}

/*
Consultar todos los clientes.
 */
if ($method === 'GET') {
    $stmt = $pdo->query(
        'SELECT id, nombre, correo, telefono, creado_en
         FROM clientes
         ORDER BY id DESC'
    );

    json_response([
        'ok' => true,
        'data' => $stmt->fetchAll()
    ]);
}

/*
Crear un cliente.
 */
if ($method === 'POST') {
    require_method(['POST']);

    [$nombre, $correo, $telefono] = validate_client(read_json(), $pdo);

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO clientes (nombre, correo, telefono)
             VALUES (:nombre, :correo, :telefono)'
        );

        $stmt->execute([
            'nombre' => $nombre,
            'correo' => $correo,
            'telefono' => $telefono
        ]);

        $id = (int) $pdo->lastInsertId();

        $get = $pdo->prepare(
            'SELECT id, nombre, correo, telefono, creado_en
             FROM clientes
             WHERE id = :id'
        );

        $get->execute([
            'id' => $id
        ]);

        json_response([
            'ok' => true,
            'data' => $get->fetch()
        ], 201);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            json_response([
                'ok' => false,
                'error' => 'Ya existe un cliente con ese correo o teléfono.'
            ], 409);
        }

        error_log(
            '[ByteCare] Error al crear cliente: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo guardar el cliente.'
        ], 500);
    }
}

/*
Actualizar un cliente existente.
 */
if ($method === 'PUT') {
    $id = positive_int(
        $_GET['id'] ?? null,
        'El identificador del cliente'
    );

    [$nombre, $correo, $telefono] = validate_client(read_json(), $pdo, $id);

    try {
        $stmt = $pdo->prepare(
            'UPDATE clientes
             SET nombre = :nombre,
                 correo = :correo,
                 telefono = :telefono
             WHERE id = :id'
        );

        $stmt->execute([
            'nombre' => $nombre,
            'correo' => $correo,
            'telefono' => $telefono,
            'id' => $id
        ]);

        $get = $pdo->prepare(
            'SELECT id, nombre, correo, telefono, creado_en
             FROM clientes
             WHERE id = :id'
        );

        $get->execute([
            'id' => $id
        ]);

        $client = $get->fetch();

        if (!$client) {
            json_response([
                'ok' => false,
                'error' => 'El cliente no existe.'
            ], 404);
        }

        json_response([
            'ok' => true,
            'data' => $client
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            json_response([
                'ok' => false,
                'error' => 'Ya existe un cliente con ese correo o teléfono.'
            ], 409);
        }

        error_log(
            '[ByteCare] Error al actualizar cliente: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo actualizar el cliente.'
        ], 500);
    }
}

/*
Eliminar un cliente.
 */
if ($method === 'DELETE') {
    $id = positive_int(
        $_GET['id'] ?? null,
        'El identificador del cliente'
    );

    try {
        $stmt = $pdo->prepare(
            'DELETE FROM clientes WHERE id = :id'
        );

        $stmt->execute([
            'id' => $id
        ]);

        if ($stmt->rowCount() < 1) {
            json_response([
                'ok' => false,
                'error' => 'El cliente no existe.'
            ], 404);
        }

        json_response([
            'ok' => true,
            'message' => 'Cliente eliminado.'
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            json_response([
                'ok' => false,
                'error' => 'No se puede eliminar este cliente porque tiene cotizaciones asociadas.'
            ], 409);
        }

        error_log(
            '[ByteCare] Error al eliminar cliente: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo eliminar el cliente.'
        ], 500);
    }
}

/*
Método HTTP no admitido.
 */
header('Allow: GET, POST, PUT, DELETE');

json_response([
    'ok' => false,
    'error' => 'Método no permitido.'
], 405);