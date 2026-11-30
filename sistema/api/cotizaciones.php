<?php

require_once __DIR__ . '/bootstrap.php';

require_admin();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = db();

/*
Obtiene los datos principales de una cotización.
 */
function fetch_quote(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT
            q.id,
            q.codigo,
            q.cliente_id,
            c.nombre AS cliente,
            q.fecha,
            q.subtotal,
            q.impuesto,
            q.total
         FROM cotizaciones q
         INNER JOIN clientes c ON c.id = q.cliente_id
         WHERE q.id = :id'
    );

    $stmt->execute([
        'id' => $id
    ]);

    $quote = $stmt->fetch();

    return $quote ?: null;
}

/*
Obtiene las líneas de detalle de una cotización.
 */
function fetch_quote_details(PDO $pdo, int $id): array
{
    $stmt = $pdo->prepare(
        'SELECT
            d.id,
            d.servicio_id,
            s.nombre AS servicio_nombre,
            d.cantidad,
            d.precio_unitario,
            d.importe
         FROM detalle_cotizacion d
         INNER JOIN servicios s ON s.id = d.servicio_id
         WHERE d.cotizacion_id = :id
         ORDER BY d.id'
    );

    $stmt->execute([
        'id' => $id
    ]);

    return $stmt->fetchAll();
}

/*
Valida los servicios solicitados y calcula los importes.
 */
function build_items(PDO $pdo, mixed $rawItems): array
{
    if (!is_array($rawItems) || count($rawItems) < 1) {
        json_response([
            'ok' => false,
            'error' => 'Selecciona al menos un servicio.'
        ], 422);
    }

    if (count($rawItems) > 30) {
        json_response([
            'ok' => false,
            'error' => 'Una cotización no puede contener más de 30 líneas.'
        ], 422);
    }

    $quantities = [];

    foreach ($rawItems as $raw) {
        if (!is_array($raw)) {
            json_response([
                'ok' => false,
                'error' => 'El detalle de la cotización contiene un elemento no válido.'
            ], 422);
        }

        $serviceId = positive_int(
            $raw['servicio_id'] ?? null,
            'El identificador del servicio'
        );

        $quantity = positive_int(
            $raw['cantidad'] ?? null,
            'La cantidad'
        );

        if ($quantity > 1000) {
            json_response([
                'ok' => false,
                'error' => 'La cantidad máxima por servicio es 1000.'
            ], 422);
        }

        $quantities[$serviceId] = (
            ($quantities[$serviceId] ?? 0) + $quantity
        );

        if ($quantities[$serviceId] > 1000) {
            json_response([
                'ok' => false,
                'error' => 'La cantidad máxima por servicio es 1000.'
            ], 422);
        }
    }

    $items = [];
    $subtotalCents = 0;

    foreach ($quantities as $serviceId => $quantity) {
        $stmt = $pdo->prepare(
            'SELECT id, nombre, precio
             FROM servicios
             WHERE id = :id'
        );

        $stmt->execute([
            'id' => $serviceId
        ]);

        $service = $stmt->fetch();

        if (!$service) {
            json_response([
                'ok' => false,
                'error' => 'Uno de los servicios seleccionados ya no existe en el catálogo. Actualiza la página e inténtalo de nuevo.'
            ], 422);
        }

        /*
        Se usan centésimas para evitar acumular errores
        de precisión en los cálculos monetarios.
         */
        $priceCents = (int) round(
            ((float) $service['precio']) * 100,
            0,
            PHP_ROUND_HALF_UP
        );

        $lineCents = $priceCents * $quantity;
        $subtotalCents += $lineCents;

        $items[] = [
            'servicio_id' => (int) $service['id'],
            'nombre' => $service['nombre'],
            'cantidad' => $quantity,
            'precio_unitario' => number_format(
                $priceCents / 100,
                2,
                '.',
                ''
            ),
            'importe' => number_format(
                $lineCents / 100,
                2,
                '.',
                ''
            )
        ];
    }

    $taxCents = (int) round(
        $subtotalCents * 0.08,
        0,
        PHP_ROUND_HALF_UP
    );

    return [
        'items' => $items,
        'subtotal' => number_format(
            $subtotalCents / 100,
            2,
            '.',
            ''
        ),
        'impuesto' => number_format(
            $taxCents / 100,
            2,
            '.',
            ''
        ),
        'total' => number_format(
            ($subtotalCents + $taxCents) / 100,
            2,
            '.',
            ''
        )
    ];
}

