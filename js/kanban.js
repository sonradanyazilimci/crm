import { requireAuth } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listLeads, updateLead } from "./firestore.js";
import { formatPhoneDisplay, escapeHtml, toast } from "./utils.js";
import { LEAD_DURUM, PIPELINE_SIRA } from "./constants.js";
import { openLeadDetailModal } from "./lead-detail.js";

initTheme();

let leads = [];
let profileGlobal = null;

const auth = await requireAuth();
if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "kanban.html", title: "Pipeline" });
  await load();
}

async function load() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:400px;border-radius:12px;"></div>`;
  leads = (await listLeads()).filter((l) => PIPELINE_SIRA.includes(l.durum));
  render();
}

function render() {
  const content = document.getElementById("content");
  const total = leads.length || 1;

  content.innerHTML = `
    <div class="kanban-board">
      ${PIPELINE_SIRA.map((key) => {
        const info = LEAD_DURUM[key];
        const items = leads.filter((l) => l.durum === key);
        const pct = Math.round((items.length / total) * 100);
        return `
          <div class="kanban-col" data-durum="${key}">
            <div class="kanban-col-head">
              <span><span class="dot" style="background:${info.renk};display:inline-block;"></span> ${info.ad}</span>
              <span class="text-faint text-sm">${items.length} · %${pct}</span>
            </div>
            <div class="kanban-col-body" data-durum="${key}">
              ${items
                .map(
                  (l) => `<div class="kanban-card" draggable="true" data-id="${l.id}">
                    <div class="name">${escapeHtml(l.adSoyad || "İsimsiz")}</div>
                    <div class="meta">${escapeHtml(l.firma || formatPhoneDisplay(l.telefonNormalized))}</div>
                    <div class="meta mt-8">${escapeHtml(l.atananAd || "")}</div>
                  </div>`
                )
                .join("")}
            </div>
          </div>`;
      }).join("")}
    </div>
  `;

  content.querySelectorAll(".kanban-card").forEach((card) => {
    card.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", card.dataset.id);
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
    card.addEventListener("click", () => openLeadDetailModal(card.dataset.id, profileGlobal, { onChange: load }));
  });

  content.querySelectorAll(".kanban-col-body").forEach((col) => {
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drag-over");
    });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", async (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const leadId = e.dataTransfer.getData("text/plain");
      const newDurum = col.dataset.durum;
      const lead = leads.find((l) => l.id === leadId);
      if (!lead || lead.durum === newDurum) return;
      try {
        await updateLead(leadId, { durum: newDurum }, profileGlobal);
        lead.durum = newDurum;
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}
