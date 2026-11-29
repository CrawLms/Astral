import "server-only";
import { AI_AYARLARI } from "@/config/ai-config";

export const VARSAYILAN_MODEL: string = AI_AYARLARI.varsayilanModel;
const ZAMAN_ASIMI_MS: number = AI_AYARLARI.compat.zamanAsimiMs;
export const MODEL_LISTESI_ZAMAN_ASIMI_MS: number = AI_AYARLARI.compat.modelListesiZamanAsimiMs;

const MODEL_DESENI = /^[a-z0-9][\w.:/-]{0,127}$/i;

export function modelSec(istenen?: unknown): string {
  if (typeof istenen === "string" && MODEL_DESENI.test(istenen.trim())) {
    return istenen.trim();
  }
  return VARSAYILAN_MODEL;
}

export class AiHatasi extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const PLACEHOLDER_DESENI = /^(your[-_ ]?|<|\.\.\.|xxx|changeme|placeholder|buraya|anahtar|api[-_ ]?key$)/i;

function envDogrula(ad: string, deger: string) {
  if (!deger) {
    throw new AiHatasi(`config/ai-config.ts içindeki ${ad} alanı boş. Değeri bu dosyaya girin.`, 500);
  }
  if (PLACEHOLDER_DESENI.test(deger)) {
    throw new AiHatasi(`config/ai-config.ts içindeki ${ad} değeri örnek/placeholder gibi görünüyor. Gerçek değeri girin.`, 500);
  }
  for (let i = 0; i < deger.length; i++) {
    const kod = deger.charCodeAt(i);
    if (kod > 255) {
      throw new AiHatasi(
        `${ad} değerinin ${i + 1}. karakteri ("${deger[i]}", kod ${kod}) ASCII dışı. HTTP başlıkları yalnızca ASCII kabul eder; değeri Türkçe karakter veya boşluk olmadan yeniden kopyalayın.`,
        400,
      );
    }
    if (kod < 32 || kod === 127) {
      throw new AiHatasi(`${ad} değerinin ${i + 1}. karakteri görünmez bir kontrol karakteri (kod ${kod}). Değeri yeniden kopyalayın.`, 400);
    }
  }
}

export function apiAyarlari() {
  const baseUrl = AI_AYARLARI.baseUrl.trim();
  const apiKey = (AI_AYARLARI.apiKey as string).trim() || (process.env.OPENAI_COMPAT_API_KEY ?? "").trim();
  envDogrula("apiKey", apiKey);
  envDogrula("baseUrl", baseUrl);
  if (!/^https?:\/\/[^\s/]+/i.test(baseUrl)) {
    throw new AiHatasi("config/ai-config.ts içindeki baseUrl geçerli bir http(s) adresi değil (ör. https://api.noxery.net/v1).", 400);
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey };
}

async function hataMesajiOku(yanit: Response): Promise<string> {
  const ham = await yanit.text().catch(() => "");
  try {
    const veri = JSON.parse(ham);
    const m = veri?.error?.message ?? veri?.error ?? veri?.message;
    if (m) return typeof m === "string" ? m : JSON.stringify(m);
  } catch {}
  return ham.slice(0, 500) || yanit.statusText || "Bilinmeyen hata";
}

export async function apiIstegi(yol: string, secenekler: RequestInit = {}, zamanAsimi = ZAMAN_ASIMI_MS) {
  const { baseUrl, apiKey } = apiAyarlari();
  let yanit: Response;
  try {
    yanit = await fetch(`${baseUrl}${yol}`, {
      ...secenekler,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...secenekler.headers,
      },
      signal: AbortSignal.timeout(zamanAsimi),
    });
  } catch (hata) {
    if (hata instanceof Error && (hata.name === "TimeoutError" || hata.name === "AbortError")) {
      throw new AiHatasi(
        `Zaman aşımı: Yapay zekâ sunucusu ${Math.round(zamanAsimi / 1000)} saniye içinde yanıt vermedi.`,
        504,
      );
    }
    throw new AiHatasi(
      `Yapay zekâ sunucusuna bağlanılamadı: ${hata instanceof Error ? hata.message : String(hata)}`,
      502,
    );
  }
  if (!yanit.ok) {
    throw new AiHatasi(`HTTP ${yanit.status}: ${await hataMesajiOku(yanit)}`, yanit.status);
  }
  return yanit;
}

type IcerikParcasi =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type SohbetMesaji = {
  role: "system" | "user" | "assistant";
  content: string | IcerikParcasi[];
};

export async function sohbetTamamla(model: string, messages: SohbetMesaji[]): Promise<string> {
  const yanit = await apiIstegi("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model,
      messages,
      max_tokens: AI_AYARLARI.compat.maxTokens,
      reasoning_effort: AI_AYARLARI.reasoningEffort,
    }),
  });
  const data = await yanit.json().catch(() => null);
  const icerik = data?.choices?.[0]?.message?.content;
  console.log("[v0] usage:", JSON.stringify(data?.usage), "finish:", data?.choices?.[0]?.finish_reason, "model:", data?.model);
  if (typeof icerik !== "string" || !icerik.trim()) {
    throw new AiHatasi("Yapay zekâ boş bir yanıt döndürdü.", 502);
  }
  return icerik;
}

