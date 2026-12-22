<?php
declare(strict_types=1);

/**
 * Endpoint CRUD Laporan Barang Hilang & Temuan
 * GET    php/reports.php                 (daftar publik berstatus Aktif)
 * GET    php/reports.php?id=1            (detail publik atau admin dengan &secret=1)
 * GET    php/reports.php?mode=admin      (dashboard admin: statistik + semua laporan)
 * POST   php/reports.php                 (buat laporan baru / action=update_status / action=delete)
 * PATCH  php/reports.php                 (perbarui status laporan - admin)
 * DELETE php/reports.php?id=1            (hapus laporan - admin)
 */

require_once __DIR__ . '/config.php';

const REPORT_BASE_SQL = '
    SELECT
        r.id,
        r.kode_laporan,
        r.jenis,
        r.nama_barang,
        r.category_id,
        c.nama_kategori AS kategori,
        c.ikon AS ikon_kategori,
        r.location_id,
        l.nama_lokasi AS lokasi,
        r.reporter_id,
        p.nama AS pelapor,
        p.kontak AS kontak_pelapor,
        r.tanggal_kejadian,
        r.deskripsi,
        r.ciri_khusus,
        r.lokasi_penyimpanan,
        r.foto,
        r.status,
        r.verified_by,
        a.nama_lengkap AS diverifikasi_oleh,
        r.created_at,
        r.updated_at
    FROM reports r
    JOIN categories c ON c.id = r.category_id
    JOIN locations l ON l.id = r.location_id
    JOIN reporters p ON p.id = r.reporter_id
    LEFT JOIN admins a ON a.id = r.verified_by
';

function fetchClaimsGrouped(PDO $pdo, array $reportIds): array
{
    if (!$reportIds) {
        return [];
    }
    $placeholders = implode(',', array_fill(0, count($reportIds), '?'));
    $stmt = $pdo->prepare(
        "SELECT * FROM claims WHERE report_id IN ($placeholders) ORDER BY id DESC"
    );
    $stmt->execute($reportIds);
    $grouped = [];
    foreach ($stmt->fetchAll() as $row) {
        $grouped[(int) $row['report_id']][] = $row;
    }
    return $grouped;
}

function fetchLogsGrouped(PDO $pdo, array $reportIds): array
{
    if (!$reportIds) {
        return [];
    }
    $placeholders = implode(',', array_fill(0, count($reportIds), '?'));
    $stmt = $pdo->prepare(
        "SELECT * FROM status_logs WHERE report_id IN ($placeholders) ORDER BY id DESC"
    );
    $stmt->execute($reportIds);
    $grouped = [];
    foreach ($stmt->fetchAll() as $row) {
        $grouped[(int) $row['report_id']][] = $row;
    }
    return $grouped;
}

