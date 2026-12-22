/**
 * Temukan Kembali - Mesin Database Terstruktur (Client-Side Relational Store)
 *
 * Mengimplementasikan skema relasional 7 tabel:
 *   1. admins      - Akun pengelola & petugas kampus
 *   2. categories  - Master kategori barang
 *   3. locations   - Master lokasi kampus
 *   4. reporters   - Data pelapor ternormalisasi
 *   5. reports     - Data laporan barang hilang & temuan
 *   6. claims      - Pengajuan klaim & verifikasi ciri khusus
 *   7. status_logs - Riwayat perubahan status laporan (audit trail)
 *
 * Menggunakan IndexedDB pada protokol http(s):// dan fallback relasional
 * terstruktur di localStorage pada file:// atau browser terbatas.
 */
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.LostFoundDB = factory();
    }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    const DB_NAME = "TemukanKembaliDB";
    const DB_VERSION = 1;
    const FALLBACK_KEY = "TemukanKembaliDB_v1";
    const LEGACY_KEY = "lostFoundCampus";
    const MIGRATED_KEY = "TemukanKembaliDB_migrated";

    const ALLOWED_JENIS = ["Hilang", "Temuan"];
    const ALLOWED_STATUS = [
        "Menunggu Verifikasi",
        "Aktif",
        "Diklaim",
        "Selesai",
        "Ditolak"
    ];
    const ALLOWED_CLAIM_STATUS = ["Menunggu", "Disetujui", "Ditolak"];

    const TABLE_SCHEMAS = {
        admins: {
            keyPath: "id",
            indexes: [
                { name: "username", keyPath: "username", unique: true }
            ]
        },
        categories: {
            keyPath: "id",
            indexes: [
                { name: "kode", keyPath: "kode", unique: true },
                { name: "nama_kategori", keyPath: "nama_kategori", unique: true }
            ]
        },
        locations: {
            keyPath: "id",
            indexes: [
                { name: "nama_lokasi", keyPath: "nama_lokasi", unique: true }
            ]
        },
        reporters: {
            keyPath: "id",
            indexes: [
                { name: "nama", keyPath: "nama", unique: false },
                { name: "kontak", keyPath: "kontak", unique: false }
            ]
        },
        reports: {
            keyPath: "id",
            indexes: [
                { name: "kode_laporan", keyPath: "kode_laporan", unique: true },
                { name: "jenis", keyPath: "jenis", unique: false },
                { name: "status", keyPath: "status", unique: false },
                { name: "category_id", keyPath: "category_id", unique: false },
                { name: "location_id", keyPath: "location_id", unique: false },
                { name: "reporter_id", keyPath: "reporter_id", unique: false },
                { name: "tanggal_kejadian", keyPath: "tanggal_kejadian", unique: false }
            ]
        },
        claims: {
            keyPath: "id",
            indexes: [
                { name: "report_id", keyPath: "report_id", unique: false },
                { name: "status_klaim", keyPath: "status_klaim", unique: false }
            ]
        },
        status_logs: {
            keyPath: "id",
            indexes: [
                { name: "report_id", keyPath: "report_id", unique: false },
                { name: "admin_id", keyPath: "admin_id", unique: false },
                { name: "changed_at", keyPath: "changed_at", unique: false }
            ]
        }
    };

    const CATEGORY_ALIASES = {
        "Aksesori": "Aksesoris",
        "Dompet & Tas": "Dompet dan Tas"
    };

    // SHA-256 murni JS sebagai fallback agar hashing identik di semua konteks.
    function sha256Fallback(message) {
        const bytes = new TextEncoder().encode(String(message));
        const K = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
            0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
            0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
            0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
        ];
        const H = [
            0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
            0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
        ];

        const bitLen = bytes.length * 8;
        const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
        const padded = new Uint8Array(paddedLen);
        padded.set(bytes);
        padded[bytes.length] = 0x80;
        const view = new DataView(padded.buffer);
        view.setUint32(paddedLen - 4, bitLen >>> 0, false);
        view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000) >>> 0, false);

        const w = new Uint32Array(64);
        const rotr = (x, n) => (x >>> n) | (x << (32 - n));

        for (let offset = 0; offset < paddedLen; offset += 64) {
            for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
            for (let i = 16; i < 64; i++) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }
            let [a, b, c, d, e, f, g, h] = H;
            for (let i = 0; i < 64; i++) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                const ch = (e & f) ^ (~e & g);
                const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + temp1) >>> 0;
                d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }
            H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
            H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
            H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
            H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
        }
        return H.map(v => v.toString(16).padStart(8, "0")).join("");
    }

    async function hashPassword(password) {
        const text = String(password ?? "");
        if (typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined") {
            try {
                const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
                return Array.from(new Uint8Array(digest))
                    .map(b => b.toString(16).padStart(2, "0"))
                    .join("");
            } catch {
                // Gunakan fallback jika crypto.subtle diblokir di konteks non-aman.
            }
        }
        return sha256Fallback(text);
    }

    function nowISO() {
        return new Date().toISOString();
    }

    function slugify(text) {
        return String(text || "")
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "item";
    }

    function clone(val) {
        return JSON.parse(JSON.stringify(val));
    }

    // ============================================================
    // ADAPTER PENYIMPANAN (IndexedDB & Fallback Relasional)
    // ============================================================

    class IndexedDBAdapter {
        constructor() {
            this.db = null;
            this.name = "IndexedDB";
        }

        async open() {
            if (this.db) return this.db;
            this.db = await new Promise((resolve, reject) => {
                const req = indexedDB.open(DB_NAME, DB_VERSION);
                req.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    Object.entries(TABLE_SCHEMAS).forEach(([table, schema]) => {
                        let store;
                        if (!db.objectStoreNames.contains(table)) {
                            store = db.createObjectStore(table, { keyPath: schema.keyPath });
                        } else {
                            store = event.target.transaction.objectStore(table);
                        }
                        schema.indexes.forEach(idx => {
                            if (!store.indexNames.contains(idx.name)) {
                                store.createIndex(idx.name, idx.keyPath, { unique: idx.unique });
                            }
                        });
                    });
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error || new Error("Gagal membuka IndexedDB."));
            });
            return this.db;
        }

        async getAll(table) {
            const db = await this.open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(table, "readonly");
                const req = tx.objectStore(table).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
        }

        async getById(table, id) {
            const db = await this.open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(table, "readonly");
                const req = tx.objectStore(table).get(id);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
        }

        async put(table, record) {
            const db = await this.open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(table, "readwrite");
                const req = tx.objectStore(table).put(record);
                req.onsuccess = () => resolve(record);
                req.onerror = () => reject(req.error);
            });
        }

        async putMany(table, records) {
            if (!records.length) return;
            const db = await this.open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(table, "readwrite");
                const store = tx.objectStore(table);
                records.forEach(rec => store.put(rec));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        }

        async remove(table, id) {
            const db = await this.open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(table, "readwrite");
                tx.objectStore(table).delete(id);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        }

        async clearAll() {
            const db = await this.open();
            const tables = Object.keys(TABLE_SCHEMAS);
            return new Promise((resolve, reject) => {
                const tx = db.transaction(tables, "readwrite");
                tables.forEach(t => tx.objectStore(t).clear());
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        }
    }

    class RelationalStorageAdapter {
        constructor(storageRef) {
            this.storage = storageRef || null;
            this.memoryState = this._emptyState();
            this.name = this.storage ? "LocalStorage (Relational)" : "Memory (Relational)";
        }

        _emptyState() {
            const state = {};
            Object.keys(TABLE_SCHEMAS).forEach(table => { state[table] = []; });
            return state;
        }

        _readState() {
            if (!this.storage) return this.memoryState;
            try {
                const raw = this.storage.getItem(FALLBACK_KEY);
                if (!raw) return this._emptyState();
                const parsed = JSON.parse(raw);
                const state = this._emptyState();
                Object.keys(TABLE_SCHEMAS).forEach(table => {
                    if (Array.isArray(parsed[table])) state[table] = parsed[table];
                });
                return state;
            } catch {
                return this._emptyState();
            }
        }

        _writeState(state) {
            if (!this.storage) {
                this.memoryState = state;
                return;
            }
            this.storage.setItem(FALLBACK_KEY, JSON.stringify(state));
        }

        _enforceUnique(table, records, incoming) {
            const schema = TABLE_SCHEMAS[table];
            schema.indexes.filter(i => i.unique).forEach(idx => {
                const conflict = records.find(
                    r => r[schema.keyPath] !== incoming[schema.keyPath] &&
                         r[idx.keyPath] !== undefined &&
                         r[idx.keyPath] === incoming[idx.keyPath]
                );
                if (conflict) {
                    throw new Error(`Pelanggaran indeks unik pada ${table}.${idx.keyPath}`);
                }
            });
        }

        async open() { return true; }

        async getAll(table) {
            return clone(this._readState()[table] || []);
        }

        async getById(table, id) {
            const keyPath = TABLE_SCHEMAS[table].keyPath;
            const found = (this._readState()[table] || []).find(r => r[keyPath] === id);
            return found ? clone(found) : null;
        }

        async put(table, record) {
            const state = this._readState();
            const keyPath = TABLE_SCHEMAS[table].keyPath;
            const list = state[table];
            this._enforceUnique(table, list, record);
            const idx = list.findIndex(r => r[keyPath] === record[keyPath]);
            if (idx >= 0) list[idx] = clone(record);
            else list.push(clone(record));
            this._writeState(state);
            return clone(record);
        }

        async putMany(table, records) {
            const state = this._readState();
            const keyPath = TABLE_SCHEMAS[table].keyPath;
            const list = state[table];
            records.forEach(record => {
                this._enforceUnique(table, list, record);
                const idx = list.findIndex(r => r[keyPath] === record[keyPath]);
                if (idx >= 0) list[idx] = clone(record);
                else list.push(clone(record));
            });
            this._writeState(state);
        }

        async remove(table, id) {
            const state = this._readState();
            const keyPath = TABLE_SCHEMAS[table].keyPath;
            state[table] = state[table].filter(r => r[keyPath] !== id);
            this._writeState(state);
        }

        async clearAll() {
            this._writeState(this._emptyState());
        }
    }

    // ============================================================
    // SEED DATA AWAL
    // ============================================================

    const DEFAULT_CATEGORIES = [
        { id: 1, kode: "elektronik", nama_kategori: "Elektronik", ikon: "💻", aktif: true },
        { id: 2, kode: "alat-tulis", nama_kategori: "Alat Tulis", ikon: "✏️", aktif: true },
        { id: 3, kode: "aksesoris", nama_kategori: "Aksesoris", ikon: "👓", aktif: true },
        { id: 4, kode: "dompet-tas", nama_kategori: "Dompet dan Tas", ikon: "👛", aktif: true },
        { id: 5, kode: "botol-minum", nama_kategori: "Botol Minum", ikon: "🥤", aktif: true },
        { id: 6, kode: "dokumen", nama_kategori: "Dokumen", ikon: "📄", aktif: true },
        { id: 7, kode: "lainnya", nama_kategori: "Lainnya", ikon: "📦", aktif: true }
    ];

    const DEFAULT_LOCATIONS = [
        { id: 1, nama_lokasi: "Gedung A - Lantai 2", gedung: "Gedung A", lantai: "Lantai 2", aktif: true },
        { id: 2, nama_lokasi: "Perpustakaan Kampus", gedung: "Perpustakaan", lantai: "Lantai 1", aktif: true },
        { id: 3, nama_lokasi: "Area Parkir Kampus", gedung: "Area Parkir", lantai: "Luar Ruangan", aktif: true },
        { id: 4, nama_lokasi: "Ruang Administrasi", gedung: "Gedung Rektorat", lantai: "Lantai 1", aktif: true }
    ];

    const DEFAULT_REPORTERS = [
        { id: 1, nama: "Andi", kontak: "Hubungi petugas kampus", peran: "Mahasiswa", created_at: "2026-10-28T08:00:00.000Z" },
        { id: 2, nama: "Budi", kontak: "Hubungi petugas kampus", peran: "Mahasiswa", created_at: "2026-10-27T08:00:00.000Z" },
        { id: 3, nama: "Siti", kontak: "Hubungi petugas kampus", peran: "Mahasiswa", created_at: "2026-10-26T08:00:00.000Z" }
    ];

    const DEFAULT_REPORTS = [
        {
            id: 1,
            kode_laporan: "LP-2026-0001",
            jenis: "Temuan",
            nama_barang: "Tumbler Hitam",
            category_id: 5,
            location_id: 1,
            reporter_id: 1,
            tanggal_kejadian: "2026-10-28",
            deskripsi: "Tumbler berwarna hitam ditemukan di ruang kelas.",
            ciri_khusus: "Ada stiker kecil di bagian bawah.",
            lokasi_penyimpanan: "Ruang Administrasi",
            foto: "tumbler.jpeg",
            status: "Aktif",
            verified_by: 1,
            created_at: "2026-10-28T08:05:00.000Z",
            updated_at: "2026-10-28T08:10:00.000Z"
        },
        {
            id: 2,
            kode_laporan: "LP-2026-0002",
            jenis: "Hilang",
            nama_barang: "Laptop",
            category_id: 1,
            location_id: 2,
            reporter_id: 2,
            tanggal_kejadian: "2026-10-27",
            deskripsi: "Laptop berwarna perak hilang di perpustakaan.",
            ciri_khusus: "Terdapat goresan pada bagian belakang.",
            lokasi_penyimpanan: "",
            foto: "Laptop.jpeg",
            status: "Aktif",
            verified_by: 1,
            created_at: "2026-10-27T08:05:00.000Z",
            updated_at: "2026-10-27T08:10:00.000Z"
        },
        {
            id: 3,
            kode_laporan: "LP-2026-0003",
            jenis: "Temuan",
            nama_barang: "Dompet Coklat",
            category_id: 4,
            location_id: 3,
            reporter_id: 3,
            tanggal_kejadian: "2026-10-26",
            deskripsi: "Dompet berwarna cokelat ditemukan dekat parkiran.",
            ciri_khusus: "Terdapat gantungan kecil di resleting.",
            lokasi_penyimpanan: "Ruang Administrasi",
            foto: "dompet.jpeg",
            status: "Aktif",
            verified_by: 1,
            created_at: "2026-10-26T08:05:00.000Z",
            updated_at: "2026-10-26T08:10:00.000Z"
        }
    ];

    const DEFAULT_STATUS_LOGS = [
        { id: 1, report_id: 1, admin_id: 1, status_lama: "Menunggu Verifikasi", status_baru: "Aktif", catatan: "Data awal terverifikasi", changed_at: "2026-10-28T08:10:00.000Z" },
        { id: 2, report_id: 2, admin_id: 1, status_lama: "Menunggu Verifikasi", status_baru: "Aktif", catatan: "Data awal terverifikasi", changed_at: "2026-10-27T08:10:00.000Z" },
        { id: 3, report_id: 3, admin_id: 1, status_lama: "Menunggu Verifikasi", status_baru: "Aktif", catatan: "Data awal terverifikasi", changed_at: "2026-10-26T08:10:00.000Z" }
    ];

    // ============================================================
    // INSTANCE UTAMA DATABASE
    // ============================================================

    function createDatabase(options = {}) {
        let adapter = options.adapter || null;
        let initPromise = null;
        let phpMode = false;
        let phpEngineLabel = "PHP + MySQL (PDO)";
        let activeApiBase = options.apiBase || "php";
        let fetchCredentials = "same-origin";
        const fetchFn = options.fetch || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
        const storageRef = options.localStorage !== undefined
            ? options.localStorage
            : (typeof localStorage !== "undefined" ? localStorage : null);

        function normalizePhpReport(report) {
            if (!report || !report.foto) return report;
            const rawFoto = String(report.foto).trim();
            if (/^(data:|https?:\/\/|\/)/i.test(rawFoto)) return report;
            const baseRoot = activeApiBase.replace(/\/?php\/?$/i, "");
            if (!baseRoot) return report;
            return {
                ...report,
                foto: `${baseRoot}/${rawFoto.replace(/^\/+/, "")}`
            };
        }

        async function requestPhp(path, fetchOptions = {}) {
            const url = `${activeApiBase}/${path}`;
            const headers = {
                ...(fetchOptions.body && !(typeof FormData !== "undefined" && fetchOptions.body instanceof FormData)
                    ? { "Content-Type": "application/json" }
                    : {}),
                ...(fetchOptions.headers || {})
            };
            const response = await fetchFn(url, {
                credentials: fetchCredentials,
                ...fetchOptions,
                headers
            });
            let data = null;
            try {
                data = await response.json();
            } catch {
                throw new Error("Respons server PHP tidak berformat JSON.");
            }
            if (!response.ok || !data || data.ok === false) {
                const err = new Error((data && data.error) || `Kesalahan server (${response.status})`);
                err.status = response.status;
                throw err;
            }
            return data;
        }

        async function detectPhpBackend() {
            if (options.forcePhp === true) {
                phpMode = true;
                return true;
            }
            if (options.adapter || options.localStorage !== undefined || !fetchFn) {
                return false;
            }
            const isFileProtocol = typeof location !== "undefined" && location.protocol === "file:";
            if (isFileProtocol) {
                return false;
            }

            const candidates = [activeApiBase];
            if (!options.apiBase && typeof location !== "undefined") {
                const isLocalDev = location.hostname === "127.0.0.1" || location.hostname === "localhost";
                if (isLocalDev && location.port && location.port !== "80" && location.port !== "8000") {
                    candidates.push("http://127.0.0.1:8000/php", "http://localhost/PROJECT_MATKUL/php");
                }
            }

            for (const candidate of candidates) {
                try {
                    const isCrossOrigin = /^https?:\/\//i.test(candidate);
                    const cred = isCrossOrigin ? "include" : "same-origin";
                    const res = await fetchFn(`${candidate}/auth.php?action=check`, {
                        credentials: cred
                    });
                    const isPhpBackend = res.headers && res.headers.get("X-App-Backend") === "php-mysql";
                    if (!isPhpBackend) {
                        continue;
                    }
                    const data = await res.json();
                    if (res.ok && data && data.ok) {
                        activeApiBase = candidate;
                        fetchCredentials = cred;
                        phpMode = true;
                        return true;
                    }
                    if (data && data.error) {
                        console.warn("Backend PHP terdeteksi, namun database MySQL bermasalah:", data.error);
                    }
                } catch {
                    // Coba kandidat berikutnya atau gunakan penyimpanan lokal terstruktur.
                }
            }
            return false;
        }

        async function selectAdapter() {
            if (adapter) {
                await adapter.open();
                return adapter;
            }
            const isFileProtocol = typeof location !== "undefined" && location.protocol === "file:";
            const canTryIDB = !isFileProtocol && typeof indexedDB !== "undefined";
            if (canTryIDB) {
                const idb = new IndexedDBAdapter();
                try {
                    await idb.open();
                    adapter = idb;
                    return adapter;
                } catch {
                    // Fallback ke RelationalStorageAdapter jika IndexedDB ditolak.
                }
            }
            adapter = new RelationalStorageAdapter(storageRef);
            await adapter.open();
            return adapter;
        }

        function nextId(records) {
            if (!records.length) return 1;
            return Math.max(...records.map(r => Number(r.id) || 0)) + 1;
        }

        function generateKodeLaporan(existingReports, tanggal) {
            const yearMatch = String(tanggal || "").match(/^(\d{4})/);
            const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
            const prefix = `LP-${year}-`;
            const maxSeq = existingReports.reduce((max, r) => {
                if (String(r.kode_laporan || "").startsWith(prefix)) {
                    const seq = Number(String(r.kode_laporan).slice(prefix.length)) || 0;
                    return Math.max(max, seq);
                }
                return max;
            }, 0);
            return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
        }

        async function seedIfEmpty(activeAdapter) {
            const existingAdmins = await activeAdapter.getAll("admins");
            if (existingAdmins.length === 0) {
                const adminHash = await hashPassword("admin123");
                await activeAdapter.put("admins", {
                    id: 1,
                    username: "admin",
                    nama_lengkap: "Administrator Kampus",
                    password_hash: adminHash,
                    role: "superadmin",
                    aktif: true,
                    created_at: "2026-10-26T07:00:00.000Z"
                });
            }

            const existingCategories = await activeAdapter.getAll("categories");
            if (existingCategories.length === 0) {
                await activeAdapter.putMany("categories", DEFAULT_CATEGORIES);
            }

            const existingLocations = await activeAdapter.getAll("locations");
            if (existingLocations.length === 0) {
                await activeAdapter.putMany("locations", DEFAULT_LOCATIONS);
            }

            const existingReports = await activeAdapter.getAll("reports");
            if (existingReports.length === 0) {
                const existingReporters = await activeAdapter.getAll("reporters");
                if (existingReporters.length === 0) {
                    await activeAdapter.putMany("reporters", DEFAULT_REPORTERS);
                }
                await activeAdapter.putMany("reports", DEFAULT_REPORTS);
                const existingLogs = await activeAdapter.getAll("status_logs");
                if (existingLogs.length === 0) {
                    await activeAdapter.putMany("status_logs", DEFAULT_STATUS_LOGS);
                }
            }
        }

        async function resolveCategory(activeAdapter, namaKategori) {
            const normalizedName = CATEGORY_ALIASES[String(namaKategori || "").trim()] || String(namaKategori || "").trim() || "Lainnya";
            const categories = await activeAdapter.getAll("categories");
            const found = categories.find(
                c => c.nama_kategori.toLowerCase() === normalizedName.toLowerCase()
            );
            if (found) return found;

            const created = {
                id: nextId(categories),
                kode: slugify(normalizedName),
                nama_kategori: normalizedName,
                ikon: "📦",
                aktif: true
            };
            await activeAdapter.put("categories", created);
            return created;
        }

        async function resolveLocation(activeAdapter, namaLokasi) {
            const clean = String(namaLokasi || "").trim() || "Lingkungan Kampus";
            const locations = await activeAdapter.getAll("locations");
            const found = locations.find(
                l => l.nama_lokasi.toLowerCase() === clean.toLowerCase()
            );
            if (found) return found;

            const created = {
                id: nextId(locations),
                nama_lokasi: clean,
                gedung: clean.split("-")[0].trim(),
                lantai: clean.includes("-") ? clean.split("-").slice(1).join("-").trim() : "",
                aktif: true
            };
            await activeAdapter.put("locations", created);
            return created;
        }

        async function resolveReporter(activeAdapter, nama, kontak) {
            const cleanNama = String(nama || "").trim() || "Anonim";
            const cleanKontak = String(kontak || "").trim() || "-";
            const reporters = await activeAdapter.getAll("reporters");
            const found = reporters.find(
                r => r.nama.toLowerCase() === cleanNama.toLowerCase() &&
                     r.kontak.toLowerCase() === cleanKontak.toLowerCase()
            );
            if (found) return found;

            const created = {
                id: nextId(reporters),
                nama: cleanNama,
                kontak: cleanKontak,
                peran: "Umum",
                created_at: nowISO()
            };
            await activeAdapter.put("reporters", created);
            return created;
        }

        async function migrateLegacyData(activeAdapter) {
            if (!storageRef) return;
            if (storageRef.getItem(MIGRATED_KEY) === "true") return;

            const rawLegacy = storageRef.getItem(LEGACY_KEY);
            if (!rawLegacy) {
                storageRef.setItem(MIGRATED_KEY, "true");
                return;
            }

            let legacyList;
            try {
                legacyList = JSON.parse(rawLegacy);
            } catch {
                storageRef.setItem(MIGRATED_KEY, "true");
                return;
            }
            if (!Array.isArray(legacyList)) {
                storageRef.setItem(MIGRATED_KEY, "true");
                return;
            }

            const existingReports = await activeAdapter.getAll("reports");
            const existingLogs = await activeAdapter.getAll("status_logs");
            let nextReportId = nextId(existingReports);
            let nextLogId = nextId(existingLogs);

            for (const item of legacyList) {
                if (!item || !item.nama) continue;
                const duplicate = existingReports.find(
                    r => r.nama_barang.toLowerCase() === String(item.nama).trim().toLowerCase() &&
                         r.tanggal_kejadian === String(item.tanggal || "") &&
                         r.jenis === item.jenis
                );
                if (duplicate) continue;

                const cat = await resolveCategory(activeAdapter, item.kategori);
                const loc = await resolveLocation(activeAdapter, item.lokasi);
                const rep = await resolveReporter(activeAdapter, item.pelapor, item.kontak);
                const status = ALLOWED_STATUS.includes(item.status) ? item.status : "Menunggu Verifikasi";
                const jenis = ALLOWED_JENIS.includes(item.jenis) ? item.jenis : "Hilang";
                const createdReport = {
                    id: nextReportId++,
                    kode_laporan: generateKodeLaporan(existingReports, item.tanggal),
                    jenis,
                    nama_barang: String(item.nama).trim(),
                    category_id: cat.id,
                    location_id: loc.id,
                    reporter_id: rep.id,
                    tanggal_kejadian: item.tanggal || nowISO().slice(0, 10),
                    deskripsi: String(item.deskripsi || "-").trim(),
                    ciri_khusus: String(item.ciriKhusus || "").trim(),
                    lokasi_penyimpanan: String(item.penyimpanan || "").trim(),
                    foto: String(item.foto || ""),
                    status,
                    verified_by: status === "Aktif" || status === "Selesai" ? 1 : null,
                    created_at: nowISO(),
                    updated_at: nowISO()
                };
                await activeAdapter.put("reports", createdReport);
                existingReports.push(createdReport);

                const logEntry = {
                    id: nextLogId++,
                    report_id: createdReport.id,
                    admin_id: createdReport.verified_by,
                    status_lama: null,
                    status_baru: status,
                    catatan: "Migrasi otomatis dari penyimpanan lama",
                    changed_at: nowISO()
                };
                await activeAdapter.put("status_logs", logEntry);
            }

            storageRef.setItem(MIGRATED_KEY, "true");
        }

        async function init() {
            if (!initPromise) {
                initPromise = (async () => {
                    const usePhp = await detectPhpBackend();
                    if (usePhp) {
                        return { name: phpEngineLabel };
                    }
                    const activeAdapter = await selectAdapter();
                    await seedIfEmpty(activeAdapter);
                    await migrateLegacyData(activeAdapter);
                    return activeAdapter;
                })();
            }
            return initPromise;
        }

        function joinReport(report, maps, options = {}) {
            const includeSecret = Boolean(options.includeSecret);
            const category = maps.categories.get(report.category_id) || { nama_kategori: "Lainnya", ikon: "📦" };
            const location = maps.locations.get(report.location_id) || { nama_lokasi: "-" };
            const reporter = maps.reporters.get(report.reporter_id) || { nama: "-", kontak: "-" };
            const admin = report.verified_by ? maps.admins.get(report.verified_by) : null;
            const claims = maps.claimsByReport.get(report.id) || [];
            const logs = maps.logsByReport.get(report.id) || [];

            const joined = {
                id: report.id,
                kode_laporan: report.kode_laporan,
                jenis: report.jenis,
                nama: report.nama_barang,
                nama_barang: report.nama_barang,
                category_id: report.category_id,
                kategori: category.nama_kategori,
                ikon_kategori: category.ikon,
                location_id: report.location_id,
                lokasi: location.nama_lokasi,
                reporter_id: report.reporter_id,
                pelapor: reporter.nama,
                kontak: reporter.kontak,
                tanggal: report.tanggal_kejadian,
                tanggal_kejadian: report.tanggal_kejadian,
                deskripsi: report.deskripsi,
                penyimpanan: report.lokasi_penyimpanan || "",
                lokasi_penyimpanan: report.lokasi_penyimpanan || "",
                foto: report.foto || "",
                status: report.status,
                verified_by: report.verified_by || null,
                diverifikasi_oleh: admin ? admin.nama_lengkap : null,
                created_at: report.created_at,
                updated_at: report.updated_at,
                jumlah_klaim: claims.length,
                klaim_menunggu: claims.filter(c => c.status_klaim === "Menunggu").length
            };

            if (includeSecret) {
                joined.ciriKhusus = report.ciri_khusus || "";
                joined.ciri_khusus = report.ciri_khusus || "";
                joined.claims = claims.sort((a, b) => b.id - a.id);
                joined.status_logs = logs.sort((a, b) => b.id - a.id);
            }

            return joined;
        }

        async function loadRelationMaps(activeAdapter) {
            const [categories, locations, reporters, admins, claims, logs] = await Promise.all([
                activeAdapter.getAll("categories"),
                activeAdapter.getAll("locations"),
                activeAdapter.getAll("reporters"),
                activeAdapter.getAll("admins"),
                activeAdapter.getAll("claims"),
                activeAdapter.getAll("status_logs")
            ]);

            const claimsByReport = new Map();
            claims.forEach(c => {
                if (!claimsByReport.has(c.report_id)) claimsByReport.set(c.report_id, []);
                claimsByReport.get(c.report_id).push(c);
            });

            const logsByReport = new Map();
            logs.forEach(l => {
                if (!logsByReport.has(l.report_id)) logsByReport.set(l.report_id, []);
                logsByReport.get(l.report_id).push(l);
            });

            return {
                categories: new Map(categories.map(c => [c.id, c])),
                locations: new Map(locations.map(l => [l.id, l])),
                reporters: new Map(reporters.map(r => [r.id, r])),
                admins: new Map(admins.map(a => [a.id, a])),
                claimsByReport,
                logsByReport
            };
        }

        return {
            DB_NAME,
            DB_VERSION,
            ALLOWED_JENIS,
            ALLOWED_STATUS,
            ALLOWED_CLAIM_STATUS,
            init,
            hashPassword,

            async getStorageEngine() {
                const activeAdapter = await init();
                return phpMode ? phpEngineLabel : activeAdapter.name;
            },

            async getCategories() {
                const activeAdapter = await init();
                if (phpMode) {
                    const res = await requestPhp("categories.php");
                    return res.data || [];
                }
                const list = await activeAdapter.getAll("categories");
                return list.filter(c => c.aktif !== false).sort((a, b) => a.id - b.id);
            },

            async getLocations() {
                const activeAdapter = await init();
                if (phpMode) {
                    const res = await requestPhp("categories.php?type=locations");
                    return res.data || [];
                }
                const list = await activeAdapter.getAll("locations");
                return list.filter(l => l.aktif !== false).sort((a, b) => a.id - b.id);
            },

            async getPublicReports(filter = {}) {
                const activeAdapter = await init();
                if (phpMode) {
                    const params = new URLSearchParams();
                    if (filter.jenis) params.set("jenis", filter.jenis);
                    if (filter.keyword) params.set("keyword", filter.keyword);
                    if (filter.kategori) params.set("kategori", filter.kategori);
                    const query = params.toString();
                    const res = await requestPhp(`reports.php${query ? `?${query}` : ""}`);
                    return (res.data || []).map(normalizePhpReport);
                }
                const [reports, maps] = await Promise.all([
                    activeAdapter.getAll("reports"),
                    loadRelationMaps(activeAdapter)
                ]);

                const jenisFilter = filter.jenis || "Semua";
                const keyword = String(filter.keyword || "").trim().toLowerCase();
                const categoryFilter = filter.kategori ? String(filter.kategori).trim().toLowerCase() : "";

                return reports
                    .filter(r => r.status === "Aktif")
                    .map(r => joinReport(r, maps, { includeSecret: false }))
                    .filter(item => {
                        const matchJenis = jenisFilter === "Semua" || item.jenis === jenisFilter;
                        const matchCategory = !categoryFilter || item.kategori.toLowerCase() === categoryFilter;
                        const matchKeyword = !keyword ||
                            item.nama.toLowerCase().includes(keyword) ||
                            item.lokasi.toLowerCase().includes(keyword) ||
                            item.kategori.toLowerCase().includes(keyword) ||
                            item.kode_laporan.toLowerCase().includes(keyword);
                        return matchJenis && matchCategory && matchKeyword;
                    })
                    .sort((a, b) => b.id - a.id);
            },

            async getReportById(id, options = {}) {
                const activeAdapter = await init();
                if (phpMode) {
                    const secretFlag = options.includeSecret ? "1" : "0";
                    try {
                        const res = await requestPhp(`reports.php?id=${Number(id)}&secret=${secretFlag}`);
                        return res.data ? normalizePhpReport(res.data) : null;
                    } catch (err) {
                        if (err.status === 404) return null;
                        throw err;
                    }
                }
                const report = await activeAdapter.getById("reports", Number(id));
                if (!report) return null;
                const maps = await loadRelationMaps(activeAdapter);
                return joinReport(report, maps, options);
            },

            async getAllReportsForAdmin() {
                const activeAdapter = await init();
                if (phpMode) {
                    const res = await requestPhp("reports.php?mode=admin");
                    return (res.reports || []).map(normalizePhpReport);
                }
                const [reports, maps] = await Promise.all([
                    activeAdapter.getAll("reports"),
                    loadRelationMaps(activeAdapter)
                ]);
                return reports
                    .map(r => joinReport(r, maps, { includeSecret: true }))
                    .sort((a, b) => b.id - a.id);
            },

            async getDashboardData() {
                const activeAdapter = await init();
                if (phpMode) {
                    const res = await requestPhp("reports.php?mode=admin");
                    return {
                        engine: res.engine || phpEngineLabel,
                        stats: res.stats,
                        reports: (res.reports || []).map(normalizePhpReport)
                    };
                }
                const reports = await this.getAllReportsForAdmin();
                const claims = await activeAdapter.getAll("claims");
                return {
                    engine: activeAdapter.name,
                    stats: {
                        totalLaporan: reports.length,
                        totalHilang: reports.filter(x => x.jenis === "Hilang").length,
                        totalTemuan: reports.filter(x => x.jenis === "Temuan").length,
                        totalMenunggu: reports.filter(x => x.status === "Menunggu Verifikasi").length,
                        totalKlaimMenunggu: claims.filter(c => c.status_klaim === "Menunggu").length
                    },
                    reports
                };
            },

            async createReport(payload) {
                const activeAdapter = await init();
                if (phpMode) {
                    const res = await requestPhp("reports.php", {
                        method: "POST",
                        body: JSON.stringify(payload)
                    });
                    return normalizePhpReport(res.data);
                }
                const jenis = String(payload.jenis || "").trim();
                const nama = String(payload.nama || payload.nama_barang || "").trim();
                const tanggal = String(payload.tanggal || payload.tanggal_kejadian || "").trim();
                const lokasi = String(payload.lokasi || "").trim();
                const deskripsi = String(payload.deskripsi || "").trim();
                const pelapor = String(payload.pelapor || "").trim();
                const kontak = String(payload.kontak || "").trim();

                if (!ALLOWED_JENIS.includes(jenis)) {
                    throw new Error("Jenis laporan harus Hilang atau Temuan.");
                }
                if (!nama || !tanggal || !lokasi || !deskripsi || !pelapor || !kontak) {
                    throw new Error("Semua kolom wajib harus diisi.");
                }

                const [category, location, reporter, existingReports, existingLogs] = await Promise.all([
                    resolveCategory(activeAdapter, payload.kategori),
                    resolveLocation(activeAdapter, lokasi),
                    resolveReporter(activeAdapter, pelapor, kontak),
                    activeAdapter.getAll("reports"),
                    activeAdapter.getAll("status_logs")
                ]);

                const status = ALLOWED_STATUS.includes(payload.status) ? payload.status : "Menunggu Verifikasi";
                const reportId = nextId(existingReports);
                const timestamp = nowISO();

                const newReport = {
                    id: reportId,
                    kode_laporan: generateKodeLaporan(existingReports, tanggal),
                    jenis,
                    nama_barang: nama,
                    category_id: category.id,
                    location_id: location.id,
                    reporter_id: reporter.id,
                    tanggal_kejadian: tanggal,
                    deskripsi,
                    ciri_khusus: String(payload.ciriKhusus || payload.ciri_khusus || "").trim(),
                    lokasi_penyimpanan: String(payload.penyimpanan || payload.lokasi_penyimpanan || "").trim(),
                    foto: String(payload.foto || ""),
                    status,
                    verified_by: null,
                    created_at: timestamp,
                    updated_at: timestamp
                };

                await activeAdapter.put("reports", newReport);
                await activeAdapter.put("status_logs", {
                    id: nextId(existingLogs),
                    report_id: reportId,
                    admin_id: null,
                    status_lama: null,
                    status_baru: status,
                    catatan: "Laporan baru dikirim oleh pengguna",
                    changed_at: timestamp
                });

                const maps = await loadRelationMaps(activeAdapter);
                return joinReport(newReport, maps, { includeSecret: true });
            },

            async updateReportStatus(reportId, newStatus, adminId = 1, catatan = "") {
                const activeAdapter = await init();
                if (!ALLOWED_STATUS.includes(newStatus)) {
                    throw new Error("Status laporan tidak valid.");
                }
                if (phpMode) {
                    const res = await requestPhp("reports.php", {
                        method: "POST",
                        body: JSON.stringify({
                            action: "update_status",
                            id: Number(reportId),
                            status: newStatus,
                            catatan
                        })
                    });
                    return normalizePhpReport(res.data);
                }
                const report = await activeAdapter.getById("reports", Number(reportId));
                if (!report) throw new Error("Laporan tidak ditemukan.");

                const oldStatus = report.status;
                if (oldStatus === newStatus && !catatan) {
                    return this.getReportById(reportId, { includeSecret: true });
                }

                const timestamp = nowISO();
                report.status = newStatus;
                report.verified_by = adminId || report.verified_by;
                report.updated_at = timestamp;
                await activeAdapter.put("reports", report);

                const logs = await activeAdapter.getAll("status_logs");
                await activeAdapter.put("status_logs", {
                    id: nextId(logs),
                    report_id: report.id,
                    admin_id: adminId || null,
                    status_lama: oldStatus,
                    status_baru: newStatus,
                    catatan: catatan || `Status diubah dari ${oldStatus} ke ${newStatus}`,
                    changed_at: timestamp
                });

                return this.getReportById(report.id, { includeSecret: true });
            },

            async deleteReport(reportId) {
                const activeAdapter = await init();
                const id = Number(reportId);
                if (phpMode) {
                    await requestPhp("reports.php", {
                        method: "POST",
                        body: JSON.stringify({ action: "delete", id })
                    });
                    return true;
                }
                const report = await activeAdapter.getById("reports", id);
                if (!report) return false;

                const [claims, logs] = await Promise.all([
                    activeAdapter.getAll("claims"),
                    activeAdapter.getAll("status_logs")
                ]);

                for (const claim of claims.filter(c => c.report_id === id)) {
                    await activeAdapter.remove("claims", claim.id);
                }
                for (const log of logs.filter(l => l.report_id === id)) {
                    await activeAdapter.remove("status_logs", log.id);
                }
                await activeAdapter.remove("reports", id);
                return true;
            },

            async createClaim(reportId, payload) {
                const activeAdapter = await init();
                const id = Number(reportId);
                if (phpMode) {
                    const res = await requestPhp("claims.php", {
                        method: "POST",
                        body: JSON.stringify({
                            report_id: id,
                            nama_pengklaim: payload.nama_pengklaim,
                            kontak_pengklaim: payload.kontak_pengklaim,
                            bukti_ciri_khusus: payload.bukti_ciri_khusus
                        })
                    });
                    return res.data;
                }
                const report = await activeAdapter.getById("reports", id);
                if (!report) throw new Error("Laporan barang tidak ditemukan.");
                if (report.status !== "Aktif") {
                    throw new Error("Klaim hanya dapat diajukan untuk laporan berstatus Aktif.");
                }

                const nama = String(payload.nama_pengklaim || "").trim();
                const kontak = String(payload.kontak_pengklaim || "").trim();
                const bukti = String(payload.bukti_ciri_khusus || "").trim();
                if (!nama || !kontak || !bukti) {
                    throw new Error("Nama, kontak, dan keterangan ciri khusus wajib diisi.");
                }

                const claims = await activeAdapter.getAll("claims");
                const newClaim = {
                    id: nextId(claims),
                    report_id: id,
                    nama_pengklaim: nama,
                    kontak_pengklaim: kontak,
                    bukti_ciri_khusus: bukti,
                    catatan_admin: "",
                    status_klaim: "Menunggu",
                    reviewed_by: null,
                    created_at: nowISO(),
                    reviewed_at: null
                };
                await activeAdapter.put("claims", newClaim);
                return newClaim;
            },

            async reviewClaim(claimId, statusKlaim, adminId = 1, catatanAdmin = "") {
                const activeAdapter = await init();
                if (!["Disetujui", "Ditolak"].includes(statusKlaim)) {
                    throw new Error("Keputusan klaim harus Disetujui atau Ditolak.");
                }
                if (phpMode) {
                    const res = await requestPhp("claims.php?action=review", {
                        method: "POST",
                        body: JSON.stringify({
                            action: "review",
                            claim_id: Number(claimId),
                            status_klaim: statusKlaim,
                            catatan_admin: catatanAdmin
                        })
                    });
                    return res.data;
                }
                const claim = await activeAdapter.getById("claims", Number(claimId));
                if (!claim) throw new Error("Data klaim tidak ditemukan.");

                claim.status_klaim = statusKlaim;
                claim.reviewed_by = adminId || null;
                claim.catatan_admin = String(catatanAdmin || "").trim();
                claim.reviewed_at = nowISO();
                await activeAdapter.put("claims", claim);

                if (statusKlaim === "Disetujui") {
                    await this.updateReportStatus(
                        claim.report_id,
                        "Selesai",
                        adminId,
                        `Klaim #${claim.id} (${claim.nama_pengklaim}) disetujui`
                    );
                }
                return claim;
            },

            async authenticateAdmin(username, password) {
                const activeAdapter = await init();
                if (phpMode) {
                    try {
                        const res = await requestPhp("auth.php", {
                            method: "POST",
                            body: JSON.stringify({
                                action: "login",
                                username: String(username || "").trim(),
                                password: String(password ?? "")
                            })
                        });
                        return res.admin || null;
                    } catch (err) {
                        if (err.status === 401) return null;
                        throw err;
                    }
                }
                const admins = await activeAdapter.getAll("admins");
                const inputUser = String(username || "").trim();
                const passwordHash = await hashPassword(password);
                const found = admins.find(
                    a => a.aktif !== false &&
                         a.username === inputUser &&
                         a.password_hash === passwordHash
                );
                if (!found) return null;
                return {
                    id: found.id,
                    username: found.username,
                    nama_lengkap: found.nama_lengkap,
                    role: found.role
                };
            },

            async logoutAdmin() {
                await init();
                if (phpMode) {
                    await requestPhp("auth.php", {
                        method: "POST",
                        body: JSON.stringify({ action: "logout" })
                    });
                }
                return true;
            },

            async exportDatabase() {
                const activeAdapter = await init();
                if (phpMode) {
                    return requestPhp("export.php");
                }
                const tables = Object.keys(TABLE_SCHEMAS);
                const snapshot = {};
                for (const table of tables) {
                    const rows = await activeAdapter.getAll(table);
                    snapshot[table] = table === "admins"
                        ? rows.map(({ password_hash, ...safe }) => safe)
                        : rows;
                }
                return {
                    database: DB_NAME,
                    version: DB_VERSION,
                    engine: activeAdapter.name,
                    exported_at: nowISO(),
                    tables: snapshot
                };
            },

            async resetDatabase() {
                const activeAdapter = await init();
                await activeAdapter.clearAll();
                if (storageRef) storageRef.setItem(MIGRATED_KEY, "true");
                await seedIfEmpty(activeAdapter);
                return this.exportDatabase();
            },

            _createDatabase: createDatabase
        };
    }

    return createDatabase();
}));
