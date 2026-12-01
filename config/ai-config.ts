import "server-only";

export const AI_AYARLARI = {
  baseUrl: "https://noxery.net/v1",
  varsayilanModel: "claude-sonnet-5.5",
  gorselModel: "gpt-image-2.5-flare",
  reasoningEffort: "medium",
  compat: {
    maxTokens: 100000,
    // Sağlayıcı akışı 46 dakika açık tutabiliyor ama barındırma platformu rota için en fazla `maxDuration` (300 sn)
    // izin veriyor: süre dolunca bağlantı kesiliyor, istemci yarım bir JSON alıp "Sunucuya ulaşılamadı" görüyordu.
    // Bütçe platform sınırının altında tutulur; aşılırsa bağlantı kesilmek yerine düzgün bir hata JSON'u döner.
    zamanAsimiMs: 240_000,
    istekButcesiMs: 255_000,
    modelListesiZamanAsimiMs: 20_000,
  },
} as const;
