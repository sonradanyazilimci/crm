import { collection, doc, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { db } from "./firebase-init.js";
import { normalizePhone } from "./utils.js";

const ORNEK_LEADLER = [
  { adSoyad: "Ahmet Yılmaz", firma: "Yılmaz İnşaat", telefon: "0532 111 22 33", sehir: "İstanbul", sektor: "İnşaat", kaynak: "WEB_SITESI", durum: "YENI", oncelik: "ORTA" },
  { adSoyad: "Elif Kaya", firma: "Kaya Tekstil", telefon: "0533 222 33 44", sehir: "Bursa", sektor: "Tekstil", kaynak: "LINKEDIN", durum: "ARANDI", oncelik: "YUKSEK" },
  { adSoyad: "Mehmet Demir", firma: "Demir Otomotiv", telefon: "0534 333 44 55", sehir: "Ankara", sektor: "Otomotiv", kaynak: "REFERANS", durum: "ULASILAMADI", oncelik: "DUSUK" },
  { adSoyad: "Zeynep Şahin", firma: "Şahin Danışmanlık", telefon: "0535 444 55 66", sehir: "İzmir", sektor: "Danışmanlık", kaynak: "DIZIN", durum: "TEKRAR_ARANACAK", oncelik: "ORTA" },
  { adSoyad: "Mustafa Çelik", firma: "Çelik Yazılım", telefon: "0536 555 66 77", sehir: "İstanbul", sektor: "Yazılım", kaynak: "WEB_SITESI", durum: "ILGILENIYOR", oncelik: "YUKSEK" },
  { adSoyad: "Ayşe Aydın", firma: "Aydın Gıda", telefon: "0537 666 77 88", sehir: "Antalya", sektor: "Gıda", kaynak: "REFERANS", durum: "TEKLIF_GONDERILDI", oncelik: "YUKSEK" },
  { adSoyad: "Ali Öztürk", firma: "Öztürk Lojistik", telefon: "0538 777 88 99", sehir: "Kocaeli", sektor: "Lojistik", kaynak: "LINKEDIN", durum: "MUSTERI_OLDU", oncelik: "ORTA" },
  { adSoyad: "Fatma Arslan", firma: "Arslan Mobilya", telefon: "0539 888 99 00", sehir: "İnegöl", sektor: "Mobilya", kaynak: "DIGER", durum: "ILGILENMIYOR", oncelik: "DUSUK" },
  { adSoyad: "Hüseyin Koç", firma: "Koç Elektronik", telefon: "0532 123 45 68", sehir: "İstanbul", sektor: "Elektronik", kaynak: "WEB_SITESI", durum: "YENI", oncelik: "ORTA" },
  { adSoyad: "Emine Kurt", firma: "Kurt Sağlık", telefon: "0533 234 56 78", sehir: "Ankara", sektor: "Sağlık", kaynak: "DIZIN", durum: "YENI", oncelik: "YUKSEK" },
  { adSoyad: "İbrahim Yıldız", firma: "Yıldız Enerji", telefon: "0534 345 67 89", sehir: "İzmir", sektor: "Enerji", kaynak: "REFERANS", durum: "ARANDI", oncelik: "ORTA" },
  { adSoyad: "Hatice Aksoy", firma: "Aksoy Turizm", telefon: "0535 456 78 90", sehir: "Muğla", sektor: "Turizm", kaynak: "LINKEDIN", durum: "TEKRAR_ARANACAK", oncelik: "ORTA" },
  { adSoyad: "Hasan Doğan", firma: "Doğan Kimya", telefon: "0536 567 89 01", sehir: "Kocaeli", sektor: "Kimya", kaynak: "WEB_SITESI", durum: "ULASILAMADI", oncelik: "DUSUK" },
  { adSoyad: "Emre Polat", firma: "Polat Yapı", telefon: "0537 678 90 12", sehir: "İstanbul", sektor: "İnşaat", kaynak: "DIGER", durum: "ILGILENIYOR", oncelik: "YUKSEK" },
  { adSoyad: "Kemal Şen", firma: "Şen Matbaa", telefon: "0538 789 01 23", sehir: "İstanbul", sektor: "Matbaa", kaynak: "DIZIN", durum: "YENI", oncelik: "DUSUK" },
  { adSoyad: "Derya Güneş", firma: "Güneş Enerji Sistemleri", telefon: "0539 890 12 34", sehir: "Konya", sektor: "Enerji", kaynak: "REFERANS", durum: "TEKLIF_GONDERILDI", oncelik: "ORTA" },
  { adSoyad: "Burak Aktaş", firma: "Aktaş Nakliyat", telefon: "0532 901 23 45", sehir: "Mersin", sektor: "Lojistik", kaynak: "WEB_SITESI", durum: "YENI", oncelik: "ORTA" },
  { adSoyad: "Selin Er", firma: "Er Yazılım Çözümleri", telefon: "0533 012 34 56", sehir: "İstanbul", sektor: "Yazılım", kaynak: "LINKEDIN", durum: "MUSTERI_OLDU", oncelik: "YUKSEK" },
  { adSoyad: "", firma: "", telefon: "0534 123 45 60", sehir: "", sektor: "", kaynak: "DIGER", durum: "YENI", oncelik: "ORTA" },
  { adSoyad: "Gökhan Bozkurt", firma: "Bozkurt Otomasyon", telefon: "0535 234 56 71", sehir: "Bursa", sektor: "Otomasyon", kaynak: "DIZIN", durum: "ARANDI", oncelik: "ORTA" },
];

export async function seedDemoData(profile) {
  const batch = writeBatch(db);
  ORNEK_LEADLER.forEach((l) => {
    const norm = normalizePhone(l.telefon);
    const ref = doc(collection(db, "leads"));
    batch.set(ref, {
      adSoyad: l.adSoyad,
      firma: l.firma,
      telefon: l.telefon,
      telefonNormalized: norm,
      email: "",
      sehir: l.sehir,
      sektor: l.sektor,
      kaynak: l.kaynak,
      etiketler: [],
      durum: l.durum,
      oncelik: l.oncelik,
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
