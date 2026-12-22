/**
 * Dashboard Admin - Temukan Kembali (Lost & Found Campus)
 * Membaca dan mengelola data relasional melalui LostFoundDB (database/db.js).
 */
if (sessionStorage.getItem("lostFoundAdminLogin") !== "true") {
    window.location.replace("index.html");
}

let laporanAdmin = [];

function ambilSesiAdmin() {
    try {
        return JSON.parse(sessionStorage.getItem("lostFoundAdminUser") || "null");
    } catch {
        return null;
    }
}

function amanAdmin(teks) {
    return String(teks ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function formatWaktuAdmin(isoString) {
    if (!isoString) return "-";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

async function muatDashboard() {
    try {
        const dashboard = await LostFoundDB.getDashboardData();
        laporanAdmin = dashboard.reports;

        const infoEngine = document.getElementById("infoEngineDb");
        if (infoEngine) {
            infoEngine.textContent = `• Penyimpanan: ${dashboard.engine}`;
        }

        document.getElementById("totalLaporan").textContent = dashboard.stats.totalLaporan;
        document.getElementById("totalHilang").textContent = dashboard.stats.totalHilang;
        document.getElementById("totalTemuan").textContent = dashboard.stats.totalTemuan;
        document.getElementById("totalMenunggu").textContent = dashboard.stats.totalMenunggu;

        const tbody = document.getElementById("tabelAdmin");
        tbody.innerHTML = "";
        document.getElementById("adminKosong").hidden = laporanAdmin.length !== 0;

        laporanAdmin.forEach(item => {
            const tr = document.createElement("tr");
            const klaimBadge = item.klaim_menunggu > 0
                ? `<br><small style="color:#b45309;">${item.klaim_menunggu} klaim menunggu</small>`
                : "";
            const opsiStatus = LostFoundDB.ALLOWED_STATUS
                .map(st => `<option value="${amanAdmin(st)}" ${item.status === st ? "selected" : ""}>${amanAdmin(st)}</option>`)
                .join("");

            tr.innerHTML = `
                <td><strong>${amanAdmin(item.kode_laporan)}</strong></td>
                <td>${amanAdmin(item.nama)}${klaimBadge}</td>
                <td>${amanAdmin(item.jenis)}</td>
                <td>${amanAdmin(item.lokasi)}</td>
                <td>${amanAdmin(item.pelapor)}</td>
                <td>
                    <select aria-label="Status laporan ${amanAdmin(item.nama)}" onchange="ubahStatusAdmin(${Number(item.id)}, this.value)">
                        ${opsiStatus}
                    </select>
                </td>
                <td>
                    <button class="table-btn" onclick="lihatVerifikasi(${Number(item.id)})">Detail</button>
                    <button class="table-btn danger" onclick="hapusLaporanAdmin(${Number(item.id)})">Hapus</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (error) {
        if (error && error.status === 401) {
            sessionStorage.removeItem("lostFoundAdminLogin");
            sessionStorage.removeItem("lostFoundAdminUser");
            window.location.replace("index.html");
            return;
        }
        console.error("Gagal memuat dashboard:", error);
        const kosong = document.getElementById("adminKosong");
        kosong.textContent = "Gagal memuat data: " + (error.message || error);
        kosong.hidden = false;
    }
}

async function ubahStatusAdmin(id, status) {
    const admin = ambilSesiAdmin();
    try {
        await LostFoundDB.updateReportStatus(id, status, admin ? admin.id : 1);
        await muatDashboard();
    } catch (error) {
        alert(error.message || "Gagal memperbarui status.");
    }
}

async function tinjauKlaim(claimId, keputusan, reportId) {
    const admin = ambilSesiAdmin();
    try {
        await LostFoundDB.reviewClaim(claimId, keputusan, admin ? admin.id : 1);
        await muatDashboard();
        await lihatVerifikasi(reportId);
    } catch (error) {
        alert(error.message || "Gagal memproses klaim.");
    }
}

async function lihatVerifikasi(id) {
    const item = await LostFoundDB.getReportById(id, { includeSecret: true });
    if (!item) return;

    const daftarKlaim = (item.claims || []).length
        ? item.claims.map(c => `
            <div style="border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-top:10px;">
                <p><strong>${amanAdmin(c.nama_pengklaim)}</strong> (${amanAdmin(c.kontak_pengklaim)}) — <em>${amanAdmin(c.status_klaim)}</em></p>
                <p style="margin:6px 0;">Bukti ciri khusus: ${amanAdmin(c.bukti_ciri_khusus)}</p>
                ${c.status_klaim === "Menunggu" ? `
                    <div style="display:flex; gap:8px; margin-top:8px;">
                        <button class="table-btn" onclick="tinjauKlaim(${Number(c.id)}, 'Disetujui', ${Number(item.id)})">Setujui & Selesaikan</button>
                        <button class="table-btn danger" onclick="tinjauKlaim(${Number(c.id)}, 'Ditolak', ${Number(item.id)})">Tolak</button>
                    </div>
                ` : ""}
            </div>
        `).join("")
        : "<p style=\"color:#64748b;\">Belum ada pengajuan klaim.</p>";

    const daftarLog = (item.status_logs || []).length
        ? `<ul style="margin:8px 0 0 18px; color:#475569; font-size:13px;">${item.status_logs.map(log =>
            `<li><strong>${amanAdmin(log.status_baru)}</strong> — ${amanAdmin(log.catatan)} (${formatWaktuAdmin(log.changed_at)})</li>`
        ).join("")}</ul>`
        : "<p style=\"color:#64748b;\">Belum ada riwayat perubahan.</p>";

    document.getElementById("detailVerifikasi").innerHTML = `
        <p style="font-size:13px; color:#64748b;">Kode: <strong>${amanAdmin(item.kode_laporan)}</strong></p>
        <h2>${amanAdmin(item.nama)}</h2>
        <p><strong>Jenis:</strong> ${amanAdmin(item.jenis)}</p>
        <p><strong>Kategori:</strong> ${amanAdmin(item.kategori)}</p>
        <p><strong>Tanggal:</strong> ${amanAdmin(item.tanggal)}</p>
        <p><strong>Lokasi:</strong> ${amanAdmin(item.lokasi)}</p>
        <p><strong>Pelapor:</strong> ${amanAdmin(item.pelapor)}</p>
        <p><strong>Kontak:</strong> ${amanAdmin(item.kontak)}</p>
        <p><strong>Deskripsi:</strong> ${amanAdmin(item.deskripsi)}</p>
        <p><strong>Ciri khusus (rahasia):</strong> ${amanAdmin(item.ciriKhusus || "Tidak dicantumkan")}</p>
        ${item.penyimpanan ? `<p><strong>Lokasi penyimpanan:</strong> ${amanAdmin(item.penyimpanan)}</p>` : ""}
        ${item.diverifikasi_oleh ? `<p><strong>Diverifikasi oleh:</strong> ${amanAdmin(item.diverifikasi_oleh)}</p>` : ""}
        ${item.foto ? `<img class="admin-detail-photo" src="${amanAdmin(item.foto)}" alt="Foto ${amanAdmin(item.nama)}">` : ""}
        <hr style="margin:16px 0; border:1px solid #e2e8f0;">
        <h3>Pengajuan Klaim</h3>
        ${daftarKlaim}
        <hr style="margin:16px 0; border:1px solid #e2e8f0;">
        <h3>Riwayat Status</h3>
        ${daftarLog}
    `;
    document.getElementById("modalVerifikasi").classList.add("show");
}

function tutupVerifikasi() {
    document.getElementById("modalVerifikasi").classList.remove("show");
}

async function hapusLaporanAdmin(id) {
    if (!confirm("Hapus laporan ini beserta riwayat dan klaim terkait? Tindakan ini tidak dapat dibatalkan.")) return;
    await LostFoundDB.deleteReport(id);
    await muatDashboard();
}

async function eksporDatabaseAdmin() {
    const snapshot = await LostFoundDB.exportDatabase();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `temukan-kembali-db-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

async function logoutAdmin() {
    try {
        await LostFoundDB.logoutAdmin();
    } catch {
        // Tetap bersihkan sesi lokal saat logout.
    }
    sessionStorage.removeItem("lostFoundAdminLogin");
    sessionStorage.removeItem("lostFoundAdminUser");
    window.location.href = "index.html";
}

document.addEventListener("keydown", e => {
    if (e.key === "Escape") tutupVerifikasi();
});

muatDashboard();
