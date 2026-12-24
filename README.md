# 2405101049_syahrielfatih_uas
## 1. Identitas
Nama: Syahriel Fatih Rozy P. R 
NIM: 2405101049 
KELAS: 5D

## 2. MATA KULIAH: PEMROGRAMAN WEB DASAR 2026/2027

## 3. Deskripsi Aplikasi yang Dibuat

**Lost & Found Campus** merupakan aplikasi berbasis website yang dibuat untuk membantu mahasiswa, dosen, dan seluruh warga Universitas PGRI Madiun dalam melaporkan serta mencari barang hilang atau barang temuan di lingkungan kampus.

Aplikasi ini menyediakan dua jenis pelaporan, yaitu laporan barang hilang dan laporan barang temuan. Pengguna dapat mengisi informasi barang berupa nama barang, kategori, tanggal, lokasi, deskripsi, ciri khusus, foto barang, nama pelapor, dan kontak yang dapat dihubungi.

Selain halaman utama untuk pengguna, aplikasi ini juga memiliki halaman khusus administrator. Admin dapat masuk melalui fitur login untuk mengelola laporan, melakukan verifikasi, memperbarui status, serta menghapus laporan yang tidak diperlukan.

Dengan adanya aplikasi ini, diharapkan proses pencarian dan pengelolaan barang hilang maupun barang temuan di lingkungan kampus menjadi lebih mudah, cepat, dan terorganisasi.

## 4. Teknologi yang Digunakan

Teknologi yang digunakan dalam pengembangan aplikasi Lost & Found Campus UNIPMA meliputi:

### A. Frontend
- **HTML5:** Digunakan untuk membangun struktur halaman website.
- **CSS3:** Digunakan untuk mengatur desain, warna, tata letak, dan tampilan responsif.
- **JavaScript:** Digunakan untuk mengatur interaksi pengguna, validasi formulir, pop-up, serta fungsi pengelolaan data pada prototipe.

### B. Backend
- **PHP:** Digunakan atau direncanakan untuk menangani proses pengiriman laporan, autentikasi administrator, serta pengolahan data antara website dan database.

### C. Database
- **MySQL:** Digunakan atau direncanakan sebagai tempat penyimpanan data laporan barang hilang, barang temuan, data pelapor, dan status laporan.

### D. Software Pendukung
- Visual Studio Code sebagai editor kode program.
- XAMPP sebagai server lokal untuk menjalankan Apache, PHP, dan MySQL.
- phpMyAdmin untuk mengelola database.
- Google Chrome atau Mozilla Firefox sebagai browser.

**Keterangan:** Pada prototipe yang dikembangkan sebelumnya, penyimpanan data masih menggunakan `localStorage` JavaScript. PHP dan MySQL merupakan tahap integrasi lanjutan. Status implementasinya perlu disesuaikan dengan versi project yang benar-benar dikumpulkan.

## 5. Ringkasan Fitur yang Diimplementasikan

### A. Fitur Pengguna
1. Halaman utama Lost & Found Campus UNIPMA.
2. Tampilan logo dan identitas kampus.
3. Navigasi website.
4. Pilihan pelaporan barang hilang dan barang temuan.
5. Pop-up formulir laporan barang hilang.
6. Pop-up formulir laporan barang temuan.
7. Input informasi barang.
8. Upload foto barang.
9. Validasi data formulir.
10. Tampilan daftar informasi barang yang dilaporkan.

### B. Fitur Administrator
1. Pop-up login administrator.
2. Halaman dashboard admin yang terpisah dari halaman utama.
3. Tampilan ringkasan jumlah laporan.
4. Daftar laporan barang hilang dan barang temuan.
5. Fitur verifikasi laporan.
6. Fitur mengubah status laporan.
7. Fitur menghapus laporan.

### C. Pengembangan Backend dan Database
Fitur yang menjadi bagian integrasi lanjutan:
1. Koneksi PHP dengan MySQL.
2. Penyimpanan laporan ke database.
3. Pengambilan data laporan dari database.
4. Autentikasi admin melalui PHP.
5. Penyimpanan foto barang pada server.

## 6. Struktur Folder Hasil UAS

Berikut struktur folder project yang disarankan:

```text
lost-found-campus/
│
├── index.html
├── admin.html
│
├── tampilan.css
├── admin.css
│
├── fungsi.js
├── admin.js
│
├── assets/
│   ├── images/
│   │   └── logo-unipma.webp
│   │
│   └── uploads/
│
├── config/
│   └── database.php
│
├── backend/
│   ├── login.php
│   ├── logout.php
│   ├── tambah_laporan.php
│   ├── ambil_laporan.php
│   ├── ubah_status.php
│   └── hapus_laporan.php
│
├── database/
│   └── lost_found.sql
│
└── README.md
```

Keterangan folder dan file:

- `index.html`: Halaman utama website.
- `admin.html`: Halaman dashboard administrator.
- `tampilan.css`: Pengaturan desain halaman utama.
- `admin.css`: Pengaturan desain dashboard admin.
- `fungsi.js`: Fungsi interaksi pada halaman utama.
- `admin.js`: Fungsi interaksi pada dashboard admin.
- `assets/images/`: Menyimpan logo dan gambar pendukung.
- `assets/uploads/`: Menyimpan foto barang yang dilaporkan.
- `config/database.php`: Konfigurasi koneksi database.
- `backend/`: Berisi file PHP untuk proses aplikasi.
- `database/lost_found.sql`: File database untuk proses import.
- `README.md`: Dokumentasi project.

