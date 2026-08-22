import { requireAuth } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listReminders, completeReminder, deleteReminder } from "./firestore.js";
import { formatDateTime, escapeHtml, toast } from "./utils.js";
import { openLeadDetailModal } from "./lead-detail.js";

initTheme();

let weekOffset = 0;
let profileGlobal = null;
let showAll = false;

const auth = await requireAuth();
if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "reminders.html", title: "Hatırlatmalar" });
  await load();
}

async function load() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:400px;border-radius:12px;"></div>`;
  const all = await listReminders({ onlyMine: !showAll && profileGlobal.rol !== "admin", profile: profileGlobal });
  render(all);
}

function startOfWeek(offset) {
  const now = new Date();
  const d = new Date(now);
  d.setDate(now.getDate() - now.getDay() + 1 + offset * 7); // Pazartesi başlangıç
  d.setHours(0, 0, 0, 0);
  return d;
}

function render(all) {
  const content = document.getElementById("content");
  const now = new Date();
  const overdue = all.filter((r) => !r.tamamlandi && r.tarih?.toDate && r.tarih.toDate() < startOfToday());

  const weekStart = startOfWeek(weekOffset);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const isAdmin = profileGlobal.rol === "admin";

  content.innerHTML = `
    ${isAdmin ? `<label class="flex items-center gap-8" style="margin-bottom:14px;font-weight:500;"><input type="checkbox" id="show-all-toggle" ${showAll ? "checked" : ""} style="width:auto;" /> Tüm ekibin hatırlatmalarını göster</label>` : ""}

    <div class="card" style="border-color:${overdue.length ? "var(--danger)" : "var(--border)"}">
      <div class="card-title">Geciken Takipler (${overdue.length})</div>
      ${overdue.length === 0 ? `<div class="text-sm text-muted">Gecikmiş takip yok.</div>` : renderList(overdue)}
    </div>

    <div class="flex justify-between items-center mt-16">
      <button class="btn btn-sm" id="prev-week-btn">‹ Önceki Hafta</button>
      <strong>${weekStart.toLocaleDateString("tr-TR", { day: "2-digit", month: "long" })} – ${days[6].toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" })}</strong>
      <button class="btn btn-sm" id="next-week-btn">Sonraki Hafta ›</button>
    </div>

    <div class="kanban-board mt-16">
      ${days
        .map((d) => {
          const dayItems = all.filter((r) => r.tarih?.toDate && sameDay(r.tarih.toDate(), d));
          const isToday = sameDay(d, now);
          return `<div class="kanban-col" style="width:200px;${isToday ? "outline:2px solid var(--accent);" : ""}">
            <div class="kanban-col-head"><span>${d.toLocaleDateString("tr-TR", { weekday: "short", day: "2-digit", month: "2-digit" })}</span><span class="text-faint text-sm">${dayItems.length}</span></div>
            <div class="kanban-col-body">
              ${dayItems
                .map(
                  (r) => `<div class="kanban-card" data-id="${r.id}" data-lead="${r.leadId}" style="${r.tamamlandi ? "opacity:.5;" : ""}">
                    <div class="name">${escapeHtml(r.leadAd || "-")}</div>
                    <div class="meta">${r.tarih.toDate().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} — ${escapeHtml(r.aciklama || "")}</div>
                    <div class="flex gap-8 mt-8">
                      ${!r.tamamlandi ? `<button class="btn btn-sm" data-complete="${r.id}">✓</button>` : ""}
                      <button class="btn btn-sm btn-ghost" data-del="${r.id}">✕</button>
                    </div>
                  </div>`
                )
                .join("")}
            </div>
          </div>`;
        })
        .join("")}
    </div>
  `;

  bindEvents(content);
}

function renderList(items) {
  return `<div class="flex-col gap-8">
    ${items
      .map(
        (r) => `<div class="flex justify-between items-center" style="padding:8px 0;border-bottom:1px solid var(--border);">
          <div data-lead="${r.leadId}" style="cursor:pointer;flex:1;">
            <strong>${escapeHtml(r.leadAd || "-")}</strong> — <span class="text-muted text-sm">${escapeHtml(r.aciklama || "")}</span>
            <div class="text-faint text-sm">${formatDateTime(r.tarih)}</div>
          </div>
          <div class="flex gap-8">
            <button class="btn btn-sm" data-complete="${r.id}">Tamamlandı</button>
            <button class="btn btn-sm btn-ghost" data-del="${r.id}">Sil</button>
          </div>
        </div>`
      )
      .join("")}
  </div>`;
}

function bindEvents(content) {
  const showAllToggle = document.getElementById("show-all-toggle");
  if (showAllToggle) showAllToggle.addEventListener("change", (e) => { showAll = e.target.checked; load(); });

  document.getElementById("prev-week-btn")?.addEventListener("click", () => { weekOffset--; load(); });
  document.getElementById("next-week-btn")?.addEventListener("click", () => { weekOffset++; load(); });

  content.querySelectorAll("[data-complete]").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await completeReminder(btn.dataset.complete);
      toast("Tamamlandı olarak işaretlendi.", "success");
      load();
    })
  );
  content.querySelectorAll("[data-del]").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("Bu hatırlatma silinsin mi?")) return;
      await deleteReminder(btn.dataset.del);
      load();
    })
  );
  content.querySelectorAll("[data-lead]").forEach((el) =>
    el.addEventListener("click", () => openLeadDetailModal(el.dataset.lead, profileGlobal, { onChange: load }))
  );
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
