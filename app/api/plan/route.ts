import { hataYaniti, jsonCikar, VARSAYILAN_MODEL, sohbetTamamla } from "@/lib/ai-yardimci";
import { dersAdiTemizle } from "@/lib/dersler";
import type { Unite } from "@/lib/types";

export const maxDuration = 300;
export const preferredRegion = "hkg1";

type GelenSayfa = { sayfaNo: number; ozet: string };

type HamUnite = {
  baslik?: string;
  sayfaBaslangic?: number;
  sayfaBitis?: number;
  altKonular?: string[];
};

const CHUNK_KARAKTER = 24_000;
// Tüm parçalar aynı anda planlanır; sırayla işlemek büyük kitaplarda rotanın süre sınırını aşıyordu.
const ES_ZAMANLI = 12;

const TALIMAT = `Sen deneyimli bir öğretmen ve müfredat planlayıcısısın.
Sana bir ders kitabının sayfa sayfa başlık/özet bilgileri veriliyor ("[Sayfa N] ..." biçiminde).
"## " ile başlayan satırlar kitaptaki gerçek başlıklardır (büyük punto); "▶ " ile başlayanlar örnek, tanım, uyarı, kural gibi kutulardır.
Görevin bu kitabı eksiksiz kapsayan bir DERS PLANI / KONU HARİTASI çıkarmaktır.

Kurallar:
- Ünite sınırlarını kitabın kendi "## " başlık hiyerarşisine göre belirle; başlığı yoksa konu değişimine bak.
- Her ünite/konu tek bir çalışma oturumunda anlatılabilecek büyüklükte olsun (genellikle 3-15 sayfa). Çok uzun bölümleri alt başlıklarından böl.
- İçindekiler, ön söz, kaynakça, cevap anahtarı, dizin gibi ders içermeyen sayfaları ünite yapma.
- sayfaBaslangic ve sayfaBitis verilen sayfa numaralarından olmalı, üniteler sırayla ve çakışmadan ilerlemeli.
- altKonular öğretim sırasına göre kısa Türkçe başlıklar olsun (2-8 adet): önce temel kavram/tanım, sonra kural/formül, sonra örnek ve uygulama. Kitapta çözümlü örnek varsa "Örnek: ..." diye ekle.
- YALNIZCA şu JSON'u döndür, başka hiçbir şey yazma:
{"uniteler":[{"baslik":"...","sayfaBaslangic":1,"sayfaBitis":5,"altKonular":["...","..."]}]}`;

function chunklaraBol(sayfalar: GelenSayfa[]): GelenSayfa[][] {
  const parcalar: GelenSayfa[][] = [];
  let mevcut: GelenSayfa[] = [];
  let boyut = 0;
  for (const s of sayfalar) {
    const satirBoyu = s.ozet.length + 16;
    if (boyut + satirBoyu > CHUNK_KARAKTER && mevcut.length > 0) {
      parcalar.push(mevcut);
      mevcut = [];
      boyut = 0;
    }
    mevcut.push(s);
    boyut += satirBoyu;
  }
  if (mevcut.length) parcalar.push(mevcut);
  return parcalar;
}

async function parcayiPlanla(model: string, parca: GelenSayfa[], sira: number, toplam: number, ders: string) {
  const ilk = parca[0].sayfaNo;
  const son = parca[parca.length - 1].sayfaNo;
  const icerik = parca.map((s) => `[Sayfa ${s.sayfaNo}] ${s.ozet}`).join("\n");
  const text = await sohbetTamamla(model, [
    { role: "system", content: TALIMAT },
    {
      role: "user",
      content: `${ders ? `Bu kitap "${ders}" dersine ait; alt konuları bu dersin öğretim sırasına ve terimlerine göre adlandır.\n` : ""}Bu, kitabın ${toplam} parçasından ${sira + 1}. parçasıdır (sayfa ${ilk}-${son}). Yalnızca bu sayfa aralığındaki üniteleri çıkar.\n\n${icerik}`,
    },
  ]);
  const veri = jsonCikar<{ uniteler?: HamUnite[] }>(text);
  return (veri.uniteler ?? []).filter(
    (u) => u.baslik && Number.isFinite(u.sayfaBaslangic) && Number.isFinite(u.sayfaBitis),
  );
}

