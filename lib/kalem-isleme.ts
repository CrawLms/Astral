"use client";

export type KalemVerisi = {
  w: number;
  h: number;
  /** Izgara hücresi boyutu (piksel). */
  hucre: number;
  /** Kalemin gezeceği sıralı hücre koordinatları (hücre biriminde): [x0, y0, x1, y1, ...]. */
  yol: Int16Array;
  sayi: number;
  murekkep: HTMLCanvasElement;
  dolgu: HTMLCanvasElement;
};

const MAKS_GENISLIK = 768;
const ARKA_PLAN_ESIGI = 235;
const KOYU_ESIK = 135;
const KENAR_ESIGI = 260;
const HEDEF_MAKS_NOKTA = 3500;
const HUCRE_ADAYLARI = [2, 3, 4, 5, 6, 8, 10, 12, 16];

function resimYukle(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const r = new Image();
    r.crossOrigin = "anonymous";
    r.decoding = "async";
    r.onload = () => resolve(r);
    r.onerror = () => reject(new Error("İllüstrasyon görseli çözülemedi"));
    r.src = src;
  });
}

function tuvalOlustur(w: number, h: number) {
  const t = document.createElement("canvas");
  t.width = w;
  t.height = h;
  return t;
}

export async function hedefResmiHazirla(dataURL: string) {
  const resim = await resimYukle(dataURL);
  const olcek = Math.min(1, MAKS_GENISLIK / Math.max(resim.naturalWidth, resim.naturalHeight));
  const tuval = tuvalOlustur(Math.max(1, Math.round(resim.naturalWidth * olcek)), Math.max(1, Math.round(resim.naturalHeight * olcek)));
  const ctx = tuval.getContext("2d");
  if (!ctx) throw new Error("Tuval desteklenmiyor");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, tuval.width, tuval.height);
  ctx.drawImage(resim, 0, 0, tuval.width, tuval.height);
  return tuval.toDataURL("image/jpeg", 0.78);
}

// En yakın komşu sıralaması: kalem bir noktadan ona en yakın henüz çizilmemiş noktaya atlar; böylece satır taraması
// yerine gerçek çizgileri takip eder. Kaba ızgara (kova) araması ile ~3500 noktada bile birkaç ms sürer.
function yakinKomsuSirala(xs: Int16Array, ys: Int16Array, sayi: number, gw: number, gh: number): Int16Array {
  const kova = 8;
  const kw = Math.ceil(gw / kova);
  const kh = Math.ceil(gh / kova);
  const kovalar: number[][] = Array.from({ length: kw * kh }, () => []);
  for (let i = 0; i < sayi; i++) kovalar[Math.floor(ys[i] / kova) * kw + Math.floor(xs[i] / kova)].push(i);
  const kullanildi = new Uint8Array(sayi);
  const sonuc = new Int16Array(sayi * 2);

  let baslangic = 0;
  for (let i = 1; i < sayi; i++) if (ys[i] + xs[i] < ys[baslangic] + xs[baslangic]) baslangic = i;
  let simdiki = baslangic;
  for (let n = 0; n < sayi; n++) {
    kullanildi[simdiki] = 1;
    sonuc[n * 2] = xs[simdiki];
    sonuc[n * 2 + 1] = ys[simdiki];
    if (n === sayi - 1) break;
    const kx = Math.floor(xs[simdiki] / kova);
    const ky = Math.floor(ys[simdiki] / kova);
    let enIyi = -1;
    let enIyiMesafe = Infinity;
    for (let r = 0; r <= Math.max(kw, kh); r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const bx = kx + dx;
          const by = ky + dy;
          if (bx < 0 || by < 0 || bx >= kw || by >= kh) continue;
          for (const j of kovalar[by * kw + bx]) {
            if (kullanildi[j]) continue;
            const ddx = xs[j] - xs[simdiki];
            const ddy = ys[j] - ys[simdiki];
            const m = ddx * ddx + ddy * ddy;
            if (m < enIyiMesafe) {
              enIyiMesafe = m;
              enIyi = j;
            }
          }
        }
      }
      // Bu halkadan sonraki halkalarda daha yakın nokta olamaz.
      if (enIyi >= 0 && Math.sqrt(enIyiMesafe) <= r * kova) break;
    }
    if (enIyi < 0) break;
    simdiki = enIyi;
  }
  return sonuc;
}

