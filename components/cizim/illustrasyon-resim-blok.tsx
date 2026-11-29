"use client";

import { useEffect, useMemo, useRef } from "react";
import useSWR from "swr";
import { Ok, Yazi, VURGU_RENKLERI, aralikta, azHareket, bosYereYerlestir, sinirla, tohum, type Parca, type Sinir } from "@/components/cizim/ortak";
import { kalemVerisiHazirla, type KalemVerisi } from "@/lib/kalem-isleme";
import { resimAl } from "@/lib/resim-onbellek";
import type { Blok } from "@/lib/ogretmen-cizim";
import type { IllustrasyonResimAksiyonu } from "@/lib/types";

const RESIM_ORANI = 768 / 512;
const MUREKKEP_SINIRI = 0.78;
const MIN_CIZIM_SURESI_MS = 2600;
const URL_ARALIGI_MS = 90;

type Dikdortgen = { x: number; y: number; w: number; h: number };

async function resimVerisiAl(tarif: string): Promise<KalemVerisi> {
  const dataURL = await resimAl(tarif);
  if (!dataURL) throw new Error("İllüstrasyon üretilemedi");
  return kalemVerisiHazirla(dataURL);
}

function resimAlani(w: number, h: number): Dikdortgen {
  const pay = Math.max(10, Math.min(w, h) * 0.04);
  const aw = w - pay * 2;
  const ah = h - pay * 2;
  const rw = Math.min(aw, ah * RESIM_ORANI);
  const rh = rw / RESIM_ORANI;
  return { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh };
}

// Mürekkep (koyu çizgi) hücrelerini kalemin sırasıyla açar, ardından pastel dolguyu mürekkebin altında yumuşakça belirginleştirir.
// Sonuç SVG <image> içine dataURL olarak yazılır; böylece birleşik tahta görüntüsü bu resmi de eksiksiz yakalar.
function useKalemAnimasyonu(veri: KalemVerisi | undefined, hedef: number, alan: Dikdortgen) {
  const resimRef = useRef<SVGImageElement>(null);
  const kalemRef = useRef<SVGPathElement>(null);
  const hedefRef = useRef(hedef);
  const alanRef = useRef(alan);

  useEffect(() => {
    hedefRef.current = hedef;
    alanRef.current = alan;
  });

  useEffect(() => {
    if (!veri) return;
    const tuval = document.createElement("canvas");
    tuval.width = veri.w;
    tuval.height = veri.h;
    const ctx = tuval.getContext("2d");
    if (!ctx) return;
    const hemen = azHareket();
    const kalemYolu = kalemRef.current;
    const resimOgesi = resimRef.current;
    const d = { gosterilen: -1, hucre: 0, dolgu: 0, kirli: false, sonUrl: 0, son: performance.now(), raf: 0 };

    const hucreCiz = (bitis: number) => {
      const g = veri.hucre;
      for (let i = d.hucre; i < bitis; i++) {
        const x = veri.yol[i * 2] * g;
        const y = veri.yol[i * 2 + 1] * g;
        ctx.drawImage(veri.murekkep, x, y, g, g, x, y, g, g);
      }
      d.hucre = bitis;
    };

    const ciz = (p: number) => {
      const hedefHucre = Math.round(sinirla(p / MUREKKEP_SINIRI) * veri.sayi);
      const dolgu = p <= MUREKKEP_SINIRI ? 0 : sinirla((p - MUREKKEP_SINIRI) / (1 - MUREKKEP_SINIRI));
      if (dolgu > 0 || d.dolgu > 0 || hedefHucre < d.hucre) {
        ctx.clearRect(0, 0, veri.w, veri.h);
        d.hucre = 0;
        if (dolgu > 0) {
          ctx.globalAlpha = dolgu;
          ctx.drawImage(veri.dolgu, 0, 0);
          ctx.globalAlpha = 1;
        }
      }
      d.dolgu = dolgu;
      hucreCiz(hedefHucre);
      d.kirli = true;
    };

    const kalemGuncelle = (p: number) => {
      const yol = kalemYolu;
      if (!yol) return;
      if (p <= 0 || p >= MUREKKEP_SINIRI || d.hucre === 0) {
        yol.removeAttribute("data-kalem");
        return;
      }
      const a = alanRef.current;
      const i = d.hucre - 1;
      const x = a.x + ((veri.yol[i * 2] + 0.5) * veri.hucre * a.w) / veri.w;
      const y = a.y + ((veri.yol[i * 2 + 1] + 0.5) * veri.hucre * a.h) / veri.h;
      yol.setAttribute("d", `M${x.toFixed(1)} ${y.toFixed(1)} L${(x + 0.1).toFixed(1)} ${y.toFixed(1)}`);
      yol.setAttribute("data-kalem", "");
      yol.setAttribute("data-p", "0");
    };

    const adim = (simdi: number) => {
      const dt = simdi - d.son;
      d.son = simdi;
      const h = sinirla(hedefRef.current);
      let p = d.gosterilen < 0 ? 0 : d.gosterilen;
      p = h < p - 1e-3 || hemen ? h : Math.min(h, p + dt / MIN_CIZIM_SURESI_MS);
      if (p !== d.gosterilen) {
        ciz(p);
        d.gosterilen = p;
        kalemGuncelle(p);
      }
      if (d.kirli && (p >= h || simdi - d.sonUrl > URL_ARALIGI_MS)) {
        resimOgesi?.setAttribute("href", tuval.toDataURL("image/png"));
        d.sonUrl = simdi;
        d.kirli = false;
      }
      d.raf = requestAnimationFrame(adim);
    };
    d.raf = requestAnimationFrame(adim);
    return () => {
      cancelAnimationFrame(d.raf);
      kalemYolu?.removeAttribute("data-kalem");
    };
  }, [veri]);

  return { resimRef, kalemRef };
}

