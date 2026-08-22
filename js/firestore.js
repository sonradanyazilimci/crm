import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit as fsLimit,
  serverTimestamp,
  writeBatch,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { db } from "./firebase-init.js";
import { normalizePhone } from "./utils.js";
import { SONUC_TO_DURUM } from "./constants.js";

export class DuplicatePhoneError extends Error {
  constructor(existingLead) {
    super("Bu telefon numarası zaten kayıtlı.");
    this.existingLead = existingLead;
  }
}

export class DncBlockedError extends Error {
  constructor() {
    super("Bu numara Aranmayacaklar Listesi'nde. Aranamaz.");
  }
}

/* ============================= LEADS ============================= */

export async function findLeadByPhone(telefonNormalized) {
  const q = query(collection(db, "leads"), where("telefonNormalized", "==", telefonNormalized), fsLimit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

export async function isPhoneOnDnc(telefonNormalized) {
  const snap = await getDoc(doc(db, "dncList", telefonNormalized));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function createLead(input, profile) {
  const telefonNormalized = normalizePhone(input.telefon);
  if (!telefonNormalized) throw new Error("Geçerli bir telefon numarası girin (örn: 0532 123 45 67).");

  const dnc = await isPhoneOnDnc(telefonNormalized);
  if (dnc) throw new DncBlockedError();

  const existing = await findLeadByPhone(telefonNormalized);
  if (existing) throw new DuplicatePhoneError(existing);

  const data = {
    adSoyad: input.adSoyad || "",
    firma: input.firma || "",
    telefon: input.telefon,
    telefonNormalized,
    email: input.email || "",
    sehir: input.sehir || "",
    sektor: input.sektor || "",
    kaynak: input.kaynak || "DIGER",
    etiketler: input.etiketler || [],
    durum: input.durum || "YENI",
    oncelik: input.oncelik || "ORTA",
    atananUid: input.atananUid || profile.uid,
    atananAd: input.atananAd || profile.adSoyad,
    silindi: false,
    sonAramaTarihi: null,
    sonrakiAksiyonTarihi: input.sonrakiAksiyonTarihi || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: profile.uid,
  };
  const ref = await addDoc(collection(db, "leads"), data);
  await logActivity(profile, "LEAD_OLUSTURULDU", "lead", ref.id, `Lead oluşturuldu: ${data.adSoyad || data.telefon}`);
  return ref.id;
}

export async function updateLead(id, changes, profile) {
  if (changes.telefon) {
    const norm = normalizePhone(changes.telefon);
    if (!norm) throw new Error("Geçerli bir telefon numarası girin.");
    const existing = await findLeadByPhone(norm);
    if (existing && existing.id !== id) throw new DuplicatePhoneError(existing);
    changes.telefonNormalized = norm;
  }
  await updateDoc(doc(db, "leads", id), { ...changes, updatedAt: serverTimestamp() });
  await logActivity(profile, "LEAD_GUNCELLENDI", "lead", id, `Alanlar güncellendi: ${Object.keys(changes).join(", ")}`);
}

export async function bulkUpdateLeads(ids, changes, profile) {
  const batch = writeBatch(db);
  ids.forEach((id) => batch.update(doc(db, "leads", id), { ...changes, updatedAt: serverTimestamp() }));
  await batch.commit();
  await logActivity(profile, "TOPLU_GUNCELLEME", "lead", ids.join(","), `${ids.length} lead güncellendi: ${Object.keys(changes).join(", ")}`);
}

export async function softDeleteLead(id, profile) {
  await updateDoc(doc(db, "leads", id), { silindi: true, updatedAt: serverTimestamp() });
  await logActivity(profile, "LEAD_SILINDI", "lead", id, "Lead yumuşak silme (soft delete)");
}

/** KVKK: kişinin talebi üzerine kimliklendirici alanları anonimleştirir, kayıt geçmişini korur. */
export async function anonymizeLead(id, profile) {
  await updateDoc(doc(db, "leads", id), {
    adSoyad: "ANONİMLEŞTİRİLDİ",
    firma: "",
    email: "",
    telefon: "ANONİMLEŞTİRİLDİ",
    telefonNormalized: "anon-" + id,
    sehir: "",
    anonimlestirildi: true,
    silindi: true,
    updatedAt: serverTimestamp(),
  });
  await logActivity(profile, "LEAD_ANONIMLESTIRILDI", "lead", id, "KVKK talebiyle anonimleştirildi");
}

export async function getLead(id) {
  const snap = await getDoc(doc(db, "leads", id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

/** Basit liste + client-side filtre. Küçük/orta ölçekli veri seti için yeterli. */
export async function listLeads({ includeDeleted = false } = {}) {
  const snap = await getDocs(query(collection(db, "leads"), orderBy("updatedAt", "desc")));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((l) => includeDeleted || !l.silindi);
}

export async function listUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

export async function setUserActive(uid, aktif, profile) {
  await updateDoc(doc(db, "users", uid), { aktif });
  await logActivity(profile, aktif ? "KULLANICI_AKTIF" : "KULLANICI_PASIF", "user", uid, "");
}

/* ============================= TAGS ============================= */

export async function listTags() {
  const snap = await getDocs(collection(db, "tags"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createTag(ad, renk) {
  const ref = await addDoc(collection(db, "tags"), { ad, renk });
  return ref.id;
}

/* ============================= CALL LOGS ============================= */

export async function addCallLog(leadId, input, profile) {
  const lead = await getLead(leadId);
  if (!lead) throw new Error("Lead bulunamadı.");

  if (input.sonucRequiresFollowup && !input.sonrakiAksiyonTarihi) {
    throw new Error("'Tekrar Aranacak' için tarih-saat zorunludur.");
  }

  const batch = writeBatch(db);
  const callLogRef = doc(collection(db, "leads", leadId, "callLogs"));
  batch.set(callLogRef, {
    kullaniciUid: profile.uid,
    kullaniciAd: profile.adSoyad,
    tarih: serverTimestamp(),
    sure: input.sure || 0,
    sonuc: input.sonuc,
    not: input.not || "",
    sonrakiAksiyon: input.sonrakiAksiyon || "",
    sonrakiAksiyonTarihi: input.sonrakiAksiyonTarihi ? Timestamp.fromDate(new Date(input.sonrakiAksiyonTarihi)) : null,
  });

  const yeniDurum = SONUC_TO_DURUM[input.sonuc] || lead.durum;
  const leadUpdate = {
    durum: yeniDurum,
    konusmaMetni: input.not || "",
    sonArayanUid: profile.uid,
    sonArayanAd: profile.adSoyad,
    sonAramaTarihi: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.sonrakiAksiyonTarihi) {
    leadUpdate.sonrakiAksiyonTarihi = Timestamp.fromDate(new Date(input.sonrakiAksiyonTarihi));
  }
  batch.update(doc(db, "leads", leadId), leadUpdate);

  if (input.sonuc === "ARANMAK_ISTEMIYOR") {
    batch.set(doc(db, "dncList", lead.telefonNormalized), {
      telefon: lead.telefon,
      telefonNormalized: lead.telefonNormalized,
      sebep: "Aramanın kendisi tarafından talep edildi (arama sonucu)",
      eklenmeYolu: "otomatik",
      leadId,
      tarih: serverTimestamp(),
      ekleyenUid: profile.uid,
    });
  }

  if (input.sonrakiAksiyonTarihi) {
    const reminderRef = doc(collection(db, "reminders"));
    batch.set(reminderRef, {
      leadId,
      leadAd: lead.adSoyad || lead.telefon,
      kullaniciUid: profile.uid,
      tarih: Timestamp.fromDate(new Date(input.sonrakiAksiyonTarihi)),
      aciklama: input.sonrakiAksiyon || "Tekrar aranacak",
      tamamlandi: false,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
  await logActivity(profile, "ARAMA_KAYDEDILDI", "lead", leadId, `Sonuç: ${input.sonuc}`);
  return callLogRef.id;
}

export async function listCallLogs(leadId) {
  const snap = await getDocs(query(collection(db, "leads", leadId, "callLogs"), orderBy("tarih", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ============================= NOTES ============================= */

export async function addNote(leadId, icerik, profile) {
  await addDoc(collection(db, "leads", leadId, "notes"), {
    yazarUid: profile.uid,
    yazarAd: profile.adSoyad,
    icerik,
    tarih: serverTimestamp(),
  });
  await logActivity(profile, "NOT_EKLENDI", "lead", leadId, "");
}

export async function listNotes(leadId) {
  const snap = await getDocs(query(collection(db, "leads", leadId, "notes"), orderBy("tarih", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ============================= REMINDERS ============================= */

export async function createReminder(input, profile) {
  const ref = await addDoc(collection(db, "reminders"), {
    leadId: input.leadId,
    leadAd: input.leadAd || "",
    kullaniciUid: input.kullaniciUid || profile.uid,
    tarih: Timestamp.fromDate(new Date(input.tarih)),
    aciklama: input.aciklama || "",
    tamamlandi: false,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function listReminders({ onlyMine = false, profile } = {}) {
  let q = query(collection(db, "reminders"), orderBy("tarih", "asc"));
  const snap = await getDocs(q);
  let all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (onlyMine && profile) all = all.filter((r) => r.kullaniciUid === profile.uid);
  return all;
}

export async function completeReminder(id) {
  await updateDoc(doc(db, "reminders", id), { tamamlandi: true });
}

export async function deleteReminder(id) {
  await deleteDoc(doc(db, "reminders", id));
}

export async function getOverdueAndTodayReminderCount(profile) {
  const all = await listReminders({ onlyMine: profile.rol !== "admin", profile });
  const now = new Date();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  return all.filter((r) => !r.tamamlandi && r.tarih?.toDate && r.tarih.toDate() <= endOfDay).length;
}

/* ============================= CALL QUEUE (Arama Modu) ============================= */

export async function getCallQueue(profile) {
  const leads = await listLeads();
  const now = new Date();
  return leads
    .filter((l) => l.durum !== "ARAMA_YASAKLI" && l.durum !== "MUSTERI_OLDU" && l.durum !== "ILGILENMIYOR")
    .filter((l) => profile.rol === "admin" || l.atananUid === profile.uid)
    .filter((l) => {
      if (l.durum === "YENI") return true;
      if (l.sonrakiAksiyonTarihi?.toDate) return l.sonrakiAksiyonTarihi.toDate() <= now;
      return false;
    })
    .sort((a, b) => {
      const da = a.sonrakiAksiyonTarihi?.toDate ? a.sonrakiAksiyonTarihi.toDate() : new Date(0);
      const db_ = b.sonrakiAksiyonTarihi?.toDate ? b.sonrakiAksiyonTarihi.toDate() : new Date(0);
      return da - db_;
    });
}

/* ============================= DNC LIST ============================= */

export async function listDnc() {
  const snap = await getDocs(query(collection(db, "dncList"), orderBy("tarih", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addToDncManual(telefonRaw, sebep, profile) {
  const norm = normalizePhone(telefonRaw);
  if (!norm) throw new Error("Geçerli bir telefon numarası girin.");
  await setDoc(doc(db, "dncList", norm), {
    telefon: telefonRaw,
    telefonNormalized: norm,
    sebep: sebep || "Manuel eklendi",
    eklenmeYolu: "manuel",
    tarih: serverTimestamp(),
    ekleyenUid: profile.uid,
  });
  await logActivity(profile, "DNC_EKLENDI", "dnc", norm, sebep || "");
}

export async function removeFromDnc(telefonNormalized, profile) {
  await deleteDoc(doc(db, "dncList", telefonNormalized));
  await logActivity(profile, "DNC_KALDIRILDI", "dnc", telefonNormalized, "");
}

/* ============================= CONSENT ============================= */

export async function addConsentRecord(leadId, input, profile) {
  await addDoc(collection(db, "consentRecords"), {
    leadId,
    tip: input.tip,
    durum: input.durum,
    tarih: serverTimestamp(),
    kanitNotu: input.kanitNotu || "",
    kaydedenUid: profile.uid,
  });
  await logActivity(profile, "RIZA_KAYDEDILDI", "lead", leadId, `${input.tip}: ${input.durum}`);
}

export async function listConsentRecords(leadId) {
  const snap = await getDocs(query(collection(db, "consentRecords"), where("leadId", "==", leadId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.tarih?.seconds || 0) - (a.tarih?.seconds || 0));
}

/* ============================= ACTIVITY LOG ============================= */

export async function logActivity(profile, islem, hedefTip, hedefId, detay) {
  try {
    await addDoc(collection(db, "activityLog"), {
      kullaniciUid: profile.uid,
      kullaniciAd: profile.adSoyad,
      islem,
      hedefTip,
      hedefId: String(hedefId || ""),
      detay: detay || "",
      tarih: serverTimestamp(),
    });
  } catch (e) {
    console.error("Aktivite kaydı yazılamadı:", e);
  }
}

export async function listActivity({ max = 200 } = {}) {
  const snap = await getDocs(query(collection(db, "activityLog"), orderBy("tarih", "desc"), fsLimit(max)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ============================= DASHBOARD İSTATİSTİKLERİ ============================= */

export async function getAllCallLogsInRange(startDate) {
  const q = query(collectionGroup(db, "callLogs"), where("tarih", ">=", Timestamp.fromDate(startDate)), orderBy("tarih", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, leadId: d.ref.parent.parent.id, ...d.data() }));
}
