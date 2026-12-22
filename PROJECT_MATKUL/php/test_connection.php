<?php
declare(strict_types=1);

/**
 * Utilitas Pengujian Koneksi Database MySQL (PDO)
 * Buka http://localhost/.../php/test_connection.php untuk memeriksa koneksi & tabel.
 */

require_once __DIR__ . '/config.php';

$pdo = getPDO();
$requiredTables = [
    'admins',
    'categories',
    'locations',
    'reporters',
    'reports',
    'claims',
    'status_logs',
];

$counts = [];
$missing = [];

foreach ($requiredTables as $table) {
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_name = ?'
    );
    $stmt->execute([DB_NAME, $table]);
    $exists = (int) $stmt->fetchColumn() > 0;
    if ($exists) {
        $counts[$table] = (int) $pdo->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn();
    } else {
        $missing[] = $table;
    }
}

sendJson([
    'ok' => count($missing) === 0,
    'engine' => 'PHP + MySQL (PDO)',
    'database' => DB_NAME,
    'host' => DB_HOST,
    'tables_count' => $counts,
    'missing_tables' => $missing,
    'message' => count($missing) === 0
        ? 'Koneksi MySQL dan seluruh 7 tabel database siap digunakan.'
        : 'Terhubung ke MySQL, namun beberapa tabel belum ada. Impor database/schema.sql dan database/seed.sql.',
], count($missing) === 0 ? 200 : 500);
