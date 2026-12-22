<?php
declare(strict_types=1);

/**
 * Konfigurasi Koneksi Database MySQL (PDO) & Helper Bersama
 * Sistem Informasi Barang Hilang & Temuan Kampus (Temukan Kembali)
 */

define('DB_HOST', getenv('LF_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('LF_DB_PORT') ?: '3306');
define('DB_NAME', getenv('LF_DB_NAME') ?: 'lost_found_campus');
define('DB_USER', getenv('LF_DB_USER') ?: 'root');
define('DB_PASS', getenv('LF_DB_PASS') !== false ? getenv('LF_DB_PASS') : '');
define('DB_CHARSET', 'utf8mb4');

define('ALLOWED_JENIS', ['Hilang', 'Temuan']);
define('ALLOWED_STATUS', ['Menunggu Verifikasi', 'Aktif', 'Diklaim', 'Selesai', 'Ditolak']);
define('ALLOWED_CLAIM_STATUS', ['Menunggu', 'Disetujui', 'Ditolak']);
define('MAX_FOTO_BYTES', 2 * 1024 * 1024);

const CATEGORY_ALIASES = [
    'Aksesori' => 'Aksesoris',
    'Dompet & Tas' => 'Dompet dan Tas',
];

function applyLocalCors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type');
        header('Access-Control-Expose-Headers: X-App-Backend');
        header('Vary: Origin');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

applyLocalCors();

function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_set_cookie_params([
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }
}

function sendJson(array $payload, int $statusCode = 200): void
{
    if (!headers_sent()) {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        header('X-App-Backend: php-mysql');
        header('Cache-Control: no-store, no-cache, must-revalidate');
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function sendError(string $message, int $statusCode = 400): void
{
    sendJson(['ok' => false, 'error' => $message], $statusCode);
}

function getPDO(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $e) {
        sendError('Koneksi ke database MySQL gagal. Pastikan MySQL aktif dan schema.sql sudah diimpor.', 500);
    }

    return $pdo;
}

function readJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getSessionAdmin(PDO $pdo): ?array
{
    startSecureSession();
    $adminId = $_SESSION['admin_id'] ?? null;
    if (!$adminId) {
        return null;
    }

    $stmt = $pdo->prepare(
        'SELECT id, username, nama_lengkap, role FROM admins WHERE id = ? AND aktif = 1 LIMIT 1'
    );
    $stmt->execute([(int) $adminId]);
    $admin = $stmt->fetch();
    if (!$admin) {
        unset($_SESSION['admin_id']);
        return null;
    }
    $admin['id'] = (int) $admin['id'];
    return $admin;
}

function requireAdmin(PDO $pdo): array
{
    $admin = getSessionAdmin($pdo);
    if (!$admin) {
        sendError('Autentikasi admin diperlukan.', 401);
    }
    return $admin;
}

function slugifyText(string $text): string
{
    $slug = strtolower(trim($text));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug) ?? '';
    $slug = trim($slug, '-');
    return $slug !== '' ? $slug : 'item';
}

function resolveOrCreateCategory(PDO $pdo, string $namaKategori): array
{
    $clean = trim($namaKategori);
    if (isset(CATEGORY_ALIASES[$clean])) {
        $clean = CATEGORY_ALIASES[$clean];
    }
    if ($clean === '') {
        $clean = 'Lainnya';
    }

    $stmt = $pdo->prepare('SELECT * FROM categories WHERE LOWER(nama_kategori) = LOWER(?) LIMIT 1');
    $stmt->execute([$clean]);
    $found = $stmt->fetch();
    if ($found) {
        return $found;
    }

    $kode = slugifyText($clean);
    $checkKode = $pdo->prepare('SELECT id FROM categories WHERE kode = ? LIMIT 1');
    $checkKode->execute([$kode]);
    if ($checkKode->fetch()) {
        $kode .= '-' . substr(bin2hex(random_bytes(3)), 0, 6);
    }

    $insert = $pdo->prepare(
        'INSERT INTO categories (kode, nama_kategori, ikon, aktif) VALUES (?, ?, ?, 1)'
    );
    $insert->execute([$kode, $clean, '📦']);

    return [
        'id' => (int) $pdo->lastInsertId(),
        'kode' => $kode,
        'nama_kategori' => $clean,
        'ikon' => '📦',
        'aktif' => 1,
    ];
}

function resolveOrCreateLocation(PDO $pdo, string $namaLokasi): array
{
    $clean = trim($namaLokasi) ?: 'Lingkungan Kampus';
    $stmt = $pdo->prepare('SELECT * FROM locations WHERE LOWER(nama_lokasi) = LOWER(?) LIMIT 1');
    $stmt->execute([$clean]);
    $found = $stmt->fetch();
    if ($found) {
        return $found;
    }

    $parts = explode('-', $clean, 2);
    $gedung = trim($parts[0]);
    $lantai = isset($parts[1]) ? trim($parts[1]) : null;

    $insert = $pdo->prepare(
        'INSERT INTO locations (nama_lokasi, gedung, lantai, aktif) VALUES (?, ?, ?, 1)'
    );
    $insert->execute([$clean, $gedung, $lantai !== '' ? $lantai : null]);

    return [
        'id' => (int) $pdo->lastInsertId(),
        'nama_lokasi' => $clean,
        'gedung' => $gedung,
        'lantai' => $lantai,
        'aktif' => 1,
    ];
}

function resolveOrCreateReporter(PDO $pdo, string $nama, string $kontak): array
{
    $cleanNama = trim($nama) ?: 'Anonim';
    $cleanKontak = trim($kontak) ?: '-';

    $stmt = $pdo->prepare(
        'SELECT * FROM reporters WHERE LOWER(nama) = LOWER(?) AND LOWER(kontak) = LOWER(?) LIMIT 1'
    );
    $stmt->execute([$cleanNama, $cleanKontak]);
    $found = $stmt->fetch();
    if ($found) {
        return $found;
    }

    $insert = $pdo->prepare(
        'INSERT INTO reporters (nama, kontak, peran) VALUES (?, ?, ?)'
    );
    $insert->execute([$cleanNama, $cleanKontak, 'Umum']);

    return [
        'id' => (int) $pdo->lastInsertId(),
        'nama' => $cleanNama,
        'kontak' => $cleanKontak,
        'peran' => 'Umum',
    ];
}

function generateKodeLaporan(PDO $pdo, string $tanggal): string
{
    $year = preg_match('/^(\d{4})/', $tanggal, $m) ? $m[1] : date('Y');
    $prefix = "LP-{$year}-";

    $stmt = $pdo->prepare(
        'SELECT kode_laporan FROM reports WHERE kode_laporan LIKE ? ORDER BY kode_laporan DESC LIMIT 1'
    );
    $stmt->execute([$prefix . '%']);
    $lastKode = $stmt->fetchColumn();

    $nextSeq = 1;
    if (is_string($lastKode) && str_starts_with($lastKode, $prefix)) {
        $nextSeq = (int) substr($lastKode, strlen($prefix)) + 1;
    }

    return sprintf('%s%04d', $prefix, $nextSeq);
}

function savePhotoInput(?string $fotoDataUrl, ?array $uploadedFile): string
{
    $uploadDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads';
    $allowedMime = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    if ($uploadedFile && ($uploadedFile['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if (($uploadedFile['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
            sendError('Gagal mengunggah file foto.', 400);
        }
        if (($uploadedFile['size'] ?? 0) > MAX_FOTO_BYTES) {
            sendError('Ukuran foto maksimal 2 MB.', 400);
        }
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($uploadedFile['tmp_name']);
        if (!isset($allowedMime[$mime])) {
            sendError('Foto harus berformat JPG, PNG, atau WEBP.', 400);
        }
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
            sendError('Gagal membuat direktori uploads.', 500);
        }
        $filename = sprintf('foto_%s.%s', bin2hex(random_bytes(8)), $allowedMime[$mime]);
        $dest = $uploadDir . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($uploadedFile['tmp_name'], $dest)) {
            sendError('Gagal menyimpan file foto.', 500);
        }
        return 'uploads/' . $filename;
    }

    $raw = trim((string) $fotoDataUrl);
    if ($raw === '') {
        return '';
    }

    // Jika menerima Data URL base64 dari frontend, validasi dan simpan ke uploads/
    if (preg_match('#^data:(image/(?:jpeg|png|webp));base64,(.+)$#i', $raw, $matches)) {
        $mime = strtolower($matches[1]);
        $binary = base64_decode($matches[2], true);
        if ($binary === false) {
            sendError('Format data foto tidak valid.', 400);
        }
        if (strlen($binary) > MAX_FOTO_BYTES) {
            sendError('Ukuran foto maksimal 2 MB.', 400);
        }
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
            sendError('Gagal membuat direktori uploads.', 500);
        }
        $filename = sprintf('foto_%s.%s', bin2hex(random_bytes(8)), $allowedMime[$mime]);
        $dest = $uploadDir . DIRECTORY_SEPARATOR . $filename;
        if (file_put_contents($dest, $binary) === false) {
            sendError('Gagal menyimpan data foto.', 500);
        }
        return 'uploads/' . $filename;
    }

    // Izinkan path lokal relatif yang valid tanpa traversal
    if (!str_contains($raw, '..') && preg_match('/^[a-zA-Z0-9_\-\/.]+$/', $raw)) {
        return $raw;
    }

    sendError('Format foto tidak didukung.', 400);
}

