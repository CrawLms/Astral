"use client";

import { gorselKimlikleriniAyir, vurusKatmani, type Aksiyon, type GorselTipi, type Sahne, type Seviye } from "@/lib/types";
import { diyagramStatikSvg } from "@/components/cizim/diyagram-motoru";
import { gomuluElYazisiCss } from "@/lib/el-yazisi";
import { ALAN_W, ICERIK_H, ICERIK_Y, yerlesim } from "@/lib/ogretmen-cizim";
import {
  ILLUSTRASYON_PAKETI,
  KALITE_ESIGI,
  illustrasyonIstegiHazirla,
  illustrasyonuUygula,
  kaliteKontroluGerekenSahneler,
  type KaliteIstegiSahnesi,
  type KaliteYaniti,
} from "@/lib/sahne-cesitlilik";

const MAKS_TUR = 6;
// Yeni tur yalnızca bu süre dolmadıysa başlar; böylece Astra gerekirse ~5 dakika düşünür ama sonsuza kadar beklemez.
const SURE_BUTCESI_MS = 5 * 60_000;
const MAKS_SVG_OZETI = 2_500;
const MAKS_AKSIYON_OZETI = 600;
const MAKS_CIZIM_OZETI = 13_000;

function svgYukle(svg: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const resim = new Image();
    resim.crossOrigin = "anonymous";
    resim.onload = () => resolve(resim);
    resim.onerror = () => reject(new Error("Tahta çizimi görüntüye çevrilemedi"));
    resim.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

const BLOK_ADLARI: Partial<Record<GorselTipi, string>> = {
  formul_ve_not: "formül / not",
  tablo: "tablo",
  akis_semasi: "akış şeması",
  zaman_cizelgesi: "zaman çizelgesi",
  hazir_sahne: "hazır şablon",
  turkiye_haritasi: "Türkiye haritası",
  matematik_grafigi: "grafik",
  geometri: "geometri",
};

// Sahnenin ilk katmanını TAHTADAKİ yerleşimle ve tahtayı çizen motorun aynısıyla (el çizimi, el yazısı fontu) görüntüye
// çevirir. Değerlendirici böylece ham SVG'yi değil, öğrencinin gerçekten göreceği çizimi puanlar.
export async function sahneGoruntusu(hamSahne: Sahne, sira: number): Promise<string | undefined> {
  const vuruslar = gorselKimlikleriniAyir(hamSahne.vuruslar);
  const sahne = vuruslar === hamSahne.vuruslar ? hamSahne : { ...hamSahne, vuruslar };
  const svgler = new Map<string, string[]>();
  for (const v of vuruslar) {
    if (vurusKatmani(v) !== 0) continue;
    for (const a of v.aksiyonlar) if (a.tip === "geometri_ve_diyagram") svgler.set(a.gorsel, [...(svgler.get(a.gorsel) ?? []), a.svg]);
  }
  if (!svgler.size) return undefined;

  const fontCss = await gomuluElYazisiCss();
  const tuval = document.createElement("canvas");
  tuval.width = ALAN_W;
  tuval.height = ICERIK_H;
  const ctx = tuval.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, tuval.width, tuval.height);
  let cizilen = 0;
  for (const b of yerlesim(sahne, { katman: 0 }).values()) {
    const y = b.kutu.y - ICERIK_Y;
    const liste = b.tip === "geometri_ve_diyagram" ? svgler.get(b.id) : undefined;
    if (liste?.length) {
      try {
        const svg = diyagramStatikSvg(liste, `${sira}-${b.id}`, b.kutu.w, b.kutu.h, fontCss);
        ctx.drawImage(await svgYukle(svg), b.kutu.x, y, b.kutu.w, b.kutu.h);
        cizilen++;
      } catch {}
      continue;
    }
    const ad = BLOK_ADLARI[b.tip];
    if (!ad) continue;
    // Diğer bloklar metin özeti olarak gönderiliyor; görüntüde yalnızca kapladıkları yer gösterilir ki kompozisyon doğru değerlendirilsin.
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = "#adb5bd";
    ctx.lineWidth = 2;
    ctx.strokeRect(b.kutu.x + 4, y + 4, b.kutu.w - 8, b.kutu.h - 8);
    ctx.fillStyle = "#868e96";
    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`[${ad} bloğu — metin olarak özetlendi]`, b.kutu.x + b.kutu.w / 2, y + b.kutu.h / 2);
    ctx.restore();
  }
  return cizilen ? tuval.toDataURL("image/jpeg", 0.85) : undefined;
}

