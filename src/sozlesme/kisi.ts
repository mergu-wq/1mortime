/** KİŞİ: bir insanı yapan sayılar. Bütün modüller buradan okur; aynı şablon, başka sayı = başka insan, başka yaş. */
export interface Kisi {
  ad: string; /** Her rastgelelik bundan türer. */ tohum: number; /** yıl, 25–75 */ yas: number; /** 1 erkek, 0 kadın */ erkek: number;
  /** Epidermiste melanin ve dermiste kan payı (yanakta, dinlenmede; deri rengi formülünün etkin değerleri), oksijen doygunluğu. */ melanin: number; kan: number; oksijen: number;
}
export const ADAM: Kisi = { ad: 'adam', tohum: 58_1967, yas: 58, erkek: 1, melanin: 0.020, kan: 0.023, oksijen: 0.75 };
