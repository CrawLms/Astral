import "server-only";

export const AI_AYARLARI = {
  baseUrl: "https://sub.omniai.cc/v1",
  varsayilanModel: "gpt-6.1-sol",
  gorselModel: "@cf/black-forest-labs/flux-1-schnell",
  compat: {
    // Sağlayıcı akışı 46 dakika açık tutabiliyor ama barındırma platformu rota için en fazla `maxDuration` (300 sn)
    // izin veriyor: süre dolunca bağlantı kesiliyor, istemci yarım bir JSON alıp "Sunucuya ulaşılamadı" görüyordu.
    // Bütçe platform sınırının altında tutulur; aşılırsa bağlantı kesilmek yerine düzgün bir hata JSON'u döner.
    zamanAsimiMs: 240_000,
    istekButcesiMs: 255_000,
    modelListesiZamanAsimiMs: 20_000,
  },
} as const;
