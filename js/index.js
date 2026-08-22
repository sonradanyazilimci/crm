import { login, authReady } from "./auth.js";
import { initTheme } from "./nav.js";

initTheme();

// Zaten girişliyse doğrudan dashboard'a yönlendir
authReady.then(({ user, profile }) => {
  if (user && profile) window.location.href = "dashboard.html";
});

const form = document.getElementById("login-form");
const errorEl = document.getElementById("login-error");
const btn = document.getElementById("login-btn");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.style.display = "none";
  btn.disabled = true;
  btn.textContent = "Giriş yapılıyor...";
  try {
    await login(document.getElementById("email").value.trim(), document.getElementById("password").value);
    window.location.href = "dashboard.html";
  } catch (err) {
    errorEl.textContent = mapError(err);
    errorEl.style.display = "block";
    btn.disabled = false;
    btn.textContent = "Giriş Yap";
  }
});

function mapError(err) {
  const code = err?.code || "";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
    return "E-posta veya şifre hatalı.";
  }
  if (code.includes("too-many-requests")) return "Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.";
  return err.message || "Giriş yapılamadı.";
}