Struktur folder di atas merupakan struktur target untuk versi yang telah terintegrasi dengan PHP dan MySQL. Jika file backend belum dibuat, folder tersebut perlu ditambahkan pada tahap integrasi.

## 7. Petunjuk Instalasi dan Konfigurasi Aplikasi

### A. Persiapan Software

Sebelum menjalankan aplikasi, instal beberapa software berikut:

1. XAMPP.
2. Visual Studio Code.
3. Browser Google Chrome atau Mozilla Firefox.

### B. Instalasi Project

1. Unduh project Lost & Found Campus UNIPMA.
2. Ekstrak file project jika masih berbentuk ZIP.
3. Pindahkan folder project ke direktori `htdocs` pada folder instalasi XAMPP.

Contoh lokasi:

```text
C:\xampp\htdocs\lost-found-campus
```

4. Buka XAMPP Control Panel.
5. Jalankan Apache.
6. Jalankan MySQL apabila aplikasi sudah menggunakan database.

### C. Konfigurasi Aplikasi

Pastikan seluruh file HTML, CSS, JavaScript, PHP, dan folder pendukung berada pada struktur folder yang benar.

Jika menggunakan PHP dan MySQL, pastikan file konfigurasi database sudah disesuaikan dengan pengaturan MySQL lokal.

## 8. Petunjuk Menjalankan Aplikasi

### A. Menjalankan Halaman Utama

1. Buka XAMPP Control Panel.
2. Aktifkan Apache.
3. Aktifkan MySQL jika sudah menggunakan database.
4. Buka browser.
5. Masukkan alamat:

```text
http://localhost/lost-found-campus/
```

6. Halaman utama Lost & Found Campus UNIPMA akan ditampilkan.

### B. Menggunakan Fitur Pelaporan

1. Klik tombol **Laporkan Barang**.
2. Pilih salah satu jenis laporan:
   - Barang Hilang.
   - Barang Temuan.
3. Isi formulir sesuai informasi barang.
4. Unggah foto barang jika tersedia.
5. Isi nama dan kontak pelapor.
6. Klik tombol kirim laporan.
7. Laporan akan diproses sesuai sistem penyimpanan yang digunakan.

### C. Menjalankan Dashboard Admin

Buka halaman admin melalui alamat:

```text
http://localhost/lost-found-campus/admin.html
```

Admin dapat masuk melalui fitur login dan melakukan pengelolaan laporan sesuai hak akses yang tersedia.

Untuk versi prototipe, login admin masih berupa simulasi JavaScript. Pada versi backend, login harus menggunakan autentikasi PHP dan session agar akses dashboard lebih aman.

## 9. Petunjuk Konfigurasi dan Import Database

Bagian ini digunakan apabila project sudah terintegrasi dengan PHP dan MySQL.

### A. Membuat Database

1. Jalankan Apache dan MySQL melalui XAMPP.
2. Buka browser.
3. Masukkan alamat:

```text
http://localhost/phpmyadmin
```

4. Klik menu **New**.
5. Buat database dengan nama:

```sql
lost_found_campus
```

6. Klik Create.

### B. Import Database

1. Pilih database `lost_found_campus`.
2. Klik menu **Import**.
3. Klik tombol **Choose File**.
4. Pilih file `lost_found.sql` yang terdapat di folder `database`.
5. Klik tombol **Import** atau **Go**.
6. Tunggu sampai proses import selesai.
7. Periksa apakah tabel database sudah berhasil dibuat.

### C. Konfigurasi Koneksi Database

Buat file `database.php` pada folder `config`.

Contoh isi file:

```php
<?php

$host = "localhost";
$user = "root";
$password = "";
$database = "lost_found_campus";

$conn = new mysqli(
    $host,
    $user,
    $password,
    $database
);

if ($conn->connect_error) {
    die("Koneksi database gagal: " .
        $conn->connect_error);
}

$conn->set_charset("utf8mb4");

?>
```

Sesuaikan konfigurasi host, username, password, dan nama database dengan pengaturan MySQL pada komputer.

### D. Pengujian Koneksi Database

Untuk memastikan koneksi berhasil, buat file `test_koneksi.php` pada folder utama project.

```php
<?php

require_once "config/database.php";

echo "Koneksi database berhasil!";

?>
```

Kemudian buka browser dan akses:

```text
http://localhost/lost-found-campus/test_koneksi.php
```

Jika muncul pesan **Koneksi database berhasil!**, berarti koneksi PHP dengan MySQL telah berhasil dilakukan.

Setelah pengujian, hapus file `test_koneksi.php`.

### E. Catatan

File `lost_found.sql` harus tersedia dan berisi struktur tabel yang sesuai dengan kode PHP aplikasi. Jika file tersebut belum dibuat, database belum dapat diimpor.

---

**Nama Project:** Lost & Found Campus UNIPMA  
**Jenis Aplikasi:** Website Pelaporan Barang Hilang dan Barang Temuan  
**Platform:** Web  
**Tujuan:** Mempermudah proses pelaporan, pencarian, dan pengelolaan barang hilang maupun barang temuan di lingkungan kampus.
