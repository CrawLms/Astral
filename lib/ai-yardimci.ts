import "server-only";
import { AI_AYARLARI } from "@/config/ai-config";

export const VARSAYILAN_MODEL: string = AI_AYARLARI.varsayilanModel;
const ZAMAN_ASIMI_MS: number = AI_AYARLARI.compat.zamanAsimiMs;
export const ISTEK_BUTCESI_MS: number = AI_AYARLARI.compat.istekButcesiMs;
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

const GECICI_HATA_KODLARI = new Set([408, 425, 429, 500, 502, 503, 504, 520, 522, 524, 529]);
const geciciHataMi = (hata: unknown) =>
  hata instanceof AiHatasi && (GECICI_HATA_KODLARI.has(hata.status) || /timed? ?out|zaman aşımı|overloaded|bağlanılamadı/i.test(hata.message));

// Akışlı (SSE) yanıtı okuyup içeriği birleştirir. Sağlayıcı akışsız uzun istekleri kendi tarafında zaman aşımına
// uğratıyor ("GPT-6 Astra timed out"); akışta parçalar sürekli geldiği için bağlantı uzun düşünmelerde de açık kalır.
async function akisiOku(yanit: Response, zamanAsimi = ZAMAN_ASIMI_MS): Promise<{ icerik: string; bitis?: string }> {
  if (!yanit.body) throw new AiHatasi("Yapay zekâ yanıt gövdesi boş.", 502);
  const okuyucu = yanit.body.pipeThrough(new TextDecoderStream()).getReader();
  let tampon = "";
  let icerik = "";
  let bitis: string | undefined;
  const satirIsle = (satir: string) => {
    const veri = satir.replace(/^data:\s*/, "").trim();
    if (!satir.startsWith("data:") || !veri || veri === "[DONE]") return;
    let parca: { error?: { message?: string } | string; choices?: { delta?: { content?: string }; finish_reason?: string }[] };
    try {
      parca = JSON.parse(veri);
    } catch {
      return;
    }
    if (parca.error) {
      const m = typeof parca.error === "string" ? parca.error : (parca.error.message ?? JSON.stringify(parca.error));
      throw new AiHatasi(m, /timed? ?out/i.test(m) ? 504 : 502);
    }
    const secim = parca.choices?.[0];
    if (typeof secim?.delta?.content === "string") icerik += secim.delta.content;
    if (secim?.finish_reason) bitis = secim.finish_reason;
  };
  try {
    for (;;) {
      const { value, done } = await okuyucu.read();
      if (done) break;
      tampon += value;
      const satirlar = tampon.split(/\r?\n/);
      tampon = satirlar.pop() ?? "";
      for (const s of satirlar) satirIsle(s);
    }
    if (tampon) satirIsle(tampon);
  } catch (hata) {
    if (hata instanceof AiHatasi) throw hata;
    if (hata instanceof Error && (hata.name === "TimeoutError" || hata.name === "AbortError")) {
      throw new AiHatasi(`Zaman aşımı: Yapay zekâ ${Math.round(zamanAsimi / 1000)} saniye içinde yanıtı bitirmedi.`, 504);
    }
    throw new AiHatasi(`Yapay zekâ yanıtı yarıda kesildi: ${hata instanceof Error ? hata.message : String(hata)}`, 502);
  }
  return { icerik, bitis };
}

// Sağlayıcı yanıt başına 32.000 token üretir ve düşünce de bu tavandan düşer; reasoning_effort parametresini ise yok
// sayar. Astra'nın düşünmeyi cevaba yer bırakacak kadar kısa tutmasının tek yolu bütçeyi talimatla söylemek.
function dusunmeButcesiNotu(sinir: number) {
  return `\n\nDÜŞÜNME BÜTÇESİ (KESİN): Bu yanıtta toplam en fazla 32.000 token üretebilirsin ve iç düşüncen de bu bütçeden harcanır. Düşünmeni EN FAZLA ~${sinir.toLocaleString("tr-TR")} token ile sınırla: planı netleştirir netleştirmez doğrudan istenen çıktıyı yazmaya başla. Kafanda her ayrıntıyı tek tek hesaplamaya çalışma, kararları çıktıyı yazarken ver. Uzun düşünüp cevabı yazamamak EN KÖTÜ sonuçtur; kesilen yanıt hiç kullanılamaz.`;
}

function butceliMesajlar(messages: SohbetMesaji[], sinir: number): SohbetMesaji[] {
  const not = dusunmeButcesiNotu(sinir);
  const sistem = messages.findIndex((m) => m.role === "system");
  if (sistem === -1) return [{ role: "system", content: not.trim() }, ...messages];
  return messages.map((m, i) =>
    i === sistem ? { ...m, content: typeof m.content === "string" ? m.content + not : [...m.content, { type: "text" as const, text: not }] } : m,
  );
}

