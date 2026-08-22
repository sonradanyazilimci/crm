import { collection, doc, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { db } from "./firebase-init.js";
import { normalizePhone, escapeHtml, toast } from "./utils.js";
import { listLeads, listDnc, logActivity } from "./firestore.js";
import { LEAD_KAYNAK } from "./constants.js";

const TARGET_FIELDS = [
  { key: "adSoyad", label: "Ad Soyad", required: false, aliases: ["ad soyad", "isim", "ad", "name", "musteri", "müşteri"] },
  { key: "firma", label: "Firma", required: false, aliases: ["firma", "sirket", "şirket", "company"] },
  { key: "telefon", label: "Telefon", required: true, aliases: ["telefon", "tel", "phone", "gsm", "numara"] },
  { key: "email", label: "E-posta", required: false, aliases: ["email", "e-posta", "eposta", "mail"] },
  { key: "sehir", label: "Şehir", required: false, aliases: ["sehir", "şehir", "city", "il"] },
  { key: "sektor", label: "Sektör", required: false, aliases: ["sektor", "sektör", "industry"] },
];

let parsedRows = [];
let headers = [];

export function openCsvImportModal(profile, onDone) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" id="csv-modal-backdrop"><div class="modal modal-lg"><div class="modal-body" id="csv-modal-body"></div></div></div>`;
  document.getElementById("csv-modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "csv-modal-backdrop") root.innerHTML = "";
  });
  renderStep1(profile, onDone);
}

function renderStep1(profile, onDone) {
  const body = document.getElementById("csv-modal-body");
  body.innerHTML = `
    <h2>CSV / Excel İçe Aktar</h2>
    <p class="text-muted text-sm mt-8">.csv, .xlsx veya .xls dosyası seçin. İlk satır sütun başlığı olarak kabul edilir.</p>
    <div class="field mt-16"><input type="file" id="csv-file" accept=".csv,.xlsx,.xls" /></div>
    <div id="csv-status" class="text-sm text-muted"></div>
  `;
  document.getElementById("csv-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById("csv-status").textContent = "Dosya okunuyor...";
    try {
      const { rows, cols } = await parseFile(file);
      if (rows.length === 0) {
        document.getElementById("csv-status").textContent = "Dosyada veri satırı bulunamadı.";
        return;
      }
      headers = cols;
      parsedRows = rows;
      renderStep2(profile, onDone);
    } catch (err) {
      console.error(err);
      document.getElementById("csv-status").textContent = "Dosya okunamadı: " + err.message;
    }
  });
}

async function parseFile(file) {
  const isCsv = /\.csv$/i.test(file.name);
  let workbook;
  if (isCsv) {
    // SheetJS bir CSV ArrayBuffer'ını UTF-8 olarak varsaymaz, Türkçe karakterler bozulur.
    // Bu yüzden önce metin olarak UTF-8 decode edip {type:'string'} ile okuyoruz.
    const text = new TextDecoder("utf-8").decode(await file.arrayBuffer());
    workbook = XLSX.read(text, { type: "string" });
  } else {
    const buf = await file.arrayBuffer();
    workbook = XLSX.read(buf, { type: "array" });
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (json.length === 0) return { rows: [], cols: [] };
  const cols = json[0].map((c) => String(c || "").trim());
  const rows = json.slice(1).filter((r) => r.some((v) => String(v || "").trim() !== ""));
  return { rows, cols };
}

function guessColumn(field, cols) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9çğıöşü]/gi, "");
  for (const alias of field.aliases) {
    const idx = cols.findIndex((c) => norm(c) === norm(alias));
    if (idx >= 0) return idx;
  }
  for (const alias of field.aliases) {
    const idx = cols.findIndex((c) => norm(c).includes(norm(alias)));
    if (idx >= 0) return idx;
  }
  return -1;
}

function renderStep2(profile, onDone) {
  const body = document.getElementById("csv-modal-body");
  body.innerHTML = `
    <h2>Sütun Eşleştirme</h2>
    <p class="text-muted text-sm mt-8">${parsedRows.length} satır bulundu. Dosyanızdaki sütunları alanlarla eşleştirin.</p>
    <div class="mt-16">
      ${TARGET_FIELDS.map((f) => {
        const guess = guessColumn(f, headers);
        return `<div class="field-row">
          <div class="field" style="flex:0 0 160px;"><label>${f.label}${f.required ? " *" : ""}</label></div>
          <div class="field">
            <select data-field="${f.key}">
              <option value="-1">— Kullanma —</option>
              ${headers.map((h, i) => `<option value="${i}" ${i === guess ? "selected" : ""}>${escapeHtml(h)}</option>`).join("")}
            </select>
          </div>
        </div>`;
      }).join("")}
      <div class="field-row">
        <div class="field" style="flex:0 0 160px;"><label>Varsayılan Kaynak</label></div>
        <div class="field">
          <select id="default-kaynak">${Object.entries(LEAD_KAYNAK).map(([k, v]) => `<option value="${k}" ${k === "DIGER" ? "selected" : ""}>${v}</option>`).join("")}</select>
        </div>
      </div>
    </div>
    <div class="flex justify-between mt-16">
      <button class="btn" id="csv-back-btn">Geri</button>
      <button class="btn btn-primary" id="csv-preview-btn">Önizle</button>
    </div>
  `;
  document.getElementById("csv-back-btn").addEventListener("click", () => renderStep1(profile, onDone));
  document.getElementById("csv-preview-btn").addEventListener("click", async () => {
    const mapping = {};
    body.querySelectorAll("[data-field]").forEach((sel) => (mapping[sel.dataset.field] = parseInt(sel.value, 10)));
    if (mapping.telefon === -1) {
      toast("Telefon sütunu eşlenmelidir.", "error");
      return;
    }
    const defaultKaynak = document.getElementById("default-kaynak").value;
    await renderStep3(mapping, defaultKaynak, profile, onDone);
  });
}

