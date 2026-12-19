"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { KenarCubugu } from "./kenar-cubugu";
import { UstCubuk } from "./ust-cubuk";
import { AltPanel } from "./alt-panel";
import { AltyaziPaneli } from "./altyazi-paneli";
import { useSabitTahta } from "@/hooks/use-sabit-tahta";
import { KalemKatmani } from "./kalem-katmani";
import { MiniTest } from "./mini-test";
import { ogretmenSesiSec, VARSAYILAN_SES } from "@/lib/ogretmen-sesleri";
import { useOynatici } from "@/hooks/use-oynatici";
import { ANAHTARLAR, oku, sil, yaz } from "@/lib/depolama";
import type { HazirGorsel } from "@/lib/gorsel-donustur";
import { apiYanitiOku, baglantiHatasi } from "@/lib/api-yaniti";
import { birlesikGorselAl } from "@/lib/ogretmen-cizim";
import { gorselsizModuAyarla, resimleriOnYukle } from "@/lib/resim-onbellek";
import { tahtaFontlariniHazirla } from "@/lib/el-yazisi";
import { GorevKarti, SahneCizelgesi } from "./sahne-cizelgesi";
import { BosTahtaIpucu, TahtaYukleniyor } from "./tahta-ipuclari";
import type { Tema } from "./beyaz-tahta";
import {
  sahneGecerliMi,
  sahneMetni,
  MAKS_SAHNE,
  type DersPlaniYaniti,
  type SahneYaniti,
  type OgretmenModu,
  type Seviye,
  type Sahne,
  type SayfaMetni,
  type SoruYaniti,
  type TestSorusu,
  type TestYaniti,
  type Unite,
} from "@/lib/types";

tahtaFontlariniHazirla();

const BeyazTahta = dynamic(() => import("./beyaz-tahta"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Tahta hazırlanıyor…</div>
  ),
});

const OgretmenSahnesi = dynamic(() => import("./ogretmen-sahnesi"), { ssr: false });

type Konu = { baslik: string; uniteId: string | null; ders?: string };
type KayitliDers = { konu: Konu; metin: string; sahneler: Sahne[] };
type SoruIstegi = { metin: string; fotograf?: HazirGorsel | null; tahtaGonder?: boolean };

function mobilMi() {
  return !window.matchMedia("(min-width: 768px)").matches;
}

function vurusYoksay() {}