function normallestir(hamlar: HamUnite[], minSayfa: number, maxSayfa: number): Unite[] {
  const sirali = hamlar
    .map((u) => ({
      baslik: String(u.baslik).trim(),
      sayfaBaslangic: Math.max(minSayfa, Math.min(maxSayfa, Math.round(u.sayfaBaslangic!))),
      sayfaBitis: Math.max(minSayfa, Math.min(maxSayfa, Math.round(u.sayfaBitis!))),
      altKonular: Array.isArray(u.altKonular) ? u.altKonular.map(String).slice(0, 10) : [],
    }))
    .sort((a, b) => a.sayfaBaslangic - b.sayfaBaslangic);

  const birlesik: typeof sirali = [];
  for (const u of sirali) {
    const onceki = birlesik[birlesik.length - 1];
    if (onceki && onceki.baslik.toLocaleLowerCase("tr") === u.baslik.toLocaleLowerCase("tr")) {
      onceki.sayfaBitis = Math.max(onceki.sayfaBitis, u.sayfaBitis);
      onceki.altKonular = [...new Set([...onceki.altKonular, ...u.altKonular])];
      continue;
    }
    if (onceki && u.sayfaBaslangic <= onceki.sayfaBitis) {
      u.sayfaBaslangic = Math.min(onceki.sayfaBitis + 1, u.sayfaBitis);
    }
    if (u.sayfaBitis < u.sayfaBaslangic) u.sayfaBitis = u.sayfaBaslangic;
    birlesik.push(u);
  }

  return birlesik.map((u, i) => ({
    id: `u${i + 1}-${u.sayfaBaslangic}`,
    ...u,
    tamamlandi: false,
  }));
}

const ASAMA_SAYISI = 6;

const GRUPLAMA_TALIMATI = `Sen deneyimli bir öğretmen ve müfredat planlayıcısısın.
Sana bir ders kitabının sırayla numaralanmış konu listesi veriliyor. Görevin bu konuları kitabın sırasını bozmadan TAM OLARAK ${ASAMA_SAYISI} ARDIŞIK AŞAMAYA bölmek.

Kurallar:
- Tam olarak ${ASAMA_SAYISI} aşama olacak; ne eksik ne fazla.
- Her aşama bir veya daha fazla ARDIŞIK konudan oluşur; her konu tam olarak bir aşamada yer alır ve hiçbir konu atlanmaz.
- Birbirine bağlı konular (ör. bir kavram ve onun işlemleri) aynı aşamada kalsın; aşamaların iş yükü (sayfa sayısı) mümkün olduğunca dengeli olsun.
- "baslik" aşamanın kapsadığı konuları anlatan kısa Türkçe bir başlık olsun (en fazla 8 kelime).
- "ilk" ve "son" aşamaya giren ilk ve son konunun numarasıdır (1'den başlar).
- YALNIZCA şu JSON'u döndür:
{"asamalar":[{"baslik":"...","ilk":1,"son":7}]}`;

type Grup = { baslik: string; ilk: number; son: number };

// Konular yapay zekâ gruplaması başarısız olursa sayfa yüküne göre 6 ardışık parçaya bölünür.
function dengeliGrupla(konular: Unite[]): Grup[] {
  const toplam = konular.reduce((t, k) => t + (k.sayfaBitis - k.sayfaBaslangic + 1), 0);
  const gruplar: Grup[] = [];
  let ilk = 0;
  let birikim = 0;
  konular.forEach((k, i) => {
    birikim += k.sayfaBitis - k.sayfaBaslangic + 1;
    const kalanKonu = konular.length - 1 - i;
    const kalanGrup = ASAMA_SAYISI - gruplar.length - 1;
    const hedef = (toplam * (gruplar.length + 1)) / ASAMA_SAYISI;
    if (kalanGrup > 0 && (birikim >= hedef || kalanKonu === kalanGrup)) {
      gruplar.push({ baslik: konular[ilk].baslik, ilk, son: i });
      ilk = i + 1;
    }
  });
  if (ilk < konular.length) gruplar.push({ baslik: konular[ilk].baslik, ilk, son: konular.length - 1 });
  return gruplar;
}