function formatReportRow(array $row, array $claims = [], array $logs = [], bool $includeSecret = false): array
{
    $formatted = [
        'id' => (int) $row['id'],
        'kode_laporan' => $row['kode_laporan'],
        'jenis' => $row['jenis'],
        'nama' => $row['nama_barang'],
        'nama_barang' => $row['nama_barang'],
        'category_id' => (int) $row['category_id'],
        'kategori' => $row['kategori'],
        'ikon_kategori' => $row['ikon_kategori'],
        'location_id' => (int) $row['location_id'],
        'lokasi' => $row['lokasi'],
        'reporter_id' => (int) $row['reporter_id'],
        'pelapor' => $row['pelapor'],
        'kontak' => $row['kontak_pelapor'],
        'tanggal' => $row['tanggal_kejadian'],
        'tanggal_kejadian' => $row['tanggal_kejadian'],
        'deskripsi' => $row['deskripsi'],
        'penyimpanan' => $row['lokasi_penyimpanan'] ?? '',
        'lokasi_penyimpanan' => $row['lokasi_penyimpanan'] ?? '',
        'foto' => $row['foto'] ?? '',
        'status' => $row['status'],
        'verified_by' => $row['verified_by'] !== null ? (int) $row['verified_by'] : null,
        'diverifikasi_oleh' => $row['diverifikasi_oleh'] ?? null,
        'created_at' => $row['created_at'],
        'updated_at' => $row['updated_at'],
        'jumlah_klaim' => count($claims),
        'klaim_menunggu' => count(array_filter($claims, static fn($c) => ($c['status_klaim'] ?? '') === 'Menunggu')),
    ];

    if ($includeSecret) {
        $formatted['ciriKhusus'] = $row['ciri_khusus'] ?? '';
        $formatted['ciri_khusus'] = $row['ciri_khusus'] ?? '';
        $formatted['claims'] = array_map(static function (array $c): array {
            $c['id'] = (int) $c['id'];
            $c['report_id'] = (int) $c['report_id'];
            $c['reviewed_by'] = $c['reviewed_by'] !== null ? (int) $c['reviewed_by'] : null;
            return $c;
        }, $claims);
        $formatted['status_logs'] = array_map(static function (array $l): array {
            $l['id'] = (int) $l['id'];
            $l['report_id'] = (int) $l['report_id'];
            $l['admin_id'] = $l['admin_id'] !== null ? (int) $l['admin_id'] : null;
            return $l;
        }, $logs);
    }

    return $formatted;
}
