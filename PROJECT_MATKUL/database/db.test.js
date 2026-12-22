const assert = require("node:assert/strict");
const LostFoundDB = require("./db.js");

function createMockLocalStorage(initial = {}) {
    const store = new Map(Object.entries(initial));
    return {
        getItem(key) { return store.has(key) ? store.get(key) : null; },
        setItem(key, val) { store.set(key, String(val)); },
        removeItem(key) { store.delete(key); }
    };
}

async function runTests() {
    // 1. Inisialisasi + Seed Data + Migrasi Data Lama
    const legacyData = [
        {
            id: 99,
            nama: "Kartu Mahasiswa",
            kategori: "Aksesori",
            jenis: "Temuan",
            tanggal: "2026-11-01",
            lokasi: "Kantin Kampus",
            deskripsi: "KTM ditemukan di meja kantin.",
            ciriKhusus: "NIM berakhiran 042",
            penyimpanan: "Pos Satpam",
            pelapor: "Rina",
            kontak: "08123456789",
            status: "Aktif",
            foto: ""
        }
    ];
    const mockStorage = createMockLocalStorage({
        lostFoundCampus: JSON.stringify(legacyData)
    });
    const db = LostFoundDB._createDatabase({ localStorage: mockStorage });

    await db.init();
    const categories = await db.getCategories();
    assert.equal(categories.length, 7, "Harus ada 7 kategori default");

    const publicReports = await db.getPublicReports();
    assert.equal(publicReports.length, 4, "3 seed awal + 1 data migrasi harus aktif");

    const migrated = publicReports.find(r => r.nama === "Kartu Mahasiswa");
    assert.ok(migrated, "Laporan hasil migrasi harus tersedia");
    assert.equal(migrated.kategori, "Aksesoris", "Alias kategori Aksesori harus dinormalisasi ke Aksesoris");
    assert.equal(migrated.ciriKhusus, undefined, "Data rahasia tidak boleh bocor ke daftar publik");

    // 2. Autentikasi Admin dengan SHA-256
    const badAuth = await db.authenticateAdmin("admin", "salah");
    assert.equal(badAuth, null, "Password salah harus ditolak");

    const goodAuth = await db.authenticateAdmin("admin", "admin123");
    assert.ok(goodAuth && goodAuth.username === "admin", "Admin default harus lolos login");

    // 3. Pembuatan Laporan Baru + Normalisasi Pelapor & Lokasi
    const created = await db.createReport({
        jenis: "Hilang",
        nama: "Flashdisk 64GB",
        kategori: "Elektronik",
        tanggal: "2026-12-08",
        lokasi: "Lab Komputer 1",
        deskripsi: "Flashdisk warna silver tertinggal di PC 12.",
        ciriKhusus: "Ada gantungan tali biru",
        pelapor: "Dewi",
        kontak: "08987654321"
    });
    assert.equal(created.status, "Menunggu Verifikasi");
    assert.match(created.kode_laporan, /^LP-2026-\d{4}$/);

    // Belum muncul di publik sebelum diverifikasi admin
    const beforeVerify = await db.getPublicReports({ keyword: "Flashdisk" });
    assert.equal(beforeVerify.length, 0);

    // 4. Verifikasi Status + Audit Log
    const verified = await db.updateReportStatus(created.id, "Aktif", goodAuth.id, "Lolos verifikasi admin");
    assert.equal(verified.status, "Aktif");
    assert.equal(verified.diverifikasi_oleh, "Administrator Kampus");
    assert.equal(verified.status_logs.length, 2);

    const afterVerify = await db.getPublicReports({ keyword: "Flashdisk" });
    assert.equal(afterVerify.length, 1);

    // 5. Pengajuan Klaim & Persetujuan Admin
    const claim = await db.createClaim(created.id, {
        nama_pengklaim: "Rudi",
        kontak_pengklaim: "08555111222",
        bukti_ciri_khusus: "Ada gantungan tali biru"
    });
    assert.equal(claim.status_klaim, "Menunggu");

    await db.reviewClaim(claim.id, "Disetujui", goodAuth.id, "Ciri khusus cocok");
    const afterClaim = await db.getReportById(created.id, { includeSecret: true });
    assert.equal(afterClaim.status, "Selesai", "Laporan harus otomatis Selesai saat klaim disetujui");
    assert.equal(afterClaim.claims[0].status_klaim, "Disetujui");

    // 6. Hapus Laporan & Cascade Delete Klaim + Log
    const deleted = await db.deleteReport(created.id);
    assert.equal(deleted, true);

    const snapshot = await db.exportDatabase();
    assert.equal(snapshot.tables.admins[0].password_hash, undefined, "Ekspor JSON tidak boleh memuat password_hash");
    assert.equal(snapshot.tables.claims.filter(c => c.report_id === created.id).length, 0);
    assert.equal(snapshot.tables.status_logs.filter(l => l.report_id === created.id).length, 0);

    // 7. Mode Backend PHP (simulasi fetch ke endpoint php/*.php)
    const calls = [];
    const mockFetch = async (url, opts = {}) => {
        calls.push({ url, method: opts.method || "GET", body: opts.body || null });
        const payload = (data, status = 200) => ({
            ok: status >= 200 && status < 300,
            status,
            headers: { get: (name) => (name === "X-App-Backend" ? "php-mysql" : null) },
            json: async () => data
        });

        if (url.includes("/auth.php")) {
            const body = opts.body ? JSON.parse(opts.body) : {};
            if (body.action === "login") {
                return payload({ ok: true, admin: { id: 1, username: "admin", nama_lengkap: "Administrator Kampus", role: "superadmin" } });
            }
            return payload({ ok: true, authenticated: true });
        }
        if (url.endsWith("/categories.php")) {
            return payload({ ok: true, data: [{ id: 1, nama_kategori: "Elektronik", ikon: "💻", aktif: true }] });
        }
        if (url.includes("/reports.php?mode=admin")) {
            return payload({
                ok: true,
                engine: "PHP + MySQL (PDO)",
                stats: { totalLaporan: 1, totalHilang: 1, totalTemuan: 0, totalMenunggu: 0, totalKlaimMenunggu: 0 },
                reports: [{ id: 10, kode_laporan: "LP-2026-0010", nama: "Charger", foto: "uploads/foto_test.webp" }]
            });
        }
        if (url.endsWith("/reports.php") && opts.method === "POST") {
            return payload({ ok: true, data: { id: 10, kode_laporan: "LP-2026-0010", nama: "Charger", foto: "uploads/foto_test.webp" } }, 201);
        }
        return payload({ ok: false, error: "Not found" }, 404);
    };

    const phpDb = LostFoundDB._createDatabase({
        fetch: mockFetch,
        forcePhp: true,
        apiBase: "http://localhost/PROJECT_MATKUL/php"
    });
    assert.equal(await phpDb.getStorageEngine(), "PHP + MySQL (PDO)");
    const phpCats = await phpDb.getCategories();
    assert.equal(phpCats[0].nama_kategori, "Elektronik");
    const phpAdmin = await phpDb.authenticateAdmin("admin", "admin123");
    assert.equal(phpAdmin.username, "admin");
    const phpDash = await phpDb.getDashboardData();
    assert.equal(phpDash.reports[0].kode_laporan, "LP-2026-0010");
    const phpCreated = await phpDb.createReport({
        jenis: "Hilang",
        nama: "Charger",
        kategori: "Elektronik",
        tanggal: "2026-12-18",
        lokasi: "Lab",
        deskripsi: "Putih",
        pelapor: "Ali",
        kontak: "081"
    });
    assert.equal(phpCreated.foto, "http://localhost/PROJECT_MATKUL/uploads/foto_test.webp");
    await phpDb.logoutAdmin();
    assert.ok(calls.some(c => c.url === "http://localhost/PROJECT_MATKUL/php/auth.php" && c.method === "POST"));

    console.log("SEMUA_TEST_DATABASE_LULUS");
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
