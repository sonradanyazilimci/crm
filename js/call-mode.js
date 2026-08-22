import { requireAuth } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { getCallQueue, addCallLog, listCallLogs } from "./firestore.js";
import { formatDateTime, formatPhoneDisplay, telHref, escapeHtml, toast, toDatetimeLocal } from "./utils.js";
import { LEAD_DURUM, LEAD_ONCELIK, CALL_SONUC } from "./constants.js";

initTheme();

let queue = [];
let idx = 0;
let profileGlobal = null;
let selectedSonuc = null;

const auth = await requireAuth();
if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "call-mode.html", title: "Arama Modu" });
  await loadQueue();
  document.addEventListener("keydown", onKeydown);
}

async function loadQueue() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:400px;border-radius:12px;"></div>`;
  queue = await getCallQueue(profileGlobal);
  idx = 0;
  renderCurrent();
}

function renderCurrent() {
  const content = document.getElementById("content");
  selectedSonuc = null;

  if (queue.length === 0) {
    content.innerHTML = `<div class="empty-state"><div class="icon">🎉</div><h3>Bugün için sırada arama yok</h3><p class="text-muted">Tüm planlı aramalarınızı tamamladınız.</p></div>`;
    return;
  }
  if (idx >= queue.length) {
    content.innerHTML = `<div class="empty-state"><div class="icon">✅</div><h3>Kuyruk tamamlandı</h3><p class="text-muted">Bugünkü tüm aramalar işlendi.</p><button class="btn btn-primary mt-16" id="reload-queue-btn">Kuyruğu Yenile</button></div>`;
    document.getElementById("reload-queue-btn").addEventListener("click", loadQueue);
    return;
  }

  const lead = queue[idx];
  const d = LEAD_DURUM[lead.durum] || LEAD_DURUM.YENI;
  const o = LEAD_ONCELIK[lead.oncelik] || LEAD_ONCELIK.ORTA;

  content.innerHTML = `
    <div class="text-sm text-muted mt-8" style="margin-bottom:10px;">Kuyrukta: ${idx + 1} / ${queue.length}</div>
    <div class="call-mode-grid">
      <div>
        <div class="card call-hero">
          <div class="flex justify-between items-center" style="text-align:left;">
            <span class="badge" style="background:${d.renk}22;color:${d.renk}"><span class="dot" style="background:${d.renk}"></span>${d.ad}</span>
            <span class="badge" style="background:${o.renk}22;color:${o.renk}">${o.ad} öncelik</span>
          </div>
          <h2 class="mt-16">${escapeHtml(lead.adSoyad || "İsimsiz Lead")}</h2>
          <div class="text-muted">${escapeHtml(lead.firma || "")}</div>
          <a class="phone" href="${telHref(lead.telefonNormalized)}" style="display:block;color:var(--accent);text-decoration:none;">${formatPhoneDisplay(lead.telefonNormalized)}</a>
          <div class="text-sm text-faint mt-8">${escapeHtml(lead.sehir || "")} ${lead.sektor ? "· " + escapeHtml(lead.sektor) : ""}</div>

          <div class="field mt-16" style="text-align:left;">
            <label>Sonuç Seçin (klavye: 1-7)</label>
            <div class="result-grid">
              ${Object.entries(CALL_SONUC)
                .map(([k, v]) => `<button type="button" class="result-btn" data-sonuc="${k}">${v.ad}<span class="key">${v.key}</span></button>`)
                .join("")}
            </div>
          </div>
          <div class="field mt-16" style="text-align:left;">
            <label>Görüşme Notu (klavye: N ile odaklan)</label>
            <textarea id="call-note" rows="3" placeholder="Görüşme detayları..."></textarea>
          </div>
          <div class="field" id="followup-field" style="display:none;text-align:left;">
            <label>Bir Sonraki Aksiyon Tarihi *</label>
            <input type="datetime-local" id="followup-date" value="${toDatetimeLocal(new Date(Date.now() + 86400000))}" />
          </div>
          <div class="flex gap-8 mt-16">
            <button class="btn btn-primary" id="save-next-btn" style="flex:1;">Kaydet ve Geç (Enter)</button>
            <button class="btn" id="skip-btn">Atla</button>
          </div>
        </div>
      </div>
      <div>
        <div class="card">
          <div class="card-title">Geçmiş Aramalar</div>
          <div id="history-host"><div class="skeleton" style="height:120px;border-radius:8px;"></div></div>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll(".result-btn").forEach((btn) => btn.addEventListener("click", () => selectSonuc(btn.dataset.sonuc)));
  document.getElementById("save-next-btn").addEventListener("click", saveAndNext);
  document.getElementById("skip-btn").addEventListener("click", () => {
    idx++;
    renderCurrent();
  });
  document.getElementById("call-note").addEventListener("keydown", (e) => e.stopPropagation());

  listCallLogs(lead.id).then((logs) => {
    const host = document.getElementById("history-host");
    if (!host) return;
    host.innerHTML =
      logs.length === 0
        ? `<div class="text-sm text-muted">Bu lead için önceki arama kaydı yok.</div>`
        : logs
            .slice(0, 8)
            .map(
              (l) => `<div class="card" style="padding:10px 12px;margin-bottom:8px;">
              <div class="flex justify-between"><strong class="text-sm">${CALL_SONUC[l.sonuc]?.ad || l.sonuc}</strong><span class="text-faint text-sm">${formatDateTime(l.tarih)}</span></div>
              <div class="text-sm text-muted mt-8">${escapeHtml(l.not || "")}</div>
            </div>`
            )
            .join("");
  });
}

function selectSonuc(key) {
  selectedSonuc = key;
  document.querySelectorAll(".result-btn").forEach((b) => b.classList.toggle("selected", b.dataset.sonuc === key));
  const followup = document.getElementById("followup-field");
  followup.style.display = key === "TEKRAR_ARANACAK" ? "block" : "none";
}

async function saveAndNext() {
  if (!selectedSonuc) {
    toast("Lütfen bir arama sonucu seçin.", "error");
    return;
  }
  const lead = queue[idx];
  const not = document.getElementById("call-note").value;
  const followupInput = document.getElementById("followup-date");
  const tarihStr = selectedSonuc === "TEKRAR_ARANACAK" ? followupInput.value : "";
  if (selectedSonuc === "TEKRAR_ARANACAK" && !tarihStr) {
    toast("Tekrar aranacak için tarih-saat zorunludur.", "error");
    return;
  }
  const btn = document.getElementById("save-next-btn");
  btn.disabled = true;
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
      profileGlobal
    );
    toast("Kaydedildi.", "success");
    idx++;
    renderCurrent();
  } catch (err) {
    toast(err.message, "error");
    btn.disabled = false;
  }
}

function onKeydown(e) {
  const activeTag = document.activeElement?.tagName;
  if (activeTag === "TEXTAREA" || activeTag === "INPUT") {
    if (e.key === "Escape") document.activeElement.blur();
    return;
  }
  if (e.key >= "1" && e.key <= "7") {
    const entry = Object.entries(CALL_SONUC).find(([, v]) => v.key === e.key);
    if (entry) selectSonuc(entry[0]);
  } else if (e.key === "n" || e.key === "N") {
    e.preventDefault();
    document.getElementById("call-note")?.focus();
  } else if (e.key === "Enter") {
    e.preventDefault();
    saveAndNext();
  }
}