async function hazirla(dataURL: string): Promise<KalemVerisi> {
  const resim = await resimYukle(dataURL);
  const olcek = Math.min(1, MAKS_GENISLIK / resim.naturalWidth);
  const w = Math.max(1, Math.round(resim.naturalWidth * olcek));
  const h = Math.max(1, Math.round(resim.naturalHeight * olcek));
  const kaynak = tuvalOlustur(w, h);
  const kctx = kaynak.getContext("2d", { willReadFrequently: true });
  if (!kctx) throw new Error("Tuval desteklenmiyor");
  kctx.fillStyle = "#ffffff";
  kctx.fillRect(0, 0, w, h);
  kctx.drawImage(resim, 0, 0, w, h);
  const veri = kctx.getImageData(0, 0, w, h).data;

  const parlaklik = new Float32Array(w * h);
  for (let i = 0, p = 0; i < veri.length; i += 4, p++) parlaklik[p] = 0.299 * veri[i] + 0.587 * veri[i + 1] + 0.114 * veri[i + 2];

  const murekkepPx = new ImageData(w, h);
  const dolguPx = new ImageData(w, h);
  const murekkepMaske = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const r = veri[i];
      const g = veri[i + 1];
      const b = veri[i + 2];
      if (r > ARKA_PLAN_ESIGI && g > ARKA_PLAN_ESIGI && b > ARKA_PLAN_ESIGI) continue;
      let kenar = 0;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const l = (xx: number, yy: number) => parlaklik[yy * w + xx];
        const gx = -l(x - 1, y - 1) - 2 * l(x - 1, y) - l(x - 1, y + 1) + l(x + 1, y - 1) + 2 * l(x + 1, y) + l(x + 1, y + 1);
        const gy = -l(x - 1, y - 1) - 2 * l(x, y - 1) - l(x + 1, y - 1) + l(x - 1, y + 1) + 2 * l(x, y + 1) + l(x + 1, y + 1);
        kenar = Math.hypot(gx, gy);
      }
      const hedef = parlaklik[p] < KOYU_ESIK || kenar > KENAR_ESIGI ? murekkepPx : dolguPx;
      if (hedef === murekkepPx) murekkepMaske[p] = 1;
      hedef.data[i] = r;
      hedef.data[i + 1] = g;
      hedef.data[i + 2] = b;
      hedef.data[i + 3] = 255;
    }
  }

  let hucre = HUCRE_ADAYLARI[HUCRE_ADAYLARI.length - 1];
  let doluHucreler: number[] = [];
  for (const aday of HUCRE_ADAYLARI) {
    const gw = Math.ceil(w / aday);
    const gh = Math.ceil(h / aday);
    const dolu = new Uint8Array(gw * gh);
    const liste: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!murekkepMaske[y * w + x]) continue;
        const c = Math.floor(y / aday) * gw + Math.floor(x / aday);
        if (!dolu[c]) {
          dolu[c] = 1;
          liste.push(c);
        }
      }
    }
    hucre = aday;
    doluHucreler = liste;
    if (liste.length <= HEDEF_MAKS_NOKTA) break;
  }

  const gw = Math.ceil(w / hucre);
  const gh = Math.ceil(h / hucre);
  const sayi = doluHucreler.length;
  const xs = new Int16Array(sayi);
  const ys = new Int16Array(sayi);
  doluHucreler.forEach((c, i) => {
    xs[i] = c % gw;
    ys[i] = Math.floor(c / gw);
  });
  const yol = sayi ? yakinKomsuSirala(xs, ys, sayi, gw, gh) : new Int16Array(0);

  const murekkep = tuvalOlustur(w, h);
  murekkep.getContext("2d")?.putImageData(murekkepPx, 0, 0);
  const dolgu = tuvalOlustur(w, h);
  dolgu.getContext("2d")?.putImageData(dolguPx, 0, 0);
  return { w, h, hucre, yol, sayi: yol.length / 2, murekkep, dolgu };
}

const onbellek = new Map<string, Promise<KalemVerisi>>();

export function kalemVerisiHazirla(dataURL: string): Promise<KalemVerisi> {
  let s = onbellek.get(dataURL);
  if (!s) {
    s = hazirla(dataURL);
    s.catch(() => onbellek.delete(dataURL));
    onbellek.set(dataURL, s);
  }
  return s;
}