const kisalt = (metin: string, max: number) => (metin.length > max ? `${metin.slice(0, max)}…` : metin);

function aksiyonOzeti(a: Aksiyon) {
  if (a.tip === "geometri_ve_diyagram") return `[illüstrasyon katmanı] ${kisalt(a.svg, MAKS_SVG_OZETI)}`;
  const tur = a.tip === "hazir_sahne" ? `${a.tip}:${a.sablon}` : a.tip;
  const veri = JSON.stringify(a, (anahtar, deger) => (anahtar === "tip" || anahtar === "gorsel" ? undefined : deger));
  return `[${tur}] ${kisalt(veri, MAKS_AKSIYON_OZETI)}`;
}

function sahneCizimOzeti(sahne: Sahne) {
  const satirlar = sahne.vuruslar
    .filter((v) => vurusKatmani(v) === 0 && v.aksiyonlar.length)
    .map((v) => `${v.id}: ${v.aksiyonlar.map(aksiyonOzeti).join(" | ")}`);
  return satirlar.length ? kisalt(satirlar.join("\n"), MAKS_CIZIM_OZETI) : "(Bu sahnede hiç çizim yok.)";
}

async function kaliteIstegiHazirla(sahne: Sahne, sira: number): Promise<KaliteIstegiSahnesi> {
  const gorsel = await sahneGoruntusu(sahne, sira).catch(() => undefined);
  return {
    ...illustrasyonIstegiHazirla(sahne, sira),
    gorselPlan: sahne.gorselPlan,
    mevcutCizim: sahneCizimOzeti(sahne),
    ...(gorsel ? { gorsel } : {}),
  };
}

type KaliteSecenekleri = {
  seviye: Seviye;
  ders?: string;
  uniteBaslik: string;
  ilerleme: (metin: string) => void;
  gecerli: () => boolean;
};

const ortalama = (puanlar: Iterable<number>) => {
  const dizi = [...puanlar];
  return dizi.length ? dizi.reduce((t, p) => t + p, 0) / dizi.length : 0;
};
const puanYazisi = (p: number) => p.toLocaleString("tr-TR", { maximumFractionDigits: 1 });

async function paketiDegerlendir(paket: number[], guncel: Sahne[], s: KaliteSecenekleri, yalnizPuanla: boolean): Promise<KaliteYaniti> {
  try {
    const istek = await Promise.all(paket.map((sira) => kaliteIstegiHazirla(guncel[sira], sira)));
    const yanit = await fetch("/api/tahta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "cizim_kalite",
        seviye: s.seviye,
        ders: s.ders,
        uniteBaslik: s.uniteBaslik,
        sahneler: istek,
        yalnizPuanla,
      }),
    });
    return (await yanit.json()) as KaliteYaniti;
  } catch {
    return { hata: "Bağlantı hatası" };
  }
}

