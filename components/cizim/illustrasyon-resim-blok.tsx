"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import useSWR from "swr";
import { Ok, Yazi, VURGU_RENKLERI, aralikta, sinirla, yaziGenisligi, type Parca } from "@/components/cizim/ortak";
import { kalemVerisiHazirla, type KalemVerisi } from "@/lib/kalem-isleme";
import { resimAl, resimEtiketleri, resimHedefleriAl } from "@/lib/resim-onbellek";
import type { Blok } from "@/lib/ogretmen-cizim";
import type { IllustrasyonResimAksiyonu, ResimHedefi } from "@/lib/types";

const RESIM_ORANI = 768 / 512;
const MUREKKEP_SINIRI = 0.78;
const URL_ARALIGI_MS = 90;

type Dikdortgen = { x: number; y: number; w: number; h: number };

async function resimVerisiAl(tarif: string): Promise<KalemVerisi> {
  const dataURL = await resimAl(tarif);
  if (!dataURL) throw new Error("İllüstrasyon üretilemedi");
  return kalemVerisiHazirla(dataURL);
}

function resimAlani(w: number, h: number, oran: number, etiketli: boolean): Dikdortgen {
  const pay = Math.max(10, Math.min(w, h) * 0.04);
  const aw = w - (etiketli ? Math.max(pay, w * 0.21) : pay) * 2;
  const ah = h - pay * 2;
  const rw = Math.min(aw, ah * oran);
  const rh = rw / oran;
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
    const kalemYolu = kalemRef.current;
    const resimOgesi = resimRef.current;
    const d = { gosterilen: -1, hucre: 0, dolgu: 0, sonUrl: 0, raf: 0 };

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
      const p = sinirla(hedefRef.current);
      if (p !== d.gosterilen && (p === 0 || p === 1 || simdi - d.sonUrl >= URL_ARALIGI_MS)) {
        ciz(p);
        d.gosterilen = p;
        kalemGuncelle(p);
        resimOgesi?.setAttribute("href", tuval.toDataURL("image/png"));
        d.sonUrl = simdi;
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

function hedefGorunuyor(veri: KalemVerisi, hedef: ResimHedefi) {
  const x = (hedef.x / 100) * (veri.w - 1);
  const y = (hedef.y / 100) * (veri.h - 1);
  const pay = Math.max(2, Math.round(Math.min(veri.w, veri.h) * 0.018));
  const sol = Math.max(0, Math.floor(x - pay));
  const ust = Math.max(0, Math.floor(y - pay));
  const w = Math.min(veri.w - sol, pay * 2 + 1);
  const h = Math.min(veri.h - ust, pay * 2 + 1);
  return [veri.murekkep, veri.dolgu].some((tuval) => {
    const pikseller = tuval.getContext("2d")?.getImageData(sol, ust, w, h).data;
    return pikseller?.some((deger, i) => i % 4 === 3 && deger > 0);
  });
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
  const adlar = useMemo(() => resimEtiketleri(tumAksiyonlar), [tumAksiyonlar]);
  const { data: veri, error: hata } = useSWR(tarif ? ["illustrasyon-resim", tarif] : null, ([, t]) => resimVerisiAl(t), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });
  const { data: hedefler } = useSWR(tarif && adlar.length ? ["illustrasyon-hedefleri", tarif, adlar] : null,
    ([, t, etiketler]) => resimHedefleriAl(t, etiketler), { revalidateOnFocus: false, revalidateOnReconnect: false });
  const hedefHaritasi = useMemo(() => new Map(
    (hedefler ?? []).filter((hedef) => veri && hedefGorunuyor(veri, hedef)).map((hedef) => [hedef.metin, hedef]),
  ), [hedefler, veri]);

  const oran = veri ? veri.w / veri.h : RESIM_ORANI;
  const etiketli = adlar.length > 0;
  const alan = useMemo(() => resimAlani(kutu.w, kutu.h, oran, etiketli), [kutu.w, kutu.h, oran, etiketli]);
  const resimP = parcalar.find((x) => x.aksiyon.resimTarifi)?.p ?? (parcalar.length ? 1 : 0);
  const { resimRef, kalemRef } = useKalemAnimasyonu(veri, resimP, alan);

  const boyut = aralikta(kutu.w / 38, 14, 22);
  const klip = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ilerlemeler = new Map<string, number>();
  let sonEtiketler: string[] = [];
  for (const { aksiyon, p } of parcalar) {
    const metinler = (aksiyon.etiketler ?? []).map((e) => e.metin.trim());
    const etiketP = aksiyon.resimTarifi ? sinirla((p - 0.28) / 0.72) : p;
    if (metinler.length && etiketP > 0) sonEtiketler = metinler;
    for (const metin of metinler) ilerlemeler.set(metin, Math.max(ilerlemeler.get(metin) ?? 0, etiketP));
  }

  return (
    <svg viewBox={`0 0 ${kutu.w} ${kutu.h}`} preserveAspectRatio="xMidYMid meet" overflow="hidden">
      <defs>
        <clipPath id={`${klip}-sol`}><rect x={0} y={0} width={alan.x - 4} height={kutu.h} /></clipPath>
        <clipPath id={`${klip}-sag`}><rect x={alan.x + alan.w + 4} y={0} width={kutu.w - alan.x - alan.w - 4} height={kutu.h} /></clipPath>
      </defs>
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
      {adlar.map((metin, i) => {
        const p = ilerlemeler.get(metin) ?? 0;
        if (p <= 0) return null;
        const sol = i % 2 === 0;
        const adet = sol ? Math.ceil(adlar.length / 2) : Math.floor(adlar.length / 2);
        const aralik = kutu.h / (adet + 1);
        const icKenar = sol ? alan.x : alan.x + alan.w;
        const x = icKenar + (sol ? -16 : 16);
        const y = (Math.floor(i / 2) + 1) * aralik;
        const metinAlani = (sol ? x : kutu.w - x) - 8;
        const font = Math.min(boyut, aralik * 0.72, metinAlani / Math.max(1, yaziGenisligi(metin, 1)));
        const renk = VURGU_RENKLERI[i % VURGU_RENKLERI.length];
        const hedef = hedefHaritasi.get(metin);
        const okP = sinirla((p - 0.4) / 0.6);
        return (
          <g key={metin}>
            {hedef && sonEtiketler.includes(metin) && okP > 0 && (
              <Ok x1={icKenar + (sol ? -8 : 8)} y1={y - font * 0.28}
                x2={alan.x + (hedef.x / 100) * alan.w} y2={alan.y + (hedef.y / 100) * alan.h}
                renk={renk} kalinlik={1.8} ucBoyutu={9} p={okP} />
            )}
            <g clipPath={`url(#${klip}-${sol ? "sol" : "sag"})`}>
              <Yazi x={x} y={y} metin={metin} boyut={font} renk={renk} hizala={sol ? "end" : "start"} kalin p={sinirla(p * 1.7)} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
