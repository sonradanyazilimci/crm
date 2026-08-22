# ColdCall CRM — Satış Arama Takip Sistemi

Tek kullanıcıdan küçük bir satış ekibine (2-5 kişi) ölçeklenebilecek, soğuk arama / lead takip CRM'i.

## Mimari

**Bilinçli tercih: build adımı yok, Node.js/npm bağımlılığı yok.** Uygulama düz
HTML + CSS + JavaScript (ES modülleri) olarak yazıldı ve Firebase üzerinde çalışıyor.
Sebep: repo'nun GitHub'a **elle** (Node/`node_modules` olmadan) yüklenebilmesi gerekiyor —
bir bundler/framework projesi bunun için çok fazla dosya (`node_modules`, derlenmiş çıktı vb.)
üretir. Bu yüzden Next.js/Prisma/PostgreSQL yerine:

- **Barındırma:** Firebase Hosting (statik dosyalar, doğrudan yayınlanır)
- **Veritabanı:** Cloud Firestore (NoSQL, doküman tabanlı)
- **Kimlik doğrulama:** Firebase Authentication (e-posta/şifre), roller (`admin`, `temsilci`) Firestore'da `users/{uid}` dokümanında tutulur
- **Frontend:** Vanilla JS (ES modülleri, tarayıcıda doğrudan çalışır, derleme gerekmez)
- **Grafikler:** Chart.js (CDN)
- **CSV/Excel içe aktarma:** SheetJS / xlsx.js (CDN)

Firebase SDK'ları da CDN üzerinden `import` edilir (`js/firebase-init.js`), böylece
`npm install` gerekmez; repo'da sadece kaynak dosyalar bulunur.

### Klasör Yapısı

```
├── index.html            Giriş sayfası
├── dashboard.html         Panel (istatistikler, grafikler)
├── leads.html             Lead listesi, filtreler, hızlı ekleme, CSV import, toplu işlemler
├── call-mode.html         Arama Modu (uygulamanın kalbi)
├── kanban.html             Pipeline (sürükle-bırak)
├── reminders.html          Hatırlatmalar (haftalık takvim + liste)
├── dnc.html                Aranmayacaklar Listesi (admin)
├── users.html               Kullanıcı yönetimi + aktivite log (admin)
├── css/style.css            Tasarım sistemi (açık/koyu tema, CSS değişkenleri)
├── js/
│   ├── firebase-config.js   Firebase proje ayarları (KENDİ DEĞERLERİNİZLE DOLDURUN)
│   ├── firebase-init.js     Firebase app/auth/db başlatma
│   ├── auth.js               Giriş/çıkış, rol kontrolü, admin ile kullanıcı oluşturma
│   ├── firestore.js           Tüm veritabanı okuma/yazma mantığı (dedupe, DNC engeli, vb.)
│   ├── constants.js           Enum benzeri sabitler (durum, sonuç, kaynak...)
│   ├── utils.js                Telefon normalizasyonu, tarih biçimleme, toast, vb.
│   ├── nav.js                  Ortak kenar çubuğu/üst bar bileşeni
│   ├── lead-detail.js           Lead detay modali (genel bilgi, aramalar, notlar, hatırlatma, rıza)
│   ├── csv-import.js            CSV/Excel içe aktarma sihirbazı
│   ├── seed.js                  20 örnek lead ile demo veri yükleme
│   └── <sayfa>.js               Her HTML sayfasının kendi mantığı
├── firestore.rules          Güvenlik kuralları
├── firestore.indexes.json    Firestore index tanımları (collectionGroup dahil)
└── firebase.json             Hosting + Firestore deploy ayarları
```

## Veri Modeli (Firestore)

