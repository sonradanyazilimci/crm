import { normalizePhone, formatPhoneDisplay } from "./utils.js";
import { SONUC_TO_DURUM, PIPELINE_SIRA, LEAD_DURUM } from "./constants.js";

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
  }
}
function assertEqual(actual, expected, label = "") {
  if (actual !== expected) {
    throw new Error(`${label ? label + ": " : ""}beklenen "${expected}", gelen "${actual}"`);
  }
}

/* --------- normalizePhone --------- */
test("normalizePhone: 0'lı yerel format doğru normalize edilir", () => {
  assertEqual(normalizePhone("0532 123 45 67"), "905321234567");
});
test("normalizePhone: 0'sız 10 haneli format doğru normalize edilir", () => {
  assertEqual(normalizePhone("532 123 45 67"), "905321234567");
});
test("normalizePhone: uluslararası +90 formatı doğru normalize edilir", () => {
  assertEqual(normalizePhone("+90 532 123 45 67"), "905321234567");
});
test("normalizePhone: zaten kanonik format değişmeden kalır", () => {
  assertEqual(normalizePhone("905321234567"), "905321234567");
});
test("normalizePhone: 00 uluslararası önek kaldırılır", () => {
  assertEqual(normalizePhone("0090 532 123 45 67"), "905321234567");
});
test("normalizePhone: sabit hat (0212...) da kabul edilir", () => {
  assertEqual(normalizePhone("0212 123 45 67"), "902121234567");
});
test("normalizePhone: çok kısa numara null döner", () => {
  assertEqual(normalizePhone("12345"), null);
});
test("normalizePhone: geçersiz alan kodu (0132) null döner", () => {
  assertEqual(normalizePhone("0132 123 45 67"), null);
});
test("normalizePhone: boş/undefined null döner", () => {
  assertEqual(normalizePhone(""), null);
  assertEqual(normalizePhone(undefined), null);
});
test("normalizePhone: harf içeren metin null döner", () => {
  assertEqual(normalizePhone("telefon yok"), null);
});

/* --------- formatPhoneDisplay --------- */
test("formatPhoneDisplay: kanonik formu okunabilir TR formatına çevirir", () => {
  assertEqual(formatPhoneDisplay("905321234567"), "+90 532 123 45 67");
});

/* --------- iş mantığı sabitleri --------- */
test("SONUC_TO_DURUM: 'Aranmak İstemiyor' her zaman ARAMA_YASAKLI'ya eşlenir (DNC tetikleyici)", () => {
  assertEqual(SONUC_TO_DURUM.ARANMAK_ISTEMIYOR, "ARAMA_YASAKLI");
});
test("PIPELINE_SIRA: ARAMA_YASAKLI pipeline/kanban sırasında yer almaz", () => {
  if (PIPELINE_SIRA.includes("ARAMA_YASAKLI")) throw new Error("ARAMA_YASAKLI pipeline'da olmamalı");
});
test("LEAD_DURUM: PIPELINE_SIRA içindeki her durum LEAD_DURUM'da tanımlı", () => {
  PIPELINE_SIRA.forEach((k) => {
    if (!LEAD_DURUM[k]) throw new Error(`${k} tanımlı değil`);
  });
});

/* --------- render --------- */
const host = document.getElementById("results");
const passCount = results.filter((r) => r.ok).length;
host.innerHTML = `
  <p><strong>${passCount} / ${results.length}</strong> test geçti.</p>
  <div class="table-wrap"><table><thead><tr><th>Test</th><th>Sonuç</th></tr></thead><tbody>
    ${results
      .map(
        (r) =>
          `<tr><td>${r.name}</td><td>${r.ok ? '<span style="color:var(--success);font-weight:700;">✓ Geçti</span>' : `<span style="color:var(--danger);font-weight:700;">✗ ${r.error}</span>`}</td></tr>`
      )
      .join("")}
  </tbody></table></div>
`;
console.log(`${passCount}/${results.length} test geçti.`, results);
