import {
  getLead,
  updateLead,
  softDeleteLead,
  anonymizeLead,
  addCallLog,
  listCallLogs,
  addNote,
  listNotes,
  createReminder,
  listReminders,
  completeReminder,
  deleteReminder,
  addConsentRecord,
  listConsentRecords,
  listUsers,
  DuplicatePhoneError,
} from "./firestore.js";
import { formatDateTime, formatPhoneDisplay, telHref, escapeHtml, toast, toDatetimeLocal } from "./utils.js";
import { LEAD_DURUM, LEAD_ONCELIK, LEAD_KAYNAK, CALL_SONUC, CONSENT_TIP, CONSENT_DURUM } from "./constants.js";

let currentTab = "genel";

export async function openLeadDetailModal(leadId, profile, { onChange } = {}) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" id="lead-modal-backdrop"><div class="modal modal-lg"><div class="modal-body" id="lead-modal-body">
    <div class="skeleton" style="height:300px;border-radius:8px;"></div>
  </div></div></div>`;
  const backdrop = document.getElementById("lead-modal-backdrop");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  function close() {
    root.innerHTML = "";
    if (onChange) onChange();
  }

  currentTab = "genel";
  await renderModal(leadId, profile, close);
}

async function renderModal(leadId, profile, close) {
  const lead = await getLead(leadId);
  const body = document.getElementById("lead-modal-body");
  if (!lead) {
    body.innerHTML = `<div class="empty-state">Lead bulunamadı.</div>`;
    return;
  }
  const isAdmin = profile.rol === "admin";
  const durumInfo = LEAD_DURUM[lead.durum] || LEAD_DURUM.YENI;

  body.innerHTML = `
    <div class="flex items-center justify-between">
      <div>
        <h2>${escapeHtml(lead.adSoyad || "İsimsiz Lead")}</h2>
        <div class="flex items-center gap-8 mt-8">
          <a href="${telHref(lead.telefonNormalized)}" class="btn btn-sm btn-primary">📞 ${formatPhoneDisplay(lead.telefonNormalized)}</a>
          <span class="badge" style="background:${durumInfo.renk}22;color:${durumInfo.renk}"><span class="dot" style="background:${durumInfo.renk}"></span>${durumInfo.ad}</span>
        </div>
      </div>
      <button class="btn btn-ghost btn-icon" id="lead-modal-close">✕</button>
    </div>

    <div class="divider"></div>

    <div class="flex gap-8" id="lead-tabs" style="flex-wrap:wrap;">
      ${tabBtn("genel", "Genel Bilgi")}
      ${tabBtn("aramalar", "Aramalar")}
      ${tabBtn("notlar", "Notlar")}
      ${tabBtn("hatirlatmalar", "Hatırlatmalar")}
      ${tabBtn("riza", "Rıza Kayıtları")}
    </div>

    <div class="mt-16" id="lead-tab-content"></div>
  `;

  document.getElementById("lead-modal-close").addEventListener("click", close);
  document.getElementById("lead-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    currentTab = btn.dataset.tab;
    renderModal(leadId, profile, close);
  });

  const tabContent = document.getElementById("lead-tab-content");
  if (currentTab === "genel") await renderGenelTab(tabContent, lead, profile, close, () => renderModal(leadId, profile, close));
  if (currentTab === "aramalar") await renderAramalarTab(tabContent, lead, profile, () => renderModal(leadId, profile, close));
  if (currentTab === "notlar") await renderNotlarTab(tabContent, lead, profile);
  if (currentTab === "hatirlatmalar") await renderHatirlatmalarTab(tabContent, lead, profile);
  if (currentTab === "riza") await renderRizaTab(tabContent, lead, profile);
}

function tabBtn(key, label) {
  return `<button class="btn btn-sm ${currentTab === key ? "btn-primary" : ""}" data-tab="${key}">${label}</button>`;
}

/* ---------------- GENEL ---------------- */
async function renderGenelTab(host, lead, profile, close, refresh) {
  const users = await listUsers();
  const isAdmin = profile.rol === "admin";

  host.innerHTML = `
    <form id="genel-form">
      <div class="field-row">
        <div class="field"><label>Ad Soyad</label><input name="adSoyad" value="${escapeHtml(lead.adSoyad || "")}" /></div>
        <div class="field"><label>Firma</label><input name="firma" value="${escapeHtml(lead.firma || "")}" /></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Telefon</label><input name="telefon" value="${escapeHtml(lead.telefon || "")}" required /></div>
        <div class="field"><label>E-posta</label><input name="email" type="email" value="${escapeHtml(lead.email || "")}" /></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Şehir</label><input name="sehir" value="${escapeHtml(lead.sehir || "")}" /></div>
        <div class="field"><label>Sektör</label><input name="sektor" value="${escapeHtml(lead.sektor || "")}" /></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Kaynak</label><select name="kaynak">${Object.entries(LEAD_KAYNAK).map(([k, v]) => `<option value="${k}" ${lead.kaynak === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="field"><label>Öncelik</label><select name="oncelik">${Object.entries(LEAD_ONCELIK).map(([k, v]) => `<option value="${k}" ${lead.oncelik === k ? "selected" : ""}>${v.ad}</option>`).join("")}</select></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Durum</label><select name="durum">${Object.entries(LEAD_DURUM).map(([k, v]) => `<option value="${k}" ${lead.durum === k ? "selected" : ""}>${v.ad}</option>`).join("")}</select></div>
        <div class="field"><label>Atanan Kişi</label><select name="atananUid">${users.map((u) => `<option value="${u.uid}" ${lead.atananUid === u.uid ? "selected" : ""}>${escapeHtml(u.adSoyad || u.email)}</option>`).join("")}</select></div>
      </div>
      <div class="flex justify-between mt-16">
        <div class="flex gap-8">
          <button type="submit" class="btn btn-primary">Kaydet</button>
          ${isAdmin ? `<button type="button" class="btn btn-danger" id="delete-lead-btn">Sil</button>` : ""}
          ${isAdmin ? `<button type="button" class="btn" id="anon-lead-btn">KVKK: Anonimleştir</button>` : ""}
        </div>
      </div>
    </form>
  `;

  document.getElementById("genel-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const users2 = users;
    const atananUser = users2.find((u) => u.uid === fd.get("atananUid"));
    try {
      await updateLead(lead.id, {
        adSoyad: fd.get("adSoyad"),
        firma: fd.get("firma"),
        telefon: fd.get("telefon"),
        email: fd.get("email"),
        sehir: fd.get("sehir"),
        sektor: fd.get("sektor"),
        kaynak: fd.get("kaynak"),
        oncelik: fd.get("oncelik"),
        durum: fd.get("durum"),
        atananUid: fd.get("atananUid"),
        atananAd: atananUser ? atananUser.adSoyad || atananUser.email : lead.atananAd,
      }, profile);
      toast("Lead güncellendi.", "success");
      refresh();
    } catch (err) {
      if (err instanceof DuplicatePhoneError) {
        toast("Bu telefon numarası başka bir lead'e ait.", "error");
      } else {
        toast(err.message, "error");
      }
    }
  });

  const delBtn = document.getElementById("delete-lead-btn");
  if (delBtn) delBtn.addEventListener("click", async () => {
    if (!confirm("Bu lead'i silmek istediğinize emin misiniz?")) return;
    await softDeleteLead(lead.id, profile);
    toast("Lead silindi.", "success");
    close();
  });

  const anonBtn = document.getElementById("anon-lead-btn");
  if (anonBtn) anonBtn.addEventListener("click", async () => {
    if (!confirm("Bu kişinin tüm kimlik bilgileri kalıcı olarak anonimleştirilecek. Emin misiniz?")) return;
    await anonymizeLead(lead.id, profile);
    toast("Lead anonimleştirildi.", "success");
    close();
  });
}

