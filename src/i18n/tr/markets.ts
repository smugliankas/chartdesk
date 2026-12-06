import type en from '../en/markets';
import type { Dict } from '../types';

export default {
  gold: 'Altın',
  silver: 'Gümüş',
  platinum: 'Platin',
  palladium: 'Paladyum',
  copper: 'Bakır',
  aluminium: 'Alüminyum',
  uranium: 'Uranyum',
  wti: 'WTI ham petrol',
  brent: 'Brent ham petrol',
  natgas: 'Doğal gaz',
  heatingOil: 'Isınma yakıtı',
  ttf: 'Hollanda TTF gazı',
  corn: 'Mısır',
  wheat: 'Buğday',
  vix: 'VIX volatilite endeksi',
  dxy: 'ABD Doları Endeksi',
  commodity: 'Emtia',
  usStock: 'ABD hissesi / ETF',
  hkStock: 'Hong Kong hissesi',
  krStock: 'Kore hissesi',
  cnStock: 'Çin hissesi',
  forex: 'Forex',
  preIpo: 'Halka arz öncesi',
} satisfies Dict<typeof en>;
