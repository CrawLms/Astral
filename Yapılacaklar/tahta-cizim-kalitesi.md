# Görev: "Tahtada Anlat" çizimlerini kusursuz hâle getirmek

Hedef: Astra (gpt-6-astra) "Tahtada Anlat" başlatıldığında her sahneyi önce iyice düşünsün,
çizimleri baştan detaylı tasarlasın, öğretmen tahtada anlatırken resmini çiziyormuş gibi
görselleştirsin (vurgu için kısa yazılar da olsun), yaptığını tekrar kontrol etsin ve her
sahnenin çizimi 10 üzerinden 8 ve üstü puan alana kadar iyileştirmeye devam etsin
(gerekirse ~5 dakika düşünme payı).

## Adımlar

1. Mevcut çizim akışını incele (anlat, illustrasyon, ozel_cizim modları ve istemci akışı) — TAMAMLANDI
2. Ortak "Tahta Çizim Ustalığı" kalite kurallarını ve 10 puanlık değerlendirme ölçütünü (rubrik) yaz, tüm çizim talimatlarına ekle — TAMAMLANDI
3. Anlat talimatına "önce düşün" adımı ekle: her sahne için vuruşlardan önce ayrıntılı `gorselPlan` yazılsın; tipe ve temizleyiciye ekle — TAMAMLANDI
4. Sunucuya yeni `cizim_kalite` modu ekle: çizimi görerek puanla, puan 8'in altındaysa sahneyi baştan, detaylı yeniden çiz — TAMAMLANDI
5. İstemcide illüstrasyon katmanlarını PNG'ye çevir (değerlendirici çizimi gerçekten görsün) — TAMAMLANDI
6. İstemcide kalite döngüsü: ders oynamadan önce sahneleri kontrol et, puan ≥ 8 olana kadar en fazla 3 tur / ~6 dk; ilerleme yazısını göster — TAMAMLANDI
7. `illustrasyonuUygula` mevcut illüstrasyonu da yenisiyle değiştirebilsin — TAMAMLANDI
8. Tip kontrolü + lint, önizlemede doğrula, commit + push — TAMAMLANDI

## Yapılan İşlemler

- Adım 1: `app/api/tahta/route.ts` (ANLAT/ILLUSTRASYON/OZEL_CIZIM talimatları, POST), `lib/sahne-cesitlilik.ts`
  ve `components/ders-uygulamasi.tsx` incelendi. Tespit: anlat tek seferde üretiliyor, çizimler hiç
  kontrol edilmiyor; yalnızca tekrar eden kalıp sahnelere arka planda illüstrasyon isteniyor ve ders
  bunu beklemeden başlıyor. Çizim kalitesini ölçen bir adım yok.
- Adım 2: `route.ts` içine `CIZIM_USTALIGI` (önce düşün, kompozisyon, detay, öğretmen gibi vurgu yazısı,
  anlamlı renk, doğruluk, katman uyumu, son kontrol) ve `CIZIM_PUANLAMA` (5 madde × 2 puan) eklendi.
  SVG kuralları `SVG_TEMEL_KURALLAR + SVG_EK_KURALLAR + CIZIM_USTALIGI` olarak birleştirildi; böylece
  anlat, soru, illüstrasyon ve özel çizim talimatlarının hepsi bu kuralları alıyor. "Basit siluet"
  ifadeleri "detaylı" olarak değiştirildi, kısa örnek çizimin yalnızca biçim örneği olduğu belirtildi.
- Adım 3: ANLAT ve SOKRATIK_ANLAT talimatlarına "ÖNCE DÜŞÜN" bölümü, puanlama ölçütü ve her sahne için
  vuruşlardan önce yazılan `gorselPlan` alanı eklendi. `Sahne` tipine `gorselPlan?` ve `cizimPuani?`
  alanları eklendi; `sahneleriTemizle` plan metnini (en fazla 1500 karakter) koruyor.
- Adım 4: `/api/tahta` için `cizim_kalite` modu eklendi. `KALITE_TALIMATI` modeli titiz bir sanat
  yönetmeni + illüstratör yapıyor: (1) çizimi görüntüsü ve koduyla puanla, (2) 8'in altındaysa iyice
  düşünüp baştan katman katman yeniden çiz, (3) göndermeden önce yeniden kontrol et. İstek 3 sahnelik
  paketlerle geliyor; her sahnenin görüntüsü (data:image, en fazla 1.5 MB) mesaja resim olarak
  ekleniyor. `kaliteIstegiTemizle` / `kaliteDegerlendirmeleriniTemizle` girdiyi ve SVG'leri temizliyor.
  Ortak tipler (`KALITE_ESIGI = 8`, `KaliteIstegiSahnesi`, `KaliteDegerlendirmesi`) `lib/sahne-cesitlilik.ts`'te.
- Adım 5: Yeni `lib/cizim-kalitesi.ts` → `illustrasyonGoruntusu()` sahnenin tüm illüstrasyon katmanlarını
  800×460 tuvale sırayla çizip JPEG üretiyor (her katman ayrı resim; marker kimlikleri çakışmıyor).
  `sahneCizimOzeti()` diğer blokları (tablo, akış şeması vb.) metin olarak özetliyor.
- Adım 7: `illustrasyonuUygula` artık kalıp şemalarla birlikte sahnedeki eski illüstrasyonu da kaldırıp
  yerine yenisini koyuyor. `kaliteKontroluGerekenSahneler()` harita/grafik/geometri/fen düzeneği
  sahneleri hariç (onlar zaten hassas bileşenlerle çiziliyor) en fazla 12 sahneyi seçiyor.
- Adım 6: `cizimKalitesiniYukselt()` (lib/cizim-kalitesi.ts) ders oynamadan önce çalışıyor: sahneleri 3'lü
  paketler hâlinde paralel puanlatıyor, 8'in altındakileri yeni çizimle değiştirip bir sonraki turda
  tekrar puanlatıyor; en fazla 4 tur, yeni tur yalnızca ilk 5 dakika içinde başlıyor. `ders-uygulamasi.tsx`
  anlatım geldikten sonra bu döngüyü bekliyor, ilerleme yazısını (ortalama puan, kalan sahne) gösteriyor
  ve sonucu kaydedip oynatıyor. `TahtaYukleniyor`'a "Beklemeden başla" düğmesi eklendi; yeni bir anlatım
  istenirse eski döngünün sonucu yok sayılıyor (nesil kontrolü).
- Adım 8: tsc temiz, lint temiz. Canlı API testinde ilk yeniden çizimlerin hâlâ zayıf olduğu görüldü;
  ölçülebilir kurallar (yazı genişliği hesabı, ders kitabı etiket düzeni, en az 22 çizim ögesi),
  `tasarim` yerleşim planı, sunucuda detay tekrarı, "sıfırdan başlama, iyileştir" stratejisi, son
  turda yalnızca puanlama ve en iyi sürümü seçme eklendi; eksik kapanış parantezli JSON onarımı
  `jsonCikar`'a eklendi. Uygulamada gerçek akış çalıştırıldı (6 tur, ~100 sn, en iyi çizim tahtada).
  `feat/cizim-kalite-dongusu` dalına commit + push yapıldı.

