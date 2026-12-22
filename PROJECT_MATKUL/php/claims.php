<?php
declare(strict_types=1);

/**
 * Endpoint Pengajuan & Verifikasi Klaim Barang
 * POST  php/claims.php               (ajukan klaim baru oleh pengguna)
 * POST  php/claims.php?action=review (tinjau klaim oleh admin)
 * PATCH php/claims.php               (tinjau klaim oleh admin)
 */

require_once __DIR__ . '/config.php';

$pdo = getPDO();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$body = array_merge($_POST, readJsonInput());
$action = $_GET['action'] ?? ($body['action'] ?? '');

if (in_array($method, ['PATCH', 'PUT'], true) || ($method === 'POST' && $action === 'review')) {
    $admin = requireAdmin($pdo);
    $claimId = (int) ($body['claim_id'] ?? ($body['id'] ?? 0));
    $statusKlaim = trim((string) ($body['status_klaim'] ?? ''));
    $catatanAdmin = trim((string) ($body['catatan_admin'] ?? ''));

    if ($claimId <= 0 || !in_array($statusKlaim, ['Disetujui', 'Ditolak'], true)) {
        sendError('ID klaim atau keputusan klaim tidak valid.', 400);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM claims WHERE id = ? FOR UPDATE');
        $stmt->execute([$claimId]);
        $claim = $stmt->fetch();
        if (!$claim) {
            $pdo->rollBack();
            sendError('Data klaim tidak ditemukan.', 404);
        }

        $upd = $pdo->prepare('
            UPDATE claims
            SET status_klaim = ?, reviewed_by = ?, catatan_admin = ?, reviewed_at = NOW()
            WHERE id = ?
        ');
        $upd->execute([$statusKlaim, $admin['id'], $catatanAdmin !== '' ? $catatanAdmin : null, $claimId]);

        if ($statusKlaim === 'Disetujui') {
            $repStmt = $pdo->prepare('SELECT status FROM reports WHERE id = ? FOR UPDATE');
            $repStmt->execute([(int) $claim['report_id']]);
            $oldStatus = $repStmt->fetchColumn();

            if ($oldStatus !== false) {
                $updRep = $pdo->prepare(
                    "UPDATE reports SET status = 'Selesai', verified_by = ? WHERE id = ?"
                );
                $updRep->execute([$admin['id'], (int) $claim['report_id']]);

                $logStmt = $pdo->prepare(
                    'INSERT INTO status_logs (report_id, admin_id, status_lama, status_baru, catatan) VALUES (?, ?, ?, ?, ?)'
                );
                $logStmt->execute([
                    (int) $claim['report_id'],
                    $admin['id'],
                    $oldStatus,
                    'Selesai',
                    sprintf('Klaim #%d (%s) disetujui', $claimId, $claim['nama_pengklaim']),
                ]);
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendError('Gagal memproses klaim.', 500);
    }

    $stmtAfter = $pdo->prepare('SELECT * FROM claims WHERE id = ? LIMIT 1');
    $stmtAfter->execute([$claimId]);
    $updated = $stmtAfter->fetch();
    $updated['id'] = (int) $updated['id'];
    $updated['report_id'] = (int) $updated['report_id'];
    $updated['reviewed_by'] = $updated['reviewed_by'] !== null ? (int) $updated['reviewed_by'] : null;

    sendJson(['ok' => true, 'data' => $updated]);
}

if ($method === 'POST') {
    $reportId = (int) ($body['report_id'] ?? 0);
    $nama = trim((string) ($body['nama_pengklaim'] ?? ''));
    $kontak = trim((string) ($body['kontak_pengklaim'] ?? ''));
    $bukti = trim((string) ($body['bukti_ciri_khusus'] ?? ''));

    if ($reportId <= 0 || $nama === '' || $kontak === '' || $bukti === '') {
        sendError('Nama, kontak, dan keterangan ciri khusus wajib diisi.', 400);
    }

    $stmtRep = $pdo->prepare('SELECT id, status FROM reports WHERE id = ? LIMIT 1');
    $stmtRep->execute([$reportId]);
    $report = $stmtRep->fetch();
    if (!$report) {
        sendError('Laporan barang tidak ditemukan.', 404);
    }
    if ($report['status'] !== 'Aktif') {
        sendError('Klaim hanya dapat diajukan untuk laporan berstatus Aktif.', 400);
    }

    $insert = $pdo->prepare('
        INSERT INTO claims (report_id, nama_pengklaim, kontak_pengklaim, bukti_ciri_khusus, status_klaim)
        VALUES (?, ?, ?, ?, ?)
    ');
    $insert->execute([$reportId, $nama, $kontak, $bukti, 'Menunggu']);

    $newId = (int) $pdo->lastInsertId();
    $stmtNew = $pdo->prepare('SELECT * FROM claims WHERE id = ? LIMIT 1');
    $stmtNew->execute([$newId]);
    $created = $stmtNew->fetch();
    $created['id'] = (int) $created['id'];
    $created['report_id'] = (int) $created['report_id'];

    sendJson(['ok' => true, 'data' => $created], 201);
}

sendError('Metode HTTP tidak didukung.', 405);
