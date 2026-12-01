import { ogretmenSesiSec } from "@/lib/ogretmen-sesleri";

export async function POST(istek: Request) {
  const { metin, sesId } = (await istek.json().catch(() => null)) ?? {};
  if (typeof metin !== "string" || !metin.trim()) {
    return new Response("Seslendirilecek metin gerekli.", { status: 400 });
  }

  const yerelAdres = process.env.NODE_ENV === "development" ? "http://127.0.0.1:8765" : "";
  const adres = process.env.POCKET_TTS_INTERNAL_URL || process.env.POCKET_TTS_URL?.trim() || yerelAdres;
  if (!adres) return new Response("Pocket TTS adresi tanımlı değil.", { status: 503 });

  const anahtar = process.env.POCKET_TTS_TOKEN?.trim();
  const basliklar = new Headers({ "Content-Type": "application/json" });
  if (anahtar) basliklar.set("Authorization", `Bearer ${anahtar}`);

  try {
    const yanit = await fetch(new URL("/ses", adres), {
      method: "POST",
      headers: basliklar,
      body: JSON.stringify({ metin: metin.trim().slice(0, 600), sesId: ogretmenSesiSec(sesId) }),
      cache: "no-store",
      signal: AbortSignal.any([istek.signal, AbortSignal.timeout(60000)]),
    });
    if (yanit.ok && yanit.body && yanit.headers.get("Content-Type") === "audio/wav") {
      return new Response(yanit.body, { headers: { "Content-Type": "audio/wav" } });
    }
    console.warn("Pocket TTS yanıtı", yanit.status);
  } catch (hata) {
    console.warn("Pocket TTS bağlantısı", hata);
  }

  return new Response("Pocket TTS sesi alınamadı.", { status: 502 });
}