export default function DersUygulamasi() {
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const katmanRef = useRef<SVGSVGElement | null>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const aktifSiraRef = useRef(0);
  const [gorselsiz, setGorselsiz] = useState(false);
  useSabitTahta(api, aktifSiraRef);
  const [seviye, setSeviye] = useState<Seviye>("lise");
  const [gorevSonuc, setGorevSonuc] = useState<{ dogru: boolean; metin: string } | null>(null);
  const [hazir, setHazir] = useState(false);
  const [kenarAcik, setKenarAcik] = useState(() => !mobilMi());
  const [uniteler, setUniteler] = useState<Unite[]>([]);
  const [aktifUniteId, setAktifUniteId] = useState<string | null>(null);
  const [sayfalar, setSayfalar] = useState<SayfaMetni[]>([]);
  const [kitapAdi, setKitapAdi] = useState<string | null>(null);
  const [kitapDersi, setKitapDersi] = useState<string | null>(null);
  const [secilenDers, setSecilenDers] = useState("");
  const [sesAcik, setSesAcik] = useState(true);
  const [hiz, setHiz] = useState(1);
  const [ogretmenSesi, setOgretmenSesi] = useState<string>(VARSAYILAN_SES);
  const [ogretmenModu, setOgretmenModu] = useState<OgretmenModu>("anlatim");
  const [tema, setTema] = useState<Tema>(() => (document.documentElement.dataset.tema === "dark" ? "dark" : "light"));

  const [konu, setKonu] = useState<Konu | null>(null);
  const [konuMetni, setKonuMetni] = useState("");
  const [yukleniyor, setYukleniyor] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [test, setTest] = useState<TestSorusu[] | null>(null);
  const [testYukleniyor, setTestYukleniyor] = useState(false);

  const anlatimNesliRef = useRef(0);

  const sahneDegisti = useCallback(() => {
    setGorevSonuc(null);
  }, []);

  const oynatici = useOynatici({ apiRef, sesAcik, ogretmenSesi, hiz, onSahne: sahneDegisti, onVurus: vurusYoksay });
  const aktifSahne = oynatici.aktif >= 0 ? oynatici.sahneler[oynatici.aktif] : null;
  aktifSiraRef.current = oynatici.aktif;
  const yukleRef = useRef(oynatici.yukle);
  useEffect(() => {
    yukleRef.current = oynatici.yukle;
  }, [oynatici.yukle]);

  useEffect(() => {
    let iptal = false;
    (async () => {
      oku<Seviye>(ANAHTARLAR.seviye, "lise").then((sv) => {
        if (!iptal) setSeviye(sv);
      });
      oku<string>(ANAHTARLAR.secilenDers, "").then((d) => {
        if (!iptal) setSecilenDers((onceki) => onceki || d);
      });
      oku<string | null>(ANAHTARLAR.kitapDersi, null).then((d) => {
        if (!iptal) setKitapDersi(d);
      });
      oku<Tema | null>(ANAHTARLAR.tema, null).then((t) => {
        if (!iptal && t) setTema(t);
      });
      const [u, a, s, k, ses, h, mod, ders, os, gs] = await Promise.all([
        oku<Unite[]>(ANAHTARLAR.uniteler, []),
        oku<string | null>(ANAHTARLAR.aktifUnite, null),
        oku<SayfaMetni[]>(ANAHTARLAR.sayfalar, []),
        oku<string | null>(ANAHTARLAR.kitapAdi, null),
        oku<boolean>(ANAHTARLAR.ses, true),
        oku<number>(ANAHTARLAR.hiz, 1),
        oku<OgretmenModu>(ANAHTARLAR.mod, "anlatim"),
        oku<KayitliDers | null>(ANAHTARLAR.ders, null),
        oku<string>(ANAHTARLAR.ogretmenSesi, VARSAYILAN_SES),
        oku<boolean>(ANAHTARLAR.gorselsiz, false),
      ]);
      if (iptal) return;
      // Eski sürümler kitabı sayfa aralıklarına göre onlarca üniteye bölüyordu; bu planlar 6 aşamalı yapıya uymaz, kitap yeniden yüklenmeli.
      const planGuncel = u.length <= 6 && u.every((x) => x.id.startsWith("a"));
      setUniteler(planGuncel ? u : []);
      setAktifUniteId(planGuncel ? a : null);
      setSayfalar(planGuncel ? s : []);
      setKitapAdi(planGuncel ? k : null);
      setSesAcik(ses);
      setHiz(h);
      setOgretmenSesi(ogretmenSesiSec(os));
      setOgretmenModu(mod);
      setGorselsiz(gs);
      gorselsizModuAyarla(gs);
      if (ders?.sahneler?.length && ders.sahneler.every(sahneGecerliMi)) {
        setKonu(ders.konu);
        setKonuMetni(ders.metin);
        yukleRef.current(ders.sahneler, false);
        resimleriOnYukle(ders.sahneler);
      }
      setHazir(true);
    })();
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.uniteler, uniteler);
  }, [hazir, uniteler]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.aktifUnite, aktifUniteId);
  }, [hazir, aktifUniteId]);
  useEffect(() => {
    gorselsizModuAyarla(gorselsiz);
    if (hazir) yaz(ANAHTARLAR.gorselsiz, gorselsiz);
  }, [hazir, gorselsiz]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.ses, sesAcik);
  }, [hazir, sesAcik]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.ogretmenSesi, ogretmenSesi);
  }, [hazir, ogretmenSesi]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.hiz, hiz);
  }, [hazir, hiz]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.mod, ogretmenModu);
  }, [hazir, ogretmenModu]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.seviye, seviye);
  }, [hazir, seviye]);
  useEffect(() => {
    if (hazir) yaz(ANAHTARLAR.secilenDers, secilenDers);
  }, [hazir, secilenDers]);
  useEffect(() => {
    const kok = document.documentElement;
    kok.dataset.tema = tema;
    kok.style.colorScheme = tema;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "dark" ? "#121212" : "#ffffff");
    if (hazir) yaz(ANAHTARLAR.tema, tema);
  }, [hazir, tema]);

  const uniteMetni = useCallback(
    (unite: Unite) =>
      sayfalar
        .filter((s) => s.sayfaNo >= unite.sayfaBaslangic && s.sayfaNo <= unite.sayfaBitis && s.metin.trim())
        .map((s) => `[Sayfa ${s.sayfaNo}]\n${s.metin}`)
        .join("\n\n"),
    [sayfalar],
  );

  const anlatimIste = useCallback(
    async (yeniKonu: Konu, metin: string, altKonular: string[] = []) => {
      const nesil = ++anlatimNesliRef.current;
      setHata(null);
      setTest(null);
      if (mobilMi()) setKenarAcik(false);
      setYukleniyor(
        `"${yeniKonu.baslik}" için ${ogretmenModu === "sokratik" ? "Sokratik soru akışı" : "canlı tahta anlatımı"} hazırlanıyor…`,
      );
      oynatici.duraklat();
      oynatici.dahaGeliyor(false);
      const ortak = { gorselsiz, ogretmenModu, seviye, ders: yeniKonu.ders, baslik: yeniKonu.baslik, altKonular, metin };
      const gecerli = () => nesil === anlatimNesliRef.current;
      try {
        type Plan = Extract<DersPlaniYaniti, { plan: unknown }>["plan"];

        // Tüm dersin planını tek istekte istemek sağlayıcıda yarıda kesiliyordu; plan aşama aşama alınır.
        // 429 yanıtında yeniden deneme yapılmaz; ders aşamaları ve sahneler sırayla yüklenir.
        let istekSiniriHatasi: string | null = null;
        const asamaPlaniIste = async (asama: number, oncekiPlan: Plan): Promise<DersPlaniYaniti> => {
          let veri: DersPlaniYaniti = { hata: `${asama}. aşamanın planı alınamadı.` };
          for (let deneme = 0; deneme < 3; deneme++) {
            try {
              const yanit = await fetch("/api/tahta", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: "ders_plani", ...ortak, asama, oncekiPlan }),
              });
              if (yanit.status === 429) {
                veri = { hata: "İstek sınırına ulaşıldı (HTTP 429). Tekrar denemeden durdum; kota yenilenince yeniden deneyin." };
                break;
              }
              veri = await apiYanitiOku<DersPlaniYaniti>(yanit, "Ders planı");
            } catch (hata) {
              veri = { hata: baglantiHatasi(hata, "Ders planı") };
            }
            if (!gecerli()) return veri;
            if (!("hata" in veri) || /OMNIAI_API_KEY|bölgede|kota|erişim izni|429|istek sınırı/i.test(veri.hata)) break;
          }
          return veri;
        };

        const sahneIste = async (plan: Plan, sira: number, planDevamEdiyor: boolean): Promise<Sahne | null> => {
          for (let deneme = 0; deneme < 2; deneme++) {
            try {
              const yanit = await fetch("/api/tahta", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: "sahne", ...ortak, plan, sira, planDevamEdiyor }),
              });
              if (yanit.status === 429) {
                istekSiniriHatasi = "İstek sınırına ulaşıldı (HTTP 429). Yeni istek göndermeyi durdurdum; kota yenilenince yeniden deneyin.";
                return null;
              }
              const veri = await apiYanitiOku<SahneYaniti>(yanit, "Sahne");
              if ("sahne" in veri) return veri.sahne;
            } catch {
              // Bir kez daha denenir; yine olmazsa sahne atlanır ki ders durmasın.
            }
            if (!gecerli()) return null;
          }
          return null;
        };

        const plan: Plan = [];
        const uretilen: Sahne[] = [];
        let atlanan = 0;
        let planHatasi: string | null = null;
        setYukleniyor(`"${yeniKonu.baslik}": 1. aşamanın planı hazırlanıyor…`);

        for (let asama = 1; asama <= 6 && plan.length < MAKS_SAHNE && !istekSiniriHatasi; asama++) {
          if (asama > 1) setYukleniyor(`${asama}. aşamanın planı hazırlanıyor…`);
          const veri = await asamaPlaniIste(asama, [...plan]);
          if (!gecerli()) return;
          if ("hata" in veri) {
            planHatasi = veri.hata;
            break;
          }
          const ilk = plan.length;
          plan.push(...veri.plan.slice(0, MAKS_SAHNE - plan.length));
          const son = plan.length;
          const anlik = [...plan];
          const devam = asama < 6 && plan.length < MAKS_SAHNE;
          if (!uretilen.length) setYukleniyor(`1. aşama planı hazır (${son - ilk} sahne). İlk sahne çiziliyor…`);
          else setYukleniyor(`${asama}. aşama planı hazır (${son - ilk} sahne). Sahneler sırayla hazırlanıyor…`);

          for (let sira = ilk; sira < son; sira++) {
            const sahne = await sahneIste(anlik, sira, devam);
            if (!gecerli()) return;
            if (istekSiniriHatasi) break;
            if (!sahne) {
              atlanan++;
              continue;
            }
            resimleriOnYukle([sahne]);
            uretilen.push(sahne);
            if (uretilen.length === 1) {
              setKonu(yeniKonu);
              setKonuMetni(metin);
              setYukleniyor(null);
              oynatici.dahaGeliyor(true);
              oynatici.yukle([sahne]);
            } else {
              oynatici.sahneEkle(sahne);
            }
          }
          if (istekSiniriHatasi) {
            planHatasi = istekSiniriHatasi;
            break;
          }
        }
        oynatici.dahaGeliyor(false);
        if (planHatasi && !uretilen.length) return setHata(planHatasi);
        if (planHatasi) setHata(`Ders bir sonraki aşamada durdu: ${planHatasi}`);
        if (!uretilen.length) return setHata("Bu ünite için sahne üretilemedi. Tekrar deneyin.");
        if (atlanan) setHata(`${atlanan} sahne üretilemediği için atlandı; ders kalan sahnelerle sürüyor.`);
        const kayit: KayitliDers = { konu: yeniKonu, metin, sahneler: uretilen };
        yaz(ANAHTARLAR.ders, kayit);
      } catch (hata) {
        if (gecerli()) {
          oynatici.dahaGeliyor(false);
          setHata(baglantiHatasi(hata, "Anlatım"));
        }
      } finally {
        if (gecerli()) setYukleniyor(null);
      }
    },
    [gorselsiz, ogretmenModu, seviye, oynatici],
  );

  const uniteyiAnlat = useCallback(
    (unite: Unite) => {
      const metin = uniteMetni(unite);
      if (!metin) {
        setHata("Bu ünitenin metni bulunamadı. Kitap PDF'ini yeniden yükleyin.");
        return;
      }
      setAktifUniteId(unite.id);
      anlatimIste({ baslik: unite.baslik, uniteId: unite.id, ders: kitapDersi ?? undefined }, metin, unite.altKonular);
    },
    [uniteMetni, anlatimIste, kitapDersi],
  );

  const kitapHazir = useCallback(async (ad: string, yeniSayfalar: SayfaMetni[], yeniUniteler: Unite[], ders: string) => {
    setKitapAdi(ad);
    setKitapDersi(ders);
    yaz(ANAHTARLAR.kitapDersi, ders);
    setSayfalar(yeniSayfalar);
    setUniteler(yeniUniteler);
    setAktifUniteId(yeniUniteler[0]?.id ?? null);
    yaz(ANAHTARLAR.kitapAdi, ad);
    if (!(await yaz(ANAHTARLAR.sayfalar, yeniSayfalar))) {
      setHata("Kitap metni tarayıcıya kaydedilemedi. Sayfa yenilenirse PDF'i tekrar yüklemeniz gerekir.");
    }
  }, []);

  const sifirla = useCallback(() => {
    oynatici.yukle([], false);
    setUniteler([]);
    setSayfalar([]);
    setKitapAdi(null);
    setKitapDersi(null);
    setAktifUniteId(null);
    setKonu(null);
    setKonuMetni("");
    setTest(null);
    sil(ANAHTARLAR.sayfalar);
    sil(ANAHTARLAR.kitapAdi);
    sil(ANAHTARLAR.kitapDersi);
    sil(ANAHTARLAR.ders);
  }, [oynatici]);

  const ogretmeneSor = useCallback(
    async ({ metin, fotograf = null, tahtaGonder = true }: SoruIstegi) => {
      const api = apiRef.current;
      if (!api) return false;
      setHata(null);
      setGonderiliyor(true);
      oynatici.duraklat();
      try {
        const gorsel = tahtaGonder && !fotograf ? await birlesikGorselAl(api, katmanRef.current) : null;
        if (!metin && !gorsel && !fotograf) {
          setHata("Göndermek için bir şey yazın, fotoğraf ekleyin veya tahtaya çizin.");
          return false;
        }

        const yanit = await fetch("/api/tahta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "soru",
            gorselsiz,
            ogretmenModu,
            seviye,
            ders: konu?.ders,
            soru: metin,
            gorsel,
            fotograf: fotograf?.dataURL ?? null,
            uniteBaslik: konu?.baslik,
            sonAnlatim: aktifSahne ? sahneMetni(aktifSahne) : undefined,
            miniSoru: aktifSahne?.miniSoru ?? null,
          }),
        });
        const veri = await apiYanitiOku<SoruYaniti>(yanit, "Soru");
        if ("hata" in veri) {
          setHata(veri.hata);
          return false;
        }
        resimleriOnYukle([{ baslik: "", vuruslar: veri.vuruslar }]);
        oynatici.cevabiAnlat(
          {
            baslik: fotograf ? "Adım adım çözüm" : "Öğretmenin açıklaması",
            vuruslar: veri.vuruslar,
            fotograf: fotograf?.dataURL ?? null,
          },
          ogretmenModu === "sokratik" ? "bekle" : "gec",
        );
        return true;
      } catch (hata) {
        setHata(baglantiHatasi(hata, "Soru"));
        return false;
      } finally {
        setGonderiliyor(false);
      }
    },
    [ogretmenModu, seviye, konu, aktifSahne, oynatici],
  );

  const ozelCizimIste = useCallback(
    async (tarif: string) => {
      if (!tarif) {
        setHata("Ne çizmemi istediğini yaz.");
        return false;
      }
      setHata(null);
      setGonderiliyor(true);
      oynatici.duraklat();
      try {
        const yanit = await fetch("/api/tahta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "ozel_cizim", gorselsiz, seviye, ders: konu?.ders, uniteBaslik: konu?.baslik, tarif }),
        });
        const veri = await apiYanitiOku<SoruYaniti>(yanit, "Çizim");
        if ("hata" in veri) {
          setHata(veri.hata);
          return false;
        }
        const taslak: Sahne = { baslik: "Özel çizim", vuruslar: veri.vuruslar };
        resimleriOnYukle([taslak]);
        oynatici.cevabiAnlat(taslak, "gec");
        return true;
      } catch (hata) {
        setHata(baglantiHatasi(hata, "Çizim"));
        return false;
      } finally {
        setYukleniyor(null);
        setGonderiliyor(false);
      }
    },
    [seviye, konu, oynatici],
  );

  const ilTiklandi = useCallback(
    (plaka: number, ad: string) => {
      const g = oynatici.gorev;
      if (g?.tur !== "il_tikla") return;
      setGorevSonuc(plaka === g.dogruPlaka ? { dogru: true, metin: `Doğru! Bu ${ad}.` } : { dogru: false, metin: `${ad} değil, tekrar dene.` });
    },
    [oynatici.gorev],
  );

  const testOlustur = useCallback(async () => {
    if (!konu || !konuMetni) return;
    setHata(null);
    setTestYukleniyor(true);
    try {
      const yanit = await fetch("/api/tahta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "test", ders: konu.ders, baslik: konu.baslik, metin: konuMetni }),
      });
      const veri = await apiYanitiOku<TestYaniti>(yanit, "Test");
      if ("hata" in veri) setHata(veri.hata);
      else setTest(veri.sorular);
    } catch (hata) {
      setHata(baglantiHatasi(hata, "Mini test"));
    } finally {
      setTestYukleniyor(false);
    }
  }, [konu, konuMetni]);

  const testiTahtadaAcikla = useCallback(
    (soru: TestSorusu, verilen: number) => {
      setTest(null);
      const harf = (i: number) => String.fromCharCode(65 + i);
      void ogretmeneSor({
        tahtaGonder: false,
        metin: `Mini testteki şu soruyu yanlış cevapladım, lütfen tahtada çizerek açıkla.\nSoru: ${soru.soru}\nSeçenekler: ${soru.secenekler
          .map((s, i) => `${harf(i)}) ${s}`)
          .join(" | ")}\nBenim cevabım: ${harf(verilen)}) ${soru.secenekler[verilen]}\nDoğru cevap: ${harf(soru.dogruIndex)}) ${
          soru.secenekler[soru.dogruIndex]
        }`,
      });
    },
    [ogretmeneSor],
  );

  const tamamlaVeGec = useCallback(() => {
    if (!konu?.uniteId) return;
    const sira = uniteler.findIndex((u) => u.id === konu.uniteId);
    const guncel = uniteler.map((u) => (u.id === konu.uniteId ? { ...u, tamamlandi: true } : u));
    setUniteler(guncel);
    setTest(null);
    const sonraki = guncel.slice(sira + 1).find((u) => !u.tamamlandi) ?? guncel.find((u) => !u.tamamlandi);
    if (sonraki) {
      uniteyiAnlat(sonraki);
    } else {
      oynatici.duraklat();
    }
  }, [konu, uniteler, uniteyiAnlat, oynatici]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {kenarAcik && (
        <button
          type="button"
          aria-label="Ders planını kapat"
          onClick={() => setKenarAcik(false)}
          className="fixed inset-0 z-30 bg-foreground/30 backdrop-blur-[2px] md:hidden"
        />
      )}
      {kenarAcik && (
        <div className="kenar-giris fixed inset-y-0 left-0 z-40 w-[min(320px,86vw)] shadow-2xl md:static md:z-auto md:w-[300px] md:shadow-none">
          <KenarCubugu
            kitapAdi={kitapAdi}
            kitapDersi={kitapDersi}
            secilenDers={secilenDers}
            onDersDegis={setSecilenDers}
            uniteler={uniteler}
            aktifUniteId={aktifUniteId}
            anlatimYukleniyor={yukleniyor !== null}
            onKapat={() => setKenarAcik(false)}
            onKitapHazir={kitapHazir}
            onUniteSec={setAktifUniteId}
            onUniteAnlat={uniteyiAnlat}
            onMetinAnlat={(metin, ders) =>
              anlatimIste({ baslik: metin.length > 60 ? `${metin.slice(0, 57)}…` : metin, uniteId: null, ders }, metin)
            }
            onSifirla={sifirla}
          />
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <UstCubuk
          kenarAcik={kenarAcik}
          onKenarAc={() => setKenarAcik(true)}
          baslik={konu?.baslik ?? null}
          sahneSayisi={oynatici.sahneler.length}
          aktif={oynatici.aktif}
          vurusSayisi={aktifSahne?.vuruslar.length ?? 0}
          aktifVurus={oynatici.aktifVurus}
          oynatiliyor={oynatici.oynatiliyor}
          sesAcik={sesAcik}
          hiz={hiz}
          ogretmenSesi={ogretmenSesi}
          onOgretmenSesi={setOgretmenSesi}
          ogretmenModu={ogretmenModu}
          onHiz={setHiz}
          seviye={seviye}
          onSeviye={setSeviye}
          onMod={setOgretmenModu}
          onOynat={oynatici.oynat}
          onDuraklat={oynatici.duraklat}
          onOnceki={oynatici.onceki}
          onSonraki={oynatici.sonraki}
          onGeri={() => oynatici.saniyeAtla(-5)}
          onIleri={() => oynatici.saniyeAtla(5)}
          onSes={() => setSesAcik((s) => !s)}
          gorselsiz={gorselsiz}
          onGorselsiz={() => setGorselsiz((g) => !g)}
          onTemizle={oynatici.tahtayiTemizle}
        />
        <SahneCizelgesi sahneler={oynatici.sahneler} aktif={oynatici.aktif} onSec={oynatici.sahneyeGit} />
        <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <div className="flex h-36 shrink-0 md:h-auto md:self-stretch">
          <AltyaziPaneli
            sahne={aktifSahne ?? undefined}
            sahneSira={oynatici.aktif}
            sahneSayisi={oynatici.sahneler.length}
            aktifVurus={oynatici.aktifVurus}
            ilerleme={oynatici.ilerleme}
            sonrakiBekleniyor={oynatici.sonrakiBekleniyor}
          />
        </div>
        <div className={`relative isolate min-h-0 min-w-0 flex-1 ${tema === "dark" ? "bg-[#121212]" : "bg-white"}`}>
          <OgretmenSahnesi
            api={api}
            svgRef={katmanRef}
            canliRef={oynatici.canliRef}
            sahneler={oynatici.sahneler}
            aktif={oynatici.aktif}
            aktifVurus={oynatici.aktifVurus}
            ilerleme={oynatici.ilerleme}
            ilTiklama={oynatici.gorev?.tur === "il_tikla" && !gorevSonuc?.dogru ? ilTiklandi : undefined}
          />
          <BeyazTahta
            onApi={(yeniApi) => {
              apiRef.current = yeniApi;
              setApi(yeniApi);
            }}
            tema={tema}
            onTemaDegistir={() => setTema((t) => (t === "dark" ? "light" : "dark"))}
          />
          <KalemKatmani apiRef={apiRef} canliRef={oynatici.canliRef} />
          {!oynatici.sahneler.length && !yukleniyor && <BosTahtaIpucu kitapVar={uniteler.length > 0} />}
          {yukleniyor && <TahtaYukleniyor metin={yukleniyor} />}
          {oynatici.gorev && (
            <GorevKarti
              gorev={oynatici.gorev}
              sonuc={gorevSonuc}
              onGec={() => {
                setGorevSonuc(null);
                oynatici.gorevTamamla();
              }}
            />
          )}
          {test && konu && (
            <MiniTest baslik={konu.baslik} sorular={test} onKapat={() => setTest(null)} onTahtadaAcikla={testiTahtadaAcikla} />
          )}
        </div>
        </div>
        <AltPanel
          miniSoru={aktifSahne?.miniSoru ?? null}
          soruBekliyor={oynatici.soruBekliyor}
          hata={hata}
          onHataKapat={() => setHata(null)}
          gonderiliyor={gonderiliyor}
          onGonder={(metin, fotograf) => ogretmeneSor({ metin, fotograf })}
          onCizimIste={ozelCizimIste}
          tamamlaGorunur={Boolean(konu?.uniteId) && oynatici.sahneler.length > 0}
          onTamamla={tamamlaVeGec}
          testGorunur={Boolean(konu && konuMetni) && oynatici.bitti}
          testYukleniyor={testYukleniyor}
          onTestOlustur={testOlustur}
        />
      </main>
    </div>
  );
}
