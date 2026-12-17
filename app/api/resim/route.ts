import { AI_AYARLARI } from "@/config/ai-config";
import { AiHatasi } from "@/lib/ai-yardimci";

export const maxDuration = 120;

const ISTEK_ZAMAN_ASIMI_MS = 110_000;
const MAKS_RESIM_BAYT = 8 * 1024 * 1024;
const SUNUCU_ONBELLEK_BOYUTU = 60;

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

function cloudflareAyarlari() {
  const hesap = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!hesap || !/^[a-f0-9]{32}$/i.test(hesap) || !token) {
    throw new Error("Workers AI yapılandırması eksik.");
  }
  return { hesap, token };
}

// FLUX.2 modelleri yalnızca multipart/form-data kabul eder; FLUX.1 schnell JSON ister.
function istekGovdesi(model: string, istem: string): { body: BodyInit; headers: Record<string, string> } {
  if (model.includes("flux-2")) {
    const form = new FormData();
    form.append("prompt", istem);
    form.append("width", "1024");
    form.append("height", "768");
    return { body: form, headers: {} };
  }
  return { body: JSON.stringify({ prompt: istem, steps: 4 }), headers: { "Content-Type": "application/json" } };
}

async function resimUret(tarif: string): Promise<Sonuc> {
  try {
    return await modelleUret(AI_AYARLARI.gorselModel, tarif);
  } catch (hata) {
    if (hata instanceof AiHatasi) throw hata;
    console.error("[resim] Birincil model başarısız, yedeğe geçiliyor:", hata instanceof Error ? hata.message : hata);
    return modelleUret(AI_AYARLARI.yedekGorselModel, tarif);
  }
}

async function modelleUret(model: string, tarif: string): Promise<Sonuc> {
  const { hesap, token } = cloudflareAyarlari();
  const { body, headers } = istekGovdesi(model, istemOlustur(tarif));
  const yanit = await fetch(`https://api.cloudflare.com/client/v4/accounts/${hesap}/ai/run/${model}`, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { Authorization: `Bearer ${token}`, ...headers },
    signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS),
    body,
  });
  if (yanit.status === 429) throw new AiHatasi("Cloudflare görsel kotası veya istek sınırı aşıldı.", 429);
  if (!yanit.ok) throw new Error(`Workers AI HTTP ${yanit.status}`);
  const veri = await yanit.json();
  const resim = veri?.success && veri.result?.image;
  if (typeof resim !== "string" || !resim) throw new Error("Yanıtta görsel yok");
  if (Buffer.byteLength(resim, "base64") > MAKS_RESIM_BAYT) throw new Error("Görsel çok büyük");
  return { dataURL: base64DataUrl(resim), model };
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
    if (hata instanceof AiHatasi) return Response.json({ hata: hata.message }, { status: hata.status });
    console.error("[resim] Workers AI hatası:", hata instanceof Error ? hata.message : hata);
    return Response.json({ hata: "İllüstrasyon şu anda üretilemedi." }, { status: 502 });
  }
}
