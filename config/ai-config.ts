import "server-only";

export const AI_AYARLARI = {
  baseUrl: "https://gateway.hexide.fun/v1",
  varsayilanModel: "claude-sonnet-5-5",
  yedekModeller: ["gpt-6.2-sol"] as readonly string[],
  gorselModel: "gpt-image-2.5-flare",
  yedekGorselModel: "gpt-image-2.5-flare",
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