async function renderStep3(mapping, defaultKaynak, profile, onDone) {
  const body = document.getElementById("csv-modal-body");
  body.innerHTML = `<h2>Önizleme</h2><div class="skeleton mt-16" style="height:200px;border-radius:8px;"></div>`;

  const [existingLeads, dncList] = await Promise.all([listLeads(), listDnc()]);
  const existingPhones = new Set(existingLeads.map((l) => l.telefonNormalized));
  const dncPhones = new Set(dncList.map((d) => d.telefonNormalized));

  const seenInFile = new Set();
  const valid = [];
  const invalid = [];
  const duplicate = [];
  const dncBlocked = [];

  for (const row of parsedRows) {
    const get = (key) => (mapping[key] >= 0 ? String(row[mapping[key]] ?? "").trim() : "");
    const telefonRaw = get("telefon");
    const norm = normalizePhone(telefonRaw);
    const record = {
      adSoyad: get("adSoyad"),
      firma: get("firma"),
      telefon: telefonRaw,
      email: get("email"),
      sehir: get("sehir"),
      sektor: get("sektor"),
      kaynak: defaultKaynak,
    };
    if (!norm) {
      invalid.push(record);
      continue;
    }
    if (dncPhones.has(norm)) {
      dncBlocked.push(record);
      continue;
    }
    if (existingPhones.has(norm) || seenInFile.has(norm)) {
      duplicate.push(record);
      continue;
    }
    seenInFile.add(norm);
    valid.push({ ...record, telefonNormalized: norm });
  }

  body.innerHTML = `
    <h2>Önizleme</h2>
    <div class="stat-grid mt-16">
      <div class="stat-tile"><div class="label">İçe Aktarılacak</div><div class="value" style="color:var(--success)">${valid.length}</div></div>
      <div class="stat-tile"><div class="label">Mükerrer</div><div class="value" style="color:var(--warning)">${duplicate.length}</div></div>
      <div class="stat-tile"><div class="label">Geçersiz Numara</div><div class="value" style="color:var(--danger)">${invalid.length}</div></div>
      <div class="stat-tile"><div class="label">Arama Yasaklı (DNC)</div><div class="value" style="color:var(--danger)">${dncBlocked.length}</div></div>
    </div>
    <div class="table-wrap mt-16" style="max-height:280px;overflow-y:auto;">
      <table><thead><tr><th>Ad Soyad</th><th>Telefon</th><th>Firma</th><th>Durum</th></tr></thead><tbody>
        ${valid
          .slice(0, 50)
          .map((r) => `<tr><td>${escapeHtml(r.adSoyad || "-")}</td><td>${escapeHtml(r.telefon)}</td><td>${escapeHtml(r.firma || "-")}</td><td><span class="badge" style="background:var(--success-soft);color:var(--success)">Eklenecek</span></td></tr>`)
          .join("")}
        ${valid.length > 50 ? `<tr><td colspan="4" class="text-faint text-sm">... ve ${valid.length - 50} satır daha</td></tr>` : ""}
      </tbody></table>
    </div>
    <div class="flex justify-between mt-16">
      <button class="btn" id="csv-back-btn2">Geri</button>
      <button class="btn btn-primary" id="csv-import-final-btn" ${valid.length === 0 ? "disabled" : ""}>${valid.length} Lead'i İçe Aktar</button>
    </div>
  `;

  document.getElementById("csv-back-btn2").addEventListener("click", () => renderStep2(profile, onDone));
  document.getElementById("csv-import-final-btn").addEventListener("click", async () => {
    const btn = document.getElementById("csv-import-final-btn");
    btn.disabled = true;
    btn.textContent = "İçe aktarılıyor...";
    try {
      await bulkImport(valid, profile);
      toast(`${valid.length} lead içe aktarıldı.`, "success");
      document.getElementById("modal-root").innerHTML = "";
      onDone();
    } catch (err) {
      console.error(err);
      toast("İçe aktarma sırasında hata oluştu: " + err.message, "error");
      btn.disabled = false;
      btn.textContent = `${valid.length} Lead'i İçe Aktar`;
    }
  });
}

async function bulkImport(rows, profile) {
  const chunkSize = 400;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((r) => {
      const ref = doc(collection(db, "leads"));
      batch.set(ref, {
        adSoyad: r.adSoyad || "",
        firma: r.firma || "",
        telefon: r.telefon,
        telefonNormalized: r.telefonNormalized,
        email: r.email || "",
        sehir: r.sehir || "",
        sektor: r.sektor || "",
        kaynak: r.kaynak || "DIGER",
        etiketler: [],
        durum: "YENI",
        oncelik: "ORTA",
        atananUid: profile.uid,
        atananAd: profile.adSoyad,
        silindi: false,
        sonAramaTarihi: null,
        sonrakiAksiyonTarihi: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: profile.uid,
      });
    });
    await batch.commit();
  }
  await logActivity(profile, "CSV_ICE_AKTARILDI", "lead", "-", `${rows.length} lead CSV ile içe aktarıldı`);
}
