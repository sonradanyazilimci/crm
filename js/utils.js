// Genel yardımcı fonksiyonlar: telefon normalizasyonu, tarih biçimlendirme, küçük UI yardımcıları.

/**
 * Serbest formatlı bir Türkiye telefon numarasını kanonik forma çevirir.
 * Kanonik form: "90XXXXXXXXXX" (ülke kodu dahil, 12 hane, boşluk/işaret yok).
 * Geçersizse null döner.
 */
export function normalizePhone(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/[^\d]/g, "");
  if (digits.startsWith("0090")) digits = digits.slice(2);
  if (digits.startsWith("090")) digits = digits.slice(1);
  if (digits.startsWith("90") && digits.length === 12) {
    // zaten 90 ile başlıyor
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = "90" + digits.slice(1);
  } else if (digits.length === 10) {
    digits = "90" + digits;
  } else if (digits.startsWith("90") && digits.length !== 12) {
    return null;
  } else {
    return null;
  }
  if (digits.length !== 12 || !digits.startsWith("90")) return null;
  // Türkiye mobil/sabit hat başlangıcı temel doğrulama (3. hane 5,2,3,4 vb. ile başlar)
  if (!/^90[2-9]\d{9}$/.test(digits)) return null;
  return digits;
}

/** Kanonik "90XXXXXXXXXX" formunu ekranda gösterime çevirir: "+90 5XX XXX XX XX" */
export function formatPhoneDisplay(normalized) {
  if (!normalized || normalized.length !== 12) return normalized || "";
  const rest = normalized.slice(2);
  return `+90 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6, 8)} ${rest.slice(8, 10)}`;
}

/** tel: linki için kullanılacak ham değer */
export function telHref(normalized) {
  return `tel:+${normalized}`;
}

/** Firestore Timestamp | Date | number -> "gg.aa.yyyy sa:dd" */
export function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return "-";
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value) {
  const d = toDate(value);
  if (!d) return "-";
  return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value === "number") return new Date(value);
  return null;
}

/** input[type=datetime-local] değerini Date'e çevirir */
export function fromDatetimeLocal(str) {
  if (!str) return null;
  return new Date(str);
}

/** Date -> input[type=datetime-local] value */
export function toDatetimeLocal(date) {
  const d = toDate(date) || new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sağ üstte kısa süreli bildirim (toast) gösterir. */
export function toast(message, type = "info") {
  let host = document.getElementById("toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "toast-host";
    host.className = "toast-host";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 250);
  }, 3500);
}

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
