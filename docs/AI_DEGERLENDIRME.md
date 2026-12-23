# Yapay zekâ modu değerlendirmesi

23 Aralık 2026 · canlı site (sürüm 7f140ca) · model: openai/gpt-oss-120b · tek koşu. Ölçüm, `npm run eval` ile aynı golden set ve kurallarla tarayıcıdan yapıldı.

- Doğru işlem ve tür: **29/30**
- Alanlar da doğru: **28/30** (yeni kutuların başlık metni ile taşıma ve boyut miktarı puana katılmadı)
- Süre: ortanca 628 ms, en uzun 1581 ms (tarayıcıdan sunucuya gidiş dönüş)
- Niyet başına ortalama token: 912 (yanıt veren 29 istek)

Bu puan, istekte geçmeyen tarih ve şehri silen `ground` adımından sonraki sonuçtur; modelin tek başına başarısı değildir.

## Hatalar
1. **"Vize haftamı planla":** Sunucu 502 döndü; modelin iki yanıtı da denetimden geçmedi, ham yanıt kaydedilmediği için kesin nedeni bilinmiyor. Sonraki sürümde tek bir bozuk kutu bütün planı düşürmüyor ve ikinci deneme farklı tohum kullanıyor. Düzeltmeden sonra aynı istek 3 kez denendi, üçünde de öneri geldi. Golden set yeniden koşulmadı.
2. **"finalin başlığını Yazılım Test finali yap":** Başlığı "Yazılım Test" yaptı, "finali" sözcüğünü düşürdü. Düzeltilmedi.

| Niyet | Tür | Alanlar | Model ne yaptı |
|---|---|---|---|
| Final sınavıma geri sayım koy | ✓ | ✓ | create:gerisayim |
| Final 15 Ocak geri sayım koy | ✓ | ✓ | create:gerisayim |
| Ödev teslimi 24.12.2026 23:59 | ✓ | ✓ | create:gerisayim |
| Tatile kaç gün kaldı 22 Ocak | ✓ | ✓ | create:gerisayim |
| Cuma sunumuna geri sayım | ✓ | ✓ | create:gerisayim |
| Bugünkü yapılacaklarım | ✓ | ✓ | create:liste |
| Bugünkü yapılacaklarım: rapor, video, teslim | ✓ | ✓ | create:liste |
| Alışveriş listesi: süt, ekmek ve yumurta | ✓ | ✓ | create:liste |
| İstanbul hava durumu | ✓ | ✓ | create:hava |
| Samsun'da hava nasıl? | ✓ | ✓ | create:hava |
| Hava durumu | ✓ | ✓ | create:hava |
| Kahve sayacı ekle | ✓ | ✓ | create:sayac |
| Su sayacı hedef 8 | ✓ | ✓ | create:sayac |
| Saat ekle | ✓ | ✓ | create:saat |
| 25 dakika odak süresi | ✓ | ✓ | create:odak |
| Pomodoro 50 dk | ✓ | ✓ | create:odak |
| Kitap okuma alışkanlığı | ✓ | ✓ | create:aliskanlik |
| Çalışma grafiği: Pzt 3, Sal 5, Çar 2 | ✓ | ✓ | create:grafik |
| GitHub linkim github.com/Mervebeyazal | ✓ | ✓ | create:link |
| Yarın kütüphaneye uğra | ✓ | ✓ | create:not |
| Vize haftamı planla | ✗ | ✗ | HTTP 502 |
| geri sayıma ilerleme çubuğu ekle | ✓ | ✓ | update:gerisayim |
| sınav listesine metamorfik ekle | ✓ | ✓ | update:liste |
| sınav listesinden golden çıkar | ✓ | ✓ | update:liste |
| su sayacını sil | ✓ | ✓ | delete |
| finali büyüt | ✓ | ✓ | layout |
| su sayacını aşağı taşı | ✓ | ✓ | layout |
| su sayacını mavi yap | ✓ | ✓ | update:sayac |
| su sayacının hedefini 8 yap | ✓ | ✓ | update:sayac |
| finalin başlığını Yazılım Test finali yap | ✓ | ✗ | update:gerisayim |
