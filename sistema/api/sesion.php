<?php

require_once __DIR__ . '/bootstrap.php';

require_method(['GET']);

json_response([
    'ok' => true,
    'authenticated' => !empty($_SESSION['bytecare_admin'])
]);