/* ---------------- ARAMALAR ---------------- */
async function renderAramalarTab(host, lead, profile, refresh) {
  const logs = await listCallLogs(lead.id);
  host.innerHTML = `
    <button class="btn btn-primary btn-sm" id="new-call-btn">+ Yeni Arama Kaydı</button>
    <div class="mt-16" id="call-form-host"></div>
    <div class="mt-16">
      ${
        logs.length === 0
          ? `<div class="empty-state text-sm">Henüz arama kaydı yok.</div>`
          : logs
              .map(
                (l) => `<div class="card" style="padding:12px 14px;">
                <div class="flex justify-between items-center">
                  <strong>${CALL_SONUC[l.sonuc]?.ad || l.sonuc}</strong>
                  <span class="text-faint text-sm">${formatDateTime(l.tarih)}</span>
                </div>
                <div class="text-sm text-muted mt-8">${escapeHtml(l.not || "")}</div>
                <div class="text-faint text-sm mt-8">${escapeHtml(l.kullaniciAd || "")}</div>
              </div>`
              )
              .join("")
      }
    </div>
  `;

  document.getElementById("new-call-btn").addEventListener("click", () => {
    const formHost = document.getElementById("call-form-host");
    formHost.innerHTML = callFormHtml();
    bindCallForm(formHost, lead, profile, refresh);
  });
}