// Ders oynamadan önce her sahnenin çizimini Astra'ya görerek puanlatır; 8'in altındakileri yeniden çizdirir ve
// yeni çizimi bir sonraki turda tekrar kontrol ettirir. Son tur yalnızca puanlar; böylece her sahnede
// puanı bilinen EN İYİ sürüm seçilir ve daha kötü bir yeniden çizim iyi bir çizimin yerini asla almaz.
export async function cizimKalitesiniYukselt(sahneler: Sahne[], s: KaliteSecenekleri): Promise<Sahne[]> {
  const guncel = [...sahneler];
  const enIyi = new Map<number, { puan: number; sahne: Sahne }>();
  const puanlanmamis = new Set<number>();
  const baslangic = Date.now();
  let bekleyen = kaliteKontroluGerekenSahneler(sahneler);
  const toplam = bekleyen.length;
  const enIyiOrtalama = () => puanYazisi(ortalama([...enIyi.values()].map((e) => e.puan)));

  for (let tur = 1; tur <= MAKS_TUR && bekleyen.length; tur++) {
    const sureDoldu = tur > 1 && Date.now() - baslangic > SURE_BUTCESI_MS;
    const yalnizPuanla = tur === MAKS_TUR || sureDoldu;
    s.ilerleme(
      tur === 1
        ? `Astra ${toplam} sahnenin tahta çizimini inceliyor, puanlıyor ve zayıf olanları baştan çiziyor…`
        : yalnizPuanla
          ? `Son kontrol: yeniden çizilen ${bekleyen.length} sahne puanlanıyor ve her sahnenin en iyi çizimi seçiliyor…`
          : `Kontrol turu ${tur}: yeniden çizilen ${bekleyen.length} sahne tekrar puanlanıyor (şu ana kadarki ortalama ${enIyiOrtalama()}/10, hedef ${KALITE_ESIGI})…`,
    );

    // Birden çok sahneyi tek istekte yeniden çizdirmek sağlayıcının çıktı tavanını aşıyor (Astra cevaba geçemeden
    // düşünme bütçesi bitiyor); yeniden çizim turlarında her sahne kendi paralel isteğiyle gider.
    const paketBoyu = yalnizPuanla ? ILLUSTRASYON_PAKETI : 1;
    const paketler: number[][] = [];
    for (let i = 0; i < bekleyen.length; i += paketBoyu) paketler.push(bekleyen.slice(i, i + paketBoyu));
    const yanitlar = await Promise.all(paketler.map((paket) => paketiDegerlendir(paket, guncel, s, yalnizPuanla)));
    if (!s.gecerli()) return guncel;

    const sonraki: number[] = [];
    for (const yanit of yanitlar) {
      if ("hata" in yanit) continue;
      for (const d of yanit.degerlendirmeler) {
        const sahne = guncel[d.sira];
        if (!sahne) continue;
        puanlanmamis.delete(d.sira);
        const puanli = { ...sahne, cizimPuani: d.puan };
        guncel[d.sira] = puanli;
        if (d.puan > (enIyi.get(d.sira)?.puan ?? -1)) enIyi.set(d.sira, { puan: d.puan, sahne: puanli });
        if (yalnizPuanla || d.puan >= KALITE_ESIGI || !d.katmanlar.length) continue;
        const yeni = illustrasyonuUygula(puanli, d.katmanlar);
        if (yeni !== puanli) {
          guncel[d.sira] = yeni;
          puanlanmamis.add(d.sira);
          sonraki.push(d.sira);
        }
      }
    }
    bekleyen = sonraki;
    if (yalnizPuanla) break;
    if (enIyi.size && bekleyen.length) {
      s.ilerleme(`Ortalama çizim puanı ${enIyiOrtalama()}/10 — ${bekleyen.length} sahne daha iyi çizildi, yeniden kontrol edilecek…`);
    }
  }

  // Puanı bilinen en iyi sürümü kullan; yalnızca hiç kontrol edilemeyen (ör. bağlantı hatası) yeni çizimi olduğu gibi bırak.
  for (const [sira, { sahne }] of enIyi) if (!puanlanmamis.has(sira)) guncel[sira] = sahne;
  if (enIyi.size) s.ilerleme(`Tüm çizimler kontrol edildi — ortalama puan ${enIyiOrtalama()}/10. Ders başlıyor…`);
  return guncel;
}
