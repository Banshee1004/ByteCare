<?php

require_once __DIR__ . '/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

/*
Consultar el catálogo público.
 */
if ($method === 'GET') {
    try {
        $stmt = db()->query(
            'SELECT id, nombre, precio
             FROM servicios
             ORDER BY id ASC'
        );

        json_response([
            'ok' => true,
            'data' => $stmt->fetchAll()
        ]);
    } catch (Throwable $error) {
        error_log(
            '[ByteCare] Error al consultar servicios: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No fue posible consultar el catálogo de servicios.'
        ], 500);
    }
}

/*
Las operaciones restantes requieren autenticación.
 */
require_admin();

$pdo = db();

/*
Crear o actualizar un servicio.
 */
if ($method === 'POST' || $method === 'PUT') {
    $data = read_json();

    $id = $method === 'PUT'
        ? positive_int(
            $_GET['id'] ?? null,
            'El identificador del servicio'
        )
        : null;

    $nombre = required_text(
        $data['nombre'] ?? '',
        'nombre del servicio',
        120
    );

    /*
    Misma restricción que el nombre del cliente (ver js/servicios-admin.js):
    sin números, máximo 4 espacios, letras, espacios y . , & ' -
    Máximo 30 caracteres (los servicios del enunciado tienen hasta 27).
     */
    $nombre = preg_replace('/\s+/u', ' ', $nombre);

    if (preg_match('/\d/u', $nombre)) {
        json_response(['ok' => false, 'error' => 'El nombre del servicio no puede contener números.'], 422);
    }

    if (!preg_match("/^[\\p{L}.,&'\\- ]+$/u", $nombre)) {
        json_response(['ok' => false, 'error' => "El nombre solo puede tener letras, espacios y los signos . , & ' -"], 422);
    }

    if (!preg_match('/^.{3,30}$/u', $nombre)) {
        json_response(['ok' => false, 'error' => 'El nombre del servicio debe tener entre 3 y 30 caracteres.'], 422);
    }

    if (substr_count($nombre, ' ') > 4) {
        json_response(['ok' => false, 'error' => 'El nombre del servicio puede tener como máximo 4 espacios.'], 422);
    }

    $rawPrice = trim((string) ($data['precio'] ?? ''));

    if (!preg_match('/^\d{1,8}(?:\.\d{1,2})?$/', $rawPrice)) {
        json_response([
            'ok' => false,
            'error' => 'Introduce un precio válido con hasta dos decimales y sin valores negativos.'
        ], 422);
    }

    $price = number_format(
        (float) $rawPrice,
        2,
        '.',
        ''
    );

    try {
        /*
        Evita nombres duplicados.
         */
        $duplicateSql = '
            SELECT id
            FROM servicios
            WHERE LOWER(nombre) = LOWER(:nombre)
        ';

        if ($id !== null) {
            $duplicateSql .= ' AND id <> :id';
        }

        $duplicateSql .= ' LIMIT 1';

        $duplicate = $pdo->prepare($duplicateSql);

        $duplicateArgs = [
            'nombre' => $nombre
        ];

        if ($id !== null) {
            $duplicateArgs['id'] = $id;
        }

        $duplicate->execute($duplicateArgs);

        if ($duplicate->fetch()) {
            json_response([
                'ok' => false,
                'error' => 'Ya existe un servicio con ese nombre.'
            ], 409);
        }

        /*
        Inserta un servicio nuevo.
         */
        if ($method === 'POST') {
            $stmt = $pdo->prepare(
                'INSERT INTO servicios (nombre, precio)
                 VALUES (:nombre, :precio)'
            );

            $stmt->execute([
                'nombre' => $nombre,
                'precio' => $price
            ]);

            $id = (int) $pdo->lastInsertId();
        } else {
            /*
            Actualiza un servicio existente.
             */
            $exists = $pdo->prepare(
                'SELECT id FROM servicios WHERE id = :id'
            );

            $exists->execute([
                'id' => $id
            ]);

            if (!$exists->fetch()) {
                json_response([
                    'ok' => false,
                    'error' => 'El servicio no existe.'
                ], 404);
            }

            $stmt = $pdo->prepare(
                'UPDATE servicios
                 SET nombre = :nombre,
                     precio = :precio
                 WHERE id = :id'
            );

            $stmt->execute([
                'nombre' => $nombre,
                'precio' => $price,
                'id' => $id
            ]);
        }

        /*
        Devuelve el registro guardado.
         */
        $get = $pdo->prepare(
            'SELECT id, nombre, precio
             FROM servicios
             WHERE id = :id'
        );

        $get->execute([
            'id' => $id
        ]);

        json_response([
            'ok' => true,
            'data' => $get->fetch()
        ], $method === 'POST' ? 201 : 200);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            json_response([
                'ok' => false,
                'error' => 'No se pudo guardar el servicio debido a una restricción de la base de datos.'
            ], 409);
        }

        error_log(
            '[ByteCare] Error al guardar servicio: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo guardar el servicio.'
        ], 500);
    }
}

/*
Eliminar un servicio.
 */
if ($method === 'DELETE') {
    $id = positive_int(
        $_GET['id'] ?? null,
        'El identificador del servicio'
    );

    try {
        $stmt = $pdo->prepare(
            'DELETE FROM servicios WHERE id = :id'
        );

        $stmt->execute([
            'id' => $id
        ]);

        if ($stmt->rowCount() < 1) {
            json_response([
                'ok' => false,
                'error' => 'El servicio no existe.'
            ], 404);
        }

        json_response([
            'ok' => true,
            'message' => 'Servicio eliminado.'
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            json_response([
                'ok' => false,
                'error' => 'No se puede eliminar este servicio porque ya aparece en una cotización.'
            ], 409);
        }

        error_log(
            '[ByteCare] Error al eliminar servicio: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo eliminar el servicio.'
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