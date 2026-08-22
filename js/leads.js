import { requireAuth } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listLeads, listUsers, createLead, bulkUpdateLeads, DuplicatePhoneError, DncBlockedError } from "./firestore.js";
import { formatDateTime, formatPhoneDisplay, escapeHtml, toast, debounce } from "./utils.js";
import { LEAD_DURUM, LEAD_ONCELIK, LEAD_KAYNAK } from "./constants.js";
import { openLeadDetailModal } from "./lead-detail.js";
import { openCsvImportModal } from "./csv-import.js";

initTheme();

const auth = await requireAuth();
let allLeads = [];
let allUsers = [];
let profileGlobal = null;
let selected = new Set();

if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "leads.html", title: "Lead'ler" });
  await loadAndRender();

  const params = new URLSearchParams(location.search);
  const openId = params.get("open");
  if (openId) openLeadDetailModal(openId, profile, { onChange: loadAndRender });
}

async function loadAndRender() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:400px;border-radius:12px;"></div>`;
  [allLeads, allUsers] = await Promise.all([listLeads(), listUsers()]);
  renderPage();
}

function renderPage() {
  const content = document.getElementById("content");
  content.innerHTML = `
    <div class="flex justify-between items-center mt-8" style="margin-bottom:14px;">
      <div class="flex gap-8">
        <input id="quick-phone" placeholder="Telefon numarası yapıştır ve Enter'a bas..." style="width:280px;" />
        <button class="btn btn-primary btn-sm" id="quick-add-btn">+ Lead Ekle</button>
      </div>
      <div class="flex gap-8">
        <button class="btn btn-sm" id="csv-import-btn">CSV İçe Aktar</button>
      </div>
    </div>

    <div class="filter-bar">
      <input id="f-search" placeholder="Ad, firma veya telefon ara..." style="min-width:220px;" />
      <select id="f-durum"><option value="">Tüm Durumlar</option>${Object.entries(LEAD_DURUM).map(([k, v]) => `<option value="${k}">${v.ad}</option>`).join("")}</select>
      <select id="f-kaynak"><option value="">Tüm Kaynaklar</option>${Object.entries(LEAD_KAYNAK).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <select id="f-atanan"><option value="">Tüm Temsilciler</option>${allUsers.map((u) => `<option value="${u.uid}">${escapeHtml(u.adSoyad || u.email)}</option>`).join("")}</select>
      <input id="f-sehir" placeholder="Şehir" style="min-width:120px;" />
      <button class="btn btn-sm btn-ghost" id="f-clear">Filtreleri Temizle</button>
    </div>

    <div id="bulk-bar" class="flex gap-8 items-center" style="display:none;margin-bottom:10px;">
      <span class="text-sm text-muted" id="bulk-count"></span>
      <select id="bulk-durum-select"><option value="">Durum Değiştir...</option>${Object.entries(LEAD_DURUM).map(([k, v]) => `<option value="${k}">${v.ad}</option>`).join("")}</select>
      <select id="bulk-atanan-select"><option value="">Kişiye Ata...</option>${allUsers.map((u) => `<option value="${u.uid}">${escapeHtml(u.adSoyad || u.email)}</option>`).join("")}</select>
    </div>

    <div id="leads-table-host"></div>
  `;

  document.getElementById("quick-phone").addEventListener("keydown", async (e) => {
    if (e.key === "Enter") await quickAdd(e.target.value);
  });
  document.getElementById("quick-add-btn").addEventListener("click", () => quickAdd(document.getElementById("quick-phone").value));
  document.getElementById("csv-import-btn").addEventListener("click", () => openCsvImportModal(profileGlobal, loadAndRender));

  ["f-search", "f-durum", "f-kaynak", "f-atanan", "f-sehir"].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener(id === "f-search" || id === "f-sehir" ? "input" : "change", debounce(renderTable, 200));
  });
  document.getElementById("f-clear").addEventListener("click", () => {
    document.getElementById("f-search").value = "";
    document.getElementById("f-durum").value = "";
    document.getElementById("f-kaynak").value = "";
    document.getElementById("f-atanan").value = "";
    document.getElementById("f-sehir").value = "";
    renderTable();
  });

  document.getElementById("bulk-durum-select").addEventListener("change", async (e) => {
    if (!e.target.value) return;
    await bulkUpdateLeads([...selected], { durum: e.target.value }, profileGlobal);
    toast("Toplu güncelleme yapıldı.", "success");
    selected.clear();
    await loadAndRender();
  });
  document.getElementById("bulk-atanan-select").addEventListener("change", async (e) => {
    if (!e.target.value) return;
    const user = allUsers.find((u) => u.uid === e.target.value);
    await bulkUpdateLeads([...selected], { atananUid: e.target.value, atananAd: user?.adSoyad || user?.email || "" }, profileGlobal);
    toast("Toplu atama yapıldı.", "success");
    selected.clear();
    await loadAndRender();
  });

  renderTable();
}

