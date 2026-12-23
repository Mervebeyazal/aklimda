# Test raporu

23 Aralık 2026 · Node 22 · Playwright 1.66.1 · Chromium (Linux)

| Katman | Sonuç |
|---|---|
| Birim, golden, metamorfik, API (`npm test`) | 52/52 |
| Tarayıcı ve ekran görüntüsü (`npm run e2e`) | 20/20 |
| Gerçek model (golden set, canlı site) | Tür 29/30, alanlar 28/30 ([ayrıntı](AI_DEGERLENDIRME.md)) |
| Sesle giriş | Denenmedi |
| Canlı hava verisi | Denenmedi; testler sabit yanıt kullanır |

## Determinizm nasıl sağlandı?
- Çekirdek ve yerel kurallar saat okumaz; bugünün tarihi dışarıdan verilir.
- Model çağrısında `temperature: 0`, `seed: 42`, sabit model ve sabit istem kullanılır. Bu, sağlayıcı tarafında birebir aynı çıktıyı garanti etmez. Bu yüzden golden testler yerel kurallarda kesin eşitlik, `eval` ise doğruluk oranı ölçer.
- Tarayıcı testlerinde saat, saat dilimi, hava yanıtı ve yazı tipi sabittir. Ekran görüntüsünde %2 piksel farkına izin verilir.

## Testlerin yakaladıkları
1. Hedefli sayaç, ilerleme çubuğu yerine `[object HTMLProgressElement]` yazıyordu. Dolu tuval görüntüsünde fark edildi; düzeltildi, "Hedef 8" denetimi eklendi.
2. Not kutusu, içine metin gelse de boş görünüyordu. Önizleme görüntüsünde fark edildi; düzeltildi, değer denetimi eklendi.
3. Saat ve geri sayım kutularının son satırı kesiliyordu. Varsayılan boyutlar büyütüldü.
4. Canlıda gerçek model, "Final haftamı planla" isteğine söylenmemiş bir tarih (30 Aralık) ekledi. İstemdeki kural yetmedi; istekte geçmeyen tarih ve şehri silen `ground` adımı ve testi eklendi.

İlk üçü birim testlerinden geçmişti; görsel kontrol olmadan görünmezlerdi.

## Bilinen eksik
Golden seti ve yerel kuralları aynı araç hazırladı. 30/30 sonucu, kuralların gerçek kullanıcı cümlelerindeki başarısını göstermez.
