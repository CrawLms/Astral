export const maxDuration = 120;

const GENISLIK = 768;
const YUKSEKLIK = 512;
const ISTEK_ZAMAN_ASIMI_MS = 55_000;
const MAKS_RESIM_BAYT = 8 * 1024 * 1024;
const SUNUCU_ONBELLEK_BOYUTU = 60;

const VARSAYILAN_CF_MODELLERI = [
  "@cf/black-forest-labs/flux-2-klein-9b",
  "@cf/leonardo/lucid-origin",
  "@cf/black-forest-labs/flux-1-schnell",
] as const;

type Sonuc = { dataURL: string; model: string };

const onbellek = new Map<string, Sonuc>();

function onbellegeYaz(anahtar: string, sonuc: Sonuc) {
  onbellek.delete(anahtar);
  onbellek.set(anahtar, sonuc);
  while (onbellek.size > SUNUCU_ONBELLEK_BOYUTU) {
    const ilk = onbellek.keys().next().value;
    if (ilk === undefined) break;
    onbellek.delete(ilk);
  }
}

function tarifTemizle(ham: unknown): string | null {
  if (typeof ham !== "string") return null;
  const t = ham
    .replace(/[\u0000-\u001f<>{}[\]`"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
  return t.length >= 3 ? t : null;
}

const istemOlustur = (tarif: string) =>
  `Minimalist clean black ink line-art educational whiteboard illustration of ${tarif}, crisp bold black outlines on pure solid #FFFFFF white background, subtle flat pastel shading, textbook diagram style, centered composition, NO text, NO letters, NO numbers, NO labels, NO watermark`;

function mimeBul(b64: string): string {
  if (b64.startsWith("/9j/")) return "image/jpeg";
  if (b64.startsWith("iVBOR")) return "image/png";
  if (b64.startsWith("UklGR")) return "image/webp";
  return "image/png";
}

function base64DataUrl(b64: string, mime?: string) {
  const temiz = b64.replace(/^data:image\/[\w+.-]+;base64,/, "").replace(/\s+/g, "");
  if (!temiz) throw new Error("Boş görsel yanıtı");
  return `data:${mime ?? mimeBul(temiz)};base64,${temiz}`;
}

async function ikiliDataUrl(yanit: Response, mime: string) {
  const tampon = await yanit.arrayBuffer();
  if (tampon.byteLength === 0) throw new Error("Boş görsel yanıtı");
  if (tampon.byteLength > MAKS_RESIM_BAYT) throw new Error("Görsel çok büyük");
  return `data:${mime};base64,${Buffer.from(tampon).toString("base64")}`;
}

function zamanAsimliFetch(url: string, init: RequestInit = {}) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS), cache: "no-store" });
}

// FLUX.2 modelleri REST'te multipart/form-data ister; Content-Type başlığını fetch'in boundary ile koyması için elle vermiyoruz.
function cfGovdesi(model: string, istem: string): { body: BodyInit; json: boolean } {
  if (model.includes("flux-2")) {
    const form = new FormData();
    form.append("prompt", istem);
    form.append("width", String(GENISLIK));
    form.append("height", String(YUKSEKLIK));
    return { body: form, json: false };
  }
  if (model.includes("lucid-origin")) {
    return { body: JSON.stringify({ prompt: istem, width: GENISLIK, height: YUKSEKLIK, num_steps: 20, guidance: 4.5 }), json: true };
  }
  if (model.includes("flux-1-schnell")) {
    return { body: JSON.stringify({ prompt: istem, steps: 6 }), json: true };
  }
  return { body: JSON.stringify({ prompt: istem, width: GENISLIK, height: YUKSEKLIK }), json: true };
}