| Koleksiyon | Açıklama |
|---|---|
| `users/{uid}` | `adSoyad, email, rol (admin\|temsilci), aktif` |
| `leads/{id}` | Lead kaydı: kişi/firma bilgileri, `telefonNormalized` (kanonik `90XXXXXXXXXX`), `durum`, `oncelik`, `atananUid`, `silindi` (soft delete) |
| `leads/{id}/callLogs/{id}` | Her arama kaydı: sonuç, süre, not, sonraki aksiyon |
| `leads/{id}/notes/{id}` | Aramadan bağımsız serbest notlar |
| `tags/{id}` | Etiketler |
| `reminders/{id}` | Hatırlatmalar (lead'e bağlı, tarih, açıklama, tamamlandı mı) |
| `dncList/{telefonNormalized}` | Aranmayacaklar listesi — doküman ID'si telefon numarasıdır (O(1) kontrol) |
| `consentRecords/{id}` | KVKK/İYS rıza kayıtları (telefon/e-posta/SMS, verildi/reddedildi) |
| `activityLog/{id}` | Tüm kritik işlemlerin denetim kaydı (değiştirilemez/silinemez) |

### Otomatik iş kuralları

- **Mükerrer numara engeli:** her lead ekleme/güncellemede `telefonNormalized` alanına göre kontrol edilir (`js/firestore.js` → `findLeadByPhone`).
- **DNC engeli:** `dncList/{telefonNormalized}` dokümanı varsa yeni lead eklenemez, arama kuyruğuna hiçbir zaman girmez.
- **Otomatik DNC ekleme:** arama sonucu "Aranmak İstemiyor" seçilirse lead otomatik `ARAMA_YASAKLI` durumuna geçer ve `dncList`'e eklenir.
- **Otomatik hatırlatma:** "Tekrar Aranacak" seçilip tarih girildiğinde `reminders` koleksiyonuna otomatik kayıt açılır.
- **Soft delete + KVKK anonimleştirme:** lead'ler asla sert silinmez; admin "Sil" (soft delete) veya "Anonimleştir" (kimlik bilgilerini kalıcı olarak temizler) yapabilir.

## Kurulum

1. **Firebase projesi oluşturun:** [console.firebase.google.com](https://console.firebase.google.com) → yeni proje.
2. **Authentication:** Email/Password sağlayıcısını etkinleştirin.
3. **Firestore:** "Production mode" ile bir Firestore veritabanı oluşturun (bölge: `eur3` önerilir).
4. **Web app ekleyin:** Project settings → General → Your apps → Web (`</>`) simgesi. Verilen `firebaseConfig` değerlerini `js/firebase-config.js` içine yapıştırın.
5. **İlk admin kullanıcıyı oluşturun (bootstrap):**
   - Firebase Console → Authentication → Users → "Add user" ile e-posta/şifre girin, oluşan **UID**'yi kopyalayın.
   - Firebase Console → Firestore Database → `users` koleksiyonu → doküman ID'si **o UID** olacak şekilde yeni doküman ekleyin: `adSoyad` (string), `email` (string), `rol: "admin"` (string), `aktif: true` (boolean).
   - *(Bu adım manuel yapılır çünkü güvenlik kuralları yeni admin oluşturmayı zaten bir admin'in yapmasını şart koşar — ilk admin için henüz kimse yok.)*
6. **Güvenlik kurallarını ve index'leri deploy edin** (Firebase CLI gerekir — global bir araçtır, projenize dosya eklemez):
   ```
   npm install -g firebase-tools   # sadece bir kere, global
   firebase login
   firebase use --add              # proje ID'nizi seçin
   firebase deploy --only firestore:rules,firestore:indexes
   ```
7. **Lokal geliştirme:** ES modülleri `file://` üzerinden çalışmaz, basit bir statik sunucu gerekir:
   ```
   python -m http.server 5500
   ```
   sonra `http://localhost:5500` adresini açın. (Alternatif: VS Code "Live Server" eklentisi.)
8. **Yayınlama (Hosting):**
   ```
   firebase deploy --only hosting
   ```
   GitHub'a sadece bu klasördeki kaynak dosyalar (HTML/CSS/JS + `firebase.json`/`firestore.rules`) yüklenir; `node_modules` veya derlenmiş çıktı oluşmaz.
9. **Demo veri:** admin olarak giriş yapıp Kullanıcılar sayfasındaki "Demo Verisi Yükle" butonuyla 20 örnek lead ekleyebilirsiniz.

## Klavye Kısayolları (Arama Modu)

- `1`–`7`: arama sonucunu seç (Cevap Yok, Meşgul, Yanlış Numara, Görüşüldü, Randevu Alındı, Reddetti, Aranmak İstemiyor)
- `N`: not alanına odaklan
- `Enter`: kaydet ve sıradaki lead'e geç

## Bilinen sınırlamalar / v1 kapsam dışı

- Rol bazlı Firestore kuralları basit tutuldu (aktif kullanıcı = leads üzerinde tam CRUD); çok daha büyük ekiplerde alan bazlı kısıtlama (ör. temsilcinin sadece kendi lead'ini düzenlemesi) eklenebilir.
- Arama süresi (`sure`) otomatik ölçülmez, gerekirse manuel girilir.
- Bildirimler yalnızca uygulama içi kenar çubuğu rozeti ve panel widget'ı ile gösterilir (push bildirim yok).
