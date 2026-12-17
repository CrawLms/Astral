"use client";

import { useEffect } from "react";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { ALAN_H, ALAN_W } from "@/lib/ogretmen-cizim";

// Excalidraw'ın üst araç çubuğu ve alttaki soru paneli tahtanın üstüne binmesin diye bırakılan ekran payları.
const UST_PAY = 68;
const ALT_PAY = 84;
const YAN_PAY = 16;

// Tahta her zaman ders alanının tamamını gösterecek şekilde sığdırılır; kaydırma ve yakınlaştırma geri alınır.
export function useSabitTahta(api: ExcalidrawImperativeAPI | null) {
  useEffect(() => {
    if (!api) return;
    let uyguluyor = false;
    let kare = 0;

    const sabitle = () => {
      if (uyguluyor) return;
      const st = api.getAppState();
      const kullanW = Math.max(1, st.width - YAN_PAY * 2);
      const kullanH = Math.max(1, st.height - UST_PAY - ALT_PAY);
      const z = Math.max(0.1, Math.min(kullanW / ALAN_W, kullanH / ALAN_H));
      const sx = (st.width / z - ALAN_W) / 2;
      const sy = UST_PAY / z + (kullanH / z - ALAN_H) / 2;
      if (Math.abs(st.zoom.value - z) < 1e-4 && Math.abs(st.scrollX - sx) < 0.5 && Math.abs(st.scrollY - sy) < 0.5) return;
      uyguluyor = true;
      api.updateScene({ appState: { zoom: { value: z } as AppState["zoom"], scrollX: sx, scrollY: sy } });
      uyguluyor = false;
    };

    const planla = () => {
      cancelAnimationFrame(kare);
      kare = requestAnimationFrame(sabitle);
    };

    sabitle();
    const kaydirmaKapat = api.onScrollChange(planla);
    const degisimKapat = api.onChange(planla);
    window.addEventListener("resize", planla);
    return () => {
      cancelAnimationFrame(kare);
      kaydirmaKapat();
      degisimKapat();
      window.removeEventListener("resize", planla);
    };
  }, [api]);
}
