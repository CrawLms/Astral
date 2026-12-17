"use client";

import { BookOpenText, Loader2, PencilLine, Sparkles } from "lucide-react";

export function BosTahtaIpucu({ kitapVar }: { kitapVar: boolean }) {
  const adimlar = kitapVar
    ? [
        { ikon: BookOpenText, metin: "Soldan bir ünite seç" },
        { ikon: Sparkles, metin: "“Bu Konuyu Tahtada Anlat”a bas" },
        { ikon: PencilLine, metin: "Anlatım sırasında tahtaya çiz, soru sor" },
      ]
    : [
        { ikon: BookOpenText, metin: "Ders kitabı PDF'ini yükle" },
        { ikon: Sparkles, metin: "Yapay zekâ ünite planını çıkarsın" },
        { ikon: PencilLine, metin: "Tahtada canlı anlatımı izle ve soru sor" },
      ];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[22%] z-[1] lg:top-[38%] flex justify-center px-4" aria-hidden="true">
      <div className="@container flex w-full max-w-2xl flex-col items-center gap-4 text-center">
        <p className="text-balance text-lg font-semibold text-foreground/80">Tahta hazır</p>
        <ol className="grid w-full max-w-xs gap-3 text-sm text-muted-foreground @xl:max-w-none @xl:grid-cols-3">
          {adimlar.map(({ ikon: Ikon, metin }, i) => (
            <li key={metin} className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/80 px-3 py-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                {i + 1}
              </span>
              <Ikon className="size-4 shrink-0" aria-hidden />
              <span className="text-pretty text-left">{metin}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function TahtaYukleniyor({ metin, onAtla }: { metin: string; onAtla?: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-background/60 backdrop-blur-[2px]">
      <div className="kart-giris pointer-events-auto flex max-w-sm flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-lg">
        <div role="status" aria-live="polite" className="flex items-center gap-3">
          <Loader2 className="size-5 shrink-0 animate-spin text-primary" aria-hidden />
          <span className="text-pretty">{metin}</span>
        </div>
        {onAtla && (
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-pretty text-xs text-muted-foreground">Kaliteli çizim için birkaç dakika sürebilir.</span>
            <button
              type="button"
              onClick={onAtla}
              className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Beklemeden başla
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
