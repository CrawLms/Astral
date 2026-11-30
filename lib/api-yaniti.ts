"use client";

// Sunucu yanıtlarını güvenle okur. Sunucu uzun bir istekte platform tarafından kesilirse gövde yarım bir JSON olarak
// gelir; `yanit.json()` bu durumda hata fırlatır ve eski kod bunu "İnternet bağlantınızı kontrol edin" diye
// gösteriyordu — oysa sorun bağlantıda değil, yanıtın yarıda kalmasındaydı.
export class YanitHatasi extends Error {
  constructor(
    message: string,
    public yaridaKesildi = false,
  ) {
    super(message);
  }
}

const VARSAYILAN_IPUCU = "Sorun sürerse üniteyi daha küçük bir parçaya bölüp yeniden deneyin.";

export async function apiYanitiOku<T>(yanit: Response, islem = "İstek"): Promise<T> {
  const ham = (await yanit.text()).trim();

  if (!ham) {
    throw new YanitHatasi(
      yanit.ok
        ? `${islem} yanıtı boş döndü. ${VARSAYILAN_IPUCU}`
        : `Sunucu ${islem.toLocaleLowerCase("tr")} isteğini yanıtlayamadı (HTTP ${yanit.status}). Lütfen tekrar deneyin.`,
      yanit.ok,
    );
  }

  try {
    return JSON.parse(ham) as T;
  } catch {
    // Yarıda kesilmiş gövde: platform süresi dolmuş ya da bağlantı kopmuş olabilir. Elde geçerli bir yanıt yok.
    throw new YanitHatasi(
      yanit.ok
        ? `${islem} yarıda kesildi: yapay zekâ yanıtı zamanında tamamlanamadı. ${VARSAYILAN_IPUCU}`
        : `Sunucu ${islem.toLocaleLowerCase("tr")} isteğini yanıtlayamadı (HTTP ${yanit.status}). Lütfen tekrar deneyin.`,
      yanit.ok,
    );
  }
}

// fetch'in kendisi düştüğünde (sunucu kapalı, ağ yok, istek iptal) kullanıcıya gösterilecek mesaj.
export function baglantiHatasi(hata: unknown, islem = "İstek"): string {
  if (hata instanceof YanitHatasi) return hata.message;
  if (hata instanceof DOMException && hata.name === "AbortError") {
    return `${islem} iptal edildi.`;
  }
  return "Sunucuya ulaşılamadı. İnternet bağlantınızı ve uygulamanın çalıştığı sunucuyu kontrol edin.";
}