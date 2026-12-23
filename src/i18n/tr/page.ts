import type en from '../en/page';
import type { Dict } from '../types';

export default {
  dataSource: 'Veri kaynağı',
  symbol: 'Sembol',
  openCsv: 'CSV aç…',
  openCsvTitle: 'Bir CSV dosyası açın (ör. MT5 → Semboller → Barlar → Barları Dışa Aktar)',
  indicators: 'İndikatörler',
  chartImage: 'Grafik görüntüsü',
  watchlist: 'İzleme listesi',
  drawingsOnSymbol: 'Bu semboldeki çizimler',
  tradesInReplay: 'Bar replay işlemleri',
  settings: 'Ayarlar',
  about: 'Hakkında',
  addAlert: 'Alarm ekle',
  toLatest: 'Son muma git',
  volume: 'Hacmi göster / gizle',
  logScale: 'Logaritmik ölçek',
  percentScale: 'Yüzde ölçeği',
  priceScale: 'Fiyat ölçeği',
  autoScale: 'Fiyat ölçeğini otomatik sığdır (⇧A)',
} satisfies Dict<typeof en>;
