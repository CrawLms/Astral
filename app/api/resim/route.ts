import { AI_AYARLARI } from "@/config/ai-config";
import { apiIstegi } from "@/lib/ai-yardimci";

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

async function resimUret(tarif: string): Promise<Sonuc> {
  const model = AI_AYARLARI.gorselModel;
  const yanit = await apiIstegi("/images/generations", {
    method: "POST",
    cache: "no-store",
    body: JSON.stringify({ model, prompt: istemOlustur(tarif), size: "1536x1024", response_format: "b64_json" }),
  }, ISTEK_ZAMAN_ASIMI_MS);
  const veri = await yanit.json();
  const resim = veri?.data?.[0]?.b64_json;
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
    console.error("[resim] Noxery görsel üretim hatası:", hata instanceof Error ? hata.message : hata);
    return Response.json({ hata: "İllüstrasyon şu anda üretilemedi." }, { status: 502 });
  }
}