function callFormHtml() {
  return `
    <div class="card">
      <div class="field"><label>Sonuç</label>
        <div class="result-grid">
          ${Object.entries(CALL_SONUC)
            .map(([k, v]) => `<button type="button" class="result-btn" data-sonuc="${k}">${v.ad}<span class="key">${v.key}</span></button>`)
            .join("")}
        </div>
      </div>
      <div class="field"><label>Görüşme Notu</label><textarea name="not" rows="3"></textarea></div>
      <div class="field" id="followup-field" style="display:none;">
        <label>Bir Sonraki Aksiyon Tarihi</label>
        <input type="datetime-local" name="sonrakiAksiyonTarihi" />
      </div>
      <button class="btn btn-primary btn-sm" id="save-call-btn">Kaydet</button>
    </div>
  `;
}

function bindCallForm(formHost, lead, profile, refresh) {
  let selectedSonuc = null;
  formHost.querySelectorAll(".result-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      formHost.querySelectorAll(".result-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      selectedSonuc = btn.dataset.sonuc;
      const followup = formHost.querySelector("#followup-field");
      followup.style.display = selectedSonuc === "TEKRAR_ARANACAK" ? "block" : "none";
    });
  });
  formHost.querySelector("#save-call-btn").addEventListener("click", async () => {
    if (!selectedSonuc) {
      toast("Bir sonuç seçin.", "error");
      return;
    }
    const not = formHost.querySelector("[name=not]").value;
    const tarihStr = formHost.querySelector("[name=sonrakiAksiyonTarihi]").value;
    if (selectedSonuc === "TEKRAR_ARANACAK" && !tarihStr) {
      toast("Tekrar aranacak için tarih zorunludur.", "error");
      return;
    }
    try {
      await addCallLog(
        lead.id,
        {
          sonuc: selectedSonuc,
          not,
          sonucRequiresFollowup: selectedSonuc === "TEKRAR_ARANACAK",
          sonrakiAksiyon: not,
          sonrakiAksiyonTarihi: tarihStr || null,
        },
        profile
      );
      toast("Arama kaydedildi.", "success");
      refresh();
    } catch (err) {
      toast(err.message, "error");
    }
  });
}

/* ---------------- NOTLAR ---------------- */
async function renderNotlarTab(host, lead, profile) {
  const notes = await listNotes(lead.id);
  host.innerHTML = `
    <div class="field"><textarea id="new-note" rows="2" placeholder="Yeni not..."></textarea></div>
    <button class="btn btn-sm btn-primary" id="add-note-btn">Not Ekle</button>
    <div class="mt-16 flex-col gap-8">
      ${
        notes.length === 0
          ? `<div class="empty-state text-sm">Henüz not yok.</div>`
          : notes
              .map(
                (n) => `<div class="card" style="padding:10px 14px;">
                <div class="text-sm">${escapeHtml(n.icerik)}</div>
                <div class="text-faint text-sm mt-8">${escapeHtml(n.yazarAd || "")} · ${formatDateTime(n.tarih)}</div>
              </div>`
              )
              .join("")
      }
    </div>
  `;
  document.getElementById("add-note-btn").addEventListener("click", async () => {
    const val = document.getElementById("new-note").value.trim();
    if (!val) return;
    await addNote(lead.id, val, profile);
    toast("Not eklendi.", "success");
    renderNotlarTab(host, lead, profile);
  });
}

