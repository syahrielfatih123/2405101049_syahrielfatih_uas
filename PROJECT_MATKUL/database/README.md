# Struktur Database — Temukan Kembali (Lost & Found Campus)

Direktori ini berisi skema database relasional yang terstruktur (Normal Form ke-3 / 3NF) beserta implementasi penyimpanan client-side agar aplikasi berjalan langsung di browser maupun siap diintegrasikan ke backend MySQL/MariaDB.

## Daftar File

- [schema.sql](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/schema.sql) — Definisi 7 tabel relasional, foreign key, indeks, dan view `v_laporan_lengkap` (MySQL 8+ / MariaDB).
- [seed.sql](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/seed.sql) — Data awal untuk admin, kategori barang, lokasi kampus, pelapor, laporan, dan log status.
- [db.js](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/db.js) — Mesin database JavaScript (`LostFoundDB`) menggunakan **IndexedDB** (`TemukanKembaliDB`) dengan fallback terstruktur ke `localStorage` dan migrasi otomatis dari data lama `lostFoundCampus`.

## Diagram Relasi Entitas (ERD)

```mermaid
erDiagram
    admins ||--o{ reports : "memverifikasi (verified_by)"
    admins ||--o{ claims : "meninjau (reviewed_by)"
    admins ||--o{ status_logs : "mencatat (admin_id)"
    categories ||--o{ reports : "mengelompokkan (category_id)"
    locations ||--o{ reports : "menunjukkan (location_id)"
    reporters ||--o{ reports : "melaporkan (reporter_id)"
    reports ||--o{ claims : "memiliki (report_id)"
    reports ||--o{ status_logs : "merekam (report_id)"

    admins {
        int id PK
        varchar username UK
        varchar nama_lengkap
        char password_hash
        enum role
    }
    categories {
        int id PK
        varchar kode UK
        varchar nama_kategori UK
        varchar ikon
    }
    locations {
        int id PK
        varchar nama_lokasi UK
        varchar gedung
        varchar lantai
    }
    reporters {
        int id PK
        varchar nama
        varchar kontak
        enum peran
    }
    reports {
        bigint id PK
        varchar kode_laporan UK
        enum jenis
        varchar nama_barang
        int category_id FK
        int location_id FK
        int reporter_id FK
        date tanggal_kejadian
        text deskripsi
        text ciri_khusus
        varchar lokasi_penyimpanan
        mediumtext foto
        enum status
        int verified_by FK
    }
    claims {
        bigint id PK
        bigint report_id FK
        varchar nama_pengklaim
        varchar kontak_pengklaim
        text bukti_ciri_khusus
        enum status_klaim
        int reviewed_by FK
    }
    status_logs {
        bigint id PK
        bigint report_id FK
        int admin_id FK
        varchar status_lama
        varchar status_baru
        varchar catatan
        datetime changed_at
    }
```

## Cara Impor ke MySQL / phpMyAdmin & Jalankan dengan PHP

1. Aktifkan **Apache** dan **MySQL** (via XAMPP atau Laragon).
2. Buka **phpMyAdmin** (`http://localhost/phpmyadmin`), lalu impor:
   - [schema.sql](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/schema.sql) untuk membuat database `lost_found_campus` beserta seluruh 7 tabel dan relasinya.
   - [seed.sql](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/seed.sql) untuk mengisi data awal (termasuk akun admin demo `admin` / `admin123`).
3. Sesuaikan kredensial koneksi di [config.php](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/php/config.php) bila perlu (default: host `127.0.0.1`, database `lost_found_campus`, user `root`, password kosong).
4. Letakkan atau akses proyek melalui server PHP (misalnya `http://localhost/PROJECT_MATKUL/`), lalu uji koneksi di `php/test_connection.php`.
5. Saat dijalankan di server PHP, [db.js](file:///c:/programmer/WEB_DASAR/PROJECT_MATKUL/database/db.js) otomatis mendeteksi backend PHP (`php/auth.php`, `php/categories.php`, `php/reports.php`, `php/claims.php`, `php/export.php`) dan menyimpan seluruh data langsung ke MySQL. Jika dibuka tanpa server PHP (misalnya `file://`), aplikasi otomatis menggunakan IndexedDB / localStorage relasional.