function gruplariDogrula(ham: unknown, adet: number): Grup[] | null {
  if (!Array.isArray(ham) || ham.length !== ASAMA_SAYISI) return null;
  const gruplar = ham.map((g) => ({
    baslik: String(g?.baslik ?? "").trim().slice(0, 90),
    ilk: Math.round(Number(g?.ilk)) - 1,
    son: Math.round(Number(g?.son)) - 1,
  }));
  let beklenen = 0;
  for (const g of gruplar) {
    if (!g.baslik || g.ilk !== beklenen || g.son < g.ilk || g.son >= adet) return null;
    beklenen = g.son + 1;
  }
  return beklenen === adet ? gruplar : null;
}

async function altiAsamayaBol(model: string, konular: Unite[], ders: string): Promise<Unite[]> {
  let gruplar: Grup[] | null = null;
  if (konular.length > ASAMA_SAYISI) {
    try {
      const liste = konular
        .map((k, i) => `${i + 1}. ${k.baslik} (sayfa ${k.sayfaBaslangic}-${k.sayfaBitis})${k.altKonular.length ? ` — ${k.altKonular.join("; ")}` : ""}`)
        .join("\n");
      const text = await sohbetTamamla(model, [
        { role: "system", content: GRUPLAMA_TALIMATI },
        { role: "user", content: `${ders ? `Ders: ${ders}\n` : ""}Konu listesi (${konular.length} konu):\n${liste}` },
      ]);
      gruplar = gruplariDogrula(jsonCikar<{ asamalar?: unknown }>(text).asamalar, konular.length);
    } catch (hata) {
      console.error("[plan] Aşama gruplaması başarısız, dengeli bölme kullanılacak:", hata instanceof Error ? hata.message : hata);
    }
  }
  if (!gruplar) gruplar = konular.length > ASAMA_SAYISI ? dengeliGrupla(konular) : konular.map((k, i) => ({ baslik: k.baslik, ilk: i, son: i }));

  return gruplar.map((g, i) => {
    const icerik = konular.slice(g.ilk, g.son + 1);
    return {
      id: `a${i + 1}-${icerik[0].sayfaBaslangic}`,
      baslik: g.baslik,
      sayfaBaslangic: icerik[0].sayfaBaslangic,
      sayfaBitis: icerik[icerik.length - 1].sayfaBitis,
      altKonular: icerik.map((k) => (k.altKonular.length ? `${k.baslik}: ${k.altKonular.join("; ")}` : k.baslik)),
      tamamlandi: false,
    };
  });
}

export async function POST(req: Request) {
  let govde: { sayfalar?: GelenSayfa[]; model?: string; ders?: string };
  try {
    govde = await req.json();
  } catch {
    return Response.json({ hata: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const sayfalar = (govde.sayfalar ?? [])
    .filter((s) => Number.isFinite(s?.sayfaNo) && typeof s?.ozet === "string")
    .map((s) => ({ sayfaNo: s.sayfaNo, ozet: s.ozet.slice(0, 600).replace(/\s+/g, " ").trim() }))
    .filter((s) => s.ozet.length > 0);

  if (sayfalar.length === 0) {
    return Response.json({ hata: "Planlanacak sayfa metni bulunamadı." }, { status: 400 });
  }

  const model = VARSAYILAN_MODEL;
  const ders = dersAdiTemizle(govde.ders);
  const parcalar = chunklaraBol(sayfalar);

  try {
    const sonuclar: HamUnite[][] = new Array(parcalar.length);
    for (let i = 0; i < parcalar.length; i += ES_ZAMANLI) {
      const grup = parcalar.slice(i, i + ES_ZAMANLI);
      const cikti = await Promise.all(
        grup.map((p, j) => parcayiPlanla(model, p, i + j, parcalar.length, ders)),
      );
      cikti.forEach((c, j) => (sonuclar[i + j] = c));
    }

    const konular = normallestir(
      sonuclar.flat(),
      sayfalar[0].sayfaNo,
      sayfalar[sayfalar.length - 1].sayfaNo,
    );
    const uniteler = konular.length ? await altiAsamayaBol(model, konular, ders) : [];

    if (uniteler.length === 0) {
      return Response.json(
        { hata: "Yapay zekâ bu kitaptan ünite çıkaramadı. Lütfen tekrar deneyin." },
        { status: 422 },
      );
    }
    return Response.json({ uniteler });
  } catch (hata) {
    return hataYaniti(hata, model);
  }
}
