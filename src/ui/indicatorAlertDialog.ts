import { alertLineNames, alertLineValues, describeCondition, formatValue, type CrossOp, type IndicatorAlertSpec, type Operand } from '../alerts/indicatorAlerts';
import { INDICATORS, indicatorTitle, type IndicatorConfig } from '../indicators/model';
import { TF_LABELS, type Candle, type Timeframe } from '../types';
import { enhanceSelect } from './selectMenu';
import { t } from '../i18n';

interface Options {
  config: IndicatorConfig;
  symbol: string;
  timeframe: Timeframe;
  /** Decimals of the symbol's prices. */
  decimals: number;
  /** The chart's bars: the value box starts at the line's value now. */
  candles: readonly Candle[];
  onCreate: (spec: IndicatorAlertSpec) => void;
}

const OPS: [CrossOp, string][] = [
  ['cross', t('alerts.opCross')],
  ['crossUp', t('alerts.opCrossUp')],
  ['crossDown', t('alerts.opCrossDown')],
];

/**
 * "Create alert" on an indicator, like TradingView's: what crosses what (the price or one of
 * the indicator's lines, and another line, the price or a value), up, down or either way, as it
 * happens or when the bar closes. The alert is on the chart's symbol and timeframe.
 */
export function openIndicatorAlertDialog({ config, symbol, timeframe, decimals, candles, onCreate }: Options): void {
  const info = INDICATORS[config.kind];
  const overPrice = info.pane === 'main';
  const names = alertLineNames(config, timeframe);
  const lines = alertLineValues(config, timeframe, candles);
  const lastOf = (k: number) => {
    const l = lines[k] ?? [];
    for (let i = l.length - 1; i >= 0; i--) if (l[i] !== null) return l[i] as number;
    return undefined;
  };

  const dialog = document.createElement('dialog');
  dialog.className = 'indicator-alert-dialog';
  dialog.innerHTML = `<h2>${t('alerts.createAlert')}</h2><p class="muted"></p><div class="settings-group alert-fields"></div><p class="alert-preview"></p>
    <div class="dialog-actions"><button type="button" class="cancel">${t('alerts.cancel')}</button><button type="button" class="confirm-primary create">${t('alerts.create')}</button></div>`;
  dialog.querySelector('.muted')!.textContent = `${symbol} · ${TF_LABELS[timeframe]} · ${indicatorTitle(config)}`;
  const fields = dialog.querySelector<HTMLElement>('.alert-fields')!;
  const preview = dialog.querySelector<HTMLElement>('.alert-preview')!;
  const create = dialog.querySelector<HTMLButtonElement>('.create')!;

  // Rows of a card, as in Settings; a row without a name goes on with the one above it.
  const field = (label: string, ...controls: HTMLElement[]) => {
    const row = document.createElement('div');
    row.className = 'setting indicator-field' + (label ? '' : ' follows');
    const text = document.createElement('span');
    text.className = 'setting-label';
    text.textContent = label;
    const box = document.createElement('span');
    box.className = 'alert-controls';
    box.append(...controls);
    row.append(text, box);
    fields.append(row);
  };
  const select = (options: [string, string][], value: string) => {
    const s = document.createElement('select');
    for (const [v, label] of options) s.append(new Option(label, v));
    s.value = value;
    return s;
  };

  // What crosses: the price (for an indicator over the candles) or one of its lines.
  const leftOptions: [string, string][] = [...(overPrice ? [['price', t('alerts.price')] as [string, string]] : []), ...names.map((n, k) => [`line:${k}`, n] as [string, string])];
  const rightOptions = (left: string): [string, string][] => [
    ...names.map((n, k) => [`line:${k}`, n] as [string, string]).filter(([v]) => v !== left),
    ...(overPrice && left !== 'price' ? [['price', t('alerts.price')] as [string, string]] : []),
    // The price against a number is a price alert (the bell or the chart's menu).
    ...(left !== 'price' ? [['value', t('alerts.value')] as [string, string]] : []),
  ];

  let left = leftOptions[0]?.[0] ?? 'price';
  let right = rightOptions(left)[0]?.[0] ?? '';
  const leftSelect = select(leftOptions, left);
  const opSelect = select(OPS, 'cross');
  const valueInput = document.createElement('input');
  valueInput.type = 'number';
  valueInput.step = 'any';
  const startValue = () => {
    const k = left.startsWith('line:') ? Number(left.slice(5)) : -1;
    const v = info.guides?.[0] ?? lastOf(k);
    valueInput.value = v === undefined ? '' : formatValue({ config, decimals }, v);
  };
  startValue();
  const whenSelect = select(
    [
      ['now', t('alerts.asItHappens')],
      ['close', t('alerts.whenBarCloses')],
    ],
    'now',
  );

  let rightSelect = select(rightOptions(left), right);
  const rightBox = document.createElement('span');
  rightBox.className = 'alert-right';
  const placeRight = () => {
    rightSelect = select(rightOptions(left), right);
    rightSelect.addEventListener('change', () => {
      right = rightSelect.value;
      update();
    });
    rightBox.replaceChildren(rightSelect, valueInput);
    enhanceSelect(rightSelect);
  };

  const operand = (v: string): Operand =>
    v === 'price' ? { kind: 'price' } : v === 'value' ? { kind: 'value', value: Number(valueInput.value) } : { kind: 'line', line: Number(v.slice(5)) };
  const spec = (): IndicatorAlertSpec | null => {
    if (!right) return null;
    if (right === 'value' && (valueInput.value.trim() === '' || !Number.isFinite(Number(valueInput.value)))) return null;
    return {
      config: structuredClone(config),
      timeframe,
      left: operand(left),
      op: opSelect.value as CrossOp,
      right: operand(right),
      onClose: whenSelect.value === 'close',
      decimals,
    };
  };
  const update = () => {
    valueInput.hidden = right !== 'value';
    const s = spec();
    create.disabled = !s;
    preview.textContent = s ? describeCondition(s) : names.length ? t('alerts.enterValue') : t('alerts.showsNothing', { name: info.name, timeframe: TF_LABELS[timeframe] });
  };

  leftSelect.addEventListener('change', () => {
    left = leftSelect.value;
    const options = rightOptions(left).map(([v]) => v);
    if (!options.includes(right)) right = options[0] ?? '';
    startValue();
    placeRight();
    update();
  });
  for (const el of [opSelect, whenSelect]) el.addEventListener('change', update);
  valueInput.addEventListener('input', update);

  field(t('alerts.conditionLabel'), leftSelect);
  field('', opSelect);
  field('', rightBox);
  field(t('alerts.trigger'), whenSelect);
  document.body.append(dialog);
  for (const s of [leftSelect, opSelect, whenSelect]) enhanceSelect(s);
  placeRight();
  update();

  dialog.querySelector('.cancel')!.addEventListener('click', () => dialog.close());
  create.addEventListener('click', () => {
    const s = spec();
    if (!s) return;
    onCreate(s);
    dialog.close();
  });
  valueInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') create.click();
  });
  // A click on the dimmed area around the box cancels.
  dialog.addEventListener('mousedown', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  create.focus();
}
