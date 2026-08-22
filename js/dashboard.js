import { requireAuth } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listLeads, listReminders, getAllCallLogsInRange, listUsers } from "./firestore.js";
import { formatDateTime, telHref, formatPhoneDisplay, escapeHtml } from "./utils.js";
import { LEAD_DURUM, PIPELINE_SIRA, LEAD_KAYNAK, CALL_SONUC } from "./constants.js";

initTheme();

const auth = await requireAuth();
if (auth) {
  const { profile } = auth;
  await renderShell({ profile, active: "dashboard.html", title: "Panel" });
  await render(profile);
}

async function render(profile) {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:400px;border-radius:12px;"></div>`;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
  const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);

  const [leads, monthLogsAll, reminders, users] = await Promise.all([
    listLeads(),
    getAllCallLogsInRange(startOfMonth),
    listReminders({ onlyMine: profile.rol !== "admin", profile }),
    profile.rol === "admin" ? listUsers() : Promise.resolve([]),
  ]);

  const isAdmin = profile.rol === "admin";
  const monthLogs = isAdmin ? monthLogsAll : monthLogsAll.filter((l) => l.kullaniciUid === profile.uid);
  const todayLogs = monthLogs.filter((l) => l.tarih?.toDate && l.tarih.toDate() >= startOfToday);
  const weekLogs = monthLogs.filter((l) => l.tarih?.toDate && l.tarih.toDate() >= startOfWeek);

  const ulasildi = (arr) => arr.filter((l) => ["GORUSULDU", "RANDEVU_ALINDI", "REDDETTI"].includes(l.sonuc)).length;
  const randevu = (arr) => arr.filter((l) => l.sonuc === "RANDEVU_ALINDI").length;
  const ulasmaOrani = (arr) => (arr.length ? Math.round((ulasildi(arr) / arr.length) * 100) : 0);

  const myLeads = isAdmin ? leads : leads.filter((l) => l.atananUid === profile.uid);
  const musteriler = myLeads.filter((l) => l.durum === "MUSTERI_OLDU").length;

  const now = new Date();
  const overdue = reminders.filter((r) => !r.tamamlandi && r.tarih?.toDate && r.tarih.toDate() < now);
  const todaysReminders = reminders.filter(
    (r) => !r.tamamlandi && r.tarih?.toDate && r.tarih.toDate() >= startOfToday && r.tarih.toDate() < new Date(startOfToday.getTime() + 86400000)
  );

  content.innerHTML = `
    <div class="stat-grid">
      <div class="stat-tile"><div class="label">Bugün Arama</div><div class="value">${todayLogs.length}</div><div class="sub">Ulaşma: %${ulasmaOrani(todayLogs)}</div></div>
      <div class="stat-tile"><div class="label">Bu Hafta Arama</div><div class="value">${weekLogs.length}</div><div class="sub">Ulaşma: %${ulasmaOrani(weekLogs)}</div></div>
      <div class="stat-tile"><div class="label">Bu Ay Arama</div><div class="value">${monthLogs.length}</div><div class="sub">Randevu: ${randevu(monthLogs)}</div></div>
      <div class="stat-tile"><div class="label">Toplam Müşteri</div><div class="value">${musteriler}</div><div class="sub">${myLeads.length} lead içinden</div></div>
    </div>

    <div class="card mt-16">
      <div class="card-title">
        <span>Geciken ve Bugünkü Takipler (${overdue.length + todaysReminders.length})</span>
        <a class="btn btn-sm" href="reminders.html">Tümünü Gör</a>
      </div>
      ${
        overdue.length + todaysReminders.length === 0
          ? `<div class="empty-state text-sm">Şu anda gecikmiş ya da bugüne planlı bir takip yok. 🎉</div>`
          : `<div class="table-wrap"><table><thead><tr><th>Lead</th><th>Zaman</th><th>Açıklama</th><th></th></tr></thead><tbody>
              ${[...overdue, ...todaysReminders]
                .map(
                  (r) => `<tr onclick="location.href='leads.html?open=${r.leadId}'">
                    <td>${escapeHtml(r.leadAd || "-")}</td>
                    <td>${r.tarih?.toDate && r.tarih.toDate() < now ? `<span style="color:var(--danger);font-weight:700;">Gecikti</span> — ` : ""}${formatDateTime(r.tarih)}</td>
                    <td>${escapeHtml(r.aciklama || "-")}</td>
                    <td></td>
                  </tr>`
                )
                .join("")}
            </tbody></table></div>`
      }
    </div>

    <div class="card mt-16">
      <div class="card-title">Pipeline Dağılımı</div>
      <canvas id="funnelChart" height="90"></canvas>
    </div>

    <div class="card mt-16">
      <div class="card-title">Kaynak Bazlı Dönüşüm</div>
      <canvas id="sourceChart" height="90"></canvas>
    </div>

    ${isAdmin ? `<div class="card mt-16"><div class="card-title">Kullanıcı Bazlı Performans (Bu Ay)</div><div id="userPerf"></div></div>` : ""}
  `;

  drawFunnelChart(myLeads);
  drawSourceChart(myLeads);
  if (isAdmin) renderUserPerf(users, monthLogsAll);
}

function drawFunnelChart(leads) {
  const ctx = document.getElementById("funnelChart");
  const labels = PIPELINE_SIRA.map((k) => LEAD_DURUM[k].ad);
  const data = PIPELINE_SIRA.map((k) => leads.filter((l) => l.durum === k).length);
  const colors = PIPELINE_SIRA.map((k) => LEAD_DURUM[k].renk);
  new Chart(ctx, {
    type: "bar",
    data: { labels, datasets: [{ data, backgroundColor: colors, borderRadius: 6 }] },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
    },
  });
}

function drawSourceChart(leads) {
  const ctx = document.getElementById("sourceChart");
  const kaynaklar = Object.keys(LEAD_KAYNAK);
  const labels = kaynaklar.map((k) => LEAD_KAYNAK[k]);
  const musteriData = kaynaklar.map((k) => leads.filter((l) => l.kaynak === k && l.durum === "MUSTERI_OLDU").length);
  const toplamData = kaynaklar.map((k) => leads.filter((l) => l.kaynak === k).length);
  new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Toplam Lead", data: toplamData, backgroundColor: "#c7cbd4", borderRadius: 6 },
        { label: "Müşteri Oldu", data: musteriData, backgroundColor: "#4f46e5", borderRadius: 6 },
      ],
    },
    options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
  });
}

function renderUserPerf(users, monthLogsAll) {
  const host = document.getElementById("userPerf");
  const rows = users
    .filter((u) => u.aktif !== false)
    .map((u) => {
      const logs = monthLogsAll.filter((l) => l.kullaniciUid === u.uid);
      const randevu = logs.filter((l) => l.sonuc === "RANDEVU_ALINDI").length;
      const ulasildi = logs.filter((l) => ["GORUSULDU", "RANDEVU_ALINDI", "REDDETTI"].includes(l.sonuc)).length;
      return { ad: u.adSoyad || u.email, arama: logs.length, ulasma: logs.length ? Math.round((ulasildi / logs.length) * 100) : 0, randevu };
    })
    .sort((a, b) => b.arama - a.arama);

  host.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Temsilci</th><th>Arama</th><th>Ulaşma Oranı</th><th>Randevu</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${escapeHtml(r.ad)}</td><td>${r.arama}</td><td>%${r.ulasma}</td><td>${r.randevu}</td></tr>`).join("") || `<tr><td colspan="4" class="text-muted">Kayıt yok</td></tr>`}
  </tbody></table></div>`;
}
