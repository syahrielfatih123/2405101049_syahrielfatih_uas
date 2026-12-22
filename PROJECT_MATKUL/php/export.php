<?php
declare(strict_types=1);

/**
 * Endpoint Ekspor Database JSON (Khusus Admin)
 * GET php/export.php
 */

require_once __DIR__ . '/config.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    sendError('Metode tidak diizinkan.', 405);
}

$pdo = getPDO();
requireAdmin($pdo);

$tables = [
    'admins' => 'SELECT id, username, nama_lengkap, role, aktif, created_at, updated_at FROM admins ORDER BY id ASC',
    'categories' => 'SELECT * FROM categories ORDER BY id ASC',
    'locations' => 'SELECT * FROM locations ORDER BY id ASC',
    'reporters' => 'SELECT * FROM reporters ORDER BY id ASC',
    'reports' => 'SELECT * FROM reports ORDER BY id ASC',
    'claims' => 'SELECT * FROM claims ORDER BY id ASC',
    'status_logs' => 'SELECT * FROM status_logs ORDER BY id ASC',
];

$snapshot = [];
foreach ($tables as $name => $sql) {
    $snapshot[$name] = $pdo->query($sql)->fetchAll();
}

sendJson([
    'ok' => true,
    'database' => DB_NAME,
    'version' => 1,
    'engine' => 'PHP + MySQL (PDO)',
    'exported_at' => gmdate('c'),
    'tables' => $snapshot,
]);
