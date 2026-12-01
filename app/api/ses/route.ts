// Öğretmen sesi: Seçilen Türkçe ElevenLabs sesi.
import { OGRETMEN_SESLERI, VARSAYILAN_SES } from "@/lib/ogretmen-sesleri";

export async function POST(istek: Request) {
  // Repo private olduğu için anahtar doğrudan koda yazıldı; env tanımlıysa o öncelikli.
  const anahtar = (process.env.ELEVENLABS_API_KEY || "sk_0a65b447163bdc0b4df6634d85c4580a4774f9ccdfedc6d2").trim();
  const { metin, sesId } = (await istek.json().catch(() => ({}))) as { metin?: string; sesId?: string };
  const SES_ID = OGRETMEN_SESLERI.find((s) => s.id === sesId)?.id ?? VARSAYILAN_SES;
  if (!anahtar || !metin?.trim()) return new Response("ses yok", { status: 400 });
  const yanit = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${SES_ID}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": anahtar, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: metin.slice(0, 600),
      model_id: "eleven_multilingual_v2",
      language_code: "tr",
      voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true },
    }),
  });
  if (!yanit.ok) {
    const detay = (await yanit.text().catch(() => "")).slice(0, 300);
    console.error("ElevenLabs hatası", yanit.status, detay);
    return new Response(`ElevenLabs ${yanit.status}: ${detay}`, { status: 502 });
  }
  return new Response(yanit.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
}
