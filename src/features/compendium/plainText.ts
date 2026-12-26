import { proseDice } from '@/features/dice/diceText';
import type { Entry, EntryNode } from '@/data/compendium/entry';
import { markupLabel, replaceMarkup } from '@/data/transform/util';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locales';
import { localizePlainText, statblockLabel } from './markup';

const POLISH_TERMS: Readonly<Record<string, string>> = {
  'ability score improvement': 'Zwiększenie Wartości Cech',
  acrobatics: 'Akrobatyka',
  advantage: 'Przewaga',
  ally: 'Sprzymierzeniec',
  'animal handling': 'Opieka nad zwierzętami',
  arcana: 'Wiedza tajemna',
  'armor class': 'Klasa Pancerza',
  athletics: 'Atletyka',
  attack: 'Atak',
  'attack roll': 'Rzut Ataku',
  attunement: 'Dostrojenie',
  blinded: 'Oślepiony',
  'blinding sickness': 'Ślepnąca Choroba',
  blindsight: 'Ślepowidzenie',
  bloodied: 'Skrwawiony',
  'bonus action': 'Akcja Dodatkowa',
  'bright light': 'Jasne Światło',
  'challenge rating': 'Poziom Wyzwania',
  charmed: 'Oczarowany',
  cleave: 'Rozłupanie',
  'climb speed': 'Szybkość Wspinaczki',
  concentration: 'Koncentracja',
  cover: 'Osłona',
  'critical hit': 'Trafienie Krytyczne',
  'd20 test': 'Test k20',
  darkness: 'Ciemność',
  darkvision: 'Widzenie w Ciemności',
  dash: 'Bieg',
  deafened: 'Ogłuchły',
  deception: 'Oszustwo',
  'difficult terrain': 'Trudny Teren',
  'dim light': 'Półmrok',
  disadvantage: 'Utrudnienie',
  disengage: 'Wycofanie',
  dodge: 'Unik',
  'don or doff a shield': 'Zakładanie lub Zdejmowanie Tarczy',
  'end concentration': 'Zakończenie Koncentracji',
  enemy: 'Wróg',
  'escape a grapple': 'Ucieczka z Chwytu',
  exhaustion: 'Wyczerpanie',
  expertise: 'Ekspertyza',
  'filth fever': 'Gorączka Brudu',
  'flesh rot': 'Gnicie Ciała',
  'fly speed': 'Szybkość Latania',
  frightened: 'Przestraszony',
  grappled: 'Chwycony',
  graze: 'Muśnięcie',
  'heavily obscured': 'Silnie Zasłonięty',
  help: 'Pomoc',
  'heroic inspiration': 'Bohaterska Inspiracja',
  hide: 'Ukrycie',
  history: 'Historia',
  'hit point dice': 'Kości Punktów Wytrzymałości',
  'hit points': 'Punkty Wytrzymałości',
  immunity: 'Niewrażliwość',
  'improvising an action': 'Improwizowanie Akcji',
  incapacitated: 'Bezradny',
  influence: 'Wpływ',
  initiative: 'Inicjatywa',
  insight: 'Intuicja',
  intimidation: 'Zastraszanie',
  investigation: 'Śledztwo',
  invisible: 'Niewidzialny',
  'lightly obscured': 'Lekko Zasłonięty',
  'long rest': 'Długi Odpoczynek',
  magic: 'Magia',
  medicine: 'Medycyna',
  mindfire: 'Ogień Umysłu',
  nature: 'Przyroda',
  nick: 'Zadraśnięcie',
  'opportunity attack': 'Atak Okazyjny',
  paralyzed: 'Sparaliżowany',
  perception: 'Percepcja',
  performance: 'Występy',
  persuasion: 'Perswazja',
  petrified: 'Skamieniały',
  poisoned: 'Zatruty',
  proficiency: 'Biegłość',
  'proficiency bonus': 'Premia Biegłości',
  prone: 'Powalony',
  push: 'Odepchnięcie',
  reaction: 'Reakcja',
  ready: 'Gotowość',
  religion: 'Religia',
  resistance: 'Odporność',
  restrained: 'Unieruchomiony',
  ritual: 'Rytuał',
  sap: 'Osłabienie',
  'saving throw': 'Rzut Obronny',
  search: 'Przeszukanie',
  seizure: 'Drgawki',
  'short rest': 'Krótki Odpoczynek',
  'sleight of hand': 'Zwinne dłonie',
  'slimy doom': 'Śluzowata Zagłada',
  slow: 'Spowolnienie',
  speed: 'Szybkość',
  stealth: 'Skradanie się',
  study: 'Nauka',
  stunned: 'Oszołomiony',
  surprised: 'Zaskoczony',
  survival: 'Sztuka przetrwania',
  'swim speed': 'Szybkość Pływania',
  telepathy: 'Telepatia',
  teleportation: 'Teleportacja',
  'temporary hit points': 'Tymczasowe Punkty Wytrzymałości',
  topple: 'Powalenie',
  tremorsense: 'Wyczuwanie drgań',
  truesight: 'Prawdziwe Widzenie',
  'two-weapon fighting': 'Walka Dwiema Broniami',
  'unarmed strike': 'Atak Bez Broni',
  unconscious: 'Nieprzytomny',
  'unoccupied space': 'Wolne Pole',
  utilize: 'Wykorzystanie',
  vex: 'Zmylenie',
  vulnerability: 'Podatność',
};

export function markupToPlainText(text: string, locale: Locale = DEFAULT_LOCALE): string {
  const plain = replaceMarkup(text, (tag, content) => {
    const label = markupLabel(tag, content);
    if (tag === 'dc') return `${locale === DEFAULT_LOCALE ? 'DC' : 'ST'} ${label}`;
    const statblock = statblockLabel(tag, content.split('|')[0]!.trim(), locale);
    if (statblock !== undefined) return statblock;
    if (locale === DEFAULT_LOCALE) return label;
    return POLISH_TERMS[label.toLowerCase()] ?? localizePlainText(label, locale);
  });
  return proseDice(plain, locale);
}

export function entriesToPlainText(
  entries: Entry[],
  locale: Locale = DEFAULT_LOCALE,
): string {
  const lines: string[] = [];
  const visit = (entry: Entry | null): void => {
    if (entry === null) return;
    if (typeof entry === 'string') {
      lines.push(markupToPlainText(entry, locale));
      return;
    }
    const node = entry as EntryNode;
    if (typeof node.name === 'string') lines.push(markupToPlainText(node.name, locale));
    if (Array.isArray(node.entries)) node.entries.forEach(visit);
    if (node.entry !== undefined) visit(node.entry);
    if (Array.isArray(node.items)) node.items.forEach(visit);
  };
  entries.forEach(visit);
  return lines.filter(Boolean).join('\n\n');
}
