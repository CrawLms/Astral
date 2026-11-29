"use client";

import type { ReactNode } from "react";
import type { Drawable, Options } from "roughjs/bin/core";
import {
  EL_YAZISI,
  aralikta,
  etiketNormal,
  gen,
  kesisir,
  tohum,
  yaziGenisligi,
  yaziSol,
  type Akis,
  type Hizalama,
  type Sinir,
} from "@/components/cizim/ortak";
import { ikonSvgYollari } from "@/components/cizim/ikonlar";
import { duzYaziyaCevir } from "@/lib/metin-temizle";

const RENK_DESENI = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i;
const DONUSUM_DESENI = /^[a-z0-9\s(),.\-]+$/i;
const YOL_DESENI = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,\-eE]+$/;

export type HareketTuru = "kay" | "gidipgel" | "yol" | "don" | "salin" | "nabiz";
export type Ivme = "sabit" | "hizlan" | "yavasla" | "yumusak";

export type Canlandirma = {
  tur: HareketTuru;
  dx: number;
  dy: number;
  yol?: string;
  yolSinir: Sinir | null;
  merkez?: [number, number];
  aci: number;
  sure: number;
  gecikme: number;
  tekrar: boolean;
  ivme: Ivme;
  yonelim: boolean;
  yon: 1 | -1;
};

export type GrupHareketi = { spec: Canlandirma; grup: number };

const VARSAYILAN_SURE: Record<HareketTuru, number> = { kay: 2.5, gidipgel: 1.6, yol: 3, don: 4, salin: 2, nabiz: 1.2 };

function animOku(el: Element): { hareket?: Canlandirma; akis?: Akis } | null {
  const tur = el.getAttribute("data-anim")?.trim().toLowerCase();
  if (!tur) return null;
  const deger = (ad: string, v: number, min: number, max: number) => {
    const n = parseFloat(el.getAttribute(ad) ?? "");
    return aralikta(Number.isFinite(n) ? n : v, min, max);
  };
  const yon = el.getAttribute("data-yon")?.trim() === "-1" ? -1 : 1;
  const gecikme = deger("data-gecikme", 0, 0, 10);
  if (tur === "akis") return { akis: { sure: deger("data-sure", 1, 0.2, 10), yon, gecikme } };
  if (!(tur in VARSAYILAN_SURE)) return null;
  const t = tur as HareketTuru;
  const dx = deger("data-dx", 0, -2000, 2000);
  const dy = deger("data-dy", 0, -2000, 2000);
  if ((t === "kay" || t === "gidipgel") && !dx && !dy) return null;
  const yolHam = el.getAttribute("data-yol")?.trim() ?? "";
  const yol = yolHam && yolHam.length < 2000 && YOL_DESENI.test(yolHam) ? yolHam : undefined;
  if (t === "yol" && !yol) return null;
  const m = (el.getAttribute("data-merkez") ?? "").split(/[\s,]+/).filter(Boolean).map(Number);
  const ivme = el.getAttribute("data-ivme")?.trim();
  return {
    hareket: {
      tur: t,
      dx,
      dy,
      yol,
      yolSinir: yol ? cizimSiniri(gen.path(yol, { roughness: 0 })) : null,
      merkez: m.length === 2 && m.every(Number.isFinite) ? [m[0], m[1]] : undefined,
      aci: deger("data-aci", 25, 1, 90),
      sure: deger("data-sure", VARSAYILAN_SURE[t], 0.3, 20),
      gecikme,
      tekrar: el.getAttribute("data-tekrar")?.trim() !== "1",
      ivme: ivme === "sabit" || ivme === "hizlan" || ivme === "yavasla" ? ivme : "yumusak",
      yonelim: el.getAttribute("data-yonelim")?.trim() === "evet",
      yon,
    },
  };
}

type MarkerSekil =
  | { tur: "path"; d: string; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "polygon"; points: string; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "polyline"; points: string; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "rect"; x: number; y: number; width: number; height: number; rx?: number; ry?: number; fill?: string; stroke?: string; strokeWidth?: number }
  | { tur: "line"; x1: number; y1: number; x2: number; y2: number; stroke?: string; strokeWidth?: number };

export type MarkerTanimi = {
  id: string;
  viewBox: string;
  refX: number;
  refY: number;
  markerWidth: number;
  markerHeight: number;
  orient: string;
  markerUnits: "strokeWidth" | "userSpaceOnUse";
  sekiller: MarkerSekil[];
};

// Etiket kutusunun yazıya göre yeniden boyutlandırılabilmesi için dikdörtgenin özgün ölçüleri ve çizim seçenekleri saklanır.
type Dikdortgen = { x: number; y: number; w: number; h: number; rx: number; ry: number; secenek: Options };

