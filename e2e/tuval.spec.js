import { test, expect } from '@playwright/test';

const NOW = new Date('2026-12-22T10:00:00+03:00');
const WEATHER = { current: { temperature_2m: 8.4, weather_code: 61, wind_speed_10m: 14 }, daily: { time: ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'], weather_code: [61, 3, 0, 1], temperature_2m_max: [9, 11, 12, 10], temperature_2m_min: [4, 5, 6, 3] } };

const box = (page, title) => page.locator('.box').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const enter = async (page, name = 'Merve', pass = 'deneme1') => { await page.getByLabel('Adın').fill(name); await page.getByLabel('Parola').fill(pass); await page.getByRole('button', { name: 'Panoyu aç' }).click(); };
const ask = async (page, text) => { await page.getByLabel('Niyetin').fill(text); await page.getByRole('button', { name: 'Ekle', exact: true }).click(); await expect(page.locator('#ask')).not.toHaveClass(/busy/); };
const keep = async (page, text) => { await ask(page, text); await page.locator('.wait').getByRole('button', { name: /^Evet/ }).first().click(); };
const geo = (page) => page.$$eval('.box', (els) => els.map((e) => [e.dataset.id, e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]).sort());
const settle = (page) => page.waitForTimeout(300);

let errors;
test.beforeEach(async ({ page }) => {
  errors = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: NOW });
  await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ name: 'Samsun', latitude: 41.3, longitude: 36.3 }] } }));
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

test('Z1 giriş: herkes yalnızca kendi tuvalini görür, yanlış parola açmaz', async ({ page }) => {
  await enter(page); await keep(page, 'Kahve sayacı ekle');
  await page.getByText('Menü').click(); await page.getByRole('button', { name: 'Çıkış' }).click();
  await enter(page, 'Zeliha', 'baska1'); await expect(page.locator('#who')).toHaveText('Zeliha'); await expect(page.locator('.box')).toHaveCount(0);
  await page.getByText('Menü').click(); await page.getByRole('button', { name: 'Çıkış' }).click();
  await enter(page, 'Merve', 'yanlis'); await expect(page.getByText('parola tutmuyor')).toBeVisible();
  await enter(page); await expect(box(page, 'Kahve')).toBeVisible();
  const disk = await page.evaluate(() => JSON.stringify(localStorage));
  expect(disk).not.toContain('Kahve'); expect(disk).not.toContain('deneme1');
});

test('Z2 ilk girişte tuval boştur', async ({ page }) => {
  await enter(page); await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('.box')).toHaveCount(0); await expect(page.getByText('Pano boş.')).toBeVisible();
  await settle(page); await expect(page).toHaveScreenshot('bos-tuval.png');
});

test('Z3-Z4 niyetten önizleme: Hayır yok eder, Evet saklar', async ({ page }) => {
  await enter(page); await ask(page, 'Final 15 Ocak geri sayım koy');
  await expect(page.getByText('Saklayayım mı?')).toBeVisible(); await expect(box(page, 'Final')).toContainText('24');
  await box(page, 'Final').getByRole('button', { name: 'Hayır' }).click(); await expect(page.locator('.box')).toHaveCount(0);
  await ask(page, 'Final 15 Ocak geri sayım koy');
  await page.reload(); await expect(page.locator('#app')).toBeVisible(); await expect(page.locator('.box')).toHaveCount(0);
  await keep(page, 'Final 15 Ocak geri sayım koy'); await expect(page.locator('.box:not(.wait)')).toHaveCount(1);
});

test('Z3 geniş niyet birden çok kutu önerir', async ({ page }) => {
  await enter(page); await ask(page, 'Vize haftamı planla'); await expect(page.locator('.wait')).toHaveCount(3);
  await page.locator('.wait').last().getByRole('button', { name: 'Hayır' }).click();
  await page.getByRole('button', { name: 'Hepsini sakla' }).click(); await expect(page.locator('.box')).toHaveCount(2);
  await box(page, 'Vize').getByLabel('Hangi gün?').fill('2027-01-04'); await expect(box(page, 'Vize')).toContainText('13');
});

