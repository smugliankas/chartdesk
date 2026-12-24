import type en from '../en/format';
import type { Dict } from '../types';

export default {
  months: 'Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara',
  weekdays: 'Paz Pzt Sal Çar Per Cum Cmt',
  ageMinutes: '{n} dk',
  ageHours: '{n} sa',
  ageDays: '{n} gün',
} satisfies Dict<typeof en>;
