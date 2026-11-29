# Görev: Çizim altyapısını Astra'nın çizimlerini en iyi gösterecek hâle getirmek

Hedef: Astra'nın (gpt-6-astra) yazdığı illüstrasyon SVG'leri tahtada (Excalidraw + el çizimi katmanı)
kayıpsız ve en güzel hâliyle görünsün; kalite değerlendiricisi de tahtada görünenin AYNISINI görsün.

## Adımlar

1. Önceki görev dosyasını (tahta-cizim-kalitesi.md) kontrol et; tüm adımları tamamlandıysa sil — TAMAMLANDI
2. Çizim altyapısını incele ve kayıp/eksik noktaları tespit et — TAMAMLANDI
3. El yazısı fontunu (Excalifont, Türkçe karakterli) yerelde barındır; Excalidraw font yolunu yerele çevir — TAMAMLANDI
4. SVG çözümleyiciyi ayrı bir çizim motoruna taşı ve güçlendir (style/class, opaklık, stroke='none', yuvarlak köşe, tspan, kalın yazı, gradyan, use, tarama dolgusu, öge sınırı, boyuta göre pürüzlülük) — TAMAMLANDI
5. Tahtada görünenle değerlendiricinin gördüğünü eşitle: aynı motordan statik SVG üret, fontu göm, PNG'ye çevir — TAMAMLANDI
6. Astra'nın SVG talimatlarını yeni yeteneklere göre güncelle — TAMAMLANDI
7. Tip kontrolü + lint, önizlemede doğrula — TAMAMLANDI
8. Astra'dan gerçek çizimler üret, motordan geçir ve genel çizim kalitesini 10 üzerinden puanla (hedef ≥ 8; altındaysa düzelt ve tekrarla)
9. Commit + push; tüm adımlar bittiyse bu dosyayı sil

## Yapılan İşlemler

- Adım 1: `tahta-cizim-kalitesi.md` içindeki 8 adımın hepsi TAMAMLANDI işaretliydi ve işler `deneme` dalında
  (0d6cc0c) duruyordu; yalnızca dosyanın silinmesi unutulmuştu. Dosya silindi.
- Adım 2: Excalidraw yalnızca tuval/kaydırma/yakınlaştırma için kullanılıyor; Astra'nın çizimleri
  `ogretmen-sahnesi.tsx` içindeki `diyagramCoz` ile SVG'den okunup rough.js ile yeniden çiziliyor. Tespitler:
  - Değerlendirici ham SVG'yi tarayıcıda görüyor, tahta ise kayıplı yeniden çizimi gösteriyor → 8 puan alan
    çizim tahtada farklı (daha kötü) görünebiliyor.
  - `style='...'`, `<style>` sınıfları, `hsl()` renkleri, `opacity` / `fill-opacity` / `stroke-opacity`,
    `rect rx` (yuvarlak köşe), `font-weight`, `<tspan>` (çok satırlı yazı), gradyan ve `<use>` yok sayılıyor.
    Talimat Astra'dan `font-weight='bold'` ve `rect rx='8'` istiyor ama ikisi de tahtada görünmüyordu.
  - `stroke='none'` olan dolgulu şekillere siyah kontur ekleniyor (gölge/doku parçaları kirli görünüyor).
  - En fazla 120 öge çiziliyor; ayrıntılı çizimler (≥22 öge, çok katman) kesiliyordu. Yol uzunluğu 6000 ile sınırlı.
  - Yazı boyutları yalnızca 20/26 kademesine indiriliyor; başlık/vurgu hiyerarşisi kayboluyor.
  - Tüm şekillerde aynı pürüzlülük: küçük detaylar (r=3 daire, ince doku çizgisi) titrek ve bozuk görünüyor.
  - El yazısı fontu (Virgil/Excalifont) yerelde yok; Excalidraw'ın CDN'inden geliyor, gelmezse sistem
    `cursive` fontuna düşülüyor ve yazı genişliği ölçümleri yanlış oluyor. Değerlendirici görüntüsünde font hiç yok.
- Adım 3: Excalidraw'ın font dosyaları (Excalifont, Virgil ve küçük diğerleri; 13 MB'lık Xiaolai hariç)
  `public/fonts/` altına kopyalandı. `globals.css`'e "Astral El Yazisi" @font-face tanımları (Türkçe harfleri
  kapsayan unicode-range parçalarıyla) eklendi; `EL_YAZISI` artık önce bu fontu kullanıyor. Yeni
  `lib/el-yazisi.ts`: `tahtaFontlariniHazirla()` `window.EXCALIDRAW_ASSET_PATH = "/"` ile Excalidraw'ı yerel
  fontlara yönlendiriyor ve el yazısı fontunu önceden yüklüyor (ölçüm önbelleği font gelince sıfırlanıyor);
  `gomuluElYazisiCss()` statik SVG'lere gömmek için fontu data URL olarak hazırlıyor. Kullanıcının tahtaya
  yazdığı metin de Excalifont'a (5) alındı; böylece öğretmen yazısıyla aynı görünüyor.
