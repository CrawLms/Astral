"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { alanY, ilerlemeDeposuOlustur, renkCoz, sahneyeOdaklan, yerlesim } from "@/lib/ogretmen-cizim";
import { vurusKatmani, type CevapSonrasi, type MiniGorev, type Sahne, type Vurus } from "@/lib/types";

export type CanliKatman = {
  kalem: { x: number; y: number } | null;
  vurgu: { x: number; y: number; w: number; h: number; bitis: number } | null;
};

type Secenekler = {
  apiRef: RefObject<ExcalidrawImperativeAPI | null>;
  sesAcik: boolean;
  ogretmenSesi: string;
  hiz: number;
  onSahne: (sahne: Sahne, sira: number) => void;
  onVurus: (sahne: Sahne, vurus: Vurus, sira: number) => void;
};

const KELIME_MS = 400;
const SES_BEKLEME_MS = 1400;
const SES_ISTEK_ZAMAN_ASIMI_MS = 62000;
const bekle = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const tahminiSure = (metin: string, hiz: number) => Math.max(1400, metin.trim().split(/\s+/).filter(Boolean).length * KELIME_MS) / hiz;
type KonusmaSaati = (simdi: number) => number;

function turkceSes() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const sesler = window.speechSynthesis.getVoices();
  return sesler.find((s) => s.lang === "tr-TR") ?? sesler.find((s) => s.lang.startsWith("tr")) ?? null;
}

function latexOnYukle(vurus: Vurus | undefined) {
  for (const a of vurus?.aksiyonlar ?? []) {
    if (a.tip === "formul_ve_not" && a.latex) void import("@/components/ogretmen-sahnesi").then((m) => m.latexHazirla(a.latex!, renkCoz(a.renk, "#7048e8")));
  }
}

