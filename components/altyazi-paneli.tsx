"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Captions } from "lucide-react";
import { ASAMALAR, type Sahne } from "@/lib/types";
import type { IlerlemeDeposu } from "@/lib/ogretmen-cizim";

type Props = {
  sahne: Sahne | undefined;
  sahneSira: number;
  sahneSayisi: number;
  aktifVurus: number;
  ilerleme: IlerlemeDeposu;
  sonrakiBekleniyor: boolean;
};

function AktifSatir({ metin, ilerleme }: { metin: string; ilerleme: IlerlemeDeposu }) {
  const p = useSyncExternalStore(ilerleme.abone, ilerleme.al, ilerleme.al);
  const kelimeler = metin.split(/\s+/).filter(Boolean);
  const okunan = Math.round(p * kelimeler.length);
  return (
    <>
      {kelimeler.map((k, i) => (
        <span key={i} className={i < okunan ? "text-foreground" : "text-foreground/45"}>
          {k}{" "}
        </span>
      ))}
    </>
  );
}

export function AltyaziPaneli({ sahne, sahneSira, sahneSayisi, aktifVurus, ilerleme, sonrakiBekleniyor }: Props) {
  const listeRef = useRef<HTMLOListElement>(null);
  const satirlar = sahne?.vuruslar.map((v, i) => ({ i, soz: v.soz.trim() })).filter((s) => s.soz) ?? [];
  const asama = sahne?.asama ? ASAMALAR[sahne.asama - 1] : undefined;

  useEffect(() => {
    const el = listeRef.current?.querySelector<HTMLElement>(`[data-satir="${aktifVurus}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [aktifVurus, sahneSira]);

  return (
    <aside
      aria-label="Altyazı"
      className="flex h-full min-h-0 w-full shrink-0 flex-col border-border bg-card text-card-foreground md:w-52 md:border-r lg:w-72 xl:w-80"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3">
        <Captions className="size-4 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {asama ? `Aşama ${asama.no}/6 · ${asama.ad}` : "Altyazı"}
          </p>
          {sahne && (
            <p className="truncate text-sm font-semibold leading-snug" title={sahne.baslik}>
              {sahneSira + 1}/{sahneSayisi} · {sahne.baslik}
            </p>
          )}
        </div>
      </div>

      {satirlar.length ? (
        <ol
          ref={listeRef}
          aria-live="polite"
          className="altyazi-maske flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-6 text-[15px] leading-relaxed"
        >
          {satirlar.map(({ i, soz }) => {
            const durum = i < aktifVurus ? "gecti" : i === aktifVurus ? "aktif" : "gelecek";
            return (
              <li
                key={i}
                data-satir={i}
                aria-current={durum === "aktif" ? "true" : undefined}
                className={`text-pretty rounded-lg px-3 py-2 transition-colors duration-300 ${
                  durum === "aktif"
                    ? "bg-primary/10 font-medium"
                    : durum === "gecti"
                      ? "text-muted-foreground"
                      : "text-muted-foreground/60"
                }`}
              >
                {durum === "aktif" ? <AktifSatir metin={soz} ilerleme={ilerleme} /> : soz}
              </li>
            );
          })}
          {sonrakiBekleniyor && (
            <li className="px-3 py-2 text-sm italic text-muted-foreground">Sonraki sahne hazırlanıyor…</li>
          )}
        </ol>
      ) : (
        <p className="flex flex-1 items-center justify-center px-6 text-center text-sm leading-relaxed text-muted-foreground">
          Anlatım başladığında öğretmenin söyledikleri burada akacak.
        </p>
      )}
    </aside>
  );
}
