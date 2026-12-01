"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { CanliKatman } from "@/hooks/use-oynatici";

type Props = {
  apiRef: RefObject<ExcalidrawImperativeAPI | null>;
  canliRef: RefObject<CanliKatman>;
};

const VURGU_BOSLUK = 14;

export function KalemKatmani({ apiRef, canliRef }: Props) {
  const kalemRef = useRef<HTMLDivElement>(null);
  const vurguRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let kare = 0;
    const dongu = () => {
      kare = requestAnimationFrame(dongu);
      const api = apiRef.current;
      const kalem = kalemRef.current;
      const vurgu = vurguRef.current;
      if (!api || !kalem || !vurgu) return;
      const { scrollX, scrollY, zoom } = api.getAppState();
      const z = zoom.value;
      const canli = canliRef.current;

      if (canli.kalem) {
        const x = (canli.kalem.x + scrollX) * z;
        const y = (canli.kalem.y + scrollY) * z;
        kalem.style.opacity = "1";
        kalem.style.transform = `translate(${x}px, ${y}px)`;
      } else {
        kalem.style.opacity = "0";
      }

      const v = canli.vurgu;
      if (v && performance.now() < v.bitis) {
        vurgu.style.opacity = "1";
        vurgu.style.transform = `translate(${(v.x + scrollX) * z - VURGU_BOSLUK}px, ${(v.y + scrollY) * z - VURGU_BOSLUK}px)`;
        vurgu.style.width = `${v.w * z + VURGU_BOSLUK * 2}px`;
        vurgu.style.height = `${v.h * z + VURGU_BOSLUK * 2}px`;
      } else {
        if (v) canli.vurgu = null;
        vurgu.style.opacity = "0";
      }
    };
    kare = requestAnimationFrame(dongu);
    return () => cancelAnimationFrame(kare);
  }, [apiRef, canliRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden>
      <div
        ref={vurguRef}
        className="lazer-halkasi absolute left-0 top-0 rounded-[40%] border-[3px] border-[#e03131] opacity-0 transition-opacity duration-300"
      />
      <div ref={kalemRef} className="absolute left-0 top-0 select-none opacity-0 transition-opacity duration-100 will-change-transform">
        <svg
          width="28"
          height="21.7"
          viewBox="0 0 84 26" preserveAspectRatio="none"
          className="absolute left-0 top-0 overflow-visible drop-shadow-[0_3px_3px_rgb(15_23_42/0.35)]"
          style={{ transformOrigin: "0 10.85px", transform: "translateY(-10.85px) rotate(-32deg)" }}
        >
          <defs>
            <linearGradient id="kalem-govde" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9775fa" />
              <stop offset="0.5" stopColor="#7048e8" />
              <stop offset="1" stopColor="#4c2bb8" />
            </linearGradient>
            <linearGradient id="kalem-ahsap" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe8cc" />
              <stop offset="1" stopColor="#e8b27a" />
            </linearGradient>
          </defs>
          <path d="M0 13 L16 5 L16 21 Z" fill="url(#kalem-ahsap)" />
          <path d="M0 13 L5.2 10.4 L5.2 15.6 Z" fill="#1e1e1e" />
          <rect x="16" y="5" width="50" height="16" rx="2" fill="url(#kalem-govde)" />
          <rect x="18" y="7" width="46" height="2.6" rx="1.3" fill="#fff" opacity="0.35" />
          <rect x="30" y="5" width="3" height="16" fill="#fff" opacity="0.22" />
          <rect x="66" y="5" width="6" height="16" fill="#ced4da" />
          <rect x="66" y="5" width="6" height="3" fill="#f1f3f5" />
          <path d="M72 5 H80 Q84 5 84 9 V17 Q84 21 80 21 H72 Z" fill="#f783ac" />
        </svg>
        <span className="absolute -left-[1.5px] -top-[1.5px] size-[3px] rounded-full bg-[#111]" />
      </div>
    </div>
  );
}