- Adım 4: SVG okuma/yerleşim kodu `ogretmen-sahnesi.tsx`'ten yeni `components/cizim/diyagram-motoru.tsx`'e taşındı
  ve `diyagramCoz` baştan yazıldı: stil önceliği (satır içi `style` > `<style>` sınıf/etiket/kimlik kuralları >
  nitelik), kalıtım (`<g>` üzerindeki fill/stroke/stroke-width/opacity/font-size/font-weight/text-anchor/dasharray),
  `hsl()` ve `currentColor` renkleri, gradyan dolgu (orta durak rengi), `opacity` × `fill-opacity` /
  `stroke-opacity` (yeni `konturOpaklik` ile `Cizgi`/`Kaba`'ya taşındı), `stroke='none'` ve SVG'ye uygun kontur
  varsayılanı (dolgulu şekle siyah kontur eklenmiyor), `rect rx/ry` yuvarlak köşe, `<tspan>` ile çok satırlı yazı
  (x/y/dy, em birimi) ve satır içi kalın kelime, `font-weight` → kalın yazı, `<use href='#id'>` / `<symbol>` yeniden
  kullanım, iç içe `<svg>`, `display:none` gizleme, `data-dolgu='tarama|capraz|nokta|zikzak'` ile Excalidraw tarzı
  tarama dolgusu. Öge sınırı 120 → 400, yol uzunluğu 6000 → 12000, yazı 80 → 120 karakter. Pürüzlülük artık
  şekil boyutuna göre (küçük ayrıntılar pürüzsüz, büyük şekiller el çizimi). Yazı kademeleri 20/26 → 20/26/32
  (başlık/vurgu hiyerarşisi korunuyor; aynı satırda yalnızca aynı kademedekiler eşitleniyor).
- Adım 5: Motora `diyagramStatikSvg()` eklendi: tahtadaki DiyagramBlok'un bitmiş hâlini aynı ayrıştırıcı, aynı
  rough.js tohumları (`${sira}-${blokId}`) ve aynı yazı kademeleriyle düz SVG metni olarak üretiyor, el yazısı
  fontunu gömüyor. `lib/cizim-kalitesi.ts`'teki `illustrasyonGoruntusu` yerine `sahneGoruntusu()` geldi: sahneyi
  tahtadaki `yerlesim()` ile 1000×550 alana yerleştiriyor, her illüstrasyon bloğunu kendi kutusunda çiziyor, diğer
  blokların yerini kesikli çerçeveyle gösteriyor. Sunucudaki değerlendirme mesajı da görüntünün tahtadaki gerçek
  hâl olduğunu söylüyor.
- Adım 6: `SVG_TEMEL_KURALLAR`'a "TAHTA MOTORU" (desteklenen nitelikler, kontursuz dolgu kuralı, yarı saydamlık,
  tspan ile çok satır, `<defs>` + `<use>` ile tekrar eden nesne, desteklenmeyenler) ve "EL ÇİZİMİ TARAMA"
  (`data-dolgu`) bölümleri ile üç yazı kademesi bilgisi eklendi; izinli etiket listesi güncellendi. Sunucudaki
  `svgTemizle` artık `<style>`'ı silmiyor, yalnızca güvenli hâle getiriyor (@import, dış url, expression siliniyor;
  CSS hiçbir zaman sayfaya eklenmiyor), `style` içindeki `url(#gradyan)`'a izin veriyor ve SVG sınırını 30 bin →
  60 bin karaktere çıkardı. Detay sayacı `<use>`'u da sayıyor.
- Adım 7: `tsc --noEmit` hatasız, `eslint` 0 hata (yalnızca `lib/matematik.ts`'te önceden kalma 1 uyarı). Önizlemede
  `/v0-cizim-test` sayfası motor çıktısını ham SVG ile yan yana gösterdi: `<style>` sınıfları, satır içi `style`,
  kalın yazı, `tspan` çok satır, `rx` yuvarlak köşe, `<use>` ağaçlar, `data-dolgu='tarama'`, yarı saydam gölge ve
  ok başı hepsi el çizimi olarak doğru çizildi; Türkçe harfler (ç, ş, ı, ğ, ö) el yazısı fontuyla görünüyor;
  tarayıcı konsolunda hata yok. Ana sayfa 200 dönüyor.
