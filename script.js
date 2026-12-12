try{if(localStorage.getItem('discount-calculator-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}

const form = document.querySelector('#calculator');
const themeSelect = document.querySelector('#theme');
themeSelect.value = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
themeSelect.addEventListener('change', () => {
  document.documentElement.dataset.theme = themeSelect.value;
  try { localStorage.setItem('discount-calculator-theme', themeSelect.value); } catch {}
});
const ids = ['price','cost','margin','discount'];
const fields = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
const result = document.querySelector('#result');
const error = document.querySelector('#error');
const warning = document.querySelector('#warning');
const copyStatus = document.querySelector('#copy-status');
const printDocument = document.querySelector('#print-document');
const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inputPercent = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 20 });
function groupAmount(value) {
  const parts = value.replace(/[\s\u00a0\u202f]/g, '').split(/([,.])/);
  return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + parts.slice(1).join('');
}
for (const id of ['price', 'cost']) {
  fields[id].addEventListener('input', event => {
    const input = event.target;
    const before = input.value.slice(0, input.selectionStart);
    input.value = groupAmount(input.value);
    const cursor = groupAmount(before).length;
    input.setSelectionRange(cursor, cursor);
  });
}
function parseValue(value) {
  const normalized = value.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (normalized === '') return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return NaN;
  return Number(normalized);
}
form.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || !ids.some(id => fields[id] === event.target)) return;
  event.preventDefault();
  const index = ids.findIndex(id => fields[id] === event.target);
  const ordered = [...ids.slice(index + 1), ...ids.slice(0, index + 1)];
  const nextEmpty = ordered.find(id => fields[id].value.trim() === '');
  if (nextEmpty) fields[nextEmpty].focus();
  else form.querySelector('button[type="submit"]').focus();
});
form.addEventListener('input', () => { result.hidden = true; error.hidden = true; copyStatus.textContent = ''; });
form.addEventListener('reset', () => { result.hidden = true; error.hidden = true; warning.hidden = true; copyStatus.textContent = ''; });
for (const button of document.querySelectorAll('.copy-script')) button.addEventListener('click', async () => {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Буфер обмена недоступен');
    await navigator.clipboard.writeText(document.getElementById(button.dataset.script).textContent);
    copyStatus.textContent = 'Текст скопирован.';
  } catch {
    copyStatus.textContent = 'Не удалось скопировать автоматически. Выделите нужный текст и нажмите Ctrl+C.';
  }
});
document.querySelector('#save-pdf').addEventListener('click', () => { window.print(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  result.hidden = true; error.hidden = true; warning.hidden = true;
  const { price, cost, margin, discount } = Object.fromEntries(ids.map(id => [id, parseValue(fields[id].value)]));
  let message = '';
  if (price === null || cost === null || margin === null || ![price, cost, margin].every(Number.isFinite)) message = 'Заполните базовую цену, себестоимость и минимальную маржу.';
  else if (price <= 0) message = 'Базовая цена должна быть больше нуля.';
  else if (cost < 0) message = 'Себестоимость не может быть отрицательной.';
  else if (margin < 0 || margin >= 100) message = 'Минимальная маржа должна быть от 0 до 100% (не включая 100%).';
  else if (discount !== null && (!Number.isFinite(discount) || discount < 0 || discount > 100)) message = 'Желаемая скидка должна быть от 0 до 100%.';
  if (message) { error.textContent = message; error.hidden = false; return; }
  const minPrice = cost / (1 - margin / 100);
  if (!Number.isFinite(minPrice)) { error.textContent = 'Значения слишком велики для расчёта. Укажите меньшие числа.'; error.hidden = false; return; }
  const maxDiscount = Math.max(0, (1 - minPrice / price) * 100);
  // Round the minimum up and the discount down so displayed limits remain safe.
  const shownMin = Math.ceil(minPrice * 100 - 1e-8) / 100;
  const shownMax = Math.min(99.99, Math.floor(maxDiscount * 100 + 1e-8) / 100);
  document.querySelector('#min-price').textContent = money.format(shownMin) + ' ₽';
  document.querySelector('#max-discount').textContent = percent.format(shownMax) + ' %';
  const salePrice = price * (1 - (discount ?? 0) / 100);
  document.querySelector('#profit-label').textContent = discount === null ? 'Прибыль без скидки' : 'Прибыль при желаемой скидке';
  document.querySelector('#profit').textContent = money.format(salePrice - cost) + ' ₽';
  document.querySelector('#discount-amount').textContent = money.format(Math.floor(price * shownMax) / 100) + ' ₽';
  document.querySelector('#desired-price-label').textContent = discount === null ? 'Цена без скидки' : 'Цена с желаемой скидкой';
  document.querySelector('#desired-price').textContent = money.format(salePrice) + ' ₽';
  document.querySelector('#actual-margin').textContent = salePrice > 0 ? percent.format((salePrice - cost) / salePrice * 100) + ' %' : 'Не определяется';
  if (minPrice > price + Math.max(price, minPrice) * 1e-12) {
    warning.className = 'alert'; warning.textContent = 'Базовая цена уже ниже минимальной допустимой. Даже без скидки нужная маржа не достигается.'; warning.hidden = false;
  } else if (discount !== null) {
    const discountedPrice = price * (1 - discount / 100);
    if (discountedPrice <= 0 || discountedPrice < minPrice - Math.max(price, minPrice) * 1e-12) {
      warning.className = 'alert'; warning.textContent = 'Такая скидка снижает цену ниже допустимой или делает расчёт маржи невозможным. Уменьшите скидку.';
    } else {
      warning.className = 'alert safe'; warning.textContent = 'Желаемая скидка сохраняет минимально допустимую маржу.';
    }
    warning.hidden = false;
  }
  const formattedBase = money.format(price) + ' ₽';
  const formattedSale = money.format(salePrice) + ' ₽';
  const selectedOffer = discount === null ? `Цена без скидки составляет ${formattedSale}.` : `При скидке ${inputPercent.format(discount)} % итоговая цена составляет ${formattedSale}.`;
  document.querySelector('#script-value').textContent = `Здравствуйте!\nПодготовили расчёт: базовая цена — ${formattedBase}. ${selectedOffer}\nБудем рады обсудить условия предложения.`;
  document.querySelector('#principle-margin').textContent = 'Маржа — доля цены, которая остаётся после вычета себестоимости: (цена − себестоимость) ÷ цена × 100 %.';
  document.querySelector('#principle-price').textContent = `При минимальной марже ${inputPercent.format(margin)} % себестоимость может составлять не более ${inputPercent.format(100 - margin)} % цены. Делим себестоимость ${money.format(cost)} ₽ на ${inputPercent.format(100 - margin)} %: минимальная цена — ${money.format(shownMin)} ₽.`;
  document.querySelector('#principle-discount').textContent = minPrice > price + Math.max(price, minPrice) * 1e-12
    ? `Базовая цена ${formattedBase} ниже минимальной цены ${money.format(shownMin)} ₽. Допустимой скидки нет: даже без неё заданная маржа не достигается.`
    : `Максимальная скидка рассчитывается от базовой цены ${formattedBase} с учётом минимальной цены ${money.format(shownMin)} ₽: ${percent.format(shownMax)} %, или ${document.querySelector('#discount-amount').textContent}.`;
  document.querySelector('#principle-profit').textContent = `Прибыль: цена ${discount === null ? 'без скидки' : 'с желаемой скидкой'} ${formattedSale} − себестоимость ${money.format(cost)} ₽ = ${money.format(salePrice - cost)} ₽.`;
  copyStatus.textContent = '';
  printDocument.replaceChildren();
  function printLine(tag, text, className = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    printDocument.appendChild(element);
  }
  printLine('h1', 'Расчет максимальной скидки');
  const inputsBlock = document.createElement('section');
  inputsBlock.className = 'result';
  const inputsHeading = document.createElement('h2');
  inputsHeading.textContent = 'Исходные данные';
  inputsBlock.appendChild(inputsHeading);
  const inputsGrid = document.createElement('div');
  inputsGrid.className = 'metrics';
  for (const [label, value] of [
    ['Базовая цена', money.format(price) + ' ₽'],
    ['Себестоимость', money.format(cost) + ' ₽'],
    ['Минимальная маржа', inputPercent.format(margin) + ' %'],
    ['Желаемая скидка', discount === null ? 'Не указана' : inputPercent.format(discount) + ' %']
  ]) {
    const metric = document.createElement('div');
    metric.className = 'metric';
    const caption = document.createElement('span');
    caption.textContent = label;
    const amount = document.createElement('strong');
    amount.textContent = value;
    metric.appendChild(caption);
    metric.appendChild(amount);
    inputsGrid.appendChild(metric);
  }
  inputsBlock.appendChild(inputsGrid);
  printDocument.appendChild(inputsBlock);
  result.hidden = false;
  const printableResult = result.cloneNode(true);
  printableResult.querySelector('details').open = true;
  printableResult.removeAttribute('id');
  printableResult.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
  printDocument.appendChild(printableResult);
});