export function useOynatici({ apiRef, sesAcik, ogretmenSesi, hiz, onSahne, onVurus }: Secenekler) {
  const [sahneler, setSahneler] = useState<Sahne[]>([]);
  const [aktif, setAktif] = useState(-1);
  const [aktifVurus, setAktifVurus] = useState(0);
  const [oynatiliyor, setOynatiliyor] = useState(false);
  const [soruBekliyor, setSoruBekliyor] = useState(false);
  const [gorev, setGorev] = useState<MiniGorev | null>(null);
  const [konusuyor, setKonusuyor] = useState(false);
  const [bitti, setBitti] = useState(false);
  const [ilerleme] = useState(ilerlemeDeposuOlustur);

  const canliRef = useRef<CanliKatman>({ kalem: null, vurgu: null });
  const playbackTokenRef = useRef(0);
  const sahnelerRef = useRef<Sahne[]>([]);
  const aktifRef = useRef(-1);
  const aktifVurusRef = useRef(0);
  const sahneBittiRef = useRef(false);
  const sesAcikRef = useRef(sesAcik);
  const hizRef = useRef(hiz);
  const sesIdRef = useRef(ogretmenSesi);
  const onSahneRef = useRef(onSahne);
  const onVurusRef = useRef(onVurus);
  const sesiBitirRef = useRef<(() => void) | null>(null);
  const hazirSeslerRef = useRef(new Map<string, Promise<Blob | null>>());
  const hazirlananSeslerRef = useRef(0);
  const sahneyiOynatRef = useRef<(sira: number, baslangic?: number) => void>(() => {});

  useEffect(() => {
    onSahneRef.current = onSahne;
    onVurusRef.current = onVurus;
  }, [onSahne, onVurus]);
  useEffect(() => {
    sesIdRef.current = ogretmenSesi;
  }, [ogretmenSesi]);
  useEffect(() => {
    hizRef.current = hiz;
  }, [hiz]);
  useEffect(() => {
    sesAcikRef.current = sesAcik;
    if (!sesAcik) sesiBitirRef.current?.();
  }, [sesAcik]);

  const durdur = useCallback(() => {
    playbackTokenRef.current++;
    sesiBitirRef.current?.();
    canliRef.current.kalem = null;
    canliRef.current.vurgu = null;
    setKonusuyor(false);
  }, []);

  const sesiHazirla = useCallback((hamMetin: string | undefined) => {
    const metin = hamMetin?.trim();
    if (!metin || !sesAcikRef.current) return;
    const sesId = sesIdRef.current;
    const anahtar = JSON.stringify([sesId, metin]);
    const hazir = hazirSeslerRef.current;
    const bulunan = hazir.get(anahtar);
    if (bulunan) return bulunan;
    if (hazirlananSeslerRef.current >= 2) return;

    hazirlananSeslerRef.current++;
    const sonuc = fetch("/api/ses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metin, sesId }),
      signal: AbortSignal.timeout(SES_ISTEK_ZAMAN_ASIMI_MS),
    }).then(async (yanit) => (yanit.ok ? await yanit.blob() : null))
      .catch(() => null)
      .then((ses) => {
        hazirlananSeslerRef.current--;
        if (!ses && hazir.get(anahtar) === sonuc) hazir.delete(anahtar);
        return ses;
      });
    hazir.set(anahtar, sonuc);
    if (hazir.size > 8) hazir.delete(hazir.keys().next().value!);
    return sonuc;
  }, []);

  const seslendir = useCallback((metin: string, token: number, saatBaslat: (saat: KonusmaSaati) => void) => {
    return new Promise<void>((resolve) => {
      let bitti = false;
      let sesiTemizle: (() => void) | undefined;
      let beklemeZamanlayicisi: number | undefined;
      let oynatmaZamanlayicisi: number | undefined;
      const tamam = () => {
        if (bitti) return;
        bitti = true;
        window.clearTimeout(beklemeZamanlayicisi);
        window.clearTimeout(oynatmaZamanlayicisi);
        if (sesiBitirRef.current === tamam) sesiBitirRef.current = null;
        sesiTemizle?.();
        resolve();
      };
      if (!metin.trim() || token !== playbackTokenRef.current || !sesAcikRef.current) return tamam();
      sesiBitirRef.current = tamam;
      const sure = tahminiSure(metin, hizRef.current);
      const yerelSes = turkceSes();
      const tarayiciSesi = () => {
        if (bitti || token !== playbackTokenRef.current || !sesAcikRef.current || !("speechSynthesis" in window)) return tamam();
        window.clearTimeout(oynatmaZamanlayicisi);
        oynatmaZamanlayicisi = window.setTimeout(tamam, sure * 2.5 + 5000);
        const soz = new SpeechSynthesisUtterance(metin);
        soz.lang = "tr-TR";
        const ses = yerelSes ?? turkceSes();
        if (ses) soz.voice = ses;
        soz.rate = hizRef.current;
        let okunan = 0;
        soz.onstart = () => {
          const baslangic = performance.now();
          saatBaslat((simdi) => Math.max(okunan, Math.min(0.95, (simdi - baslangic) / sure)));
        };
        soz.onboundary = (e) => {
          okunan = Math.max(okunan, (e.charIndex + (e.charLength || 0)) / metin.length);
        };
        soz.onend = tamam;
        soz.onerror = tamam;
        sesiTemizle = () => {
          soz.onstart = soz.onboundary = soz.onend = soz.onerror = null;
          window.speechSynthesis.cancel();
        };
        window.speechSynthesis.speak(soz);
      };
      const hazirlanan = sesiHazirla(metin);
      if (!hazirlanan) return tarayiciSesi();
      let tarayiciyaGecti = false;
      if (yerelSes) {
        beklemeZamanlayicisi = window.setTimeout(() => {
          tarayiciyaGecti = true;
          tarayiciSesi();
        }, SES_BEKLEME_MS);
      }
      void hazirlanan.then((blob) => {
        if (bitti || tarayiciyaGecti) return;
        window.clearTimeout(beklemeZamanlayicisi);
        if (!blob) return tarayiciSesi();

        const adres = URL.createObjectURL(blob);
        const ses = new Audio(adres);
        ses.playbackRate = hizRef.current;
        const temizle = () => {
          ses.onplaying = ses.onended = ses.onerror = null;
          ses.pause();
          URL.revokeObjectURL(adres);
        };
        sesiTemizle = temizle;
        const oynatmaHatasi = () => {
          if (bitti || sesiTemizle !== temizle) return;
          temizle();
          sesiTemizle = undefined;
          tarayiciSesi();
        };
        oynatmaZamanlayicisi = window.setTimeout(oynatmaHatasi, SES_BEKLEME_MS);
        ses.onplaying = () => {
          window.clearTimeout(oynatmaZamanlayicisi);
          const sureMs = Number.isFinite(ses.duration) ? ses.duration * 1000 / ses.playbackRate : sure;
          oynatmaZamanlayicisi = window.setTimeout(tamam, sureMs + 5000);
          saatBaslat(() => (ses.duration > 0 ? ses.currentTime / ses.duration : 0));
        };
        ses.onended = tamam;
        ses.onerror = oynatmaHatasi;
        void ses.play().catch(oynatmaHatasi);
      });
    });
  }, [sesiHazirla]);

  const konus = useCallback(
    async (metin: string, token: number) => {
      if (!sesAcikRef.current) return;
      await seslendir(metin, token, () => setKonusuyor(true));
      if (token === playbackTokenRef.current) setKonusuyor(false);
    },
    [seslendir],
  );

  const vurusuOynat = useCallback(
    async (vurus: Vurus, token: number, cizimeBasla: () => void) => {
      const sesli = sesAcikRef.current && Boolean(vurus.soz.trim());
      const sure = vurus.soz.trim() ? tahminiSure(vurus.soz, hizRef.current) : 350;
      const baslangic = performance.now();
      let saat: KonusmaSaati | undefined;
      let bitis: number | undefined;
      let bitisIlerlemesi = 0;
      let ilerlenen = 0;
      if (!sesli) cizimeBasla();

      const konusma = sesli
        ? seslendir(vurus.soz, token, (okuyucu) => {
            if (token !== playbackTokenRef.current) return;
            if (!saat) cizimeBasla();
            saat = okuyucu;
            setKonusuyor(true);
          }).then(() => {
            bitis = performance.now();
            bitisIlerlemesi = ilerlenen;
            if (token !== playbackTokenRef.current) return;
            setKonusuyor(false);
            if (!saat) cizimeBasla();
          })
        : Promise.resolve();

      const cizim = new Promise<void>((resolve) => {
        const kare = (simdi: number) => {
          if (token !== playbackTokenRef.current) return resolve();
          let p = 0;
          if (!sesli) p = (simdi - baslangic) / sure;
          else if (bitis !== undefined) {
            const kapanis = saat ? 140 : Math.min(sure, 1500);
            p = bitisIlerlemesi + (1 - bitisIlerlemesi) * (simdi - bitis) / kapanis;
          } else if (saat) p = saat(simdi);
          ilerlenen = Math.min(1, Math.max(ilerlenen, p));
          ilerleme.ayarla(ilerlenen);
          if (ilerlenen >= 1) return resolve();
          requestAnimationFrame(kare);
        };
        requestAnimationFrame(kare);
      });

      await Promise.all([cizim, konusma]);
      if (token === playbackTokenRef.current) setKonusuyor(false);
    },
    [ilerleme, seslendir],
  );

  const vurgula = useCallback((sahne: Sahne, sira: number, vurus: Vurus) => {
    const hedef = vurus.aksiyonlar.find((a) => a.tip === "vurgula");
    if (!hedef) return;
    const blok = yerlesim(sahne, { katman: vurusKatmani(vurus) }).get(hedef.gorsel);
    if (blok) canliRef.current.vurgu = { x: blok.kutu.x, y: alanY(sira) + blok.kutu.y, w: blok.kutu.w, h: blok.kutu.h, bitis: performance.now() + 2600 / hizRef.current };
  }, []);

  const sahneyiOynat = useCallback(
    async (sira: number, baslangicVurus = 0) => {
      const sahne = sahnelerRef.current[sira];
      if (!sahne) return;
      durdur();
      const token = playbackTokenRef.current;
      aktifRef.current = sira;
      aktifVurusRef.current = baslangicVurus;
      sahneBittiRef.current = false;
      setAktif(sira);
      setAktifVurus(baslangicVurus);
      ilerleme.ayarla(0);
      setSoruBekliyor(false);
      setGorev(null);
      setBitti(false);
      setOynatiliyor(true);
      if (apiRef.current) sahneyeOdaklan(apiRef.current, sira);
      onSahneRef.current(sahne, sira);
      latexOnYukle(sahne.vuruslar[baslangicVurus]);
      void sesiHazirla(sahne.vuruslar[baslangicVurus]?.soz);

      for (let i = baslangicVurus; i < sahne.vuruslar.length; i++) {
        if (token !== playbackTokenRef.current) return;
        const vurus = sahne.vuruslar[i];
        aktifVurusRef.current = i;
        setAktifVurus(i);
        ilerleme.ayarla(0);
        onVurusRef.current(sahne, vurus, sahne.ek ? -1 : sira);
        latexOnYukle(sahne.vuruslar[i + 1]);
        const sonrakiMetin = sahne.vuruslar[i + 1]?.soz ?? (
          sahne.miniGorev ? `Mini görev: ${sahne.miniGorev.yonerge}` :
          sahne.miniSoru ? `Şimdi sana bir soru: ${sahne.miniSoru}` :
          sahnelerRef.current[sira + 1]?.vuruslar[0]?.soz
        );
        const oynatma = vurusuOynat(vurus, token, () => vurgula(sahne, sira, vurus));
        void sesiHazirla(sonrakiMetin);
        await oynatma;
      }
      if (token !== playbackTokenRef.current) return;

      aktifVurusRef.current = sahne.vuruslar.length;
      setAktifVurus(sahne.vuruslar.length);
      ilerleme.ayarla(0);
      sahneBittiRef.current = true;
      const son = sira === sahnelerRef.current.length - 1;

      if (sahne.cevaplandi === "bekle") {
        setOynatiliyor(false);
        setSoruBekliyor(Boolean(sahne.miniSoru));
        if (son) setBitti(true);
        return;
      }
      if (sahne.cevaplandi === "gec") {
        if (!son && !sahne.ek) {
          await bekle(700 / hizRef.current);
          if (token === playbackTokenRef.current) sahneyiOynatRef.current(sira + 1);
          return;
        }
        setOynatiliyor(false);
        setBitti(true);
        return;
      }
      if (sahne.miniGorev) {
        setGorev(sahne.miniGorev);
        await konus(`Mini görev: ${sahne.miniGorev.yonerge}`, token);
        if (token !== playbackTokenRef.current) return;
        setOynatiliyor(false);
        return;
      }
      if (sahne.miniSoru) {
        await konus(`Şimdi sana bir soru: ${sahne.miniSoru}`, token);
        if (token !== playbackTokenRef.current) return;
        setOynatiliyor(false);
        setSoruBekliyor(true);
        if (son) setBitti(true);
        return;
      }
      const sonraki = sahnelerRef.current[sira + 1];
      if (sonraki && !sahne.ek) {
        await bekle(450 / hizRef.current);
        if (token === playbackTokenRef.current) sahneyiOynatRef.current(sira + 1);
        return;
      }
      setOynatiliyor(false);
      if (!sahne.ek) setBitti(true);
    },
    [apiRef, durdur, ilerleme, konus, sesiHazirla, vurgula, vurusuOynat],
  );

  useEffect(() => {
    sahneyiOynatRef.current = sahneyiOynat;
  }, [sahneyiOynat]);

  const duraklat = useCallback(() => {
    durdur();
    setOynatiliyor(false);
  }, [durdur]);

  const oynat = useCallback(() => {
    const liste = sahnelerRef.current;
    if (!liste.length) return;
    const mevcut = aktifRef.current;
    if (mevcut < 0) return void sahneyiOynat(0);
    if (sahneBittiRef.current) return void sahneyiOynat(mevcut + 1 < liste.length ? mevcut + 1 : mevcut);
    void sahneyiOynat(mevcut, aktifVurusRef.current);
  }, [sahneyiOynat]);

  const sahneyeGit = useCallback((sira: number) => void sahneyiOynat(Math.max(0, Math.min(sahnelerRef.current.length - 1, sira))), [sahneyiOynat]);

  const sonraki = useCallback(() => {
    if (aktifRef.current + 1 < sahnelerRef.current.length) void sahneyiOynat(aktifRef.current + 1);
  }, [sahneyiOynat]);

  const onceki = useCallback(() => {
    if (sahnelerRef.current.length) void sahneyiOynat(Math.max(0, aktifRef.current - 1));
  }, [sahneyiOynat]);

  const gorevTamamla = useCallback(() => {
    setGorev(null);
    if (aktifRef.current + 1 < sahnelerRef.current.length) void sahneyiOynat(aktifRef.current + 1);
    else setBitti(true);
  }, [sahneyiOynat]);

  const yukle = useCallback(
    (yeni: Sahne[], hemenOynat = true) => {
      durdur();
      sahnelerRef.current = yeni;
      aktifRef.current = -1;
      aktifVurusRef.current = 0;
      sahneBittiRef.current = false;
      setSahneler(yeni);
      setAktif(-1);
      setAktifVurus(0);
      setSoruBekliyor(false);
      setGorev(null);
      setBitti(false);
      setOynatiliyor(false);
      ilerleme.ayarla(0);
      void sesiHazirla(yeni[0]?.vuruslar[0]?.soz);
      if (yeni.length && hemenOynat) void sahneyiOynat(0);
    },
    [durdur, ilerleme, sahneyiOynat, sesiHazirla],
  );

  const ekSahneOynat = useCallback(
    (sahne: Sahne) => {
      const yeni = [...sahnelerRef.current, { ...sahne, ek: true }];
      sahnelerRef.current = yeni;
      setSahneler(yeni);
      void sahneyiOynat(yeni.length - 1);
    },
    [sahneyiOynat],
  );

  const cevabiAnlat = useCallback(
    (cevap: { baslik: string; vuruslar: Vurus[]; fotograf?: string | null }, sonra: CevapSonrasi) => {
      const sira = aktifRef.current;
      const sahne = sahnelerRef.current[sira];
      if (!sahne) {
        ekSahneOynat({ baslik: cevap.baslik, miniSoru: null, vuruslar: cevap.vuruslar, fotograf: cevap.fotograf ?? null });
        return;
      }
      const katman = (sahne.katmanlar?.length ?? 0) + 1;
      const sahneBitti = sahneBittiRef.current;
      const ekleme = sahneBitti ? sahne.vuruslar.length : Math.min(sahne.vuruslar.length, aktifVurusRef.current + 1);
      const cevapVuruslari: Vurus[] = cevap.vuruslar.map((v) => ({
        ...v,
        id: `${v.id}-k${katman}`,
        katman,
        aksiyonlar: v.aksiyonlar.map((a) => ({ ...a, gorsel: `k${katman}-${a.gorsel}` })),
      }));
      const guncel: Sahne = {
        ...sahne,
        vuruslar: [...sahne.vuruslar.slice(0, ekleme), ...cevapVuruslari, ...sahne.vuruslar.slice(ekleme)],
        katmanlar: [...(sahne.katmanlar ?? []), { baslik: cevap.baslik, fotograf: cevap.fotograf ?? null }],
        cevaplandi: sahneBitti ? sonra : sahne.cevaplandi,
      };
      const yeni = sahnelerRef.current.map((s, i) => (i === sira ? guncel : s));
      sahnelerRef.current = yeni;
      setSahneler(yeni);
      void sahneyiOynat(sira, ekleme);
    },
    [ekSahneOynat, sahneyiOynat],
  );

  // Arka planda gelen çizim güncellemelerini uygular. Oynatılmakta olan sahne yarıda değişmesin diye ilk vuruşu
  // geçildiyse atlanır; çağıran taraf sahne değişiminde yeniden dener.
  const sahneleriGuncelle = useCallback((guncelle: (sahne: Sahne, sira: number) => Sahne): Sahne[] | null => {
    let degisti = false;
    const yeni = sahnelerRef.current.map((s, i) => {
      if (i === aktifRef.current && !sahneBittiRef.current && aktifVurusRef.current > 0) return s;
      const g = guncelle(s, i);
      if (g !== s) degisti = true;
      return g;
    });
    if (!degisti) return null;
    sahnelerRef.current = yeni;
    setSahneler(yeni);
    return yeni;
  }, []);

  const tahtayiTemizle = useCallback(() => {
    apiRef.current?.updateScene({ elements: [], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  }, [apiRef]);

  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
    return () => {
      playbackTokenRef.current++;
      sesiBitirRef.current?.();
    };
  }, []);

  return {
    canliRef,
    ilerleme,
    sahneler,
    aktif,
    aktifVurus,
    oynatiliyor,
    soruBekliyor,
    gorev,
    konusuyor,
    bitti,
    yukle,
    oynat,
    duraklat,
    sonraki,
    onceki,
    sahneyeGit,
    gorevTamamla,
    tahtayiTemizle,
    ekSahneOynat,
    cevabiAnlat,
    sahneleriGuncelle,
  };
}
