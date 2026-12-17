import "server-only";

export const AI_AYARLARI = {
  baseUrl: "https://sub.omniai.cc/v1",
  varsayilanModel: "gpt-6.1-sol",
  yedekModeller: [] as readonly string[],
  // FLUX.2 [klein] 9B: Workers AI'daki en iyi istem takibi ve çizim kalitesi; çok parçalı (multipart) istek ister.
  gorselModel: "@cf/black-forest-labs/flux-2-klein-9b",
  yedekGorselModel: "@cf/black-forest-labs/flux-1-schnell",
  compat: {
    // Sağlayıcı akışı 46 dakika açık tutabiliyor ama barındırma platformu rota için en fazla `maxDuration` (300 sn)
    // izin veriyor: süre dolunca bağlantı kesiliyor, istemci yarım bir JSON alıp "Sunucuya ulaşılamadı" görüyordu.
    // Bütçe platform sınırının altında tutulur; aşılırsa bağlantı kesilmek yerine düzgün bir hata JSON'u döner.
    // Her istek tek denemede bütçenin tamamını kullanır; yeniden deneme istemciden yeni bir istekle yapılır.
    zamanAsimiMs: 292_000,
    istekButcesiMs: 292_000,
    modelListesiZamanAsimiMs: 20_000,
  },
} as const;
