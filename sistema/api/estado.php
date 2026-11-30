<?php
/*
 * Diagnóstico de la conexión y de la estructura de la base de datos.
 *
 *   api/estado.php            -> público: conexión y tablas (sin datos sensibles)
 *   api/estado.php?detalle=1  -> requiere sesión de administrador: columnas,
 *                                restricciones, cantidad de filas y recomendación
 *                                sobre qué SQL ejecutar.
 */

require_once __DIR__ . '/bootstrap.php';

require_method(['GET']);

$required = ['clientes', 'servicios', 'cotizaciones', 'detalle_cotizacion'];

try {
    $pdo = db();

    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $present = array_values(array_intersect($required, $tables));
    $missing = array_values(array_diff($required, $tables));

    /*
    Qué versión del esquema hay instalada:
      - "vacia":     no existe ninguna de las cuatro tablas -> ejecutar ByteCare.sql
      - "parcial":   existen algunas -> revisar a mano, no ejecutar nada a ciegas
      - "corregida": tablas creadas con ByteCare.sql (tiene uq_clientes_correo)
      - "anterior":  tablas creadas con el SQL anterior (sin esas restricciones)
     */
    $constraints = $pdo->query(
        "SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE
         FROM information_schema.TABLE_CONSTRAINTS
         WHERE TABLE_SCHEMA = DATABASE()
         ORDER BY TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME"
    )->fetchAll();

    $constraintNames = array_column($constraints, 'CONSTRAINT_NAME');

    if (count($present) === 0) {
        $version = 'vacia';
        $recomendacion = 'La base está vacía: ejecuta ByteCare.sql completo en phpMyAdmin (una sola vez).';
    } elseif ($missing) {
        $version = 'parcial';
        $recomendacion = 'Hay tablas incompletas (faltan: ' . implode(', ', $missing)
            . '). No ejecutes ByteCare.sql completo: revisa la estructura antes de continuar.';
    } elseif (in_array('uq_clientes_correo', $constraintNames, true)) {
        $version = 'corregida';
        $recomendacion = 'Las tablas ya fueron creadas con ByteCare.sql. No hace falta ejecutar ningún SQL.';
    } else {
        $version = 'anterior';
        $recomendacion = 'Las tablas existen pero con la estructura anterior. El sistema puede funcionar así; '
            . 'si se quiere la estructura corregida, se debe aplicar una migración (no ByteCare.sql).';
    }

    $payload = [
        'ok' => !$missing,
        'conexion' => 'establecida',
        'base_de_datos' => DB_NAME,
        'tablas_presentes' => $present,
        'tablas_faltantes' => $missing,
        'version_esquema' => $version,
        'recomendacion' => $recomendacion
    ];

    /*
    Detalle técnico solo para el administrador.
     */
    if (!empty($_GET['detalle'])) {
        require_admin();

        $columns = $pdo->query(
            "SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
             FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME IN ('clientes', 'servicios', 'cotizaciones', 'detalle_cotizacion')
             ORDER BY TABLE_NAME, ORDINAL_POSITION"
        )->fetchAll();

        $estructura = [];
        foreach ($columns as $col) {
            $estructura[$col['TABLE_NAME']]['columnas'][] = $col['COLUMN_NAME'] . ' ' . $col['COLUMN_TYPE']
                . ($col['IS_NULLABLE'] === 'NO' ? ' NOT NULL' : '')
                . ($col['COLUMN_KEY'] !== '' ? ' [' . $col['COLUMN_KEY'] . ']' : '');
        }
        foreach ($constraints as $c) {
            $estructura[$c['TABLE_NAME']]['restricciones'][] = $c['CONSTRAINT_TYPE'] . ' ' . $c['CONSTRAINT_NAME'];
        }
        foreach ($present as $table) {
            // Los nombres vienen de la lista fija $required, no del usuario
            $estructura[$table]['filas'] = (int) $pdo->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn();
        }

        $payload['estructura'] = $estructura;
        $payload['servidor'] = [
            'php' => PHP_VERSION,
            'mysql' => $pdo->query('SELECT VERSION()')->fetchColumn(),
            'fecha_servidor_panama' => date('Y-m-d H:i:s')
        ];
    }

    json_response($payload, $missing ? 409 : 200);
} catch (Throwable $error) {
    error_log('[ByteCare] Error en prueba de conexión: ' . $error->getMessage());

    json_response([
        'ok' => false,
        'error' => 'No se pudo comprobar la conexión o el esquema de MySQL.'
    ], 500);
}
