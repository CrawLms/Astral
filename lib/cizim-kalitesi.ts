"use client";

import { vurusKatmani, type Aksiyon, type Sahne, type Seviye } from "@/lib/types";
import {
  ILLUSTRASYON_PAKETI,
  KALITE_ESIGI,
  illustrasyonIstegiHazirla,
  illustrasyonuUygula,
  kaliteKontroluGerekenSahneler,
  type KaliteIstegiSahnesi,
  type KaliteYaniti,
} from "@/lib/sahne-cesitlilik";

const GORUNTU_W = 800;
const GORUNTU_H = 460;
const MAKS_TUR = 6;
// Yeni tur yalnızca bu süre dolmadıysa başlar; böylece Astra gerekirse ~5 dakika düşünür ama sonsuza kadar beklemez.
const SURE_BUTCESI_MS = 5 * 60_000;
const MAKS_SVG_OZETI = 2_500;
const MAKS_AKSIYON_OZETI = 600;
const MAKS_CIZIM_OZETI = 13_000;

function svgKokunuHazirla(svg: string) {
  return svg.replace(/<svg\b([^>]*)>/i, (_tam, nitelikler: string) => {
    const temiz = nitelikler.replace(/\s(?:width|height|xmlns(?::\w+)?)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
    const viewBox = /viewBox\s*=/i.test(temiz) ? "" : ` viewBox='0 0 ${GORUNTU_W} ${GORUNTU_H}'`;
    return `<svg xmlns='http://www.w3.org/2000/svg' width='${GORUNTU_W}' height='${GORUNTU_H}'${viewBox}${temiz}>`;
  });
}

function svgYukle(svg: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const resim = new Image();
    resim.crossOrigin = "anonymous";
    resim.onload = () => resolve(resim);
    resim.onerror = () => reject(new Error("SVG katmanı görüntüye çevrilemedi"));
    resim.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgKokunuHazirla(svg))}`;
  });
}

// Katmanları tahtadaki gibi üst üste çizip değerlendiricinin gerçekten görebileceği tek bir JPEG üretir.
// Her katman ayrı resim olarak çizilir; böylece katmanlar arasında çakışan marker kimlikleri birbirini bozmaz.
export async function illustrasyonGoruntusu(svgler: string[]): Promise<string | undefined> {
  if (!svgler.length) return undefined;
  const tuval = document.createElement("canvas");
  tuval.width = GORUNTU_W;
  tuval.height = GORUNTU_H;
  const ctx = tuval.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, GORUNTU_W, GORUNTU_H);
  let cizilen = 0;
  for (const svg of svgler) {
    try {
      ctx.drawImage(await svgYukle(svg), 0, 0, GORUNTU_W, GORUNTU_H);
      cizilen++;
    } catch {}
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
  const svgler = sahne.vuruslar
    .filter((v) => vurusKatmani(v) === 0)
    .flatMap((v) => v.aksiyonlar.flatMap((a) => (a.tip === "geometri_ve_diyagram" ? [a.svg] : [])));
  const gorsel = await illustrasyonGoruntusu(svgler).catch(() => undefined);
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

    const paketler: number[][] = [];
    for (let i = 0; i < bekleyen.length; i += ILLUSTRASYON_PAKETI) paketler.push(bekleyen.slice(i, i + ILLUSTRASYON_PAKETI));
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
