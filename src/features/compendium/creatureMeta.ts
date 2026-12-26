type Gender = 'f' | 'n';

const TYPE_GENDER: Record<string, Gender> = {
  Aberracja: 'f',
  Bestia: 'f',
  Maź: 'f',
  Roślina: 'f',
  Monstrum: 'n',
  'Broń oblężnicza': 'f',
  'Piekielna machina wojenna': 'f',
};

const RARITY_FORMS: Record<string, Record<'m' | 'n', string>> = {
  Pospolita: { m: 'Pospolity', n: 'Pospolite' },
  Niepospolita: { m: 'Niepospolity', n: 'Niepospolite' },
  Rzadka: { m: 'Rzadki', n: 'Rzadkie' },
  'Bardzo rzadka': { m: 'Bardzo rzadki', n: 'Bardzo rzadkie' },
  Legendarna: { m: 'Legendarny', n: 'Legendarne' },
  'Nieznana (magiczna)': { m: 'Nieznany (magiczny)', n: 'Nieznane (magiczne)' },
};

const FEMININE_TYPES =
  /^(?:Amunicja|Broń|Mikstura|Tarcza|Różdżka|Sztabka|Uprząż|\p{L}+ Zbroja)/u;
const NEUTER_TYPES = /^(?:Narzędzi|Ognisko|Jedzenie)/u;

export function agreeRarity(rarity: string, type: string): string {
  const forms = RARITY_FORMS[rarity];
  if (!forms || !type || FEMININE_TYPES.test(type)) return rarity;
  return NEUTER_TYPES.test(type) ? forms.n : forms.m;
}

const SIZE_FORMS: Record<string, Record<Gender, string>> = {
  Malutki: { f: 'Malutka', n: 'Malutkie' },
  Mały: { f: 'Mała', n: 'Małe' },
  Średni: { f: 'Średnia', n: 'Średnie' },
  Duży: { f: 'Duża', n: 'Duże' },
  Wielki: { f: 'Wielka', n: 'Wielkie' },
  Gigantyczny: { f: 'Gigantyczna', n: 'Gigantyczne' },
  Zmienny: { f: 'Zmienna', n: 'Zmienne' },
};

export function agreeSize(size: string, creatureType: string | undefined): string {
  if (!creatureType) return size;
  const base = creatureType.replace(/\s*\(.*\)$/, '').trim();
  const gender = TYPE_GENDER[base];
  if (!gender) return size;
  return size
    .split(' ')
    .map((word) => SIZE_FORMS[word]?.[gender] ?? word)
    .join(' ');
}

export function sizedType(size: string | undefined, type: string | undefined): string {
  return [size && agreeSize(size, type), type].filter(Boolean).join(' ');
}