type EtiketCizimi = {
  anahtar: string;
  metin: string;
  x: number;
  y: number;
  ok?: { x1: number; y1: number; x2: number; y2: number };
  renk: string;
  p: number;
};

function etiketleriYerlestir(parcalar: Parca<IllustrasyonResimAksiyonu>[], alan: Dikdortgen, sinir: Sinir, boyut: number): EtiketCizimi[] {
  const dolu: Sinir[] = [];
  const sonuc: EtiketCizimi[] = [];
  let sira = 0;
  parcalar.forEach((parca, pi) => {
    parca.aksiyon.etiketler?.forEach((e, ei) => {
      const ex = alan.x + (e.xYuzde / 100) * alan.w;
      const ey = alan.y + (e.yYuzde / 100) * alan.h;
      const yer = bosYereYerlestir(ex, ey, e.metin, boyut, "middle", sinir, dolu);
      dolu.push(yer.kutu);
      let ok: EtiketCizimi["ok"];
      if (e.hedefXYuzde !== undefined && e.hedefYYuzde !== undefined) {
        const hx = alan.x + (e.hedefXYuzde / 100) * alan.w;
        const hy = alan.y + (e.hedefYYuzde / 100) * alan.h;
        const k = yer.kutu;
        const bx = aralikta(hx, k.x0 - 4, k.x1 + 4);
        const by = hy < k.y0 ? k.y0 - 4 : hy > k.y1 ? k.y1 + 4 : (k.y0 + k.y1) / 2;
        if (Math.hypot(hx - bx, hy - by) > boyut * 0.8) ok = { x1: bx, y1: by, x2: hx, y2: hy };
      }
      sonuc.push({ anahtar: `${pi}-${ei}`, metin: e.metin, x: yer.x, y: yer.y, ok, renk: VURGU_RENKLERI[sira++ % VURGU_RENKLERI.length], p: parca.p });
    });
  });
  return sonuc;
}

export function IllustrasyonResimBlok({
  parcalar,
  tumAksiyonlar,
  kutu,
}: {
  parcalar: Parca<IllustrasyonResimAksiyonu>[];
  tumAksiyonlar: IllustrasyonResimAksiyonu[];
  kutu: Blok["kutu"];
}) {
  const tarif = tumAksiyonlar.find((a) => a.resimTarifi)?.resimTarifi;
  const { data: veri, error: hata } = useSWR(tarif ? ["illustrasyon-resim", tarif] : null, ([, t]) => resimVerisiAl(t), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });

  const alan = useMemo(() => resimAlani(kutu.w, kutu.h), [kutu.w, kutu.h]);
  const resimP = parcalar.find((x) => x.aksiyon.resimTarifi)?.p ?? (parcalar.length ? 1 : 0);
  const { resimRef, kalemRef } = useKalemAnimasyonu(veri, resimP, alan);

  const boyut = aralikta(kutu.w / 38, 14, 22);
  const sinir: Sinir = { x0: 4, y0: 4, x1: kutu.w - 4, y1: kutu.h - 4 };
  const etiketler = etiketleriYerlestir(parcalar, alan, sinir, boyut);

  return (
    <svg viewBox={`0 0 ${kutu.w} ${kutu.h}`} preserveAspectRatio="xMidYMid meet" overflow="hidden">
      {!veri && (
        <g>
          <rect x={alan.x} y={alan.y} width={alan.w} height={alan.h} rx={14} fill="none" stroke="#ced4da" strokeWidth={2} strokeDasharray="8 8" />
          <Yazi
            x={alan.x + alan.w / 2}
            y={alan.y + alan.h / 2}
            metin={hata ? "Resim şu an çizilemedi" : "Resim hazırlanıyor…"}
            boyut={boyut}
            renk="#868e96"
            hizala="middle"
            kalem={false}
            p={1}
          />
        </g>
      )}
      <image ref={resimRef} x={alan.x} y={alan.y} width={alan.w} height={alan.h} preserveAspectRatio="xMidYMid meet" />
      <path ref={kalemRef} d="M0 0" stroke="none" fill="none" />
      {etiketler.map((e) => {
        const yaziP = sinirla(e.p * 1.7);
        const okP = sinirla((e.p - 0.5) * 2.2);
        return (
          <g key={e.anahtar}>
            {e.ok && okP > 0 && <Ok {...e.ok} renk={e.renk} kalinlik={2} ucBoyutu={10} kaba seed={tohum(e.metin)} p={okP} />}
            <Yazi x={e.x} y={e.y} metin={e.metin} boyut={boyut} renk={e.renk} hizala="middle" kalin p={yaziP} />
          </g>
        );
      })}
    </svg>
  );
}
