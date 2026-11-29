// Model bir sahnede hiç ana görsel üretmezse sunucu konuşmadan türetilen yedek kavram şemasını bu kimlikle ekler.
// Eski token yakan "illustrasyon" / "cizim_kalite" arka plan döngüleri kaldırıldı; sahneye özel resimler artık
// `illustrasyon_resim` aksiyonu ve ücretsiz `/api/resim` endpoint'i ile üretiliyor.
export const YEDEK_SEMA_GORSEL = "yedek_sema";
