# SPEC: Aklımda

## Amaç
Kullanıcı boş bir sayfayla başlar; söylediği niyetler, onayladığı kutulara dönüşür.

## Kabul ölçütleri

| # | Ölçüt | Nasıl doğrulanır |
|---|---|---|
| Z1 | Ad ve parolayla girilir; herkes yalnızca kendi tuvalini görür | e2e "Z1": iki kullanıcı, yanlış parola, diskte açık metin yok |
| Z2 | İlk girişte tuvalde kutu yoktur | e2e "Z2" + ekran görüntüsü |
| Z3 | Yazılan niyet bir ya da daha çok kutu önerir | golden set (21 niyet) + e2e "Z3" |
| Z4 | Hayır önizlemeyi yok eder, Evet saklar; onaylanmayan öneri yenilemede kalmaz | e2e "Z3-Z4" |
| Z5 | Kutu sabitlenir, taşınır, boyutlandırılır; kutular çakışmaz | e2e "Z5" (fare, klavye) + 2000 rastgele işlem |
| Z6 | Var olan kutu yeni istekle iyileştirilir ve silinir | golden set (9 niyet) + e2e "Z6" |
| Z7 | Yenileme ve yeniden girişte içerik, yer ve boyut aynıdır | e2e "Z5 + Z7", "Z7" |
| Z8 | Vercel'de canlı çalışır | Yayından sonra elle |
| Z9 | Hata, zaman aşımı ve bozuk çıktıda sayfa çökmez, mesaj görünür | e2e "Z9" (7 durum) + API testleri |

## Plan sözleşmesi
```json
{ "ops": [ { "op": "create", "box": { "type": "gerisayim", "title": "Final", "date": "2027-01-15" } } ], "say": "" }
```
`op`: `create` · `update` · `delete` · `layout`. Bir planda en çok 8 işlem uygulanır.

- Katalogda olmayan tür, geçersiz tarih, http/https dışı bağlantı ve verisiz grafik reddedilir.
- Bilinmeyen alanlar atılır, metinler kırpılır, kutu türü sonradan değişmez.
- Bilinmeyen tarih ve şehir boş gelir; kutu kullanıcıya sorar.
- `create`, `update` ve sözle istenen `delete` onay ister. `layout` hemen uygulanır ve geri alınabilir.

## Defter
Son 60 istek ve karar saatiyle tutulur, panoyla birlikte şifrelenir. Geri alma defterdeki kayıtları silmez.

## Test kahinleri
- **Belirtilmiş:** yukarıdaki tablo.
- **Türetilmiş:** `test/golden/niyetler.json` ve `e2e/ekran/`.
- **Metamorfik:** boşluk, büyük/küçük harf (i/İ, ı/I), son noktalama ve Unicode biçimi sonucu değiştirmez; ilgisiz kutu eklemek hedefi değiştirmez.
- **Örtük:** sayfa hatası ve CSP ihlali olmaz; kutular çakışmaz.
- **İnsan:** önerinin işe yararlığı.

## Kapsam dışı
Cihazlar arası eşitleme, ortak tuval, parola kurtarma.
