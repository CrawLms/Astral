export type OgretmenSesi = { id: string; ad: string; aciklama: string };

export const OGRETMEN_SESLERI: OgretmenSesi[] = [
  { id: "o9DOmAyPjfFu8AfoFAnM", ad: "Öğretmen Sesi 1", aciklama: "Profesyonel ElevenLabs sesi" },
  { id: "cWMhk6QNJcc3Wl95qwmf", ad: "Öğretmen Sesi 2", aciklama: "Profesyonel ElevenLabs sesi" },
  { id: "NNn9dv8zq2kUo7d3JSGG", ad: "Öğretmen Sesi 3", aciklama: "Profesyonel ElevenLabs sesi" },
  // Voice Library sesleri ElevenLabs API'sinde ücretli plan gerektirir.
  { id: "J17lijyP1BHYcM7ld0Rg", ad: "Adem Hoca", aciklama: "Erkek · derin, ciddi, profesyonel" },
  { id: "UeybxBRjI6mrBwoIZOKU", ad: "Emin Hoca", aciklama: "Erkek · profesyonel, bilgilendirici" },
  { id: "fcGvkX4sZDYXTnZ9AjTm", ad: "Serdar Hoca", aciklama: "Erkek · akademik, karizmatik" },
  { id: "qHdpkLDluFJPQyEvzZ5E", ad: "Mehmet Akif", aciklama: "Erkek · net ve profesyonel" },
  { id: "H15iEKXw7IS0PbTr6LYM", ad: "Meltem Hanım", aciklama: "Kadın · güvenilir, samimi" },
  { id: "I8PntRGWO35zIGM4lnWO", ad: "Nazlı Hanım", aciklama: "Kadın · resmi, kendinden emin" },
  { id: "5RqXmIU9ikjifeWoXHMG", ad: "Ayça", aciklama: "Kadın · genç, enerjik" },
  { id: "ZgndNiUCwSn9oAFrs6rJ", ad: "Burcu", aciklama: "Kadın · sıcak anlatıcı" },
];

export const VARSAYILAN_SES = OGRETMEN_SESLERI[0].id;
export const TARAYICI_SESI = "tarayici";
