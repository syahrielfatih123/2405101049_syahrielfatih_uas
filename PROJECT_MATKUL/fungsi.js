/**
 * Logika Halaman Utama - Temukan Kembali (Lost & Found Campus)
 * Terhubung ke database terstruktur LostFoundDB (database/db.js).
 */

let filterAktif = "Semua";
let kataKunci = "";

// Menghindari XSS dari input pengguna
function aman(teks) {
    return String(teks ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

// Mengubah format tanggal
function formatTanggal(tanggal) {
    if (!tanggal) return "-";

    const date = new Date(tanggal + "T00:00:00");
    if (Number.isNaN(date.getTime())) {
        return "-";
    }

    return date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

// Ikon sesuai kategori
function ikonBarang(kategori) {
    const ikon = {
        "Elektronik": "💻",
        "Alat Tulis": "✏️",
        "Aksesoris": "👓",
        "Aksesori": "👓",
        "Dompet dan Tas": "👛",
        "Botol Minum": "🥤",
        "Dokumen": "📄",
        "Lainnya": "📦"
    };

    return ikon[kategori] || "📦";
}

// Mengisi opsi kategori di form secara dinamis dari tabel categories
async function muatKategoriForm() {
    try {
        const kategoriList = await LostFoundDB.getCategories();
        document.querySelectorAll('form select[name="kategori"]').forEach(select => {
            const nilaiSebelumnya = select.value;
            select.innerHTML = '<option value="">Pilih kategori</option>';
            kategoriList.forEach(kat => {
                const option = document.createElement("option");
                option.value = kat.nama_kategori;
                option.textContent = kat.nama_kategori;
                select.appendChild(option);
            });
            if (nilaiSebelumnya) select.value = nilaiSebelumnya;
        });
    } catch (error) {
        console.error("Gagal memuat kategori dari database:", error);
    }
}

// MENAMPILKAN DAFTAR BARANG

async function tampilkanBarang() {
    const container = document.getElementById("daftarBarang");
    if (!container) return;

    let hasil = [];
    try {
        hasil = await LostFoundDB.getPublicReports({
            jenis: filterAktif,
            keyword: kataKunci
        });
    } catch (error) {
        console.error("Gagal membaca laporan dari database:", error);
        container.innerHTML = "<p>Gagal memuat data barang dari database.</p>";
        return;
    }

    container.innerHTML = "";

    if (hasil.length === 0) {
        container.innerHTML = `
            <p>Belum ada laporan barang yang sesuai.</p>
        `;
        return;
    }

    hasil.forEach(item => {
        const badgeClass = item.jenis === "Hilang"
            ? "badge-lost"
            : "badge-found";

        const ikonKategori = aman(item.ikon_kategori || ikonBarang(item.kategori));

        container.innerHTML += `
            <div class="item-card">
                <div class="item-image">
                    ${item.foto
                        ? `<img src="${aman(item.foto)}"
                            alt="${aman(item.nama)}"
                            class="foto-barang"
                            onerror="this.replaceWith(Object.assign(document.createElement('span'), { textContent: '${ikonKategori}' }))">`
                        : `<span>${ikonKategori}</span>`
                    }
                </div>
                <div class="item-body">
                    <span class="badge ${badgeClass}">
                        Barang ${aman(item.jenis)}
                    </span>

                    <h3>${aman(item.nama)}</h3>

                    <p class="item-info">
                        📍 ${aman(item.lokasi)}
                    </p>

                    <p class="item-info">
                        📅 ${formatTanggal(item.tanggal)}
                    </p>

                    <button class="btn btn-primary"
                        onclick="lihatDetail(${Number(item.id)})">
                        Lihat Detail
                    </button>
                </div>
            </div>
        `;
    });
}

// PENCARIAN DAN FILTER

function cariBarang() {
    const input = document.getElementById("searchInput");
    kataKunci = input.value.trim().toLowerCase();
    tampilkanBarang();
    document.getElementById("daftar")
        .scrollIntoView({ behavior: "smooth" });
}

function filterBarang(jenis, tombol) {
    filterAktif = jenis;

    document.querySelectorAll(".filter-btn")
        .forEach(btn => btn.classList.remove("active"));

    tombol.classList.add("active");
    tampilkanBarang();
}

// UPLOAD FOTO BARANG

const MAX_FOTO = 2 * 1024 * 1024;
const formatFoto = ["image/jpeg", "image/png", "image/webp"];

function bacaFoto(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Gagal membaca foto."));
        reader.readAsDataURL(file);
    });
}

function bersihkanPreviewFoto(form) {
    const preview = form.querySelector(".foto-preview-box");
    if (preview) {
        preview.hidden = true;
        preview.innerHTML = "";
    }
}

document.querySelectorAll('form input[name="foto"]').forEach(input => {
    const previewBox = document.createElement("div");
    previewBox.className = "foto-preview-box";
    previewBox.hidden = true;
    previewBox.style.marginTop = "10px";
    input.parentElement.appendChild(previewBox);

    input.addEventListener("change", async function () {
        const file = this.files[0];
        if (!file) {
            bersihkanPreviewFoto(this.form);
            return;
        }
        if (!formatFoto.includes(file.type) || file.size > MAX_FOTO) {
            alert("Foto harus JPG, PNG, atau WEBP, maksimal 2 MB.");
            this.value = "";
            bersihkanPreviewFoto(this.form);
            return;
        }
        try {
            const dataUrl = await bacaFoto(file);
            previewBox.innerHTML = `<img src="${aman(dataUrl)}" alt="Preview foto barang" style="max-width: 100%; max-height: 180px; border-radius: 10px; object-fit: cover; border: 1px solid #dce4ed;">`;
            previewBox.hidden = false;
        } catch {
            bersihkanPreviewFoto(this.form);
        }
    });
});

// DUA FORM TERPISAH, SATU DATABASE RELASIONAL

function bukaPilihanLaporan() {
    const popup = document.getElementById("pilihanLaporan");
    popup.hidden = false;
    popup.classList.add("show");
    document.body.classList.add("popup-terbuka");
}

function tutupPilihanLaporan() {
    const popup = document.getElementById("pilihanLaporan");
    popup.classList.remove("show");
    popup.hidden = true;
    if (document.querySelector(".modal-form.show")) return;
    document.body.classList.remove("popup-terbuka");
}

function bukaForm(idForm = "formHilang") {
    const formHilang = document.getElementById("formHilang");
    const formTemuan = document.getElementById("formTemuan");
    const pilihan = document.getElementById("pilihanLaporan");

    pilihan.classList.remove("show");
    pilihan.hidden = true;
    formHilang.hidden = idForm !== "formHilang";
    formTemuan.hidden = idForm !== "formTemuan";
    document.getElementById(idForm).classList.add("show");
    document.body.classList.add("popup-terbuka");
}

function tutupForm() {
    ["formHilang", "formTemuan"].forEach(id => {
        const popup = document.getElementById(id);
        popup.classList.remove("show");
        popup.hidden = true;
        const form = popup.querySelector("form");
        if (form) bersihkanPreviewFoto(form);
    });
    document.body.classList.remove("popup-terbuka");
}

async function prosesLaporan(form, jenis) {
    const data = new FormData(form);
    const file = form.querySelector('input[name="foto"]').files[0];
    let foto = "";

    if (file) {
        if (!formatFoto.includes(file.type) || file.size > MAX_FOTO) {
            alert("Foto harus JPG, PNG, atau WEBP, maksimal 2 MB.");
            return;
        }
        try {
            foto = await bacaFoto(file);
        } catch {
            alert("Gagal membaca foto.");
            return;
        }
    }

    try {
        const laporanBaru = await LostFoundDB.createReport({
            jenis,
            nama: data.get("nama"),
            kategori: data.get("kategori"),
            tanggal: data.get("tanggal"),
            lokasi: data.get("lokasi"),
            deskripsi: data.get("deskripsi"),
            ciriKhusus: data.get("ciriKhusus") || "",
            penyimpanan: data.get("penyimpanan") || "",
            pelapor: data.get("pelapor"),
            kontak: data.get("kontak"),
            foto
        });

        await tampilkanBarang();
        alert(`Laporan berhasil dikirim (${laporanBaru.kode_laporan})! Menunggu verifikasi admin.`);
        form.reset();
        bersihkanPreviewFoto(form);
        tutupForm();
    } catch (error) {
        alert(error.message || "Penyimpanan gagal. Coba gunakan foto lebih kecil.");
    }
}

document.getElementById("formLaporanHilang")
    .addEventListener("submit", function (event) {
        event.preventDefault();
        prosesLaporan(this, "Hilang");
    });

document.getElementById("formLaporanTemuan")
    .addEventListener("submit", function (event) {
        event.preventDefault();
        prosesLaporan(this, "Temuan");
    });

// DETAIL BARANG & PENGAJUAN KLAIM

async function lihatDetail(id) {
    const item = await LostFoundDB.getReportById(id, { includeSecret: false });
    if (!item || item.status !== "Aktif") return;

    const container = document.getElementById("kontenDetail");

    container.innerHTML = `
        <p style="font-size: 13px; color: #64748b; margin-bottom: 6px;">
            Kode Laporan: <strong>${aman(item.kode_laporan)}</strong>
        </p>
        <h2>${aman(item.nama)}</h2>

        <p>
            <span class="badge ${
                item.jenis === "Hilang"
                    ? "badge-lost"
                    : "badge-found"
            }">
                Barang ${aman(item.jenis)}
            </span>
        </p>

        <div class="item-image detail-item-image">
            ${item.foto
                ? `<img src="${aman(item.foto)}"
                    alt="${aman(item.nama)}"
                    class="foto-barang"
                    onerror="this.replaceWith(Object.assign(document.createElement('span'), { textContent: '${aman(item.ikon_kategori || ikonBarang(item.kategori))}' }))">`
                : `<span>${aman(item.ikon_kategori || ikonBarang(item.kategori))}</span>`
            }
        </div>

        <p><strong>Kategori:</strong> ${aman(item.kategori)}</p>
        <p><strong>Lokasi:</strong> ${aman(item.lokasi)}</p>
        <p><strong>Tanggal:</strong> ${formatTanggal(item.tanggal)}</p>
        <p><strong>Status:</strong> ${aman(item.status)}</p>
        ${item.penyimpanan ? `<p><strong>Lokasi Penyimpanan:</strong> ${aman(item.penyimpanan)}</p>` : ""}

        <hr style="margin: 20px 0; border: 1px solid #e2e8f0;">

        <h3>Deskripsi Barang</h3>
        <p>${aman(item.deskripsi)}</p>

        <p style="margin-top: 20px;">
            <strong>Informasi Kontak:</strong>
            ${aman(item.kontak)}
        </p>

        <div style="background: #eaf2fc; padding: 15px; border-radius: 10px; margin-top: 20px;">
            <strong>Verifikasi & Pengajuan Klaim</strong>
            <p style="margin-bottom: 12px;">
                Sebutkan ciri khusus barang ini untuk diverifikasi oleh admin sebelum serah terima.
            </p>
            <form id="formKlaimBarang" data-report-id="${Number(item.id)}">
                <div class="form-group">
                    <label>Nama Pengklaim / Penemu</label>
                    <input type="text" name="nama_pengklaim" required>
                </div>
                <div class="form-group">
                    <label>Kontak (WhatsApp / Email)</label>
                    <input type="text" name="kontak_pengklaim" required>
                </div>
                <div class="form-group">
                    <label>Ciri Khusus / Bukti Kepemilikan</label>
                    <textarea name="bukti_ciri_khusus" required></textarea>
                </div>
                <button type="submit" class="btn btn-primary">Kirim Verifikasi Klaim</button>
            </form>
        </div>
    `;

    document.getElementById("formKlaimBarang").addEventListener("submit", async function (event) {
        event.preventDefault();
        const formData = new FormData(this);
        const reportId = Number(this.dataset.reportId);
        try {
            await LostFoundDB.createClaim(reportId, {
                nama_pengklaim: formData.get("nama_pengklaim"),
                kontak_pengklaim: formData.get("kontak_pengklaim"),
                bukti_ciri_khusus: formData.get("bukti_ciri_khusus")
            });
            alert("Pengajuan verifikasi berhasil dikirim ke admin.");
            tutupDetail();
        } catch (error) {
            alert(error.message || "Gagal mengirim klaim.");
        }
    });

    document.getElementById("modalDetail").classList.add("show");
    document.body.style.overflow = "hidden";
}

function tutupDetail() {
    document.getElementById("modalDetail").classList.remove("show");
    document.body.style.overflow = "";
}

// ==============================
// LOGIN ADMIN DAN NAVIGASI DASHBOARD
// ==============================
function bukaLogin() {
    const modal = document.getElementById("modalLogin");
    modal.hidden = false;
    modal.classList.add("show");
    document.body.classList.add("popup-terbuka");
    document.getElementById("pesanLogin").hidden = true;
}

function tutupLogin() {
    const modal = document.getElementById("modalLogin");
    modal.classList.remove("show");
    modal.hidden = true;
    document.body.classList.remove("popup-terbuka");
}

document.getElementById("formLoginAdmin").addEventListener("submit", async function (event) {
    event.preventDefault();
    const username = this.username.value.trim();
    const password = this.password.value;
    const pesan = document.getElementById("pesanLogin");

    try {
        const admin = await LostFoundDB.authenticateAdmin(username, password);
        if (admin) {
            sessionStorage.setItem("lostFoundAdminLogin", "true");
            sessionStorage.setItem("lostFoundAdminUser", JSON.stringify(admin));
            window.location.href = "admin.html";
            return;
        }
        pesan.textContent = "Username atau password salah. Silakan coba lagi.";
        pesan.hidden = false;
    } catch {
        pesan.textContent = "Terjadi kesalahan saat memverifikasi akun admin.";
        pesan.hidden = false;
    }
});

// ==============================
// MENUTUP MODAL DENGAN ESCAPE
// ==============================

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        tutupForm();
        tutupPilihanLaporan();
        tutupDetail();
        tutupLogin();
    }
});

// ==============================
// INISIALISASI
// ==============================

(async function inisialisasiAplikasi() {
    await LostFoundDB.init();
    const engine = await LostFoundDB.getStorageEngine();
    const infoDb = document.getElementById("statusDatabase");
    if (infoDb) {
        infoDb.textContent = `Database aktif: ${engine}`;
    }
    await muatKategoriForm();
    await tampilkanBarang();
})();
