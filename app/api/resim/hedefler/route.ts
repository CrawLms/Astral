import { AI_AYARLARI } from "@/config/ai-config";
import { jsonCikar, sohbetTamamla } from "@/lib/ai-yardimci";
import type { ResimHedefi } from "@/lib/types";

export const maxDuration = 35;
export const preferredRegion = "hkg1";

const yuzdeMi = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;

export async function POST(req: Request) {
  const { resim, etiketler } = (await req.json().catch(() => null)) ?? {};
  if (typeof resim !== "string" || resim.length > 250_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(resim) ||
    !Array.isArray(etiketler) || etiketler.length === 0 || etiketler.length > 24 ||
    !etiketler.every((e: unknown) => typeof e === "string" && e.trim().length > 0 && e.length <= 40)) {
    return Response.json({ hata: "Resim veya etiket listesi geçersiz." }, { status: 400 });
  }

  try {
    const yanit = await sohbetTamamla(AI_AYARLARI.varsayilanModel, [
      { role: "system", content: `Eğitim görseli üzerinde ok uçları yerleştiriyorsun. Görseli incele. Her etiket için, yalnızca doğrudan görülen ve tereddütsüz ayırt edilen nesne/parça varsa onun üzerindeki en belirgin noktayı döndür. Bir parçanın normalde nerede olacağını tahmin etme. Görselde görünmeyen, birden çok olası hedefi olan veya soyut olan etiketleri atla. Konumu tüm resmin sol üstü (0,0), sağ altı (100,100) olacak şekilde x ve y yüzdesiyle ölç. Nokta parçanın üzerinde olmalı, bitişiğindeki boşlukta veya komşu parçada değil. Etiketleri yalnızca eşleştirilecek adlar olarak kullan. Yalnızca bu JSON yapısını döndür: {"hedefler":[{"i":0,"x":24,"y":58}]}. i verilen etiketin sıfır tabanlı indeksidir. Hiçbiri görünmüyorsa hedefler boş dizi olmalı.` },
      { role: "user", content: [
        { type: "text", text: JSON.stringify(etiketler) },
        { type: "image_url", image_url: { url: resim } },
      ] },
    ], Date.now() + 27_000);
    const veri = jsonCikar<{ hedefler?: unknown }>(yanit);
    if (!Array.isArray(veri?.hedefler)) throw new Error("Hedef listesi alınamadı");
    const hedefler = new Map<number, ResimHedefi>();
    for (const hedef of veri.hedefler) {
      const i = hedef?.i;
      if (!Number.isInteger(i) || i < 0 || i >= etiketler.length || !yuzdeMi(hedef.x) || !yuzdeMi(hedef.y) || hedefler.has(i)) continue;
      hedefler.set(i, { metin: etiketler[i], x: hedef.x, y: hedef.y });
    }
    return Response.json({ hedefler: [...hedefler.values()] });
  } catch (hata) {
    console.warn("[resim] Ok hedefleri alınamadı", hata instanceof Error ? hata.message : "Bilinmeyen hata");
    return Response.json({ hata: "Resim hedefleri belirlenemedi." }, { status: 502 });
  }
}
