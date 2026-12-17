import "server-only";

export const AI_AYARLARI = {
  baseUrl: "https://sub.omniai.cc/v1",
  // Önce gpt-6.3-astra denenir; model yoksa/erişilemezse sırayla yedek modellere geçilir.
  varsayilanModel: "gpt-6.3-astra",
  yedekModeller: ["gpt-6.1-sol"],
  // FLUX.2 [klein] 9B: Workers AI'daki en iyi istem takibi ve çizim kalitesi; çok parçalı (multipart) istek ister.
  gorselModel: "@cf/black-forest-labs/flux-2-klein-9b",
  yedekGorselModel: "@cf/black-forest-labs/flux-1-schnell",
  compat: {
    // Sağlayıcı akışı 46 dakika açık tutabiliyor ama barındırma platformu rota için en fazla `maxDuration` (300 sn)
    // izin veriyor: süre dolunca bağlantı kesiliyor, istemci yarım bir JSON alıp "Sunucuya ulaşılamadı" görüyordu.
    // Bütçe platform sınırının altında tutulur; aşılırsa bağlantı kesilmek yerine düzgün bir hata JSON'u döner.
    zamanAsimiMs: 240_000,
    istekButcesiMs: 255_000,
    modelListesiZamanAsimiMs: 20_000,
  },
} as const;
