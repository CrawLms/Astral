import "server-only";

// Tüm yapay zekâ ayarlarının tek kaynağı. Yalnızca sunucuda okunur; istemci paketine girmez.
// apiKey boş bırakılırsa güvenlik için OPENAI_COMPAT_API_KEY sunucu değişkeni yedek olarak kullanılır,
// böylece gizli anahtarı herkese açık bir repoya yazmak zorunda kalmazsınız.
export const AI_AYARLARI = {
  baseUrl: "https://api.noxery.net/v1",
  apiKey: "nox-54626b3a878d1624d4aea7c79bc4bf9bdeb70f483b26338e",
  varsayilanModel: "claude-opus-5.5",
  // gpt-6-astra yalnızca "low" | "medium" | "high" destekler. Model artık ham SVG çizmediği için
  // (illüstrasyonları ücretsiz Resim AI üretir) orta mod hem yeterli hem çok daha az token harcar.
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
