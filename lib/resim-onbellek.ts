"use client";

import { createStore, get, set, type UseStore } from "idb-keyval";
import { hedefResmiHazirla } from "@/lib/kalem-isleme";
import type { IllustrasyonResimAksiyonu, ResimHedefi, Sahne } from "@/lib/types";

const ESZAMANLI_SINIR = 3;

const bellek = new Map<string, Promise<string | null>>();
const hedefBellek = new Map<string, Promise<ResimHedefi[]>>();
let depo: UseStore | null = null;
const depoAl = () => (depo ??= createStore("astral-resim", "illustrasyonlar"));
const idbVar = () => typeof window !== "undefined" && "indexedDB" in window;

let aktif = 0;
const kuyruk: (() => void)[] = [];

async function sirayaGir<T>(is: () => Promise<T>, oncelikli = false): Promise<T> {
  if (aktif >= ESZAMANLI_SINIR) await new Promise<void>((r) => oncelikli ? kuyruk.unshift(r) : kuyruk.push(r));
  else aktif++;
  try {
    return await is();
  } finally {
    const sonraki = kuyruk.shift();
    if (sonraki) sonraki();
    else aktif--;
  }
}

async function sunucudanAl(tarif: string): Promise<string | null> {
  const yanit = await fetch("/api/resim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tarif }),
  });
  const veri = (await yanit.json().catch(() => ({}))) as { dataURL?: string };
  return typeof veri.dataURL === "string" && veri.dataURL.startsWith("data:image/") ? veri.dataURL : null;
}

async function yukle(tarif: string): Promise<string | null> {
  const anahtar = `resim:v2:${tarif}`;
  if (idbVar()) {
    const kayitli = await get<string>(anahtar, depoAl()).catch(() => undefined);
    if (kayitli) return kayitli;
  }
  const dataURL = await sirayaGir(() => sunucudanAl(tarif)).catch(() => null);
  if (dataURL && idbVar()) set(anahtar, dataURL, depoAl()).catch(() => {});
  return dataURL;
}

// Aynı tarif için tek istek: bellek içi Promise önbelleği + kalıcı IndexedDB önbelleği. Başarısız istekler önbellekten
// çıkarılır ki sonraki gösterimde yeniden denensin.
let gorselsizMod = false;
export const gorselsizModuAyarla = (acik: boolean) => {
  gorselsizMod = acik;
};

export function resimAl(tarif: string): Promise<string | null> {
  if (gorselsizMod) return Promise.resolve(null);
  let s = bellek.get(tarif);
  if (!s) {
    s = yukle(tarif).then((sonuc) => {
      if (!sonuc) bellek.delete(tarif);
      return sonuc;
    });
    bellek.set(tarif, s);
  }
  return s;
}

export function resimEtiketleri(aksiyonlar: IllustrasyonResimAksiyonu[]) {
  return [...new Set(aksiyonlar.flatMap((a) => (a.etiketler ?? []).map((e) => e.metin.trim()).filter(Boolean)))];
}

export function resimHedefleriAl(tarif: string, etiketler: string[]): Promise<ResimHedefi[]> {
  const adlar = [...new Set(etiketler)].sort().slice(0, 24);
  if (adlar.length === 0) return Promise.resolve([]);
  const anahtar = JSON.stringify([tarif, adlar]);
  const bulunan = hedefBellek.get(anahtar);
  if (bulunan) return bulunan;

  const sonuc = (async () => {
    const dataURL = await resimAl(tarif);
    if (!dataURL) throw new Error("Hedef resmi alınamadı");
    const resim = await hedefResmiHazirla(dataURL);
    let depoAnahtari: string | undefined;
    if (idbVar() && window.crypto.subtle) {
      const ozet = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(resim));
      const kimlik = Array.from(new Uint8Array(ozet), (b) => b.toString(16).padStart(2, "0")).join("");
      depoAnahtari = `hedef:v1:${JSON.stringify([kimlik, adlar])}`;
      const kayitli = await get<ResimHedefi[]>(depoAnahtari, depoAl()).catch(() => undefined);
      if (kayitli) return kayitli;
    }
    const yanit = await sirayaGir(() => fetch("/api/resim/hedefler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resim, etiketler: adlar }),
    }), true);
    if (!yanit.ok) throw new Error("Ok hedefleri alınamadı");
    const { hedefler } = await yanit.json() as { hedefler: ResimHedefi[] };
    if (depoAnahtari) void set(depoAnahtari, hedefler, depoAl()).catch(() => {});
    return hedefler;
  })().catch(() => {
    hedefBellek.delete(anahtar);
    return [];
  });
  hedefBellek.set(anahtar, sonuc);
  return sonuc;
}

export function resimleriOnYukle(sahneler: Sahne[]) {
  for (const s of sahneler) {
    const bloklar = new Map<string, IllustrasyonResimAksiyonu[]>();
    for (const v of s.vuruslar) {
      for (const a of v.aksiyonlar) {
        if (a.tip !== "illustrasyon_resim") continue;
        const grup = bloklar.get(a.gorsel) ?? [];
        grup.push(a);
        bloklar.set(a.gorsel, grup);
      }
    }
    for (const grup of bloklar.values()) {
      const tarif = grup.find((a) => a.resimTarifi)?.resimTarifi;
      if (!tarif) continue;
      void resimAl(tarif);
      void resimHedefleriAl(tarif, resimEtiketleri(grup));
    }
  }
}