function fetchSingleReport(PDO $pdo, int $id, bool $includeSecret): ?array
{
    $stmt = $pdo->prepare(REPORT_BASE_SQL . ' WHERE r.id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $claims = fetchClaimsGrouped($pdo, [$id])[$id] ?? [];
    $logs = $includeSecret ? (fetchLogsGrouped($pdo, [$id])[$id] ?? []) : [];
    return formatReportRow($row, $claims, $logs, $includeSecret);
}

$pdo = getPDO();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$body = in_array($method, ['POST', 'PATCH', 'PUT', 'DELETE'], true)
    ? array_merge($_POST, readJsonInput())
    : [];
$action = $body['action'] ?? ($_GET['action'] ?? '');

// ============================================================
// GET: Detail, Dashboard Admin, atau Daftar Publik
// ============================================================
if ($method === 'GET') {
    if (isset($_GET['id'])) {
        $id = (int) $_GET['id'];
        $includeSecret = ($_GET['secret'] ?? '0') === '1';
        if ($includeSecret) {
            requireAdmin($pdo);
        }
        $report = fetchSingleReport($pdo, $id, $includeSecret);
        if (!$report) {
            sendError('Laporan tidak ditemukan.', 404);
        }
        sendJson(['ok' => true, 'data' => $report]);
    }

    if (($_GET['mode'] ?? '') === 'admin') {
        requireAdmin($pdo);
        $rows = $pdo->query(REPORT_BASE_SQL . ' ORDER BY r.id DESC')->fetchAll();
        $ids = array_map(static fn($r) => (int) $r['id'], $rows);
        $claimsMap = fetchClaimsGrouped($pdo, $ids);
        $logsMap = fetchLogsGrouped($pdo, $ids);

        $reports = array_map(
            static fn($r) => formatReportRow(
                $r,
                $claimsMap[(int) $r['id']] ?? [],
                $logsMap[(int) $r['id']] ?? [],
                true
            ),
            $rows
        );

        $pendingClaims = (int) $pdo->query(
            "SELECT COUNT(*) FROM claims WHERE status_klaim = 'Menunggu'"
        )->fetchColumn();

        sendJson([
            'ok' => true,
            'engine' => 'PHP + MySQL (PDO)',
            'stats' => [
                'totalLaporan' => count($reports),
                'totalHilang' => count(array_filter($reports, static fn($x) => $x['jenis'] === 'Hilang')),
                'totalTemuan' => count(array_filter($reports, static fn($x) => $x['jenis'] === 'Temuan')),
                'totalMenunggu' => count(array_filter($reports, static fn($x) => $x['status'] === 'Menunggu Verifikasi')),
                'totalKlaimMenunggu' => $pendingClaims,
            ],
            'reports' => $reports,
        ]);
    }

    // Daftar Publik (hanya status Aktif)
    $conditions = ["r.status = 'Aktif'"];
    $params = [];

    $jenis = trim((string) ($_GET['jenis'] ?? 'Semua'));
    if ($jenis !== '' && $jenis !== 'Semua' && in_array($jenis, ALLOWED_JENIS, true)) {
        $conditions[] = 'r.jenis = ?';
        $params[] = $jenis;
    }

    $kategori = trim((string) ($_GET['kategori'] ?? ''));
    if ($kategori !== '') {
        $conditions[] = 'LOWER(c.nama_kategori) = LOWER(?)';
        $params[] = $kategori;
    }

    $keyword = trim((string) ($_GET['keyword'] ?? ''));
    if ($keyword !== '') {
        $like = '%' . $keyword . '%';
        $conditions[] = '(r.nama_barang LIKE ? OR l.nama_lokasi LIKE ? OR c.nama_kategori LIKE ? OR r.kode_laporan LIKE ?)';
        array_push($params, $like, $like, $like, $like);
    }

    $sql = REPORT_BASE_SQL . ' WHERE ' . implode(' AND ', $conditions) . ' ORDER BY r.id DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $ids = array_map(static fn($r) => (int) $r['id'], $rows);
    $claimsMap = fetchClaimsGrouped($pdo, $ids);
    $data = array_map(
        static fn($r) => formatReportRow($r, $claimsMap[(int) $r['id']] ?? [], [], false),
        $rows
    );

    sendJson(['ok' => true, 'data' => $data]);
}

// ============================================================
// UPDATE STATUS (PATCH / PUT / POST action=update_status)
// ============================================================
if (in_array($method, ['PATCH', 'PUT'], true) || ($method === 'POST' && $action === 'update_status')) {
    $admin = requireAdmin($pdo);
    $reportId = (int) ($body['id'] ?? ($_GET['id'] ?? 0));
    $newStatus = trim((string) ($body['status'] ?? ''));
    $catatan = trim((string) ($body['catatan'] ?? ''));

    if ($reportId <= 0 || !in_array($newStatus, ALLOWED_STATUS, true)) {
        sendError('ID laporan atau status tidak valid.', 400);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT id, status, verified_by FROM reports WHERE id = ? FOR UPDATE');
        $stmt->execute([$reportId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            $pdo->rollBack();
            sendError('Laporan tidak ditemukan.', 404);
        }

        $oldStatus = $existing['status'];
        if ($oldStatus !== $newStatus || $catatan !== '') {
            $upd = $pdo->prepare(
                'UPDATE reports SET status = ?, verified_by = ? WHERE id = ?'
            );
            $upd->execute([$newStatus, $admin['id'], $reportId]);

            $logNote = $catatan !== '' ? $catatan : "Status diubah dari {$oldStatus} ke {$newStatus}";
            $logStmt = $pdo->prepare(
                'INSERT INTO status_logs (report_id, admin_id, status_lama, status_baru, catatan) VALUES (?, ?, ?, ?, ?)'
            );
            $logStmt->execute([$reportId, $admin['id'], $oldStatus, $newStatus, $logNote]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendError('Gagal memperbarui status laporan.', 500);
    }

    sendJson(['ok' => true, 'data' => fetchSingleReport($pdo, $reportId, true)]);
}

// ============================================================
// DELETE (DELETE / POST action=delete)
// ============================================================
if ($method === 'DELETE' || ($method === 'POST' && $action === 'delete')) {
    requireAdmin($pdo);
    $reportId = (int) ($body['id'] ?? ($_GET['id'] ?? 0));
    if ($reportId <= 0) {
        sendError('ID laporan tidak valid.', 400);
    }

    $stmt = $pdo->prepare('DELETE FROM reports WHERE id = ?');
    $stmt->execute([$reportId]);
    if ($stmt->rowCount() === 0) {
        sendError('Laporan tidak ditemukan.', 404);
    }

    sendJson(['ok' => true, 'deleted' => true]);
}

// ============================================================
// CREATE REPORT (POST)
// ============================================================
if ($method === 'POST') {
    $jenis = trim((string) ($body['jenis'] ?? ''));
    $nama = trim((string) ($body['nama'] ?? ($body['nama_barang'] ?? '')));
    $kategori = trim((string) ($body['kategori'] ?? 'Lainnya'));
    $tanggal = trim((string) ($body['tanggal'] ?? ($body['tanggal_kejadian'] ?? '')));
    $lokasi = trim((string) ($body['lokasi'] ?? ''));
    $deskripsi = trim((string) ($body['deskripsi'] ?? ''));
    $ciriKhusus = trim((string) ($body['ciriKhusus'] ?? ($body['ciri_khusus'] ?? '')));
    $penyimpanan = trim((string) ($body['penyimpanan'] ?? ($body['lokasi_penyimpanan'] ?? '')));
    $pelapor = trim((string) ($body['pelapor'] ?? ''));
    $kontak = trim((string) ($body['kontak'] ?? ''));

    if (!in_array($jenis, ALLOWED_JENIS, true)) {
        sendError('Jenis laporan harus Hilang atau Temuan.', 400);
    }
    if ($nama === '' || $tanggal === '' || $lokasi === '' || $deskripsi === '' || $pelapor === '' || $kontak === '') {
        sendError('Semua kolom wajib harus diisi.', 400);
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
        sendError('Format tanggal harus YYYY-MM-DD.', 400);
    }

    $fotoPath = savePhotoInput($body['foto'] ?? '', $_FILES['foto'] ?? null);
    $status = 'Menunggu Verifikasi';

    $pdo->beginTransaction();
    try {
        $cat = resolveOrCreateCategory($pdo, $kategori);
        $loc = resolveOrCreateLocation($pdo, $lokasi);
        $rep = resolveOrCreateReporter($pdo, $pelapor, $kontak);
        $kodeLaporan = generateKodeLaporan($pdo, $tanggal);

        $stmt = $pdo->prepare('
            INSERT INTO reports (
                kode_laporan, jenis, nama_barang, category_id, location_id, reporter_id,
                tanggal_kejadian, deskripsi, ciri_khusus, lokasi_penyimpanan, foto, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');
        $stmt->execute([
            $kodeLaporan,
            $jenis,
            $nama,
            $cat['id'],
            $loc['id'],
            $rep['id'],
            $tanggal,
            $deskripsi,
            $ciriKhusus !== '' ? $ciriKhusus : null,
            $penyimpanan !== '' ? $penyimpanan : null,
            $fotoPath !== '' ? $fotoPath : null,
            $status,
        ]);

        $newId = (int) $pdo->lastInsertId();
        $logStmt = $pdo->prepare(
            'INSERT INTO status_logs (report_id, admin_id, status_lama, status_baru, catatan) VALUES (?, NULL, NULL, ?, ?)'
        );
        $logStmt->execute([$newId, $status, 'Laporan baru dikirim oleh pengguna']);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendError('Gagal menyimpan laporan ke database.', 500);
    }

    sendJson(['ok' => true, 'data' => fetchSingleReport($pdo, $newId, true)], 201);
}

sendError('Metode HTTP tidak didukung.', 405);
