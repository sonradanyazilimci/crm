// Uygulama genelinde kullanılan sabit listeler (enum benzeri).

export const LEAD_DURUM = {
  YENI: { ad: "Yeni", renk: "#64748b" },
  ARANDI: { ad: "Arandı", renk: "#0ea5e9" },
  ULASILAMADI: { ad: "Ulaşılamadı", renk: "#f59e0b" },
  TEKRAR_ARANACAK: { ad: "Tekrar Aranacak", renk: "#8b5cf6" },
  ILGILENIYOR: { ad: "İlgileniyor", renk: "#22c55e" },
  TEKLIF_GONDERILDI: { ad: "Teklif Gönderildi", renk: "#06b6d4" },
  MUSTERI_OLDU: { ad: "Müşteri Oldu", renk: "#16a34a" },
  ILGILENMIYOR: { ad: "İlgilenmiyor", renk: "#94a3b8" },
  ARAMA_YASAKLI: { ad: "Arama Yasaklı", renk: "#ef4444" },
};

// Kanban / pipeline sırası (ARAMA_YASAKLI pipeline'da gösterilmez)
export const PIPELINE_SIRA = [
  "YENI",
  "ARANDI",
  "TEKRAR_ARANACAK",
  "ILGILENIYOR",
  "TEKLIF_GONDERILDI",
  "MUSTERI_OLDU",
];

export const LEAD_ONCELIK = {
  DUSUK: { ad: "Düşük", renk: "#94a3b8" },
  ORTA: { ad: "Orta", renk: "#f59e0b" },
  YUKSEK: { ad: "Yüksek", renk: "#ef4444" },
};

export const LEAD_KAYNAK = {
  WEB_SITESI: "Web Sitesi",
  LINKEDIN: "LinkedIn",
  DIZIN: "Dizin",
  REFERANS: "Referans",
  DIGER: "Diğer",
};

export const CALL_SONUC = {
  CEVAP_YOK: { ad: "Cevap Yok", key: "1" },
  MESGUL: { ad: "Meşgul", key: "2" },
  YANLIS_NUMARA: { ad: "Yanlış Numara", key: "3" },
  GORUSULDU: { ad: "Görüşüldü", key: "4" },
  RANDEVU_ALINDI: { ad: "Randevu Alındı", key: "5" },
  REDDETTI: { ad: "Reddetti", key: "6" },
  ARANMAK_ISTEMIYOR: { ad: "Aranmak İstemiyor", key: "7" },
};

// Bir arama sonucu seçildiğinde lead durumunun otomatik güncelleneceği eşleme
export const SONUC_TO_DURUM = {
  CEVAP_YOK: "ULASILAMADI",
  MESGUL: "ULASILAMADI",
  YANLIS_NUMARA: "ULASILAMADI",
  GORUSULDU: "ARANDI",
  RANDEVU_ALINDI: "ILGILENIYOR",
  REDDETTI: "ILGILENMIYOR",
  ARANMAK_ISTEMIYOR: "ARAMA_YASAKLI",
};

export const CONSENT_TIP = {
  TELEFON: "Telefon",
  EPOSTA: "E-posta",
  SMS: "SMS",
};

export const CONSENT_DURUM = {
  VERILDI: "Verildi",
  REDDEDILDI: "Reddedildi",
  BELIRSIZ: "Belirsiz",
};

export const ROLLER = {
  admin: "Yönetici",
  temsilci: "Satış Temsilcisi",
};