/*
Comprueba que el cliente seleccionado exista.
 */
function require_client(PDO $pdo, mixed $rawId): int
{
    $clientId = positive_int(
        $rawId,
        'El identificador del cliente'
    );

    $stmt = $pdo->prepare(
        'SELECT id FROM clientes WHERE id = :id'
    );

    $stmt->execute([
        'id' => $clientId
    ]);

    if (!$stmt->fetch()) {
        json_response([
            'ok' => false,
            'error' => 'El cliente seleccionado no existe.'
        ], 422);
    }

    return $clientId;
}

/*
Inserta las líneas de detalle de una cotización.
 */
function insert_quote_details(
    PDO $pdo,
    int $quoteId,
    array $items
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO detalle_cotizacion (
            cotizacion_id,
            servicio_id,
            cantidad,
            precio_unitario,
            importe
         ) VALUES (
            :cotizacion_id,
            :servicio_id,
            :cantidad,
            :precio_unitario,
            :importe
         )'
    );

    foreach ($items as $item) {
        $stmt->execute([
            'cotizacion_id' => $quoteId,
            'servicio_id' => $item['servicio_id'],
            'cantidad' => $item['cantidad'],
            'precio_unitario' => $item['precio_unitario'],
            'importe' => $item['importe']
        ]);
    }
}

/*
Consultar una cotización o listar cotizaciones con filtros.
 */
if ($method === 'GET') {
    if (isset($_GET['id'])) {
        $id = positive_int(
            $_GET['id'],
            'El identificador de la cotización'
        );

        $quote = fetch_quote($pdo, $id);

        if (!$quote) {
            json_response([
                'ok' => false,
                'error' => 'La cotización no existe.'
            ], 404);
        }

        json_response([
            'ok' => true,
            'data' => [
                'cotizacion' => $quote,
                'detalles' => fetch_quote_details($pdo, $id)
            ]
        ]);
    }

    $where = [];
    $params = [];

    $dateConditions = [
        'desde' => 'q.fecha >= :desde',
        'hasta' => 'q.fecha <= :hasta'
    ];

    foreach ($dateConditions as $key => $condition) {
        if (isset($_GET[$key]) && $_GET[$key] !== '') {
            $value = (string) $_GET[$key];

            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
                json_response([
                    'ok' => false,
                    'error' => 'Las fechas deben tener formato AAAA-MM-DD.'
                ], 422);
            }

            $where[] = $condition;
            $params[$key] = $value;
        }
    }

    if (!empty($_GET['cliente_id'])) {
        $where[] = 'q.cliente_id = :cliente_id';

        $params['cliente_id'] = positive_int(
            $_GET['cliente_id'],
            'El identificador del cliente'
        );
    }

    if (
        !empty($_GET['desde'])
        && !empty($_GET['hasta'])
        && $_GET['desde'] > $_GET['hasta']
    ) {
        json_response([
            'ok' => false,
            'error' => 'La fecha inicial no puede ser posterior a la fecha final.'
        ], 422);
    }

    $sql = '
        SELECT
            q.id,
            q.codigo,
            q.cliente_id,
            c.nombre AS cliente,
            q.fecha,
            q.subtotal,
            q.impuesto,
            q.total
        FROM cotizaciones q
        INNER JOIN clientes c ON c.id = q.cliente_id
    ';

    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }

    $sql .= ' ORDER BY q.fecha DESC, q.id DESC LIMIT 1000';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    json_response([
        'ok' => true,
        'data' => $stmt->fetchAll()
    ]);
}

/*
Crear una cotización.
 */
