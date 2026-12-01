export const VARSAYILAN_SES = "female_1";

export const OGRETMEN_SESLERI = [
  { id: VARSAYILAN_SES, ad: "Kadın öğretmen" },
  { id: "male_3", ad: "Erkek öğretmen" },
];

export function ogretmenSesiSec(id: unknown) {
  return OGRETMEN_SESLERI.find((ses) => ses.id === id)?.id ?? VARSAYILAN_SES;
}
