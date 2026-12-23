# Aklımda

**Kişisel asistan panosu.** Pano boş başlar. Aklındakini yazar ya da söylersin; Aklımda bunu bir kutuya çevirip sorar, onaylarsan panoda kalır. YZM301 vize bonusu, Kısım 2.

- **Canlı link:** https://aklimda-phi.vercel.app/
- **Demo videosu:** _yüklenince eklenecek_

| Boş pano | Dolu pano |
|---|---|
| ![Boş tuval](e2e/ekran/bos-tuval.png) | ![Yedi kutulu dolu tuval](e2e/ekran/dolu-tuval.png) |

![Geniş bir niyetten üç öneri](docs/ekran/oneri.png)

## Ne yapar?

- **Niyetten kutuya:** "Final 15 Ocak geri sayım koy" tek kutu, "Final haftamı planla" birbirini tamamlayan üç kutu önerir.
- **Önce sorar:** Her öneri önizlemedir. "Saklayayım mı?" sorusuna Evet denmeden kaydedilmez.
- **Uydurmaz:** Tarihi ya da şehri söylemediysen kutu sana sorar. Model bir tarih uydursa bile `ground` adımı onu siler.
- **Defter:** Ne istediğin ve neye karar verdiğin saatiyle soldaki deftere yazılır; yenilemede kalır.
- **Kutu kodu:** Her kutunun kenarında türünü ve sırasını gösteren bir kod vardır (GS01 geri sayım, LS02 liste).
- **Birlikte olgunlaşır:** "geri sayıma ilerleme çubuğu ekle", "listeyi büyüt", "su sayacını mavi yap", "finali sil". Kalem düğmesi, kutuyu bugünkü hâline getiren istekleri sırayla gösterir.
- **10 kutu türü:** not, liste, sayaç, geri sayım, hava durumu, saat, grafik, bağlantı, odak süresi, alışkanlık.
- **Yerleşim:** Sürükle, köşesinden boyutlandır ya da klavyeyle taşı (ok tuşları, Shift + ok). Kutular üst üste binmez.
- Geri al (Ctrl+Z), yedek indir/yükle, sesle giriş (destekleyen tarayıcılarda), koyu tema, telefonda tek sütun.

## Çalıştırma

    npm install
    npm run dev          # http://localhost:3000

Yapay zekâ modu için `.env.example` dosyasını `.env` adıyla kopyalayıp `GROQ_API_KEY` değerini doldur. Anahtar yoksa uygulama yerel kurallarla çalışır ve bunu sol panelde yazar.

## Mimari

```mermaid
flowchart LR
  N[Niyet: yazı ya da ses] --> A[/api/plan<br>Vercel fonksiyonu/]
  A --> M[Dil modeli<br>JSON plan]
  M --> K{Şema kapısı<br>core.js}
  N -. anahtar yok, hata, zaman aşımı .-> R[Yerel kurallar<br>rules.js] --> K
  K -- geçersiz --> H[Anlaşılır mesaj]
  K -- geçerli --> O[Önizleme<br>Saklayayım mı?]
  O -- Evet --> T[Tuval] --> D[(Şifreli localStorage)]
  O -- Hayır --> X[Silinir]
```

Model HTML ya da kod üretmez. Katalogdan bir tür seçer ve alanlarını doldurur; çizimi hazır bileşenler yapar. Bu, Ödev 9'daki "decision, not generate" ilkesinin aynısıdır.

| Dosya | Görevi |
|---|---|
| `public/core.js` | Katalog, şema denetimi, ızgara, durum geçişleri. DOM, ağ ve saat içermez. |
| `public/rules.js` | Türkçe yerel kurallar |
| `public/widgets.js` | On kutu türünün çizimi |
| `public/store.js` | Giriş ve şifreli kayıt |
| `public/app.js` | Arayüz, onay akışı ve defter |
| `api/plan.js` | Model çağrısı; anahtar yalnızca burada okunur |

**Teknolojiler:** Çatısız HTML, CSS ve JavaScript modülleri · Vercel Functions · Groq (`openai/gpt-oss-120b`; `LLM_BASE_URL` ve `LLM_MODEL` ile değiştirilebilir) · Open-Meteo · Web Crypto · Node test runner · Playwright.

## Güvenlik

- API anahtarı sunucudadır; `.env` git'e girmez.
- Modelden gelen metin `textContent` ile basılır. Bağlantılarda yalnızca http/https kabul edilir. İçerik Güvenlik Politikası (CSP) dış betikleri engeller.
- Tuval, paroladan türetilen anahtarla (PBKDF2, AES-GCM) şifrelenip tarayıcıda saklanır.
- `/api/plan` dakikada 20 istekle sınırlıdır. Sayaç sunucu örneğinin belleğindedir, kesin bir kota değildir.

## Testler

| Komut | Kapsam | Sonuç (23 Aralık 2026) |
|---|---|---|
| `npm test` | 30 niyetlik golden set, metamorfik testler, 2000 rastgele ızgara işlemi, API hata yolları | 52/52 |
| `npm run e2e` | Z1–Z7 ve Z9'un tarayıcıda denenmesi, 3 ekran görüntüsü karşılaştırması | 20/20 |
| `npm run eval` | Aynı golden set gerçek modelde | tür 29/30, alanlar 28/30 ([ayrıntı](docs/AI_DEGERLENDIRME.md)) |

Tarayıcı testlerinden önce bir kez `npx playwright install chromium` gerekir. Ayrıntılar: [docs/TEST_RAPORU.md](docs/TEST_RAPORU.md) · Kabul ölçütleri: [SPEC.md](SPEC.md)

## Yayın

1. Vercel'de **Add New → Project** ile bu repoyu seç. Framework: **Other**. Derleme komutu gerekmez.
2. **Environment Variables** bölümüne `GROQ_API_KEY` ekle ve **Deploy**'a bas.

## Maliyet

Niyet başına bir model çağrısı yapılır (yanıt bozuksa bir kez daha). Ölçülen ortalama: istek başına yaklaşık 912 token (girdi ve çıktı toplamı). Groq'un `gpt-oss-120b` fiyatıyla (milyon token başına 0,15 $ girdi, 0,60 $ çıktı) niyet başına 0,001 $'ın altında. Ücretsiz planda ücret alınmaz, sınır aşılırsa yerel kurallar devreye girer. Hava servisi anahtar istemez.

## İş modeli fikri

Kişisel tuval ücretsiz kalır. Gelir, kurumların hazır niyet paketlerinden gelir: örneğin bir üniversite "vize haftası" paketini kendi takvimiyle sunar, öğrenci tek cümleyle tuvaline ekler. Reklam kutusu yoktur, çünkü tuvale yalnızca kullanıcının istediği şey girer. Bu bir fikirdir, denenmedi.

## Sınırlar

- Pano tek tarayıcıdadır, cihazlar arasında eşitlenmez (yedek dosyasıyla taşınabilir). Parola unutulursa tuval açılamaz.
- Yerel kurallar sınırlı sayıda cümle kalıbını anlar.
- Sesle giriş tarayıcının kendi ses tanımasını kullanır; otomatik testlerin kapsamında değildir.

## Yapay zekâ kullanım beyanı

Kod, testler ve belgeler Claude ile hazırlandı.
Yazı tipi: Barlow Semi Condensed, SIL Open Font License (`public/fonts/OFL.txt`).
