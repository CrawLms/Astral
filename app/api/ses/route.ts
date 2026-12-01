// Öğretmen sesi: ElevenLabs "Alice" (net, eğitmen tonu) + çok dilli model ile Türkçe.
const SES_ID = "Xb7hH8MSUJpSbSDYk0k2";

export async function POST(istek: Request) {
  const anahtar = (process.env.ELEVENLABS_API_KEY ?? "").trim();
  if (!anahtar) console.error("ELEVENLABS_API_KEY tanımlı değil");
  const { metin } = (await istek.json().catch(() => ({}))) as { metin?: string };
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
