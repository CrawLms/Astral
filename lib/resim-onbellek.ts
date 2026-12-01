"use client";

import { createStore, get, set, type UseStore } from "idb-keyval";
import type { Sahne } from "@/lib/types";

const ESZAMANLI_SINIR = 3;

const bellek = new Map<string, Promise<string | null>>();
let depo: UseStore | null = null;
const depoAl = () => (depo ??= createStore("astral-resim", "illustrasyonlar"));
const idbVar = () => typeof window !== "undefined" && "indexedDB" in window;

let aktif = 0;
const kuyruk: (() => void)[] = [];

async function sirayaGir<T>(is: () => Promise<T>): Promise<T> {
  if (aktif >= ESZAMANLI_SINIR) await new Promise<void>((r) => kuyruk.push(r));
  aktif++;
  try {
    return await is();
  } finally {
    aktif--;
    kuyruk.shift()?.();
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
export function resimAl(tarif: string): Promise<string | null> {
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

export function sahneResimTarifleri(sahneler: Sahne[]): string[] {
  const tarifler = new Set<string>();
  for (const s of sahneler) {
    for (const v of s.vuruslar) {
      for (const a of v.aksiyonlar) if (a.tip === "illustrasyon_resim" && a.resimTarifi) tarifler.add(a.resimTarifi);
    }
  }
  return [...tarifler];
}

// Ders yüklenir yüklenmez sahnelerdeki tüm resimleri sırayla (en fazla 3 eşzamanlı) önbelleğe alır.
export function resimleriOnYukle(sahneler: Sahne[]) {
  for (const tarif of sahneResimTarifleri(sahneler)) void resimAl(tarif);
}