test('Z5 + Z7 taşı, boyutlandır, yenile: her şey yerinde', async ({ page }) => {
  await enter(page); await keep(page, 'Kahve sayacı ekle'); await keep(page, 'Saat ekle');
  const before = await geo(page);
  const bar = await box(page, 'Kahve').locator('.bar').boundingBox();
  await page.mouse.move(bar.x + 40, bar.y + 12); await page.mouse.down(); await page.mouse.move(bar.x + 380, bar.y + 170, { steps: 12 }); await page.mouse.up();
  await settle(page);
  const grip = await box(page, 'Saat').locator('.grip').boundingBox();
  await page.mouse.move(grip.x + 10, grip.y + 10); await page.mouse.down(); await page.mouse.move(grip.x + 220, grip.y + 90, { steps: 12 }); await page.mouse.up();
  await settle(page); const after = await geo(page);
  expect(after[0].slice(1, 3)).not.toEqual(before[0].slice(1, 3)); expect(after[1][3]).toBeGreaterThan(before[1][3]);
  await page.reload(); await expect(page.locator('.box')).toHaveCount(2); await settle(page); expect(await geo(page)).toEqual(after);
  await page.getByText('Menü').click(); await page.getByRole('button', { name: 'Çıkış' }).click();
  await enter(page); await expect(page.locator('.box')).toHaveCount(2); await settle(page); expect(await geo(page)).toEqual(after);
});

test('Z5 klavyeyle taşı ve boyutlandır', async ({ page }) => {
  await enter(page); await keep(page, 'Saat ekle'); await settle(page);
  const [a] = await geo(page);
  await box(page, 'Saat').locator('.bar').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown'); await settle(page);
  const [b] = await geo(page); expect(b[1]).toBeGreaterThan(a[1]); expect(b[4]).toBeGreaterThan(a[4]);
});