async function cloudflareIleUret(hesap: string, anahtar: string, model: string, istem: string): Promise<string> {
  const { body, json } = cfGovdesi(model, istem);
  const yanit = await zamanAsimliFetch(`https://api.cloudflare.com/client/v4/accounts/${hesap}/ai/run/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${anahtar}`, ...(json ? { "Content-Type": "application/json" } : {}) },
    body,
  });
  const tur = yanit.headers.get("content-type") ?? "";
  if (!yanit.ok) {
    const ayrinti = (await yanit.text().catch(() => "")).slice(0, 300);
    throw new Error(`${model} → HTTP ${yanit.status} ${ayrinti}`);
  }
  if (tur.startsWith("image/")) return ikiliDataUrl(yanit, tur.split(";")[0]);
  const veri = (await yanit.json()) as { success?: boolean; result?: { image?: string } | string; image?: string; errors?: unknown };
  if (veri.success === false) throw new Error(`${model} → ${JSON.stringify(veri.errors ?? "hata").slice(0, 300)}`);
  const resim = typeof veri.result === "string" ? veri.result : veri.result?.image ?? veri.image;
  if (!resim) throw new Error(`${model} → yanıtta görsel yok`);
  return base64DataUrl(resim);
}

async function pollinationsIleUret(istem: string): Promise<Sonuc> {
  const kodlu = encodeURIComponent(istem);
  const sorgu = `width=${GENISLIK}&height=${YUKSEKLIK}&nologo=true`;
  const adresler = [
    `https://gen.pollinations.ai/image/${kodlu}?model=flux&${sorgu}`,
    `https://image.pollinations.ai/prompt/${kodlu}?model=flux&${sorgu}`,
  ];
  let sonHata: unknown;
  for (const adres of adresler) {
    try {
      const yanit = await zamanAsimliFetch(adres, { headers: { Accept: "image/*" } });
      const tur = (yanit.headers.get("content-type") ?? "").split(";")[0];
      if (!yanit.ok || !tur.startsWith("image/")) throw new Error(`Pollinations → HTTP ${yanit.status} ${tur}`);
      return { dataURL: await ikiliDataUrl(yanit, tur), model: "pollinations/flux" };
    } catch (hata) {
      sonHata = hata;
    }
  }
  throw sonHata instanceof Error ? sonHata : new Error("Pollinations başarısız");
}

async function resimUret(tarif: string): Promise<Sonuc> {
  const istem = istemOlustur(tarif);
  const hesap = process.env.CLOUDFLARE_ACCOUNT_ID;
  const anahtar = process.env.CLOUDFLARE_API_TOKEN;
  if (hesap && anahtar) {
    const ozel = process.env.CLOUDFLARE_IMAGE_MODEL?.trim();
    const modeller = [...new Set([...(ozel ? [ozel] : []), ...VARSAYILAN_CF_MODELLERI])];
    for (const model of modeller) {
      try {
        return { dataURL: await cloudflareIleUret(hesap, anahtar, model, istem), model };
      } catch (hata) {
        console.error("[resim] Cloudflare modeli başarısız:", hata instanceof Error ? hata.message : hata);
      }
    }
  }
  return pollinationsIleUret(istem);
}

export async function POST(req: Request) {
  let govde: { tarif?: unknown };
  try {
    govde = await req.json();
  } catch {
    return Response.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
  }
  const tarif = tarifTemizle(govde.tarif);
  if (!tarif) return Response.json({ hata: "Resim tarifi gerekli." }, { status: 400 });

  const kayitli = onbellek.get(tarif);
  if (kayitli) return Response.json(kayitli, { headers: { "Cache-Control": "no-store" } });

  try {
    const sonuc = await resimUret(tarif);
    onbellegeYaz(tarif, sonuc);
    return Response.json(sonuc, { headers: { "Cache-Control": "no-store" } });
  } catch (hata) {
    console.error("[resim] Tüm sağlayıcılar başarısız:", hata instanceof Error ? hata.message : hata);
    return Response.json({ hata: "İllüstrasyon şu anda üretilemedi." }, { status: 502 });
  }
}