async function tekIstek(
  model: string,
  messages: SohbetMesaji[],
  reasoningEffort: string,
  dusunmeSiniri: number,
  zamanAsimi: number,
): Promise<string> {
  const yanit = await apiIstegi(
    "/chat/completions",
    {
      method: "POST",
      body: JSON.stringify({
        model,
        messages: butceliMesajlar(messages, dusunmeSiniri),
        stream: true,
        max_tokens: AI_AYARLARI.compat.maxTokens,
        reasoning_effort: reasoningEffort,
      }),
    },
    zamanAsimi,
  );
  const { icerik, bitis } = await akisiOku(yanit, zamanAsimi);
  // Tavana cevabın daha başındayken çarpıldıysa yarım çıktı kurtarılamaz; yeniden denenir. Uzun bir cevabın sonu
  // kesildiyse JSON onarımı çoğu sahneyi kurtarabildiği için çıktı olduğu gibi kullanılır.
  if (bitis === "length" && icerik.trim().length < 4_000) throw new DusunceTavaniHatasi();
  if (!icerik.trim()) {
    throw new AiHatasi(`Yapay zekâ boş bir yanıt döndürdü${bitis ? ` (${bitis})` : ""}.`, 502);
  }
  return icerik;
}

// Sağlayıcının kendi çıktı tavanı (~80 bin karakter düşünce) uzun isteklerde tamamen düşünmeye harcanıyor ve model
// cevaba hiç başlayamadan "length" ile duruyor. Akışsız istekte aynı durum "GPT-6 Astra timed out" 502'si olarak görünür.
class DusunceTavaniHatasi extends AiHatasi {
  constructor() {
    super("Astra düşünme bütçesini cevap yazmadan tüketti (length).", 502);
  }
}

// İlk denemede ~10 bin token düşünme izni verilir; tavana çarpılırsa her yeniden denemede bütçe daraltılır.
const DUSUNME_SINIRLARI = [10_000, 4_000, 2_000];

// Geçici sağlayıcı hatalarında (tavana çarpma, zaman aşımı, 502/503, aşırı yük) otomatik yeniden dener.
// Toplam süre `istekButcesiMs` ile sınırlıdır: platform rotayı `maxDuration` sonunda kesmeden önce burada durulur,
// böylece istemci yarım JSON yerine anlaşılır bir hata alır ve kalan bütçe varken yeniden denemek boşa gitmez.
export async function sohbetTamamla(
  model: string,
  messages: SohbetMesaji[],
  sonTarih = Date.now() + ISTEK_BUTCESI_MS,
): Promise<string> {
  const efor: string = AI_AYARLARI.reasoningEffort;
  const kalanButce = () => sonTarih - Date.now();
  let kademe = 0;
  let sonHata: unknown;
  for (let deneme = 1; deneme <= DUSUNME_SINIRLARI.length; deneme++) {
    const kalan = kalanButce();
    if (kalan <= 5_000) break;
    const sinir = DUSUNME_SINIRLARI[kademe];
    try {
      // Her deneme kalan bütçenin tamamını kullanabilir; tek istek zaman aşımı ayrıca sınırlıdır.
      return await tekIstek(model, messages, efor, sinir, Math.min(ZAMAN_ASIMI_MS, kalan));
    } catch (hata) {
      sonHata = hata;
      if (!geciciHataMi(hata) || deneme === DUSUNME_SINIRLARI.length) break;
      // Yeniden denemeden önce bekleme payı da bütçeden düşülür; yetmezse hiç denenmez.
      if (kalanButce() <= 5_000 + 1000 * deneme) break;
      if (hata instanceof DusunceTavaniHatasi) kademe = Math.min(kademe + 1, DUSUNME_SINIRLARI.length - 1);
      console.error(`[tahta] Yapay zekâ hatası (deneme ${deneme}/${DUSUNME_SINIRLARI.length}), yeniden deneniyor:`, hata instanceof Error ? hata.message : hata);
      await new Promise((r) => setTimeout(r, 1000 * deneme));
    }
  }
  throw sonHata ?? yavasHatasi();
}

// Bütçe hiç deneme yapılamadan bittiyse (ör. sağlayıcı çok yavaş) kullanıcıya ne olduğunu açıkça söyle.
function yavasHatasi() {
  return new AiHatasi(
    `Yapay zekâ ${Math.round(ISTEK_BUTCESI_MS / 1000)} saniyelik süre bütçesinde yanıtı tamamlayamadı. Ünite uzun olabilir; daha küçük bir bölümü seçip yeniden deneyin.`,
    504,
  );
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
