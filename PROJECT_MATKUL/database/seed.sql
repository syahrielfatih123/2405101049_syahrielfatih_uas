-- ============================================================
-- Data Awal (Seed) Sistem Informasi Barang Hilang & Temuan
-- ============================================================

USE lost_found_campus;

-- 1. Admin Default (password demo: admin123 -> SHA-256 hex)
INSERT INTO admins (id, username, nama_lengkap, password_hash, role, aktif) VALUES
(1, 'admin', 'Administrator Kampus', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 'superadmin', 1)
ON DUPLICATE KEY UPDATE nama_lengkap = VALUES(nama_lengkap);

-- 2. Kategori Barang
INSERT INTO categories (id, kode, nama_kategori, ikon, aktif) VALUES
(1, 'elektronik', 'Elektronik', '💻', 1),
(2, 'alat-tulis', 'Alat Tulis', '✏️', 1),
(3, 'aksesoris', 'Aksesoris', '👓', 1),
(4, 'dompet-tas', 'Dompet dan Tas', '👛', 1),
(5, 'botol-minum', 'Botol Minum', '🥤', 1),
(6, 'dokumen', 'Dokumen', '📄', 1),
(7, 'lainnya', 'Lainnya', '📦', 1)
ON DUPLICATE KEY UPDATE nama_kategori = VALUES(nama_kategori), ikon = VALUES(ikon);

-- 3. Lokasi Kampus
INSERT INTO locations (id, nama_lokasi, gedung, lantai, aktif) VALUES
(1, 'Gedung A - Lantai 2', 'Gedung A', 'Lantai 2', 1),
(2, 'Perpustakaan Kampus', 'Perpustakaan', 'Lantai 1', 1),
(3, 'Area Parkir Kampus', 'Area Parkir', 'Luar Ruangan', 1),
(4, 'Ruang Administrasi', 'Gedung Rektorat', 'Lantai 1', 1)
ON DUPLICATE KEY UPDATE gedung = VALUES(gedung), lantai = VALUES(lantai);

-- 4. Pelapor Awal
INSERT INTO reporters (id, nama, kontak, peran) VALUES
(1, 'Andi', 'Hubungi petugas kampus', 'Mahasiswa'),
(2, 'Budi', 'Hubungi petugas kampus', 'Mahasiswa'),
(3, 'Siti', 'Hubungi petugas kampus', 'Mahasiswa')
ON DUPLICATE KEY UPDATE kontak = VALUES(kontak);

-- 5. Laporan Awal
INSERT INTO reports (
    id, kode_laporan, jenis, nama_barang, category_id, location_id, reporter_id,
    tanggal_kejadian, deskripsi, ciri_khusus, lokasi_penyimpanan, foto, status, verified_by
) VALUES
(1, 'LP-2026-0001', 'Temuan', 'Tumbler Hitam', 5, 1, 1, '2026-10-28',
 'Tumbler berwarna hitam ditemukan di ruang kelas.', 'Ada stiker kecil di bagian bawah.',
 'Ruang Administrasi', 'tumbler.jpeg', 'Aktif', 1),
(2, 'LP-2026-0002', 'Hilang', 'Laptop', 1, 2, 2, '2026-10-27',
 'Laptop berwarna perak hilang di perpustakaan.', 'Terdapat goresan pada bagian belakang.',
 NULL, 'Laptop.jpeg', 'Aktif', 1),
(3, 'LP-2026-0003', 'Temuan', 'Dompet Coklat', 4, 3, 3, '2026-10-26',
 'Dompet berwarna cokelat ditemukan dekat parkiran.', 'Terdapat gantungan kecil di resleting.',
 'Ruang Administrasi', 'dompet.jpeg', 'Aktif', 1)
ON DUPLICATE KEY UPDATE nama_barang = VALUES(nama_barang);

-- 6. Log Status Awal
INSERT INTO status_logs (id, report_id, admin_id, status_lama, status_baru, catatan) VALUES
(1, 1, 1, 'Menunggu Verifikasi', 'Aktif', 'Diverifikasi pada data awal sistem'),
(2, 2, 1, 'Menunggu Verifikasi', 'Aktif', 'Diverifikasi pada data awal sistem'),
(3, 3, 1, 'Menunggu Verifikasi', 'Aktif', 'Diverifikasi pada data awal sistem')
ON DUPLICATE KEY UPDATE catatan = VALUES(catatan);
