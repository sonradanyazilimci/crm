import { requireRole, createUserByAdmin } from "./auth.js";
import { initTheme, renderShell } from "./nav.js";
import { listUsers, setUserActive, listActivity } from "./firestore.js";
import { escapeHtml, toast, formatDateTime } from "./utils.js";
import { ROLLER } from "./constants.js";
import { seedDemoData } from "./seed.js";

initTheme();

let profileGlobal = null;

const auth = await requireRole(["admin"]);
if (auth) {
  const { profile } = auth;
  profileGlobal = profile;
  await renderShell({ profile, active: "users.html", title: "Kullanıcılar" });
  await load();
}

async function load() {
  const content = document.getElementById("content");
  content.innerHTML = `<div class="skeleton" style="height:300px;border-radius:12px;"></div>`;
  const [users, activity] = await Promise.all([listUsers(), listActivity({ max: 100 })]);
  render(users, activity);
}

function render(users, activity) {
  const content = document.getElementById("content");
  content.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>Kullanıcılar (${users.length})</span>
        <button class="btn btn-primary btn-sm" id="new-user-btn">+ Yeni Kullanıcı</button>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th>Durum</th><th></th></tr></thead><tbody>
        ${users
          .map(
            (u) => `<tr>
              <td>${escapeHtml(u.adSoyad || "-")}</td>
              <td>${escapeHtml(u.email || "-")}</td>
              <td>${ROLLER[u.rol] || u.rol}</td>
              <td><span class="badge" style="background:${u.aktif === false ? "var(--danger-soft)" : "var(--success-soft)"};color:${u.aktif === false ? "var(--danger)" : "var(--success)"}">${u.aktif === false ? "Pasif" : "Aktif"}</span></td>
              <td>${u.uid !== profileGlobal.uid ? `<button class="btn btn-sm btn-ghost" data-toggle="${u.uid}" data-active="${u.aktif !== false}">${u.aktif === false ? "Aktif Et" : "Pasif Et"}</button>` : `<span class="text-faint text-sm">Siz</span>`}</td>
            </tr>`
          )
          .join("")}
      </tbody></table></div>
    </div>

    <div class="card mt-16">
      <div class="card-title">
        <span>Geliştirici Araçları</span>
        <button class="btn btn-sm" id="seed-demo-btn">Demo Verisi Yükle (20 Lead)</button>
      </div>
      <p class="text-sm text-muted">Test/tanıtım amaçlı 20 örnek lead ekler. Yalnızca bir kez çalıştırılması önerilir.</p>
    </div>

    <div class="card mt-16">
      <div class="card-title">Aktivite Kaydı (Denetim Günlüğü)</div>
      <div class="table-wrap" style="max-height:360px;overflow-y:auto;"><table><thead><tr><th>Kullanıcı</th><th>İşlem</th><th>Detay</th><th>Tarih</th></tr></thead><tbody>
        ${
          activity.length === 0
            ? `<tr><td colspan="4" class="text-muted">Kayıt yok</td></tr>`
            : activity
                .map(
                  (a) => `<tr><td>${escapeHtml(a.kullaniciAd || "-")}</td><td>${escapeHtml(a.islem)}</td><td class="text-sm text-muted">${escapeHtml(a.detay || "-")}</td><td class="text-faint text-sm">${formatDateTime(a.tarih)}</td></tr>`
                )
                .join("")
        }
      </tbody></table></div>
    </div>
  `;

  document.getElementById("new-user-btn").addEventListener("click", openNewUserModal);
  document.getElementById("seed-demo-btn").addEventListener("click", async () => {
    if (!confirm("20 örnek lead eklenecek. Devam edilsin mi?")) return;
    await seedDemoData(profileGlobal);
    toast("Demo veriler eklendi.", "success");
    load();
  });

  content.querySelectorAll("[data-toggle]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const nowActive = btn.dataset.active === "true";
      await setUserActive(btn.dataset.toggle, !nowActive, profileGlobal);
      toast("Güncellendi.", "success");
      load();
    })
  );
}

function openNewUserModal() {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="user-modal-backdrop">
      <div class="modal">
        <div class="modal-header"><h3>Yeni Kullanıcı</h3><button class="btn btn-ghost btn-icon" id="user-modal-close">✕</button></div>
        <div class="modal-body">
          <form id="new-user-form">
            <div class="field"><label>Ad Soyad</label><input name="adSoyad" required /></div>
            <div class="field"><label>E-posta</label><input name="email" type="email" required /></div>
            <div class="field"><label>Şifre</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field"><label>Rol</label><select name="rol"><option value="temsilci">Satış Temsilcisi</option><option value="admin">Yönetici</option></select></div>
            <button type="submit" class="btn btn-primary w-full">Oluştur</button>
          </form>
        </div>
      </div>
    </div>
  `;
  document.getElementById("user-modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "user-modal-backdrop") root.innerHTML = "";
  });
  document.getElementById("user-modal-close").addEventListener("click", () => (root.innerHTML = ""));
  document.getElementById("new-user-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await createUserByAdmin({
        email: fd.get("email"),
        password: fd.get("password"),
        adSoyad: fd.get("adSoyad"),
        rol: fd.get("rol"),
      });
      toast("Kullanıcı oluşturuldu.", "success");
      root.innerHTML = "";
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  });
}