function getFiltered() {
  const search = (document.getElementById("f-search")?.value || "").toLowerCase();
  const durum = document.getElementById("f-durum")?.value;
  const kaynak = document.getElementById("f-kaynak")?.value;
  const atanan = document.getElementById("f-atanan")?.value;
  const sehir = (document.getElementById("f-sehir")?.value || "").toLowerCase();

  return allLeads.filter((l) => {
    if (durum && l.durum !== durum) return false;
    if (kaynak && l.kaynak !== kaynak) return false;
    if (atanan && l.atananUid !== atanan) return false;
    if (sehir && !(l.sehir || "").toLowerCase().includes(sehir)) return false;
    if (search) {
      const hay = `${l.adSoyad || ""} ${l.firma || ""} ${l.telefon || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

function renderTable() {
  const filtered = getFiltered();
  const host = document.getElementById("leads-table-host");
  const bulkBar = document.getElementById("bulk-bar");
  bulkBar.style.display = selected.size > 0 ? "flex" : "none";
  document.getElementById("bulk-count").textContent = `${selected.size} seçili`;

  if (filtered.length === 0) {
    host.innerHTML = `<div class="empty-state"><div class="icon">📭</div>Filtrelere uyan lead bulunamadı.</div>`;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th class="checkbox-cell"><input type="checkbox" id="select-all" /></th>
          <th>Ad Soyad / Firma</th><th>Telefon</th><th>Durum</th><th>Öncelik</th><th>Kaynak</th><th>Atanan</th><th>Son Arama</th>
        </tr></thead>
        <tbody>
          ${filtered
            .map((l) => {
              const d = LEAD_DURUM[l.durum] || LEAD_DURUM.YENI;
              const o = LEAD_ONCELIK[l.oncelik] || LEAD_ONCELIK.ORTA;
              return `<tr data-id="${l.id}">
                <td class="checkbox-cell" onclick="event.stopPropagation()"><input type="checkbox" class="row-check" data-id="${l.id}" ${selected.has(l.id) ? "checked" : ""} /></td>
                <td><div style="font-weight:600;">${escapeHtml(l.adSoyad || "İsimsiz")}</div><div class="text-faint text-sm">${escapeHtml(l.firma || "")}</div></td>
                <td>${formatPhoneDisplay(l.telefonNormalized)}</td>
                <td><span class="badge" style="background:${d.renk}22;color:${d.renk}"><span class="dot" style="background:${d.renk}"></span>${d.ad}</span></td>
                <td><span class="badge" style="background:${o.renk}22;color:${o.renk}">${o.ad}</span></td>
                <td class="text-sm">${LEAD_KAYNAK[l.kaynak] || l.kaynak || "-"}</td>
                <td class="text-sm">${escapeHtml(l.atananAd || "-")}</td>
                <td class="text-sm text-faint">${formatDateTime(l.sonAramaTarihi)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  host.querySelectorAll("tbody tr").forEach((tr) => {
    tr.addEventListener("click", () => openLeadDetailModal(tr.dataset.id, profileGlobal, { onChange: loadAndRender }));
  });
  host.querySelectorAll(".row-check").forEach((cb) => {
    cb.addEventListener("change", () => {
      if (cb.checked) selected.add(cb.dataset.id);
      else selected.delete(cb.dataset.id);
      renderTable();
    });
  });
  const selectAll = document.getElementById("select-all");
  selectAll.checked = filtered.length > 0 && filtered.every((l) => selected.has(l.id));
  selectAll.addEventListener("change", () => {
    if (selectAll.checked) filtered.forEach((l) => selected.add(l.id));
    else filtered.forEach((l) => selected.delete(l.id));
    renderTable();
  });
}

async function quickAdd(rawPhone) {
  if (!rawPhone || !rawPhone.trim()) return;
  try {
    const id = await createLead({ telefon: rawPhone.trim(), atananUid: profileGlobal.uid, atananAd: profileGlobal.adSoyad }, profileGlobal);
    toast("Lead eklendi.", "success");
    document.getElementById("quick-phone").value = "";
    await loadAndRender();
    openLeadDetailModal(id, profileGlobal, { onChange: loadAndRender });
  } catch (err) {
    if (err instanceof DuplicatePhoneError) {
      toast("Bu numara zaten kayıtlı, mevcut kayıt açılıyor.", "error");
      openLeadDetailModal(err.existingLead.id, profileGlobal, { onChange: loadAndRender });
    } else if (err instanceof DncBlockedError) {
      toast(err.message, "error");
    } else {
      toast(err.message, "error");
    }
  }
}
