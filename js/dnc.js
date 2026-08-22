import { requireRole } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listDnc, addToDncManual, removeFromDnc } from "./firestore.js";
import { formatDateTime, formatPhoneDisplay, escapeHtml, toast } from "./utils.js";

initTheme();

let profileGlobal = null;

const auth = await requireRole(["admin"]);
if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "dnc.html", title: "Aranmayacaklar Listesi" });
  await load();
}

async function load() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:300px;border-radius:12px;"></div>`;
  const list = await listDnc();
  render(list);
}

function render(list) {
  const content = document.getElementById("content");
  content.innerHTML = `
    <p class="text-muted text-sm">Bu listedeki numaralar arama kuyruğuna asla girmez. "ARANMAK_ISTEMIYOR" sonucu seçilen aramalar buraya otomatik eklenir.</p>
    <div class="card mt-16">
      <div class="card-title">Manuel Numara Ekle</div>
      <div class="field-row">
        <div class="field"><label>Telefon</label><input id="dnc-phone" placeholder="0532 123 45 67" /></div>
        <div class="field"><label>Sebep</label><input id="dnc-reason" placeholder="Ör: Kişi talep etti" /></div>
      </div>
      <button class="btn btn-primary btn-sm" id="dnc-add-btn">Ekle</button>
    </div>

    <div class="card mt-16">
      <div class="card-title">Liste (${list.length})</div>
      ${
        list.length === 0
          ? `<div class="empty-state text-sm">Liste boş.</div>`
          : `<div class="table-wrap"><table><thead><tr><th>Telefon</th><th>Sebep</th><th>Ekleme Yolu</th><th>Tarih</th><th></th></tr></thead><tbody>
              ${list
                .map(
                  (d) => `<tr>
                    <td>${formatPhoneDisplay(d.telefonNormalized)}</td>
                    <td>${escapeHtml(d.sebep || "-")}</td>
                    <td><span class="badge" style="background:${d.eklenmeYolu === "otomatik" ? "var(--warning-soft)" : "var(--surface-2)"};color:${d.eklenmeYolu === "otomatik" ? "var(--warning)" : "var(--text-muted)"}">${d.eklenmeYolu === "otomatik" ? "Otomatik" : "Manuel"}</span></td>
                    <td class="text-faint text-sm">${formatDateTime(d.tarih)}</td>
                    <td><button class="btn btn-sm btn-ghost" data-remove="${d.telefonNormalized}">Kaldır</button></td>
                  </tr>`
                )
                .join("")}
            </tbody></table></div>`
      }
    </div>
  `;

  document.getElementById("dnc-add-btn").addEventListener("click", async () => {
    const phone = document.getElementById("dnc-phone").value;
    const reason = document.getElementById("dnc-reason").value;
    try {
      await addToDncManual(phone, reason, profileGlobal);
      toast("Eklendi.", "success");
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  content.querySelectorAll("[data-remove]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!confirm("Bu numara listeden kaldırılsın mı? Kaldırıldıktan sonra tekrar aranabilir hale gelir.")) return;
      await removeFromDnc(btn.dataset.remove, profileGlobal);
      toast("Kaldırıldı.", "success");
      load();
    })
  );
}