/* ---------------- HATIRLATMALAR ---------------- */
async function renderHatirlatmalarTab(host, lead, profile) {
  const all = await listReminders({});
  const mine = all.filter((r) => r.leadId === lead.id);
  host.innerHTML = `
    <div class="card">
      <div class="field-row">
        <div class="field"><label>Tarih-Saat</label><input type="datetime-local" id="rem-date" value="${toDatetimeLocal(new Date())}" /></div>
        <div class="field"><label>Açıklama</label><input id="rem-desc" placeholder="Ör: Teklif takip" /></div>
      </div>
      <button class="btn btn-sm btn-primary" id="add-rem-btn">Hatırlatma Ekle</button>
    </div>
    <div class="mt-16 flex-col gap-8">
      ${
        mine.length === 0
          ? `<div class="empty-state text-sm">Bu lead için hatırlatma yok.</div>`
          : mine
              .map(
                (r) => `<div class="card flex justify-between items-center" style="padding:10px 14px;">
                <div>
                  <div class="text-sm" style="${r.tamamlandi ? "text-decoration:line-through;color:var(--text-faint);" : ""}">${escapeHtml(r.aciklama || "-")}</div>
                  <div class="text-faint text-sm">${formatDateTime(r.tarih)}</div>
                </div>
                <div class="flex gap-8">
                  ${!r.tamamlandi ? `<button class="btn btn-sm" data-complete="${r.id}">Tamamlandı</button>` : ""}
                  <button class="btn btn-sm btn-ghost" data-del="${r.id}">Sil</button>
                </div>
              </div>`
              )
              .join("")
      }
    </div>
  `;
  document.getElementById("add-rem-btn").addEventListener("click", async () => {
    const tarih = document.getElementById("rem-date").value;
    const aciklama = document.getElementById("rem-desc").value.trim();
    if (!tarih) return toast("Tarih girin.", "error");
    await createReminder({ leadId: lead.id, leadAd: lead.adSoyad || lead.telefon, tarih, aciklama }, profile);
    toast("Hatırlatma eklendi.", "success");
    renderHatirlatmalarTab(host, lead, profile);
  });
  host.querySelectorAll("[data-complete]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await completeReminder(btn.dataset.complete);
      renderHatirlatmalarTab(host, lead, profile);
    })
  );
  host.querySelectorAll("[data-del]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!confirm("Silinsin mi?")) return;
      await deleteReminder(btn.dataset.del);
      renderHatirlatmalarTab(host, lead, profile);
    })
  );
}

/* ---------------- RIZA ---------------- */
async function renderRizaTab(host, lead, profile) {
  const records = await listConsentRecords(lead.id);
  host.innerHTML = `
    <div class="card">
      <div class="field-row">
        <div class="field"><label>Rıza Tipi</label><select id="consent-tip">${Object.entries(CONSENT_TIP).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        <div class="field"><label>Durum</label><select id="consent-durum">${Object.entries(CONSENT_DURUM).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
      </div>
      <div class="field"><label>Kanıt Notu</label><input id="consent-kanit" placeholder="Ör: Telefonda sözlü onay, tarih/saat" /></div>
      <button class="btn btn-sm btn-primary" id="add-consent-btn">Kaydet</button>
    </div>
    <div class="mt-16 flex-col gap-8">
      ${
        records.length === 0
          ? `<div class="empty-state text-sm">Rıza kaydı yok.</div>`
          : records
              .map(
                (r) => `<div class="card" style="padding:10px 14px;">
                <div class="text-sm"><strong>${CONSENT_TIP[r.tip] || r.tip}</strong> — ${CONSENT_DURUM[r.durum] || r.durum}</div>
                <div class="text-faint text-sm mt-8">${escapeHtml(r.kanitNotu || "")}</div>
                <div class="text-faint text-sm">${formatDateTime(r.tarih)}</div>
              </div>`
              )
              .join("")
      }
    </div>
  `;
  document.getElementById("add-consent-btn").addEventListener("click", async () => {
    await addConsentRecord(
      lead.id,
      { tip: document.getElementById("consent-tip").value, durum: document.getElementById("consent-durum").value, kanitNotu: document.getElementById("consent-kanit").value },
      profile
    );
    toast("Rıza kaydı eklendi.", "success");
    renderRizaTab(host, lead, profile);
  });
}