test('Z6 sözle iyileştir, kalemle seçip iyileştir, sil, geri al', async ({ page }) => {
  await enter(page); await keep(page, 'Final 15 Ocak geri sayım koy');
  await ask(page, 'geri sayıma ilerleme çubuğu ekle'); await expect(page.getByText('Böyle kalsın mı?')).toBeVisible();
  await page.locator('.wait').getByRole('button', { name: 'Evet' }).click(); await expect(box(page, 'Final').getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Final kutusunu iyileştir' }).click(); await expect(page.locator('#trail li')).toHaveCount(2);
  await keep(page, 'mavi yap'); await expect(box(page, 'Final')).toHaveAttribute('data-color', 'mavi');
  await ask(page, 'finali sil'); await expect(page.getByText('Sileyim mi?')).toBeVisible();
  await page.getByRole('button', { name: 'Evet, sil' }).click(); await expect(page.locator('.box')).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click(); await expect(box(page, 'Final')).toBeVisible();
});

test('Z7 kutu içindeki işler de kalıcıdır', async ({ page }) => {
  await enter(page); await keep(page, 'Alışveriş listesi: süt, ekmek'); await keep(page, 'Su sayacı hedef 8'); await keep(page, 'Yarın kütüphaneye uğra');
  await expect(page.getByLabel('Yarın kütüphaneye uğra metni')).toHaveValue('Yarın kütüphaneye uğra'); await page.getByLabel('Yarın kütüphaneye uğra metni').fill('Kitabı götür');
  await page.getByLabel('süt', { exact: true }).check(); await page.getByLabel('Alışveriş listesine madde ekle').fill('peynir'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Artır' }).click(); await page.getByRole('button', { name: 'Artır' }).click();
  await settle(page); await page.reload(); await expect(page.getByLabel('Yarın kütüphaneye uğra metni')).toHaveValue('Kitabı götür');
  await expect(page.getByLabel('süt', { exact: true })).toBeChecked(); await expect(box(page, 'Alışveriş')).toContainText('peynir'); await expect(box(page, 'Su').locator('output')).toHaveText('2'); await expect(box(page, 'Su')).toContainText('Hedef 8');
});

test.describe('Z9 hata yönetimi', () => {
  const cases = { 'sunucu hatası': (r) => r.fulfill({ status: 502, json: {} }), 'bozuk JSON': (r) => r.fulfill({ body: '<html>' }), 'katalog dışı kutu': (r) => r.fulfill({ json: { ops: [{ op: 'create', box: { type: 'html', html: '<script>1</script>' } }] } }), 'bağlantı kopması': (r) => r.abort(), 'yoğunluk': (r) => r.fulfill({ status: 429, json: {} }) };
  for (const [name, answer] of Object.entries(cases)) test(name, async ({ page }) => {
    await page.route('**/api/plan', answer); await enter(page); await ask(page, 'Saat ekle');
    await expect(page.locator('#say')).toContainText('yerel kurallarla denedim'); await expect(page.locator('.wait')).toHaveCount(1);
  });
  test('zaman aşımı', async ({ page }) => {
    await page.route('**/api/plan', () => {}); await enter(page); await page.getByLabel('Niyetin').fill('Saat ekle'); await page.getByRole('button', { name: 'Ekle', exact: true }).click();
    await page.clock.fastForward(16000); await expect(page.locator('#say')).toContainText('zamanında yanıt vermedi'); await expect(page.locator('.wait')).toHaveCount(1);
  });
  test('hava servisi yanıt vermezse yalnızca o kutu etkilenir', async ({ page }) => {
    await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.abort()); await enter(page); await keep(page, 'Samsun hava durumu');
    await expect(page.getByText('Hava durumu şu an alınamadı.')).toBeVisible(); await keep(page, 'Saat ekle'); await expect(page.locator('.box')).toHaveCount(2);
  });
});

test('yapay zekâ yanıtı tuvale gelir, metin HTML olarak çalışmaz', async ({ page }) => {
  let body; await page.route('**/api/plan', (r) => { body = r.request().postDataJSON(); return r.fulfill({ json: { say: 'Bir not önerdim.', ops: [{ op: 'create', box: { type: 'liste', title: '<b>Plan</b>', items: ['<img src=x onerror="window.pwned=1">'] } }] } }); });
  await enter(page); await keep(page, 'plan'); expect(body.today).toBe('2026-12-22');
  await expect(page.locator('#mode')).toHaveText('Yapay zekâ'); await expect(page.getByText('<img src=x')).toBeVisible(); expect(await page.evaluate(() => window.pwned)).toBeUndefined();
});

test('defter istekleri ve kararları tutar, yenilemede kalır', async ({ page }) => {
  await enter(page); await keep(page, 'Kahve sayacı ekle'); await ask(page, 'Saat ekle'); await page.locator('.wait').getByRole('button', { name: 'Hayır' }).click();
  const want = ['10:00Kahve sayacı ekle', '10:00“Kahve” saklandı.', '10:00Saat ekle', '10:00“Saat” panoya alınmadı.'];
  await expect(page.locator('#log li')).toHaveText(want); await settle(page); await page.reload(); await expect(page.locator('#log li')).toHaveText(want);
});

test('yedek indir ve geri yükle', async ({ page }) => {
  await enter(page); await keep(page, 'Kahve sayacı ekle');
  await page.getByText('Menü').click(); const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Yedek indir' }).click()]);
  await page.getByRole('button', { name: 'Kahve kutusunu sil' }).click(); await expect(page.locator('.box')).toHaveCount(0);
  await page.locator('#import').setInputFiles(await dl.path()); await expect(box(page, 'Kahve')).toBeVisible();
});

test('ekran görüntüsü: dolu tuval', async ({ page }) => {
  await enter(page);
  for (const n of ['Final 15 Ocak geri sayım koy', 'Bugünkü yapılacaklarım: rapor, video, teslim', 'Samsun hava durumu', 'Su sayacı hedef 8', 'Çalışma grafiği: Pzt 3, Sal 5, Çar 2, Per 6', 'Kitap okuma alışkanlığı', '25 dakika odak süresi']) await keep(page, n);
  await keep(page, 'geri sayıma ilerleme çubuğu ekle'); await page.getByLabel('rapor', { exact: true }).check();
  await page.getByRole('button', { name: 'Artır' }).click();
  await page.evaluate(() => document.fonts.ready); await settle(page); await expect(page).toHaveScreenshot('dolu-tuval.png');
});

test('ekran görüntüsü: telefonda tek sütun', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await enter(page);
  await keep(page, 'Final 15 Ocak geri sayım koy'); await keep(page, 'Bugünkü yapılacaklarım: rapor, video, teslim');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.evaluate(() => { document.activeElement.blur(); document.getElementById('scroll').scrollTop = 0; }); await settle(page); await expect(page).toHaveScreenshot('telefon.png');
});