const MARKER_ID_DESENI = /^[a-zA-Z_][\w:-]*$/;
const MARKER_URL_DESENI = /^url\(\s*#([a-zA-Z_][\w:-]*)\s*\)$/;

export type DiyagramOgesi =
  | {
      tur: "sekil";
      cizim: Drawable;
      donusum?: string;
      kapali: boolean;
      kesikli: boolean;
      sinir: Sinir | null;
      hareket?: GrupHareketi;
      akis?: Akis;
      renk: string;
      kalinlik: number;
      dolguOpaklik: number;
      konturOpaklik: number;
      markerYol?: string;
      markerDonusum?: string;
      markerStart?: string;
      markerEnd?: string;
      markerMid?: string;
      dikdortgen?: Dikdortgen;
    }
  | {
      tur: "yazi";
      x: number;
      y: number;
      ozgunY: number;
      metin: string;
      boyut: number;
      ozgunBoyut: number;
      renk: string;
      kalin: boolean;
      opaklik: number;
      hizala: Hizalama;
      donusum?: string;
      hareket?: GrupHareketi;
    };

const birlestir = (a: Sinir, b: Sinir): Sinir => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

function ogeSiniri(o: DiyagramOgesi): Sinir | null {
  return o.tur === "yazi" ? yaziSiniri(o) : o.sinir;
}

export function grupSinirlari(ogeler: DiyagramOgesi[]) {
  const m = new Map<number, Sinir>();
  for (const o of ogeler) {
    const s = o.hareket ? ogeSiniri(o) : null;
    if (!o.hareket || !s) continue;
    const onceki = m.get(o.hareket.grup);
    m.set(o.hareket.grup, onceki ? birlestir(onceki, s) : s);
  }
  return m;
}

export function hareketMerkezi(h: Canlandirma, s: Sinir): [number, number] {
  if (h.merkez) return h.merkez;
  const cx = (s.x0 + s.x1) / 2;
  return h.tur === "salin" ? [cx, s.y0] : [cx, (s.y0 + s.y1) / 2];
}

function dondur(x: number, y: number, mx: number, my: number, derece: number): [number, number] {
  const r = (derece * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [mx + (x - mx) * c - (y - my) * s, my + (x - mx) * s + (y - my) * c];
}

function hareketKapsami(s: Sinir, h: Canlandirma, [mx, my]: [number, number]): Sinir {
  const koseler: [number, number][] = [
    [s.x0, s.y0],
    [s.x1, s.y0],
    [s.x0, s.y1],
    [s.x1, s.y1],
  ];
  const noktalardan = (n: [number, number][]) => n.reduce<Sinir>((a, [x, y]) => birlestir(a, { x0: x, y0: y, x1: x, y1: y }), s);
  switch (h.tur) {
    case "kay":
    case "gidipgel":
      return birlestir(s, { x0: s.x0 + h.dx, y0: s.y0 + h.dy, x1: s.x1 + h.dx, y1: s.y1 + h.dy });
    case "yol":
      return h.yolSinir
        ? birlestir(s, { x0: s.x0 + h.yolSinir.x0, y0: s.y0 + h.yolSinir.y0, x1: s.x1 + h.yolSinir.x1, y1: s.y1 + h.yolSinir.y1 })
        : s;
    case "nabiz":
      return noktalardan(koseler.map(([x, y]) => [mx + (x - mx) * 1.15, my + (y - my) * 1.15]));
    case "don": {
      const r = Math.max(...koseler.map(([x, y]) => Math.hypot(x - mx, y - my)));
      return birlestir(s, { x0: mx - r, y0: my - r, x1: mx + r, y1: my + r });
    }
    case "salin":
      return noktalardan(koseler.flatMap(([x, y]) => [dondur(x, y, mx, my, h.aci), dondur(x, y, mx, my, -h.aci)]));
  }
}

type Matris = [number, number, number, number, number, number];

const carp = (m: Matris, n: Matris): Matris => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

function donusumMatrisi(metin: string): Matris | null {
  const desen = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/gi;
  let m: Matris = [1, 0, 0, 1, 0, 0];
  let bulundu = false;
  for (let e = desen.exec(metin); e; e = desen.exec(metin)) {
    bulundu = true;
    const a = e[2].split(/[\s,]+/).filter(Boolean).map(Number);
    if (a.some((v) => !Number.isFinite(v))) return null;
    const derece = ((a[0] ?? 0) * Math.PI) / 180;
    let n: Matris;
    switch (e[1].toLowerCase()) {
      case "matrix":
        if (a.length !== 6) return null;
        n = a as Matris;
        break;
      case "translate":
        n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
        break;
      case "scale":
        n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
        break;
      case "rotate":
        n = [Math.cos(derece), Math.sin(derece), -Math.sin(derece), Math.cos(derece), 0, 0];
        if (a.length === 3) n = carp(carp([1, 0, 0, 1, a[1], a[2]], n), [1, 0, 0, 1, -a[1], -a[2]]);
        break;
      case "skewx":
        n = [1, 0, Math.tan(derece), 1, 0, 0];
        break;
      default:
        n = [1, Math.tan(derece), 0, 1, 0, 0];
    }
    m = carp(m, n);
  }
  return bulundu ? m : null;
}

function cizimDonustur(c: Drawable, m: Matris): Drawable {
  return {
    ...c,
    sets: c.sets.map((set) => ({
      ...set,
      ops: set.ops.map((op) => ({
        ...op,
        data: op.data.map((v, i) => (i % 2 === 0 ? m[0] * v + m[2] * op.data[i + 1] + m[4] : m[1] * op.data[i - 1] + m[3] * v + m[5])),
      })),
    })),
  };
}

export const VARSAYILAN_VB = "0 0 800 460";

export function cizimSiniri(c: Drawable): Sinir | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const set of c.sets) {
    for (const op of set.ops) {
      for (let i = 0; i + 1 < op.data.length; i += 2) {
        const x = op.data[i];
        const y = op.data[i + 1];
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

function yaziSiniri(o: Extract<DiyagramOgesi, { tur: "yazi" }>): Sinir {
  const w = yaziGenisligi(o.metin, o.boyut);
  const x0 = yaziSol(o.x, w, o.hizala);
  return { x0, y0: o.y - o.boyut * 0.9, x1: x0 + w, y1: o.y + o.boyut * 0.3 };
}

function viewBoxCoz(vb: string) {
  const [x, y, w, h] = vb.split(/[\s,]+/).map(Number);
  return { x, y, w, h };
}

function sinirIcindeMi(ic: Sinir, dis: Sinir) {
  const icx = (ic.x0 + ic.x1) / 2;
  const icy = (ic.y0 + ic.y1) / 2;
  return icx > dis.x0 && icx < dis.x1 && icy > dis.y0 && icy < dis.y1;
}

function diyagramDuzenle(parcalar: DiyagramOgesi[][], viewBox: string): string {
  const vb = viewBoxCoz(viewBox);
  const grupAnahtari = (li: number, o: DiyagramOgesi) => (o.hareket ? `${li}:${o.hareket.grup}` : "");
  const sekiller = parcalar
    .flatMap((liste, li) =>
      liste
        .filter((o): o is Extract<DiyagramOgesi, { tur: "sekil" }> => o.tur === "sekil" && o.kapali && !o.donusum && Boolean(o.sinir))
        .map((o) => ({ s: o.sinir as Sinir, g: grupAnahtari(li, o) })),
    )
    .filter(({ s }) => s.x1 - s.x0 < vb.w * 0.65 && s.y1 - s.y0 < vb.h * 0.7);
  const etiketler = parcalar.flatMap((liste, li) =>
    liste
      .filter((o): o is Extract<DiyagramOgesi, { tur: "yazi" }> => o.tur === "yazi" && !o.donusum)
      .map((t) => ({ t, g: grupAnahtari(li, t) })),
  );

  for (const { t } of etiketler) t.y = t.ozgunY;

  const yerlesenSinirlar: Sinir[] = [];
  for (const { t, g } of etiketler) {
    const grupSekilleri = sekiller.filter((x) => x.g === g).map((x) => x.s);
    const basSinir = yaziSiniri(t);
    const carpisiyor = (kutu: Sinir) =>
      yerlesenSinirlar.some((d) => kesisir(d, kutu)) ||
      grupSekilleri.some((s) => kesisir(kutu, s) && !sinirIcindeMi(kutu, s));

    if (carpisiyor(basSinir)) {
      const adayYler = new Set<number>();
      for (const s of grupSekilleri) {
        if (kesisir(basSinir, s) && !sinirIcindeMi(basSinir, s)) {
          const sOrtaY = (s.y0 + s.y1) / 2;
          const bOrtaY = (basSinir.y0 + basSinir.y1) / 2;
          adayYler.add(bOrtaY >= sOrtaY ? s.y1 + 6 + t.boyut * 0.9 : s.y0 - 6 - t.boyut * 0.3);
        }
      }
      for (const kat of [1.15, -1.15, 2.3, -2.3, 3.5, -3.5]) adayYler.add(t.ozgunY + kat * t.boyut);
      for (const adayY of adayYler) {
        const adayKutu = yaziSiniri({ ...t, y: adayY });
        if (!carpisiyor(adayKutu)) {
          t.y = adayY;
          break;
        }
      }
    }
    yerlesenSinirlar.push(yaziSiniri(t));
  }

  const donusumluVar = parcalar.flat().some((o) => o.donusum);
  let x0 = donusumluVar ? vb.x : Infinity;
  let y0 = donusumluVar ? vb.y : Infinity;
  let x1 = donusumluVar ? vb.x + vb.w : -Infinity;
  let y1 = donusumluVar ? vb.y + vb.h : -Infinity;
  for (const liste of parcalar) {
    const gruplar = grupSinirlari(liste);
    for (const o of liste) {
      if (o.donusum) continue;
      let s = ogeSiniri(o);
      if (!s) continue;
      if (o.hareket) s = hareketKapsami(s, o.hareket.spec, hareketMerkezi(o.hareket.spec, gruplar.get(o.hareket.grup) ?? s));
      x0 = Math.min(x0, s.x0 - 24);
      y0 = Math.min(y0, s.y0 - 24);
      x1 = Math.max(x1, s.x1 + 24);
      y1 = Math.max(y1, s.y1 + 24);
    }
  }
  if (!Number.isFinite(x0)) return viewBox;
  return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
}

function markerRenkAl(el: Element, ad: string): string | undefined {
  const r = el.getAttribute(ad)?.trim();
  if (!r) return undefined;
  if (r === "context-stroke" || r === "context-fill" || r === "none" || r === "transparent" || RENK_DESENI.test(r)) return r;
  return undefined;
}

function markerleriOku(kok: Element): MarkerTanimi[] {
  const liste: MarkerTanimi[] = [];
  const sayi = (el: Element, ad: string, v = 0) => {
    const n = parseFloat(el.getAttribute(ad) ?? "");
    return Number.isFinite(n) ? n : v;
  };
  const noktalarMetni = (el: Element) =>
    (el.getAttribute("points") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .reduce<[number, number][]>((acc, v, i, a) => (i % 2 === 0 && Number.isFinite(v) && Number.isFinite(a[i + 1]) ? [...acc, [v, a[i + 1]]] : acc), [])
      .map(([x, y]) => `${x} ${y}`)
      .join(" ");

  const sekilTopla = (kap: Element, out: MarkerSekil[]) => {
    for (const cocuk of Array.from(kap.children)) {
      if (out.length >= 16) break;
      const ad = cocuk.nodeName.toLowerCase();
      if (ad === "g") {
        sekilTopla(cocuk, out);
        continue;
      }
      const fill = markerRenkAl(cocuk, "fill");
      const stroke = markerRenkAl(cocuk, "stroke");
      const sw = cocuk.hasAttribute("stroke-width") ? aralikta(sayi(cocuk, "stroke-width", 1.5), 0.5, 6) : undefined;
      if (ad === "path") {
        const d = cocuk.getAttribute("d")?.trim() ?? "";
        if (d && d.length < 2000 && YOL_DESENI.test(d)) out.push({ tur: "path", d, fill, stroke, strokeWidth: sw });
      } else if (ad === "polygon" || ad === "polyline") {
        const pts = noktalarMetni(cocuk);
        if (pts) out.push({ tur: ad, points: pts, fill, stroke, strokeWidth: sw });
      } else if (ad === "circle") {
        out.push({ tur: "circle", cx: sayi(cocuk, "cx"), cy: sayi(cocuk, "cy"), r: aralikta(sayi(cocuk, "r", 3), 0.5, 50), fill, stroke, strokeWidth: sw });
      } else if (ad === "ellipse") {
        out.push({
          tur: "ellipse",
          cx: sayi(cocuk, "cx"),
          cy: sayi(cocuk, "cy"),
          rx: aralikta(sayi(cocuk, "rx", 3), 0.5, 50),
          ry: aralikta(sayi(cocuk, "ry", 3), 0.5, 50),
          fill,
          stroke,
          strokeWidth: sw,
        });
      } else if (ad === "rect") {
        out.push({
          tur: "rect",
          x: sayi(cocuk, "x"),
          y: sayi(cocuk, "y"),
          width: aralikta(sayi(cocuk, "width", 6), 0.5, 100),
          height: aralikta(sayi(cocuk, "height", 6), 0.5, 100),
          rx: cocuk.hasAttribute("rx") ? sayi(cocuk, "rx") : undefined,
          ry: cocuk.hasAttribute("ry") ? sayi(cocuk, "ry") : undefined,
          fill,
          stroke,
          strokeWidth: sw,
        });
      } else if (ad === "line") {
        out.push({
          tur: "line",
          x1: sayi(cocuk, "x1"),
          y1: sayi(cocuk, "y1"),
          x2: sayi(cocuk, "x2"),
          y2: sayi(cocuk, "y2"),
          stroke,
          strokeWidth: sw,
        });
      }
    }
  };

  for (const el of Array.from(kok.querySelectorAll("defs marker, marker"))) {
    if (liste.length >= 24) break;
    const id = el.getAttribute("id")?.trim() ?? "";
    if (!MARKER_ID_DESENI.test(id)) continue;
    const vbHam = el.getAttribute("viewBox")?.trim() ?? "";
    const vbGecerli = /^-?[\d.]+([\s,]+-?[\d.]+){3}$/.test(vbHam) && viewBoxCoz(vbHam).w > 0 && viewBoxCoz(vbHam).h > 0;
    const orientHam = el.getAttribute("orient")?.trim() ?? "auto";
    const orient =
      orientHam === "auto" || orientHam === "auto-start-reverse" || /^-?\d+(?:\.\d+)?$/.test(orientHam) ? orientHam : "auto";
    const markerUnits = el.getAttribute("markerUnits")?.trim() === "userSpaceOnUse" ? "userSpaceOnUse" : "strokeWidth";
    const sekiller: MarkerSekil[] = [];
    sekilTopla(el, sekiller);
    if (!sekiller.length) continue;
    liste.push({
      id,
      viewBox: vbGecerli ? vbHam : "0 0 10 10",
      refX: sayi(el, "refX", 0),
      refY: sayi(el, "refY", 0),
      markerWidth: aralikta(sayi(el, "markerWidth", 6), 1, 40),
      markerHeight: aralikta(sayi(el, "markerHeight", 6), 1, 40),
      orient,
      markerUnits,
      sekiller,
    });
  }
  return liste;
}

function markerIdAl(el: Element, ad: string): string | undefined {
  const ham = el.getAttribute(ad)?.trim() ?? "";
  const eslesme = ham.match(MARKER_URL_DESENI);
  return eslesme ? eslesme[1] : undefined;
}

export function markerSekliCiz(s: MarkerSekil, key: number): ReactNode {
  switch (s.tur) {
    case "path":
      return <path key={key} d={s.d} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "polygon":
      return <polygon key={key} points={s.points} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "polyline":
      return <polyline key={key} points={s.points} fill={s.fill ?? "none"} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "circle":
      return <circle key={key} cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "ellipse":
      return <ellipse key={key} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "rect":
      return <rect key={key} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} ry={s.ry} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
    case "line":
      return <line key={key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.stroke} strokeWidth={s.strokeWidth} />;
  }
}

const STIL_ADLARI = [
  "fill",
  "stroke",
  "stroke-width",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stroke-dasharray",
  "font-size",
  "font-weight",
  "text-anchor",
  "display",
  "visibility",
  "stop-color",
] as const;
type StilAdi = (typeof STIL_ADLARI)[number];
type Stil = Partial<Record<StilAdi, string>>;
type StilKurali = { secici: string; stil: Stil };

const STIL_KUMESI = new Set<string>(STIL_ADLARI);
const BASIT_SECICI = /^([a-z]+)?((?:[.#][\w-]+)*)$/i;

function stilMetniCoz(metin: string): Stil {
  const stil: Stil = {};
  for (const bildirim of metin.split(";")) {
    const i = bildirim.indexOf(":");
    if (i < 0) continue;
    const ad = bildirim.slice(0, i).trim().toLowerCase();
    const deger = bildirim.slice(i + 1).replace(/!important/i, "").trim();
    if (STIL_KUMESI.has(ad) && deger && deger.length < 120) stil[ad as StilAdi] = deger;
  }
  return stil;
}

// Astra bazen <style> içinde sınıf kuralları yazar; yalnızca basit seçicileri (etiket, .sınıf, #kimlik) ve izinli özellikleri okuruz.
function stilSayfasiCoz(kok: Element): StilKurali[] {
  const kurallar: StilKurali[] = [];
  for (const st of Array.from(kok.querySelectorAll("style"))) {
    const css = (st.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, "").slice(0, 20_000);
    for (const eslesme of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const stil = stilMetniCoz(eslesme[2]);
      if (!Object.keys(stil).length) continue;
      for (const secici of eslesme[1].split(",")) {
        const s = secici.trim();
        if (s && BASIT_SECICI.test(s) && kurallar.length < 300) kurallar.push({ secici: s, stil });
      }
    }
  }
  return kurallar;
}

function seciciEslesir(el: Element, secici: string): boolean {
  const m = secici.match(BASIT_SECICI);
  if (!m) return false;
  if (m[1] && m[1].toLowerCase() !== el.nodeName.toLowerCase()) return false;
  const siniflar = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  for (const parca of m[2].match(/[.#][\w-]+/g) ?? []) {
    if (parca[0] === "." && !siniflar.includes(parca.slice(1))) return false;
    if (parca[0] === "#" && el.getAttribute("id") !== parca.slice(1)) return false;
  }
  return Boolean(m[1] || m[2]);
}

// SVG önceliği: satır içi style > CSS kuralı > sunum niteliği (fill='...').
function stilAl(el: Element, kurallar: StilKurali[]): Stil {
  const stil: Stil = {};
  for (const ad of STIL_ADLARI) {
    const v = el.getAttribute(ad)?.trim();
    if (v) stil[ad] = v;
  }
  for (const k of kurallar) if (seciciEslesir(el, k.secici)) Object.assign(stil, k.stil);
  const satirIci = el.getAttribute("style");
  if (satirIci) Object.assign(stil, stilMetniCoz(satirIci));
  return stil;
}

type Gradyanlar = Map<string, string>;

function gradyanlariOku(kok: Element, kurallar: StilKurali[]): Gradyanlar {
  const durakRenkleri = new Map<string, string[]>();
  const baglar = new Map<string, string>();
  for (const g of Array.from(kok.querySelectorAll("linearGradient, radialGradient"))) {
    const id = g.getAttribute("id")?.trim();
    if (!id) continue;
    const renkler = Array.from(g.querySelectorAll("stop"))
      .map((s) => stilAl(s, kurallar)["stop-color"]?.trim())
      .filter((r): r is string => Boolean(r && RENK_DESENI.test(r)));
    durakRenkleri.set(id, renkler);
    const href = (g.getAttribute("href") ?? g.getAttribute("xlink:href") ?? "").trim();
    if (href.startsWith("#")) baglar.set(id, href.slice(1));
  }
  const sonuc: Gradyanlar = new Map();
  for (const id of durakRenkleri.keys()) {
    let renkler = durakRenkleri.get(id) ?? [];
    for (let hedef = baglar.get(id), adim = 0; !renkler.length && hedef && adim < 4; hedef = baglar.get(hedef), adim++) {
      renkler = durakRenkleri.get(hedef) ?? [];
    }
    // El çizimi tek renk dolgu kullanır; gradyanın orta tonu en doğal yaklaşımdır.
    if (renkler.length) sonuc.set(id, renkler[Math.floor((renkler.length - 1) / 2)]);
  }
  return sonuc;
}

const YOK = "none";

function renkCozumle(ham: string | undefined, gradyanlar: Gradyanlar): string | undefined {
  const r = ham?.trim();
  if (!r) return undefined;
  if (r === "none" || r === "transparent") return YOK;
  if (r.toLowerCase() === "currentcolor") return "#1e1e1e";
  const url = r.match(/^url\(\s*['"]?#([\w:-]+)['"]?\s*\)/);
  if (url) return gradyanlar.get(url[1]) ?? YOK;
  return RENK_DESENI.test(r) ? r : undefined;
}

function sayiCoz(ham: string | undefined, yedek?: number): number | undefined {
  const n = parseFloat(ham ?? "");
  return Number.isFinite(n) ? n : yedek;
}

const opaklikCoz = (ham: string | undefined) => {
  const t = ham?.trim();
  if (!t) return 1;
  const n = parseFloat(t);
  if (!Number.isFinite(n)) return 1;
  return aralikta(t.endsWith("%") ? n / 100 : n, 0, 1);
};

const kalinMi = (w: string | undefined) => {
  const t = w?.trim().toLowerCase();
  return t === "bold" || t === "bolder" || (Number(t) || 0) >= 600;
};

const DOLGU_STILLERI: Record<string, NonNullable<Options["fillStyle"]>> = {
  tarama: "hachure",
  capraz: "cross-hatch",
  nokta: "dots",
  zikzak: "zigzag",
};

type Miras = {
  donusum: string;
  stroke?: string;
  fill?: string;
  strokeWidth?: number;
  fillOpaklik: number;
  konturOpaklik: number;
  opaklik: number;
  kesikli: boolean;
  fontSize?: number;
  kalin: boolean;
  hizala?: Hizalama;
  dolguStili?: Options["fillStyle"];
  hareket?: GrupHareketi;
  akis?: Akis;
  useDerinligi: number;
};

const ATLANANLAR = new Set([
  "defs",
  "style",
  "title",
  "desc",
  "metadata",
  "marker",
  "clippath",
  "mask",
  "lineargradient",
  "radialgradient",
  "pattern",
  "symbol",
  "filter",
  "script",
  "foreignobject",
  "image",
]);
const KAPSAYICILAR = new Set(["g", "a", "switch", "svg"]);
const SEKILLER = new Set(["path", "circle", "ellipse", "rect", "line", "polyline", "polygon"]);

export const MAKS_OGE = 400;
const MAKS_YOL = 12_000;
const MAKS_YAZI = 120;

function yuvarlakDikdortgen(x: number, y: number, w: number, h: number, rx: number, ry: number) {
  return `M${x + rx} ${y} H${x + w - rx} A${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V${y + h - ry} A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H${x + rx} A${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V${y + ry} A${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`;
}

function dikdortgenCiz({ x, y, w, h, rx, ry, secenek }: Dikdortgen): Drawable {
  return rx > 0.5 && ry > 0.5 ? gen.path(yuvarlakDikdortgen(x, y, w, h, rx, ry), secenek) : gen.rectangle(x, y, w, h, secenek);
}

// Küçük ayrıntılar (göz, perçin, doku çizgisi) pürüzle bozulmasın; büyük şekiller el çizimi karakterini korusun.
function purluluk(boyut: number): Pick<Options, "roughness" | "bowing" | "maxRandomnessOffset"> {
  if (boyut < 28) return { roughness: 0, bowing: 0, maxRandomnessOffset: 0 };
  if (boyut < 90) return { roughness: 0.12, bowing: 0.12, maxRandomnessOffset: 1 };
  return { roughness: 0.22, bowing: 0.22, maxRandomnessOffset: 1.6 };
}

function svgBelgesiAc(svg: string): { belge: Document; kok: Element } | null {
  const xml = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (xml.documentElement.nodeName.toLowerCase() === "svg" && !xml.querySelector("parsererror")) return { belge: xml, kok: xml.documentElement };
  // Model bazen bir </g> kapatmayı unutuyor ya da çıplak '&' yazıyor; katı XML çözümleyici o zaman bütün katmanı
  // boş bırakır. HTML çözümleyici aynı SVG'yi tarayıcının sayfada yaptığı gibi hoşgörüyle onarır.
  const html = new DOMParser().parseFromString(`<!doctype html><body>${svg}</body>`, "text/html");
  const kok = html.querySelector("svg");
  return kok ? { belge: html, kok } : null;
}

// oncekiKatmanlar: aynı bloğun önceki katmanlarında çizilmiş ögelerin imzaları. Model sonraki katmanda önceki
// parçaları birebir tekrar ettiğinde onlar ikinci kez çizilmez (çift kontur, kayan kopya etiket oluşmaz).
export function diyagramCoz(
  svg: string,
  anahtar: string,
  oncekiKatmanlar?: Set<string>,
): { viewBox: string; ogeler: DiyagramOgesi[]; markerler: MarkerTanimi[] } {
  const buKatman = new Set<string>();
  const cozulen = svgBelgesiAc(svg);
  if (!cozulen) return { viewBox: VARSAYILAN_VB, ogeler: [], markerler: [] };
  const { belge, kok } = cozulen;
  const vb = kok.getAttribute("viewBox")?.trim() ?? "";
  const viewBox = /^-?[\d.]+([\s,]+-?[\d.]+){3}$/.test(vb) && viewBoxCoz(vb).w > 0 && viewBoxCoz(vb).h > 0 ? vb : VARSAYILAN_VB;
  const markerler = markerleriOku(kok);
  const kurallar = stilSayfasiCoz(kok);
  const gradyanlar = gradyanlariOku(kok, kurallar);
  const kimlikler = new Map<string, Element>();
  for (const el of Array.from(kok.querySelectorAll("[id]"))) {
    const id = el.getAttribute("id");
    if (id && !kimlikler.has(id)) kimlikler.set(id, el);
  }
  const ogeler: DiyagramOgesi[] = [];
  const sayi = (el: Element, ad: string, v = 0) => sayiCoz(el.getAttribute(ad) ?? undefined, v) ?? v;
  const noktalar = (el: Element) =>
    (el.getAttribute("points") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .reduce<[number, number][]>((acc, v, i, a) => (i % 2 === 0 && Number.isFinite(v) && Number.isFinite(a[i + 1]) ? [...acc, [v, a[i + 1]]] : acc), []);

  let grupSayaci = 0;

  // Belgede tanımlı olmayan '#ikon-gunes' gibi kimlikler hazır nesne kitaplığından üretilir; width/height boyutu,
  // fill ve stroke ana dolgu/kontur rengini belirler. Yollar açık renklerle yazılır ki <use> mirası onları bozmasın.
  const hazirIkon = (id: string, kullanan: Element): Element | undefined => {
    const ad = /^ikon[-_:](.+)$/i.exec(id)?.[1];
    const yollar = ad ? ikonSvgYollari(ad, kullanan.getAttribute("stroke") ?? undefined, kullanan.getAttribute("fill") ?? undefined) : null;
    if (!yollar) return undefined;
    const boyut = aralikta(sayi(kullanan, "width", sayi(kullanan, "height", 80)), 16, 600);
    const ns = "http://www.w3.org/2000/svg";
    const g = belge.createElementNS(ns, "g");
    g.setAttribute("transform", `scale(${boyut / 80})`);
    for (const y of yollar) {
      const p = belge.createElementNS(ns, "path");
      p.setAttribute("d", y.d);
      p.setAttribute("stroke", y.stroke);
      p.setAttribute("fill", y.fill);
      p.setAttribute("stroke-width", String(y.strokeWidth));
      p.setAttribute("stroke-opacity", "1");
      p.setAttribute("fill-opacity", String(y.fillOpacity ?? 1));
      p.setAttribute("stroke-dasharray", y.kesikli ? "6 6" : "0");
      g.appendChild(p);
    }
    return g;
  };

  const mirasHesapla = (el: Element, ust: Miras, ekDonusum = ""): Miras | null => {
    const stil = stilAl(el, kurallar);
    if (stil.display?.trim() === "none" || stil.visibility?.trim() === "hidden") return null;
    const t = el.getAttribute("transform")?.trim();
    const anim = animOku(el);
    const dolguStili = DOLGU_STILLERI[el.getAttribute("data-dolgu")?.trim().toLowerCase() ?? ""];
    const hizalaHam = stil["text-anchor"]?.trim();
    const yaziBoyutu = sayiCoz(stil["font-size"]);
    const dash = stil["stroke-dasharray"]?.trim();
    return {
      donusum: [ust.donusum, ekDonusum, t && DONUSUM_DESENI.test(t) ? t : ""].filter(Boolean).join(" "),
      stroke: renkCozumle(stil.stroke, gradyanlar) ?? ust.stroke,
      fill: renkCozumle(stil.fill, gradyanlar) ?? ust.fill,
      strokeWidth: sayiCoz(stil["stroke-width"]) ?? ust.strokeWidth,
      fillOpaklik: stil["fill-opacity"] ? opaklikCoz(stil["fill-opacity"]) : ust.fillOpaklik,
      konturOpaklik: stil["stroke-opacity"] ? opaklikCoz(stil["stroke-opacity"]) : ust.konturOpaklik,
      opaklik: ust.opaklik * opaklikCoz(stil.opacity),
      kesikli: dash ? /^[\d.]+/.test(dash) && dash !== "0" : ust.kesikli,
      fontSize: yaziBoyutu && yaziBoyutu > 0 ? yaziBoyutu : ust.fontSize,
      kalin: stil["font-weight"] ? kalinMi(stil["font-weight"]) : ust.kalin,
      hizala: hizalaHam === "middle" || hizalaHam === "end" || hizalaHam === "start" ? hizalaHam : ust.hizala,
      dolguStili: dolguStili ?? ust.dolguStili,
      hareket: ust.hareket ?? (anim?.hareket ? { spec: anim.hareket, grup: grupSayaci++ } : undefined),
      akis: anim?.akis ?? ust.akis,
      useDerinligi: ust.useDerinligi,
    };
  };

  const yaziEkle = (x: number, y: number, hamMetin: string, m: Miras) => {
    const metin = duzYaziyaCevir(hamMetin.trim()).replace(/\s+/g, " ").slice(0, MAKS_YAZI);
    if (!metin || m.opaklik <= 0.02) return;
    const matris = m.donusum ? donusumMatrisi(m.donusum) : null;
    let boyut = m.fontSize ?? 20;
    let yaziDonusumu = m.donusum || undefined;
    if (matris && Math.abs(matris[1]) < 1e-6 && Math.abs(matris[2]) < 1e-6) {
      x = matris[0] * x + matris[4];
      y = matris[3] * y + matris[5];
      boyut *= Math.abs(matris[3]);
      yaziDonusumu = undefined;
    }
    boyut = aralikta(boyut, 10, 56);
    const tekrar = ogeler.some((o) => o.tur === "yazi" && etiketNormal(o.metin) === etiketNormal(metin) && Math.hypot(o.x - x, o.y - y) < 60);
    if (tekrar) return;
    const renk = m.fill && m.fill !== YOK ? m.fill : "#1e1e1e";
    ogeler.push({
      tur: "yazi",
      x,
      y,
      ozgunY: y,
      metin,
      boyut,
      ozgunBoyut: boyut,
      renk,
      kalin: m.kalin,
      opaklik: m.opaklik * m.fillOpaklik,
      hizala: m.hizala ?? "start",
      donusum: yaziDonusumu,
      hareket: m.hareket,
    });
  };

  const yaziIsle = (el: Element, m: Miras) => {
    const x0 = sayi(el, "x");
    const y0 = sayi(el, "y");
    const tspanlar = Array.from(el.children).filter((c) => c.nodeName.toLowerCase() === "tspan");
    const konumlu = tspanlar.some((t) => t.hasAttribute("x") || t.hasAttribute("y") || t.hasAttribute("dy"));
    if (!konumlu) {
      // Satır içi tspan'lar (ör. tek kelimeyi kalın yapmak) tek satır olarak okunur; tamamı kalınsa yazı da kalın olur.
      const tumuKalin = tspanlar.length > 0 && tspanlar.every((t) => kalinMi(stilAl(t, kurallar)["font-weight"]));
      const yalnizTspan = tspanlar.length === 1 && el.textContent?.trim() === tspanlar[0].textContent?.trim();
      const tekTspanMirasi = yalnizTspan ? mirasHesapla(tspanlar[0], m) : null;
      yaziEkle(x0, y0, el.textContent ?? "", tekTspanMirasi ?? (tumuKalin ? { ...m, kalin: true } : m));
      return;
    }
    let x = x0;
    let y = y0;
    let bekleyen = "";
    for (const dugum of Array.from(el.childNodes)) {
      if (dugum.nodeType === 3) {
        bekleyen += dugum.textContent ?? "";
        continue;
      }
      if (dugum.nodeName.toLowerCase() !== "tspan") continue;
      if (bekleyen.trim()) yaziEkle(x, y, bekleyen, m);
      bekleyen = "";
      const t = dugum as Element;
      const tm = mirasHesapla(t, m);
      if (!tm) continue;
      const boyut = tm.fontSize ?? 20;
      const dyHam = t.getAttribute("dy")?.trim() ?? "";
      const dy = (sayiCoz(dyHam) ?? 0) * (dyHam.endsWith("em") ? boyut : 1);
      x = sayiCoz(t.getAttribute("x") ?? undefined) ?? x;
      y = (sayiCoz(t.getAttribute("y") ?? undefined) ?? y) + dy;
      yaziEkle(x, y, t.textContent ?? "", tm);
    }
    if (bekleyen.trim()) yaziEkle(x, y, bekleyen, m);
  };

  const sekilIsle = (el: Element, ad: string, m: Miras) => {
    const dolgu = m.fill && m.fill !== YOK ? m.fill : undefined;
    // SVG'de stroke verilmemiş dolgulu şekil konturlu değildir; dolgusuz ve konturu belirsiz şekil ise tahtada siyah kalemle çizilir.
    const kontur = m.stroke === YOK ? undefined : (m.stroke ?? (dolgu ? undefined : "#1e1e1e"));
    if (!dolgu && !kontur) return;
    const dolguOpaklik = m.opaklik * m.fillOpaklik;
    const konturOpaklik = m.opaklik * m.konturOpaklik;
    if ((!dolgu || dolguOpaklik <= 0.02) && (!kontur || konturOpaklik <= 0.02)) return;
    const kalinlik = aralikta(m.strokeWidth ?? 2.4, 0.6, 8);

    let yap: ((o: Options) => Drawable) | null = null;
    let boyut = 0;
    let markerYol: string | undefined;
    let dikdortgen: Omit<Dikdortgen, "secenek"> | undefined;
    if (ad === "line") {
      const [x1, y1, x2, y2] = [sayi(el, "x1"), sayi(el, "y1"), sayi(el, "x2"), sayi(el, "y2")];
      boyut = Math.hypot(x2 - x1, y2 - y1);
      yap = (o) => gen.line(x1, y1, x2, y2, o);
      markerYol = `M${x1} ${y1} L${x2} ${y2}`;
    } else if (ad === "rect") {
      const [x, y, w, h] = [sayi(el, "x"), sayi(el, "y"), sayi(el, "width"), sayi(el, "height")];
      if (w <= 0 || h <= 0) return;
      boyut = Math.max(w, h);
      const rxHam = sayiCoz(el.getAttribute("rx") ?? undefined);
      const ryHam = sayiCoz(el.getAttribute("ry") ?? undefined);
      const rx = aralikta(rxHam ?? ryHam ?? 0, 0, w / 2);
      const ry = aralikta(ryHam ?? rxHam ?? 0, 0, h / 2);
      yap = (o) => dikdortgenCiz({ x, y, w, h, rx, ry, secenek: o });
      dikdortgen = { x, y, w, h, rx, ry };
    } else if (ad === "circle") {
      const r = sayi(el, "r");
      if (r <= 0) return;
      boyut = r * 2;
      yap = (o) => gen.circle(sayi(el, "cx"), sayi(el, "cy"), r * 2, o);
    } else if (ad === "ellipse") {
      const rx = sayi(el, "rx");
      const ry = sayi(el, "ry", rx);
      if (rx <= 0 || ry <= 0) return;
      boyut = Math.max(rx, ry) * 2;
      yap = (o) => gen.ellipse(sayi(el, "cx"), sayi(el, "cy"), rx * 2, ry * 2, o);
    } else if (ad === "polyline" || ad === "polygon") {
      const pts = noktalar(el);
      if (pts.length < (ad === "polygon" ? 3 : 2)) return;
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      boyut = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (ad === "polyline") {
        yap = (o) => gen.linearPath(pts, o);
        markerYol = `M${pts[0][0]} ${pts[0][1]} ${pts.slice(1).map(([px, py]) => `L${px} ${py}`).join(" ")}`;
      } else {
        yap = (o) => gen.polygon(pts, o);
      }
    } else if (ad === "path") {
      const d = el.getAttribute("d")?.trim() ?? "";
      if (!d || d.length > MAKS_YOL || !YOL_DESENI.test(d)) return;
      const s = cizimSiniri(gen.path(d, { roughness: 0 }));
      boyut = s ? Math.max(s.x1 - s.x0, s.y1 - s.y0) : 0;
      yap = (o) => gen.path(d, o);
      markerYol = d;
    }
    if (!yap) return;

    const tarama = Boolean(dolgu && m.dolguStili && m.dolguStili !== "solid");
    const o: Options = {
      seed: tohum(`${anahtar}-${ogeler.length}`),
      ...purluluk(boyut),
      preserveVertices: true,
      disableMultiStroke: true,
      stroke: kontur ?? YOK,
      strokeWidth: kalinlik,
      fill: dolgu,
      fillStyle: tarama ? m.dolguStili : "solid",
      ...(tarama ? { hachureGap: aralikta(boyut / 14, 4, 9), fillWeight: Math.max(1, kalinlik * 0.55), hachureAngle: -41 } : {}),
    };
    const cizim = yap(o);
    const kapali = ad === "rect" || ad === "circle" || ad === "ellipse" || ad === "polygon";
    const markerStart = markerYol ? markerIdAl(el, "marker-start") : undefined;
    const markerEnd = markerYol ? markerIdAl(el, "marker-end") : undefined;
    const markerMid = markerYol ? markerIdAl(el, "marker-mid") : undefined;
    const markerVar = Boolean(markerStart || markerEnd || markerMid);
    const matris = m.donusum ? donusumMatrisi(m.donusum) : null;
    const sonCizim = matris ? cizimDonustur(cizim, matris) : cizim;
    const hamSinir = cizimSiniri(sonCizim);
    const sinir = hamSinir && markerVar ? { x0: hamSinir.x0 - 10, y0: hamSinir.y0 - 10, x1: hamSinir.x1 + 10, y1: hamSinir.y1 + 10 } : hamSinir;
    ogeler.push({
      tur: "sekil",
      cizim: sonCizim,
      donusum: matris ? undefined : m.donusum || undefined,
      kapali,
      kesikli: m.kesikli,
      sinir,
      hareket: m.hareket,
      akis: m.akis,
      renk: kontur ?? dolgu ?? "#1e1e1e",
      kalinlik,
      dolguOpaklik,
      konturOpaklik,
      markerYol: markerVar ? markerYol : undefined,
      markerDonusum: matris && markerVar && m.donusum ? m.donusum : undefined,
      markerStart,
      markerEnd,
      markerMid,
      dikdortgen: dikdortgen && !matris && !m.donusum ? { ...dikdortgen, secenek: o } : undefined,
    });
  };

  const isle = (el: Element, ust: Miras) => {
    if (ogeler.length >= MAKS_OGE) return;
    const ad = el.nodeName.toLowerCase();
    if (ATLANANLAR.has(ad)) return;
    if (ad === "use") {
      const href = (el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "").trim();
      const hedef = href.startsWith("#") ? (kimlikler.get(href.slice(1)) ?? hazirIkon(href.slice(1), el)) : undefined;
      if (!hedef || ust.useDerinligi >= 4 || hedef.contains(el)) return;
      const m = mirasHesapla(el, ust, `translate(${sayi(el, "x")} ${sayi(el, "y")})`);
      if (!m) return;
      const ic = { ...m, useDerinligi: ust.useDerinligi + 1 };
      if (hedef.nodeName.toLowerCase() === "symbol") gez(hedef, ic);
      else isle(hedef, ic);
      return;
    }
    const ekDonusum = ad === "svg" && el !== kok ? `translate(${sayi(el, "x")} ${sayi(el, "y")})` : "";
    const m = mirasHesapla(el, ust, ekDonusum);
    if (!m) return;
    if (KAPSAYICILAR.has(ad)) {
      gez(el, m);
      return;
    }
    if (ad !== "text" && !SEKILLER.has(ad)) return;
    const imza = `${m.donusum}|${el.outerHTML}`;
    if (oncekiKatmanlar?.has(imza)) return;
    buKatman.add(imza);
    if (ad === "text") yaziIsle(el, m);
    else sekilIsle(el, ad, m);
  };

  function gez(kap: Element, m: Miras) {
    for (const cocuk of Array.from(kap.children)) isle(cocuk, m);
  }

  const kokMirasi = mirasHesapla(kok, {
    donusum: "",
    fillOpaklik: 1,
    konturOpaklik: 1,
    opaklik: 1,
    kesikli: false,
    kalin: false,
    useDerinligi: 0,
  });
  if (kokMirasi) gez(kok, { ...kokMirasi, donusum: "" });
  for (const imza of buKatman) oncekiKatmanlar?.add(imza);
  // Öğretmen önce çizer, sonra yazar: sabit yazılar katmanın şekillerinden sonra çizilir ki hiçbir etiket bir şeklin
  // altında kaybolmasın. Hareketli gruplar bölünmez, çünkü tahta onları ardışık ögeler olarak canlandırır.
  const sabitYazi = (o: DiyagramOgesi) => o.tur === "yazi" && !o.hareket;
  return { viewBox, ogeler: [...ogeler.filter((o) => !sabitYazi(o)), ...ogeler.filter(sabitYazi)], markerler };
}

const DIYAGRAM_MAKS_OLCEK = 1.25;
// Yazı boyutları üç kademeye oturtulur: etiket, vurgu ve başlık; böylece tahtada hiyerarşi korunur ama karmaşa olmaz.
const YAZI_KADEMESI = { normal: 20, buyuk: 26, dev: 32 };
const kademe = (ekrandaki: number) => (ekrandaki >= 31 ? YAZI_KADEMESI.dev : ekrandaki >= 25 ? YAZI_KADEMESI.buyuk : YAZI_KADEMESI.normal);

export function katmanlariCoz(svgler: string[], blokId: string) {
  const gorulen = new Set<string>();
  return svgler.map((svg, i) => diyagramCoz(svg, `${blokId}-${i}`, gorulen));
}

// El yazısı fontu modelin tahmin ettiğinden geniştir ve yazılar kademeye büyütülür; vurgu/etiket kutusu yazıyı
// taşırmasın diye kutu, içindeki yazıların ölçülen genişliğine göre (yalnızca büyüyerek) yeniden çizilir.
function etiketKutulariniSigdir(liste: DiyagramOgesi[]) {
  const yazilar = liste.filter((o): o is Extract<DiyagramOgesi, { tur: "yazi" }> => o.tur === "yazi" && !o.donusum);
  for (const o of liste) {
    const d = o.tur === "sekil" ? o.dikdortgen : undefined;
    if (o.tur !== "sekil" || !d || d.h > 110 || d.w > 460) continue;
    const icindekiler = yazilar.filter((t) => {
      const ortaY = t.ozgunY - t.ozgunBoyut * 0.35;
      return t.hareket?.grup === o.hareket?.grup && t.x > d.x && t.x < d.x + d.w && ortaY > d.y && ortaY < d.y + d.h;
    });
    // Yazının çok üstünde yükseklikteki kutu bir etiket kutusu değil, içinde etiket olan bir nesnedir (bina, kap, tablo).
    const satirlar = icindekiler.reduce((t, y) => t + y.ozgunBoyut * 1.4, 0);
    if (!icindekiler.length || d.h > satirlar * 2 + 16) continue;
    const kapsam = icindekiler.map((t) => yaziSiniri({ ...t, y: t.ozgunY })).reduce(birlestir);
    const pay = Math.max(...icindekiler.map((t) => t.boyut)) * 0.45;
    const x0 = Math.min(d.x, kapsam.x0 - pay);
    const x1 = Math.max(d.x + d.w, kapsam.x1 + pay);
    const y0 = Math.min(d.y, kapsam.y0 - pay * 0.4);
    const y1 = Math.max(d.y + d.h, kapsam.y1 + pay * 0.4);
    const yeni = { ...d, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const ayni = Math.abs(yeni.w - d.w) < 0.5 && Math.abs(yeni.h - d.h) < 0.5;
    o.cizim = ayni ? dikdortgenCiz(d) : dikdortgenCiz(yeni);
    o.sinir = cizimSiniri(o.cizim);
  }
}

export function diyagramHazirla(parcalar: DiyagramOgesi[][], ilkViewBox: string, kutuW: number, kutuH: number) {
  const yazilar = parcalar.flat().filter((o): o is Extract<DiyagramOgesi, { tur: "yazi" }> => o.tur === "yazi");
  let viewBox = diyagramDuzenle(parcalar, ilkViewBox);
  for (let tur = 0; tur < 2; tur++) {
    const v = viewBoxCoz(viewBox);
    const olcek = Math.min(DIYAGRAM_MAKS_OLCEK, kutuW / v.w, kutuH / v.h);
    const kademeler = new Map<Extract<DiyagramOgesi, { tur: "yazi" }>, number>();
    for (const t of yazilar) {
      const k = kademe(t.ozgunBoyut * olcek);
      kademeler.set(t, k);
      t.boyut = k / olcek;
    }
    // Aynı satırdaki aynı kademeli etiketler eşit boyda olsun (ör. yan yana iki parça adı).
    const sirali = [...yazilar].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sirali.length; ) {
      let j = i + 1;
      while (j < sirali.length && sirali[j].y - sirali[i].y < 20) j++;
      const satir = sirali.slice(i, j);
      for (const k of new Set(satir.map((t) => kademeler.get(t)))) {
        const ayni = satir.filter((t) => kademeler.get(t) === k);
        const ortak = Math.min(...ayni.map((t) => t.boyut));
        for (const t of ayni) t.boyut = ortak;
      }
      i = j;
    }
    for (const liste of parcalar) etiketKutulariniSigdir(liste);
    viewBox = diyagramDuzenle(parcalar, ilkViewBox);
  }
  const v = viewBoxCoz(viewBox);
  if (Math.min(kutuW / v.w, kutuH / v.h) > DIYAGRAM_MAKS_OLCEK) {
    const w = kutuW / DIYAGRAM_MAKS_OLCEK;
    const h = kutuH / DIYAGRAM_MAKS_OLCEK;
    viewBox = `${v.x + v.w / 2 - w / 2} ${v.y} ${w} ${h}`;
  }
  return viewBox;
}

const kac = (m: string) => m.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function nitelikler(n: Record<string, string | number | undefined>) {
  return Object.entries(n)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => ` ${k}="${kac(String(v))}"`)
    .join("");
}

function markerSekliMetni(s: MarkerSekil): string {
  const ortak = { fill: "fill" in s ? s.fill : undefined, stroke: s.stroke, "stroke-width": s.strokeWidth };
  switch (s.tur) {
    case "path":
      return `<path${nitelikler({ d: s.d, ...ortak })}/>`;
    case "polygon":
      return `<polygon${nitelikler({ points: s.points, ...ortak })}/>`;
    case "polyline":
      return `<polyline${nitelikler({ points: s.points, ...ortak, fill: s.fill ?? "none" })}/>`;
    case "circle":
      return `<circle${nitelikler({ cx: s.cx, cy: s.cy, r: s.r, ...ortak })}/>`;
    case "ellipse":
      return `<ellipse${nitelikler({ cx: s.cx, cy: s.cy, rx: s.rx, ry: s.ry, ...ortak })}/>`;
    case "rect":
      return `<rect${nitelikler({ x: s.x, y: s.y, width: s.width, height: s.height, rx: s.rx, ry: s.ry, ...ortak })}/>`;
    case "line":
      return `<line${nitelikler({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: s.stroke, "stroke-width": s.strokeWidth })}/>`;
  }
}

const opak = (v: number) => (v < 1 ? Number(v.toFixed(3)) : undefined);

// Tahtadaki DiyagramBlok'un tamamlanmış (p = 1) hâlini aynı motor ve aynı tohumlarla düz SVG metni olarak üretir.
// Kalite değerlendiricisi böylece öğrencinin tahtada göreceği çizimin birebir aynısını görür.
export function diyagramStatikSvg(svgler: string[], blokId: string, w: number, h: number, ekCss = ""): string {
  const cozumler = katmanlariCoz(svgler, blokId);
  const viewBox = diyagramHazirla(
    cozumler.map((c) => c.ogeler),
    cozumler[0]?.viewBox ?? VARSAYILAN_VB,
    w,
    h,
  );
  const onEk = `m${tohum(blokId)}`;
  const markerler = new Map<string, MarkerTanimi>();
  for (const c of cozumler) for (const m of c.markerler) markerler.set(m.id, m);
  const tanimlar = [...markerler.values()]
    .map(
      (m) =>
        `<marker${nitelikler({
          id: `${onEk}-${m.id}`,
          viewBox: m.viewBox,
          refX: m.refX,
          refY: m.refY,
          markerWidth: m.markerWidth,
          markerHeight: m.markerHeight,
          orient: m.orient,
          markerUnits: m.markerUnits,
        })}>${m.sekiller.map(markerSekliMetni).join("")}</marker>`,
    )
    .join("");
  const markerUrl = (id?: string) => (id && markerler.has(id) ? `url(#${onEk}-${id})` : undefined);

  const ogeMetni = (o: DiyagramOgesi): string => {
    if (o.tur === "yazi") {
      const yazi = `<text${nitelikler({
        x: o.x,
        y: o.y,
        "font-size": Number(o.boyut.toFixed(2)),
        "font-family": EL_YAZISI,
        "font-weight": o.kalin ? 600 : undefined,
        fill: o.renk,
        "text-anchor": o.hizala,
        stroke: "#ffffff",
        "stroke-width": 4,
        "stroke-linejoin": "round",
        "paint-order": "stroke",
      })}>${kac(o.metin)}</text>`;
      return `<g${nitelikler({ transform: o.donusum, opacity: opak(o.opaklik) })}>${yazi}</g>`;
    }
    const yollar = gen.toPaths(o.cizim).map((y, i) => {
      const dolgu = y.fill && y.fill !== "none" ? y.fill : undefined;
      const tarama = o.cizim.sets[i]?.type === "fillSketch";
      return `<path${nitelikler({
        d: y.d,
        fill: dolgu ?? "none",
        "fill-opacity": dolgu ? opak(o.dolguOpaklik) : undefined,
        stroke: y.stroke,
        "stroke-width": y.strokeWidth,
        "stroke-opacity": opak(tarama ? o.dolguOpaklik : o.konturOpaklik),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-dasharray": o.kesikli && !dolgu && !tarama ? "6 6" : undefined,
      })}/>`;
    });
    const bas = markerUrl(o.markerStart);
    const son = markerUrl(o.markerEnd);
    const orta = markerUrl(o.markerMid);
    const marker =
      o.markerYol && (bas || son || orta)
        ? `<path${nitelikler({
            d: o.markerYol,
            transform: o.markerDonusum,
            fill: "none",
            stroke: o.renk,
            "stroke-opacity": 0,
            "stroke-width": o.kalinlik,
            "marker-start": bas,
            "marker-end": son,
            "marker-mid": orta,
          })}/>`
        : "";
    return `<g${nitelikler({ transform: o.donusum })}>${yollar.join("")}${marker}</g>`;
  };

  const govde = cozumler.map((c) => c.ogeler.map(ogeMetni).join("")).join("");
  const stil = ekCss ? `<style>${ekCss.replace(/</g, "\\3c ")}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg"${nitelikler({ width: w, height: h, viewBox, preserveAspectRatio: "xMidYMin meet" })}>${stil}<defs>${tanimlar}</defs>${govde}</svg>`;
}
