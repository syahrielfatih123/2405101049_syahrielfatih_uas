-- ============================================================
-- Skema Database Relasional (3NF)
-- Sistem Informasi Barang Hilang & Temuan Kampus (Temukan Kembali)
-- Kompatibel dengan MySQL 8+ / MariaDB (XAMPP / Laragon)
-- ============================================================

CREATE DATABASE IF NOT EXISTS lost_found_campus
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE lost_found_campus;

-- 1. Tabel Administrator
CREATE TABLE IF NOT EXISTS admins (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    nama_lengkap VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL COMMENT 'Bcrypt (password_hash) atau SHA-256 hex',
    role ENUM('superadmin', 'petugas') NOT NULL DEFAULT 'petugas',
    aktif TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel Kategori Barang
CREATE TABLE IF NOT EXISTS categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kode VARCHAR(30) NOT NULL UNIQUE,
    nama_kategori VARCHAR(60) NOT NULL UNIQUE,
    ikon VARCHAR(16) NOT NULL DEFAULT '📦',
    aktif TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

-- 3. Tabel Lokasi Kampus
CREATE TABLE IF NOT EXISTS locations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nama_lokasi VARCHAR(120) NOT NULL UNIQUE,
    gedung VARCHAR(80) NULL,
    lantai VARCHAR(40) NULL,
    aktif TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

-- 4. Tabel Pelapor
CREATE TABLE IF NOT EXISTS reporters (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    kontak VARCHAR(100) NOT NULL,
    peran ENUM('Mahasiswa', 'Dosen', 'Tendik', 'Umum') NOT NULL DEFAULT 'Umum',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_reporters_nama_kontak (nama, kontak)
) ENGINE=InnoDB;

-- 5. Tabel Laporan Barang (Entitas Utama)
CREATE TABLE IF NOT EXISTS reports (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kode_laporan VARCHAR(24) NOT NULL UNIQUE,
    jenis ENUM('Hilang', 'Temuan') NOT NULL,
    nama_barang VARCHAR(150) NOT NULL,
    category_id INT UNSIGNED NOT NULL,
    location_id INT UNSIGNED NOT NULL,
    reporter_id INT UNSIGNED NOT NULL,
    tanggal_kejadian DATE NOT NULL,
    deskripsi TEXT NOT NULL,
    ciri_khusus TEXT NULL COMMENT 'Informasi rahasia untuk verifikasi kepemilikan',
    lokasi_penyimpanan VARCHAR(150) NULL COMMENT 'Khusus barang temuan yang diamankan',
    foto MEDIUMTEXT NULL COMMENT 'Path file gambar atau Data URL',
    status ENUM('Menunggu Verifikasi', 'Aktif', 'Diklaim', 'Selesai', 'Ditolak')
        NOT NULL DEFAULT 'Menunggu Verifikasi',
    verified_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_reports_category
        FOREIGN KEY (category_id) REFERENCES categories(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_reports_location
        FOREIGN KEY (location_id) REFERENCES locations(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_reports_reporter
        FOREIGN KEY (reporter_id) REFERENCES reporters(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_reports_admin
        FOREIGN KEY (verified_by) REFERENCES admins(id)
        ON UPDATE CASCADE ON DELETE SET NULL,

    INDEX idx_reports_status_jenis (status, jenis),
    INDEX idx_reports_tanggal (tanggal_kejadian)
) ENGINE=InnoDB;

-- 6. Tabel Klaim & Verifikasi Kepemilikan
CREATE TABLE IF NOT EXISTS claims (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    report_id BIGINT UNSIGNED NOT NULL,
    nama_pengklaim VARCHAR(100) NOT NULL,
    kontak_pengklaim VARCHAR(100) NOT NULL,
    bukti_ciri_khusus TEXT NOT NULL,
    catatan_admin TEXT NULL,
    status_klaim ENUM('Menunggu', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu',
    reviewed_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,

    CONSTRAINT fk_claims_report
        FOREIGN KEY (report_id) REFERENCES reports(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_claims_admin
        FOREIGN KEY (reviewed_by) REFERENCES admins(id)
        ON UPDATE CASCADE ON DELETE SET NULL,

    INDEX idx_claims_report_status (report_id, status_klaim)
) ENGINE=InnoDB;

-- 7. Tabel Riwayat Perubahan Status (Audit Log)
CREATE TABLE IF NOT EXISTS status_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    report_id BIGINT UNSIGNED NOT NULL,
    admin_id INT UNSIGNED NULL,
    status_lama VARCHAR(30) NULL,
    status_baru VARCHAR(30) NOT NULL,
    catatan VARCHAR(255) NULL,
    changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_logs_report
        FOREIGN KEY (report_id) REFERENCES reports(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_logs_admin
        FOREIGN KEY (admin_id) REFERENCES admins(id)
        ON UPDATE CASCADE ON DELETE SET NULL,

    INDEX idx_logs_report (report_id, changed_at)
) ENGINE=InnoDB;

-- View Gabungan untuk Query Laporan Lengkap
CREATE OR REPLACE VIEW v_laporan_lengkap AS
SELECT
    r.id,
    r.kode_laporan,
    r.jenis,
    r.nama_barang,
    c.nama_kategori AS kategori,
    c.ikon AS ikon_kategori,
    l.nama_lokasi AS lokasi,
    p.nama AS pelapor,
    p.kontak AS kontak_pelapor,
    r.tanggal_kejadian,
    r.deskripsi,
    r.ciri_khusus,
    r.lokasi_penyimpanan,
    r.foto,
    r.status,
    a.nama_lengkap AS diverifikasi_oleh,
    r.created_at,
    r.updated_at
FROM reports r
JOIN categories c ON c.id = r.category_id
JOIN locations l ON l.id = r.location_id
JOIN reporters p ON p.id = r.reporter_id
LEFT JOIN admins a ON a.id = r.verified_by;
