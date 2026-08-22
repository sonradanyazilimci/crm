import { logout } from "./auth.js";
import { getOverdueAndTodayReminderCount } from "./firestore.js";

const LINKS = [
  { href: "dashboard.html", label: "Panel", icon: "📊", roles: ["admin", "temsilci"] },
  { href: "leads.html", label: "Lead'ler", icon: "📇", roles: ["admin", "temsilci"] },
  { href: "call-mode.html", label: "Arama Modu", icon: "📞", roles: ["admin", "temsilci"] },
  { href: "kanban.html", label: "Pipeline", icon: "🗂️", roles: ["admin", "temsilci"] },
  { href: "reminders.html", label: "Hatırlatmalar", icon: "⏰", roles: ["admin", "temsilci"], badge: "reminders" },
  { href: "dnc.html", label: "Aranmayacaklar", icon: "🚫", roles: ["admin"] },
  { href: "users.html", label: "Kullanıcılar", icon: "👥", roles: ["admin"] },
];

export function initTheme() {
  const saved = localStorage.getItem("theme");
  if (saved) document.documentElement.setAttribute("data-theme", saved);
}

export function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
}

export async function renderShell({ profile, active, title }) {
  const shell = document.getElementById("app-shell");
  if (!shell) return;

  const links = LINKS.filter((l) => l.roles.includes(profile.rol));
  let reminderCount = 0;
  try {
    reminderCount = await getOverdueAndTodayReminderCount(profile);
  } catch (e) {
    console.error(e);
  }

  const initials = (profile.adSoyad || profile.email || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  shell.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">Cold<span>Call</span> CRM</div>
      <nav class="nav-group">
        ${links
          .map(
            (l) => `
          <a class="nav-link ${l.href === active ? "active" : ""}" href="${l.href}">
            <span>${l.icon}</span><span>${l.label}</span>
            ${l.badge === "reminders" && reminderCount > 0 ? `<span class="badge-count">${reminderCount}</span>` : ""}
          </a>`
          )
          .join("")}
      </nav>
      <div class="sidebar-footer">
        <button class="btn btn-ghost btn-sm w-full" id="theme-toggle-btn">🌓 Tema Değiştir</button>
        <div class="user-chip">
          <div class="user-avatar">${initials}</div>
          <div class="user-meta">
            <div class="name">${escapeText(profile.adSoyad || profile.email)}</div>
            <div class="role">${profile.rol === "admin" ? "Yönetici" : "Satış Temsilcisi"}</div>
          </div>
        </div>
        <button class="btn btn-ghost btn-sm w-full" id="logout-btn">Çıkış Yap</button>
      </div>
    </aside>
    <div class="main">
      <div class="topbar">
        <div class="flex items-center gap-8">
          <button class="btn btn-ghost btn-icon" id="sidebar-toggle-btn" style="display:none">☰</button>
          <h1>${title || ""}</h1>
        </div>
        <div class="topbar-actions" id="topbar-actions"></div>
      </div>
      <div class="content" id="content"></div>
    </div>
  `;

  document.getElementById("theme-toggle-btn").addEventListener("click", toggleTheme);
  document.getElementById("logout-btn").addEventListener("click", async () => {
    if (confirm("Çıkış yapmak istediğinize emin misiniz?")) await logout();
  });

  const mq = window.matchMedia("(max-width: 860px)");
  const toggleBtn = document.getElementById("sidebar-toggle-btn");
  const sidebar = document.getElementById("sidebar");
  function applyMq() {
    toggleBtn.style.display = mq.matches ? "inline-flex" : "none";
  }
  applyMq();
  mq.addEventListener("change", applyMq);
  toggleBtn.addEventListener("click", () => sidebar.classList.toggle("open"));
}

function escapeText(str) {
  const d = document.createElement("div");
  d.textContent = str || "";
  return d.innerHTML;
}
