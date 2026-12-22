<?php
declare(strict_types=1);

/**
 * Endpoint Master Kategori & Lokasi
 * GET php/categories.php
 * GET php/categories.php?type=locations
 */

require_once __DIR__ . '/config.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    sendError('Metode tidak diizinkan.', 405);
}

$pdo = getPDO();
$type = $_GET['type'] ?? 'categories';

if ($type === 'locations') {
    $stmt = $pdo->query(
        'SELECT id, nama_lokasi, gedung, lantai, aktif FROM locations WHERE aktif = 1 ORDER BY id ASC'
    );
    $rows = array_map(static function (array $r): array {
        $r['id'] = (int) $r['id'];
        $r['aktif'] = (bool) $r['aktif'];
        return $r;
    }, $stmt->fetchAll());
    sendJson(['ok' => true, 'data' => $rows]);
}

$stmt = $pdo->query(
    'SELECT id, kode, nama_kategori, ikon, aktif FROM categories WHERE aktif = 1 ORDER BY id ASC'
);
$rows = array_map(static function (array $r): array {
    $r['id'] = (int) $r['id'];
    $r['aktif'] = (bool) $r['aktif'];
    return $r;
}, $stmt->fetchAll());

sendJson(['ok' => true, 'data' => $rows]);