// Modelin LaTeX için tek ters bölü yazması ("\cdot", "\underline") JSON'u geçersiz kılar; bu kaçışları onarır.
function gecersizKacislariOnar(json: string) {
  return json.replace(/\\([\s\S])/g, (tam, k: string, i: number) => {
    if ('"\\/bfnrt'.includes(k)) return tam;
    if (k === "u" && /^[0-9a-fA-F]{4}$/.test(json.slice(i + 2, i + 6))) return tam;
    return `\\\\${k}`;
  });
}

// Model uzun yanıtların sonunda bazen kapanış parantezlerini eksik bırakıyor ("]}" yerine "]}]}");
// metni dizeleri hesaba katarak tarar ve açık kalan parantezleri doğru sırayla kapatır.
function parantezleriTamamla(json: string) {
  const yigin: string[] = [];
  let dizede = false;
  for (let i = 0; i < json.length; i++) {
    const k = json[i];
    if (dizede) {
      if (k === "\\") i++;
      else if (k === '"') dizede = false;
    } else if (k === '"') dizede = true;
    else if (k === "{") yigin.push("}");
    else if (k === "[") yigin.push("]");
    else if ((k === "}" || k === "]") && yigin[yigin.length - 1] === k) yigin.pop();
  }
  return dizede || !yigin.length ? json : json + yigin.reverse().join("");
}

// Model çok satırlı SVG'yi JSON dizesine ham satır sonlarıyla ya da SVG yorumunun içinde kaçışsız çift tırnakla
// yazabiliyor; bu JSON'u geçersiz kılar ve yeniden çizim tümüyle kaybolur. Dize içindeki kontrol karakterleri
// kaçışlanır; ardından JSON'un devam edemeyeceği bir karakter gelen çift tırnak dizenin parçası sayılır.
function dizeleriOnar(json: string) {
  let sonuc = "";
  let dizede = false;
  for (let i = 0; i < json.length; i++) {
    const k = json[i];
    if (dizede && k === "\\") {
      sonuc += k + (json[i + 1] ?? "");
      i++;
      continue;
    }
    if (dizede && k === '"') {
      const sonraki = json.slice(i + 1).match(/\S/)?.[0];
      if (sonraki !== undefined && !",}]:".includes(sonraki)) {
        sonuc += '\\"';
        continue;
      }
    }
    if (k === '"') dizede = !dizede;
    if (dizede && k < " ") {
      sonuc += k === "\n" ? "\\n" : k === "\r" ? "\\r" : k === "\t" ? "\\t" : " ";
      continue;
    }
    sonuc += k;
  }
  return sonuc;
}

function jsonDene<T>(hamMetin: string): T | undefined {
  const metin = dizeleriOnar(hamMetin);
  const onarilmis = gecersizKacislariOnar(metin);
  for (const aday of [metin, onarilmis, parantezleriTamamla(metin), parantezleriTamamla(onarilmis)]) {
    try {
      return JSON.parse(aday) as T;
    } catch {}
  }
  return undefined;
}

export function jsonCikar<T>(metin: string): T {
  const blok = metin.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const temiz = (blok ? blok[1] : metin).trim();
  const tam = jsonDene<T>(temiz);
  if (tam !== undefined) return tam;
  const bas = temiz.indexOf("{");
  const son = temiz.lastIndexOf("}");
  if (bas !== -1 && son > bas) {
    const parca = jsonDene<T>(temiz.slice(bas, son + 1));
    if (parca !== undefined) return parca;
  }
  console.log("[v0] JSON hatası, uzunluk:", metin.length);
  import("node:fs").then((fs) => fs.writeFileSync(`/tmp/astra/hatali-${Date.now()}.txt`, metin)).catch(() => {});
  throw new AiHatasi("Yapay zekâ geçerli bir JSON döndürmedi. Lütfen tekrar deneyin.", 502);
}

export function hataYaniti(hata: unknown, model: string) {
  const mesaj = hata instanceof Error ? hata.message : String(hata);
  const kod = hata instanceof AiHatasi ? hata.status : 500;
  console.error("[tahta] AI hatası:", kod, mesaj);

  let ipucu = "";
  if (kod === 401) ipucu = " config/ai-config.ts içindeki apiKey değerini kontrol edin.";
  else if (kod === 403) ipucu = ` "${model}" modeline erişim izniniz olmayabilir.`;
  else if (kod === 404) ipucu = ` "${model}" modeli bulunamamış olabilir; config/ai-config.ts içindeki varsayilanModel değerini kontrol edin.`;
  else if (kod === 429) ipucu = " İstek sınırı/kota aşıldı, biraz bekleyip tekrar deneyin.";

  const durum = kod >= 400 && kod < 600 ? kod : 500;
  return Response.json({ hata: `Yapay zekâ isteği başarısız oldu — ${mesaj}${ipucu}` }, { status: durum });
}
