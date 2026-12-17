"use client";

import { useEffect, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { sahneyeOdaklan } from "@/lib/ogretmen-cizim";

// Excalidraw'ın üst araç çubuğu ve alttaki soru paneli tahtanın üstüne binmesin diye bırakılan ekran payları.
const UST_PAY = 68;
const ALT_PAY = 84;

// Tahta yalnızca pencere boyutu değişince etkin sahneye yeniden sığdırılır. Sahne geçişinde oynatıcı zaten
// odaklanır; öğrencinin yaptığı yakınlaştırma ve kaydırma ise sahne değişene kadar korunur.
export function useSabitTahta(api: ExcalidrawImperativeAPI | null, aktifSira: RefObject<number>) {
  useEffect(() => {
    if (!api) return;
    let kare = 0;
    const sigdir = () => sahneyeOdaklan(api, Math.max(0, aktifSira.current), { topInset: UST_PAY, bottomInset: ALT_PAY });
    const planla = () => {
      cancelAnimationFrame(kare);
      kare = requestAnimationFrame(sigdir);
    };
    sigdir();
    window.addEventListener("resize", planla);
    return () => {
      cancelAnimationFrame(kare);
      window.removeEventListener("resize", planla);
    };
  }, [api, aktifSira]);
}