if ($method === 'POST') {
    $data = read_json();

    $clientId = require_client(
        $pdo,
        $data['cliente_id'] ?? null
    );

    $calculated = build_items(
        $pdo,
        $data['items'] ?? null
    );

    try {
        $pdo->beginTransaction();

        /*
        Genera un código y comprueba si ya existe.
         */
        $code = '';

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $code = 'BC-' . date('ymd') . '-'
                . strtoupper(bin2hex(random_bytes(3)));

            $check = $pdo->prepare(
                'SELECT id
                 FROM cotizaciones
                 WHERE codigo = :codigo'
            );

            $check->execute([
                'codigo' => $code
            ]);

            if (!$check->fetch()) {
                break;
            }

            $code = '';
        }

        if ($code === '') {
            throw new RuntimeException(
                'No se pudo generar un código de cotización único.'
            );
        }

        $stmt = $pdo->prepare(
            'INSERT INTO cotizaciones (
                codigo,
                cliente_id,
                fecha,
                subtotal,
                impuesto,
                total
             ) VALUES (
                :codigo,
                :cliente_id,
                :fecha,
                :subtotal,
                :impuesto,
                :total
             )'
        );

        $stmt->execute([
            'codigo' => $code,
            'cliente_id' => $clientId,
            'fecha' => date('Y-m-d'),
            'subtotal' => $calculated['subtotal'],
            'impuesto' => $calculated['impuesto'],
            'total' => $calculated['total']
        ]);

        $quoteId = (int) $pdo->lastInsertId();

        insert_quote_details(
            $pdo,
            $quoteId,
            $calculated['items']
        );

        $pdo->commit();

        json_response([
            'ok' => true,
            'data' => [
                'cotizacion' => fetch_quote($pdo, $quoteId),
                'detalles' => fetch_quote_details($pdo, $quoteId)
            ]
        ], 201);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        error_log(
            '[ByteCare] Error al crear cotización: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo guardar la cotización. Comprueba los datos e inténtalo de nuevo.'
        ], 500);
    }
}

/*
Actualizar una cotización existente.
 */
if ($method === 'PUT') {
    $id = positive_int(
        $_GET['id'] ?? null,
        'El identificador de la cotización'
    );

    if (!fetch_quote($pdo, $id)) {
        json_response([
            'ok' => false,
            'error' => 'La cotización no existe.'
        ], 404);
    }

    $data = read_json();

    $clientId = require_client(
        $pdo,
        $data['cliente_id'] ?? null
    );

    $calculated = build_items(
        $pdo,
        $data['items'] ?? null
    );

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'UPDATE cotizaciones
             SET cliente_id = :cliente_id,
                 subtotal = :subtotal,
                 impuesto = :impuesto,
                 total = :total
             WHERE id = :id'
        );

        $stmt->execute([
            'cliente_id' => $clientId,
            'subtotal' => $calculated['subtotal'],
            'impuesto' => $calculated['impuesto'],
            'total' => $calculated['total'],
            'id' => $id
        ]);

        $remove = $pdo->prepare(
            'DELETE FROM detalle_cotizacion
             WHERE cotizacion_id = :id'
        );

        $remove->execute([
            'id' => $id
        ]);

        insert_quote_details(
            $pdo,
            $id,
            $calculated['items']
        );

        $pdo->commit();

        json_response([
            'ok' => true,
            'data' => [
                'cotizacion' => fetch_quote($pdo, $id),
                'detalles' => fetch_quote_details($pdo, $id)
            ]
        ]);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        error_log(
            '[ByteCare] Error al actualizar cotización: '
            . $error->getMessage()
        );

        json_response([
            'ok' => false,
            'error' => 'No se pudo actualizar la cotización. Comprueba los datos e inténtalo de nuevo.'
        ], 500);
    }
}

/*
Eliminar una cotización.
 */
if ($method === 'DELETE') {
    $id = positive_int(
        $_GET['id'] ?? null,
        'El identificador de la cotización'
    );

    $stmt = $pdo->prepare(
        'DELETE FROM cotizaciones WHERE id = :id'
    );

    $stmt->execute([
        'id' => $id
    ]);

    if ($stmt->rowCount() < 1) {
        json_response([
            'ok' => false,
            'error' => 'La cotización no existe.'
        ], 404);
    }

    json_response([
        'ok' => true,
        'message' => 'Cotización eliminada.'
    ]);
}

/*
Método HTTP no admitido.
 */
header('Allow: GET, POST, PUT, DELETE');

json_response([
    'ok' => false,
    'error' => 'Método no permitido.'
], 405);