"use client";

export const EL_YAZISI_AILESI = "Astral El Yazisi";

// app/globals.css içindeki @font-face tanımlarıyla aynı dosyalar; statik SVG'lere gömülürken de bunlar kullanılır.
const FONT_PARCALARI = [
  {
    dosya: "Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2",
    aralik:
      "U+20-7e,U+a0-a3,U+a5-a6,U+a8-ab,U+ad-b1,U+b4,U+b6-b8,U+ba-ff,U+131,U+152-153,U+2bc,U+2c6,U+2da,U+2dc,U+304,U+308,U+2013-2014,U+2018-201a,U+201c-201e,U+2020,U+2022,U+2024-2026,U+2030,U+2039-203a,U+20ac,U+2122,U+2212",
  },
  {
    dosya: "Excalifont-Regular-be310b9bcd4f1a43f571c46df7809174.woff2",
    aralik: "U+100-130,U+132-137,U+139-149,U+14c-151,U+154-17e,U+192,U+1fc-1ff,U+218-21b,U+237,U+1e80-1e85,U+1ef2-1ef3,U+2113",
  },
  {
    dosya: "Excalifont-Regular-3f2c5db56cc93c5a6873b1361d730c16.woff2",
    aralik: "U+2c7,U+2d8-2d9,U+2db,U+2dd,U+302,U+306-307,U+30a-30c,U+326-328,U+212e,U+2211,U+fb01-fb02",
  },
  { dosya: "Excalifont-Regular-623ccf21b21ef6b3a0d87738f77eb071.woff2", aralik: "U+300-301,U+303" },
] as const;

const fontYolu = (dosya: string) => `/fonts/Excalifont/${dosya}`;

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

let hazirlandi = false;

// Excalidraw fontlarını kendi sunucumuzdan yükler (CDN'e bağımlı kalmaz) ve tahta yazısı fontunu önceden ısıtır;
// font gelince ortak.tsx'teki yazı genişliği önbelleği "loadingdone" ile sıfırlanır, ölçümler doğru font ile yapılır.
export function tahtaFontlariniHazirla() {
  if (hazirlandi || typeof window === "undefined") return;
  hazirlandi = true;
  window.EXCALIDRAW_ASSET_PATH ??= "/";
  document.fonts?.load(`20px "${EL_YAZISI_AILESI}"`, "AaĞğŞşİıÇçÖöÜü→").catch(() => {});
}

function blobuDataUrlYap(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const okuyucu = new FileReader();
    okuyucu.onload = () => resolve(String(okuyucu.result));
    okuyucu.onerror = () => reject(okuyucu.error);
    okuyucu.readAsDataURL(blob);
  });
}

let gomuluCssSozu: Promise<string> | null = null;

// <img> ile çizilen SVG sayfanın fontlarına erişemez; değerlendiricinin tahtadaki yazıyı aynen görmesi için font gömülür.
export function gomuluElYazisiCss(): Promise<string> {
  gomuluCssSozu ??= Promise.all(
    FONT_PARCALARI.map(async ({ dosya, aralik }) => {
      const veri = await fetch(fontYolu(dosya))
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.statusText))))
        .then(blobuDataUrlYap);
      return `@font-face{font-family:"${EL_YAZISI_AILESI}";src:url(${veri}) format("woff2");unicode-range:${aralik};}`;
    }),
  )
    .then((kurallar) => kurallar.join(""))
    .catch(() => {
      gomuluCssSozu = null;
      return "";
    });
  return gomuluCssSozu;
}
