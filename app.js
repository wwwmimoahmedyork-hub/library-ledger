/* =========================================================
   دفتر المكتبة — تطبيق محلي بالكامل
   ========================================================= */

const STORAGE_KEY = 'library_ledger_v1';

const PAYMENT_TYPES = ['نقدي', 'تحويل بنكي', 'آجل'];
const ITEM_CATEGORIES = ['كتب', 'دفاتر', 'أقلام', 'مستلزمات مكتبية', 'أخرى'];
const ITEM_UNITS = ['نسخة', 'حبة', 'دستة', 'رزمة', 'علبة'];
const EXPENSE_CATEGORIES = ['إيجار', 'كهرباء', 'نقل وشحن', 'صيانة', 'مستلزمات تشغيل', 'رواتب', 'أخرى'];

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ---------- الحالة ---------- */
let state = {
  items: [],
  sales: [],
  expenses: [],
  adjustments: []
};

let ui = {
  tab: 'dashboard',
  dashboardPeriod: 'today',
  salesSearch: '',
  salesPeriod: 'all',
  inventorySearch: '',
  inventoryCategory: 'all',
  expensesPeriod: 'all'
};

/* =========================================================
   أدوات مساعدة
   ========================================================= */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function localDateISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtMoney(n) {
  if (n == null || !isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) {
    const v = n / 1e9;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + ' مليار';
  }
  if (abs >= 1e6) {
    const v = n / 1e6;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + ' مليون';
  }
  if (abs >= 1e4) {
    const v = n / 1e3;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + ' ألف';
  }
  return Math.round(n).toLocaleString('en-US');
}

function fmtMoneyFull(n) {
  if (n == null || !isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-US');
}

function fmtNum(n) {
  if (n == null || !isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-US');
}

/* ---------- الفترات الزمنية ---------- */

function getPeriodRange(period) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'today') return { from: localDateISO(today), to: localDateISO(today) };
  if (period === '7d') {
    const from = new Date(today); from.setDate(from.getDate() - 6);
    return { from: localDateISO(from), to: localDateISO(today) };
  }
  if (period === 'month') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: localDateISO(from), to: localDateISO(today) };
  }
  return { from: null, to: null };
}

function periodLabel(period) {
  switch (period) {
    case 'today': return 'اليوم';
    case '7d': return 'آخر 7 أيام';
    case 'month': return 'هذا الشهر';
    default: return 'كل الفترات';
  }
}

function filterByPeriod(arr, period) {
  const { from, to } = getPeriodRange(period);
  if (!from) return arr.slice();
  return arr.filter(x => x.date >= from && x.date <= to);
}

/* =========================================================
   التخزين
   ========================================================= */

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      state.items = Array.isArray(p.items) ? p.items : [];
      state.sales = Array.isArray(p.sales) ? p.sales : [];
      state.expenses = Array.isArray(p.expenses) ? p.expenses : [];
      state.adjustments = Array.isArray(p.adjustments) ? p.adjustments : [];
    }
  } catch (e) {
    console.error('load error', e);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('save error', e);
    toast('تعذّر حفظ البيانات محلياً', 'error');
  }
}

/* =========================================================
   إشعارات ونوافذ منبثقة
   ========================================================= */

function toast(msg, type = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = 'toast toast-' + type;
  el.textContent = msg;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, 2600);
}

function openModal(title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-root').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modal-root').hidden = true;
  document.body.style.overflow = '';
  document.getElementById('modal-body').innerHTML = '';
}

/* =========================================================
   حسابات
   ========================================================= */

function getItem(id) {
  return state.items.find(i => i.id === id);
}

function computeTotals(period) {
  const sales = filterByPeriod(state.sales, period);
  const expenses = filterByPeriod(state.expenses, period);
  const salesTotal = sales.reduce((a, s) => a + (s.total || 0), 0);
  const expensesTotal = expenses.reduce((a, e) => a + (e.amount || 0), 0);
  return {
    sales, expenses,
    salesTotal, expensesTotal,
    net: salesTotal - expensesTotal,
    salesCount: sales.length,
    expensesCount: expenses.length
  };
}

/* =========================================================
   لوحة التحكم
   ========================================================= */

function renderDashboard() {
  const el = document.getElementById('tab-dashboard');
  const period = ui.dashboardPeriod;
  const totals = computeTotals(period);
  const hasItems = state.items.length > 0;
  const hasTransactions = state.sales.length > 0 || state.expenses.length > 0;

  const periodBar = `
    <div class="period-bar">
      <span class="period-label">الفترة</span>
      ${['today', '7d', 'month', 'all'].map(p =>
        `<button class="period-btn ${period === p ? 'active' : ''}" data-period="${p}">${periodLabel(p)}</button>`
      ).join('')}
    </div>
  `;

  /* حالة فارغة كاملة — أول استخدام */
  if (!hasItems && !hasTransactions) {
    el.innerHTML = periodBar + `
      <div class="empty">
        <h3>ابدأ بإعداد مكتبتك</h3>
        <p>لم تُضف أي أصناف أو حركات بعد. أضف أول صنف إلى المخزون، ثم ابدأ بتسجيل المبيعات والمنصرفات اليومية.</p>
        <div class="empty-actions">
          <button class="btn btn-primary" data-action="add-first-item">+ إضافة أول صنف</button>
          <button class="btn" data-action="load-demo">تحميل بيانات تجريبية</button>
        </div>
      </div>
    `;
    return;
  }

  let kpiHtml = '';
  let chartsHtml = '';

  if (!hasTransactions) {
    kpiHtml = `
      <div class="empty empty-soft">
        <h3>لا توجد حركات بعد</h3>
        <p>أضفت ${fmtNum(state.items.length)} صنفاً إلى المخزون، لكن لم تُسجّل أي عملية بيع أو مصروف حتى الآن.</p>
        <div class="empty-actions">
          <button class="btn btn-primary" data-action="goto-sales">تسجيل أول عملية بيع</button>
          <button class="btn" data-action="goto-expenses">تسجيل أول مصروف</button>
        </div>
      </div>
    `;
  } else {
    const netClass = totals.net > 0 ? 'pos' : totals.net < 0 ? 'neg' : '';
    const netSub = totals.net >= 0
      ? 'المبيعات أعلى من المنصرفات'
      : 'المنصرفات أعلى من المبيعات';

    kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi">
          <div class="label">
            <span>إجمالي المبيعات</span>
            <span class="period-tag">${periodLabel(period)}</span>
          </div>
          <div class="value">${fmtMoney(totals.salesTotal)}<span class="unit">ج.س</span></div>
          <div class="sub">${fmtNum(totals.salesCount)} عملية بيع</div>
        </div>

        <div class="kpi">
          <div class="label">
            <span>إجمالي المنصرفات</span>
            <span class="period-tag">${periodLabel(period)}</span>
          </div>
          <div class="value">${fmtMoney(totals.expensesTotal)}<span class="unit">ج.س</span></div>
          <div class="sub">${fmtNum(totals.expensesCount)} مصروف</div>
        </div>

        <div class="kpi emphasis">
          <div class="label">
            <span>الفارق (الصافي)</span>
            <span class="period-tag">${periodLabel(period)}</span>
          </div>
          <div class="value ${netClass}">${fmtMoney(Math.abs(totals.net))}<span class="unit">ج.س</span></div>
          <div class="sub">${netSub}</div>
        </div>
      </div>
    `;

    chartsHtml = renderCharts(period);
  }

  /* شريط المخزون */
  let inventoryStrip = '';
  if (hasItems) {
    const inventoryValue = state.items.reduce((a, i) => a + (i.qty || 0) * (i.costPrice || 0), 0);
    const inventorySellValue = state.items.reduce((a, i) => a + (i.qty || 0) * (i.sellPrice || 0), 0);
    const totalUnits = state.items.reduce((a, i) => a + (i.qty || 0), 0);

    inventoryStrip = `
      <div class="strip">
        <div>
          <div class="strip-label">المخزون الحالي</div>
          <div class="strip-value">${fmtNum(state.items.length)} صنف · ${fmtNum(totalUnits)} وحدة</div>
        </div>
        <div class="strip-col">
          <div class="strip-label">قيمة المخزون (تكلفة)</div>
          <div class="strip-value">${fmtMoney(inventoryValue)} ج.س</div>
        </div>
        <div class="strip-col">
          <div class="strip-label">قيمة المخزون (بيع)</div>
          <div class="strip-value">${fmtMoney(inventorySellValue)} ج.س</div>
        </div>
      </div>
    `;
  }

  /* التنبيهات */
  let alertsHtml = '';
  const lowStock = state.items.filter(i => (i.qty || 0) <= (i.alertLevel || 0));
  if (lowStock.length > 0) {
    const sorted = [...lowStock].sort((a, b) => (a.qty || 0) - (b.qty || 0));
    alertsHtml = `
      <div class="section-title">تنبيهات المخزون (${fmtNum(lowStock.length)})</div>
      <div class="alerts">
        ${sorted.map(i => {
          const isOut = (i.qty || 0) <= 0;
          return `
            <div class="alert-item ${isOut ? 'out' : ''}">
              <div class="alert-name" title="${escapeHtml(i.name)}">${escapeHtml(i.name)}</div>
              <div class="alert-qty">${isOut
                ? 'نفد المخزون'
                : `متبقي ${fmtNum(i.qty)} ${escapeHtml(i.unit)}`
              }</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  el.innerHTML = periodBar + kpiHtml + chartsHtml + inventoryStrip + alertsHtml;
}

/* =========================================================
   المبيعات
   ========================================================= */

function renderSales() {
  const el = document.getElementById('tab-sales');
  el.innerHTML = `
    ${renderSalesFormPanel()}
    <div class="panel">
      <div class="panel-head">
        <h2 class="section-title">سجل المبيعات</h2>
        <div class="panel-actions">
          <input type="search" id="sales-search" class="search-input"
                 placeholder="بحث بالصنف أو الملاحظة..." value="${escapeHtml(ui.salesSearch)}">
          <select id="sales-period" class="select">
            ${['all', 'today', '7d', 'month'].map(p =>
              `<option value="${p}" ${ui.salesPeriod === p ? 'selected' : ''}>${periodLabel(p)}</option>`
            ).join('')}
          </select>
        </div>
      </div>
      <div id="sales-table-wrap"></div>
    </div>
  `;
  renderSalesTableBody();
}

function renderSalesFormPanel() {
  if (state.items.length === 0) {
    return `
      <div class="panel">
        <h2 class="section-title">تسجيل عملية بيع</h2>
        <div class="empty empty-soft">
          <p>لا يمكن تسجيل بيع بدون أصناف في المخزون. أضف أول صنف أولاً.</p>
          <button class="btn btn-primary" data-action="add-first-item">+ إضافة أول صنف</button>
        </div>
      </div>
    `;
  }

  const itemOptions = state.items
    .slice()
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'))
    .map(i => `<option value="${i.id}">${escapeHtml(i.name)} — متوفر: ${fmtNum(i.qty)} ${escapeHtml(i.unit)}</option>`)
    .join('');

  return `
    <div class="panel">
      <h2 class="section-title">تسجيل عملية بيع</h2>
      <form id="sale-form" class="form-grid" novalidate>
        <div class="field full">
          <label for="sale-item">الصنف</label>
          <select id="sale-item" required>
            <option value="">— اختر صنفاً من المخزون —</option>
            ${itemOptions}
          </select>
        </div>
        <div class="field">
          <label for="sale-qty">الكمية</label>
          <input id="sale-qty" type="number" min="1" step="1" value="1" required>
        </div>
        <div class="field">
          <label for="sale-price">سعر البيع للوحدة (ج.س)</label>
          <input id="sale-price" type="number" min="0" step="1" required>
        </div>
        <div class="field">
          <label for="sale-payment">نوع الدفع</label>
          <select id="sale-payment">
            ${PAYMENT_TYPES.map(p => `<option>${p}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="sale-date">التاريخ</label>
          <input id="sale-date" type="date" value="${localDateISO()}" required>
        </div>
        <div class="field full">
          <label for="sale-note">ملاحظة (اختياري)</label>
          <input id="sale-note" type="text" placeholder="مثال: عميل من الحي الشرقي">
        </div>
        <div class="form-footer between">
          <div class="total-preview">الإجمالي: <strong id="sale-total">0 ج.س</strong></div>
          <button type="submit" class="btn btn-primary">حفظ البيع</button>
        </div>
      </form>
    </div>
  `;
}

function renderSalesTableBody() {
  const wrap = document.getElementById('sales-table-wrap');
  if (!wrap) return;

  if (state.sales.length === 0) {
    wrap.innerHTML = `
      <div class="empty empty-soft">
        <h3>لا توجد مبيعات بعد</h3>
        <p>سجّل أول عملية بيع من النموذج أعلاه، وستظهر هنا مع كل التفاصيل.</p>
      </div>
    `;
    return;
  }

  let rows = filterByPeriod(state.sales, ui.salesPeriod);
  const q = ui.salesSearch.trim().toLowerCase();
  if (q) {
    rows = rows.filter(s =>
      (s.itemName || '').toLowerCase().includes(q) ||
      (s.note || '').toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  if (rows.length === 0) {
    wrap.innerHTML = `
      <div class="empty empty-soft">
        <h3>لا توجد نتائج</h3>
        <p>جرّب تعديل الفترة أو كلمة البحث.</p>
      </div>
    `;
    return;
  }

  const totalSum = rows.reduce((a, s) => a + s.total, 0);

  wrap.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>الصنف</th>
            <th class="num">الكمية</th>
            <th class="num">سعر الوحدة</th>
            <th class="num">الإجمالي</th>
            <th>الدفع</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(s => `
            <tr>
              <td class="nowrap">${fmtDate(s.date)}</td>
              <td>
                <div class="cell-title" title="${escapeHtml(s.itemName)}">${escapeHtml(s.itemName)}</div>
                ${s.note ? `<div class="cell-sub" title="${escapeHtml(s.note)}">${escapeHtml(s.note)}</div>` : ''}
              </td>
              <td class="num">${fmtNum(s.qty)} ${escapeHtml(s.unit || '')}</td>
              <td class="num">${fmtMoneyFull(s.unitPrice)}</td>
              <td class="num strong">${fmtMoneyFull(s.total)}</td>
              <td><span class="badge badge-${paymentBadge(s.payment)}">${escapeHtml(s.payment)}</span></td>
              <td class="actions">
                <div class="row-actions">
                  <button class="link-btn" data-action="edit-sale" data-id="${s.id}">تعديل</button>
                  <button class="link-btn danger" data-action="delete-sale" data-id="${s.id}">حذف</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4" class="sum-label">الإجمالي (${fmtNum(rows.length)} عملية)</td>
            <td class="num strong">${fmtMoneyFull(totalSum)}</td>
            <td colspan="2"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

function paymentBadge(p) {
  if (p === 'نقدي') return 'cash';
  if (p === 'آجل') return 'credit';
  return 'transfer';
}

/* ---------- أحداث المبيعات ---------- */

function onSalesClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'edit-sale') openEditSaleModal(id);
  else if (action === 'delete-sale') deleteSale(id);
  else if (action === 'add-first-item') openItemModal();
}

function onSalesInput(e) {
  const t = e.target;
  if (t.id === 'sales-search') {
    ui.salesSearch = t.value;
    renderSalesTableBody();
  }
  if (t.id === 'sale-qty' || t.id === 'sale-price') {
    updateSaleTotalPreview();
  }
}

function onSalesChange(e) {
  const t = e.target;
  if (t.id === 'sale-item') {
    const item = getItem(t.value);
    const priceInput = document.getElementById('sale-price');
    if (item && priceInput) {
      priceInput.value = item.sellPrice;
      updateSaleTotalPreview();
    }
  }
  if (t.id === 'sales-period') {
    ui.salesPeriod = t.value;
    renderSalesTableBody();
  }
}

function onSalesSubmit(e) {
  if (e.target.id === 'sale-form') {
    e.preventDefault();
    submitSale();
  }
}

function updateSaleTotalPreview() {
  const qtyEl = document.getElementById('sale-qty');
  const priceEl = document.getElementById('sale-price');
  const totalEl = document.getElementById('sale-total');
  if (!qtyEl || !priceEl || !totalEl) return;
  const qty = parseFloat(qtyEl.value) || 0;
  const price = parseFloat(priceEl.value) || 0;
  totalEl.textContent = fmtMoneyFull(qty * price) + ' ج.س';
}

function submitSale() {
  const itemId = document.getElementById('sale-item').value;
  const qty = parseInt(document.getElementById('sale-qty').value, 10);
  const price = parseFloat(document.getElementById('sale-price').value);
  const payment = document.getElementById('sale-payment').value;
  const date = document.getElementById('sale-date').value;
  const note = document.getElementById('sale-note').value.trim();

  const item = getItem(itemId);
  if (!item) { toast('اختر صنفاً من المخزون', 'error'); return; }
  if (!Number.isFinite(qty) || qty <= 0) { toast('أدخل كمية صحيحة', 'error'); return; }
  if (!Number.isFinite(price) || price < 0) { toast('أدخل سعراً صحيحاً', 'error'); return; }
  if (qty > item.qty) {
    toast(`الكمية المتاحة ${fmtNum(item.qty)} ${item.unit} فقط`, 'error');
    return;
  }
  if (!date) { toast('اختر التاريخ', 'error'); return; }

  state.sales.push({
    id: uid(),
    itemId: item.id,
    itemName: item.name,
    unit: item.unit,
    qty,
    unitPrice: price,
    total: qty * price,
    payment,
    note,
    date,
    createdAt: new Date().toISOString()
  });

  item.qty -= qty;
  saveState();
  toast('تم حفظ عملية البيع', 'success');

  renderSalesTableBody();

  const form = document.getElementById('sale-form');
  if (form) {
    form.reset();
    document.getElementById('sale-date').value = localDateISO();
    updateSaleTotalPreview();
    const sel = document.getElementById('sale-item');
    if (sel) sel.focus();
  }
}

function deleteSale(id) {
  const sale = state.sales.find(s => s.id === id);
  if (!sale) return;

  if (!confirm(`حذف عملية بيع "${sale.itemName}" بمبلغ ${fmtMoneyFull(sale.total)} ج.س؟\nسيتم إرجاع الكمية (${fmtNum(sale.qty)}) إلى المخزون.`)) return;

  const item = getItem(sale.itemId);
  if (item) item.qty += sale.qty;
  state.sales = state.sales.filter(s => s.id !== id);
  saveState();
  toast('تم حذف العملية وإرجاع الكمية للمخزون', 'success');
  renderSalesTableBody();
}

function openEditSaleModal(id) {
  const sale = state.sales.find(s => s.id === id);
  if (!sale) return;

  const item = getItem(sale.itemId);
  const maxQty = (item ? item.qty : 0) + sale.qty;

  openModal('تعديل عملية بيع', `
    <form id="edit-sale-form" class="form-grid" novalidate>
      <div class="field full">
        <label>الصنف</label>
        <input type="text" value="${escapeHtml(sale.itemName)}" disabled>
      </div>
      <div class="field">
        <label for="edit-qty">الكمية (المتاح: ${fmtNum(maxQty)})</label>
        <input id="edit-qty" type="number" min="1" max="${maxQty}" value="${sale.qty}" required>
      </div>
      <div class="field">
        <label for="edit-price">سعر الوحدة (ج.س)</label>
        <input id="edit-price" type="number" min="0" step="1" value="${sale.unitPrice}" required>
      </div>
      <div class="field">
        <label for="edit-payment">نوع الدفع</label>
        <select id="edit-payment">
          ${PAYMENT_TYPES.map(p => `<option ${p === sale.payment ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="edit-date">التاريخ</label>
        <input id="edit-date" type="date" value="${sale.date}" required>
      </div>
      <div class="field full">
        <label for="edit-note">ملاحظة</label>
        <input id="edit-note" type="text" value="${escapeHtml(sale.note || '')}">
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>إلغاء</button>
        <button type="submit" class="btn btn-primary">حفظ التعديل</button>
      </div>
    </form>
  `);

  document.getElementById('edit-sale-form').addEventListener('submit', (ev) => {
    ev.preventDefault();

    const newQty = parseInt(document.getElementById('edit-qty').value, 10);
    const newPrice = parseFloat(document.getElementById('edit-price').value);
    const newPayment = document.getElementById('edit-payment').value;
    const newDate = document.getElementById('edit-date').value;
    const newNote = document.getElementById('edit-note').value.trim();

    if (!Number.isFinite(newQty) || newQty <= 0) { toast('كمية غير صحيحة', 'error'); return; }
    if (newQty > maxQty) { toast(`الكمية المتاحة ${fmtNum(maxQty)} فقط`, 'error'); return; }
    if (!Number.isFinite(newPrice) || newPrice < 0) { toast('سعر غير صحيح', 'error'); return; }
    if (!newDate) { toast('التاريخ مطلوب', 'error'); return; }

    const delta = newQty - sale.qty;
    if (item) item.qty -= delta;

    sale.qty = newQty;
    sale.unitPrice = newPrice;
    sale.total = newQty * newPrice;
    sale.payment = newPayment;
    sale.date = newDate;
    sale.note = newNote;

    saveState();
    closeModal();
    toast('تم تحديث العملية', 'success');
    renderSalesTableBody();
  });
}

/* =========================================================
   المخزون
   ========================================================= */

function renderInventory() {
  const el = document.getElementById('tab-inventory');
  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2 class="section-title">المخزون</h2>
        <div class="panel-actions">
          <input type="search" id="inventory-search" class="search-input"
                 placeholder="بحث بالاسم أو التصنيف..." value="${escapeHtml(ui.inventorySearch)}">
          <select id="inventory-category" class="select">
            <option value="all">كل التصنيفات</option>
            ${ITEM_CATEGORIES.map(c =>
              `<option value="${escapeHtml(c)}" ${ui.inventoryCategory === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
            ).join('')}
          </select>
          <button class="btn btn-primary" data-action="add-item">+ إضافة صنف</button>
        </div>
      </div>
      <div id="inventory-table-wrap"></div>
    </div>
  `;
  renderInventoryTableBody();
}

function renderInventoryTableBody() {
  const wrap = document.getElementById('inventory-table-wrap');
  if (!wrap) return;

  if (state.items.length === 0) {
    wrap.innerHTML = `
      <div class="empty">
        <h3>المخزون فارغ</h3>
        <p>أضف أول صنف (كتاب، دفتر، أقلام، مستلزمات مكتبية...) لبدء متابعة المخزون والمبيعات.</p>
        <button class="btn btn-primary" data-action="add-item">+ إضافة أول صنف</button>
      </div>
    `;
    return;
  }

  let rows = state.items.slice();

  const q = ui.inventorySearch.trim().toLowerCase();
  if (q) {
    rows = rows.filter(i =>
      (i.name || '').toLowerCase().includes(q) ||
      (i.category || '').toLowerCase().includes(q)
    );
  }

  if (ui.inventoryCategory !== 'all') {
    rows = rows.filter(i => i.category === ui.inventoryCategory);
  }

  rows.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));

  if (rows.length === 0) {
    wrap.innerHTML = `
      <div class="empty empty-soft">
        <h3>لا توجد نتائج مطابقة</h3>
        <p>جرّب تعديل كلمة البحث أو التصنيف.</p>
      </div>
    `;
    return;
  }

  wrap.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th class="num">سعر البيع</th>
            <th class="num">التكلفة</th>
            <th class="num">الكمية</th>
            <th class="num">حد التنبيه</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(i => {
            const isOut = (i.qty || 0) <= 0;
            const isLow = !isOut && (i.qty || 0) <= (i.alertLevel || 0);
            const stockClass = isOut ? 'neg' : isLow ? 'warn' : '';
            return `
              <tr>
                <td>
                  <div class="cell-title" title="${escapeHtml(i.name)}">${escapeHtml(i.name)}</div>
                  <div class="cell-sub">${escapeHtml(i.category || '—')} · ${escapeHtml(i.unit || '')}</div>
                </td>
                <td class="num">${fmtMoneyFull(i.sellPrice)}</td>
                <td class="num muted">${fmtMoneyFull(i.costPrice)}</td>
                <td class="num strong ${stockClass}">${fmtNum(i.qty)}</td>
                <td class="num muted">${fmtNum(i.alertLevel)}</td>
                <td class="actions">
                  <div class="row-actions">
                    <button class="link-btn" data-action="restock-item" data-id="${i.id}">توريد</button>
                    <button class="link-btn" data-action="count-item" data-id="${i.id}">جرد</button>
                    <button class="link-btn" data-action="edit-item" data-id="${i.id}">تعديل</button>
                    <button class="link-btn danger" data-action="delete-item" data-id="${i.id}">حذف</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------- أحداث المخزون ---------- */

function onInventoryClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'add-item') openItemModal();
  else if (action === 'edit-item') openItemModal(id);
  else if (action === 'delete-item') deleteItem(id);
  else if (action === 'restock-item') openRestockModal(id);
  else if (action === 'count-item') openCountModal(id);
}

function onInventoryInput(e) {
  const t = e.target;
  if (t.id === 'inventory-search') {
    ui.inventorySearch = t.value;
    renderInventoryTableBody();
  }
}

function onInventoryChange(e) {
  const t = e.target;
  if (t.id === 'inventory-category') {
    ui.inventoryCategory = t.value;
    renderInventoryTableBody();
  }
}

function openItemModal(itemId = null) {
  const editing = !!itemId;
  const item = editing ? getItem(itemId) : null;
  if (editing && !item) return;

  const title = editing ? 'تعديل صنف' : 'إضافة صنف جديد';

  openModal(title, `
    <form id="item-form" class="form-grid" novalidate>
      <div class="field full">
        <label for="item-name">اسم الكتاب / الصنف</label>
        <input id="item-name" type="text" required
               value="${item ? escapeHtml(item.name) : ''}"
               placeholder="مثال: كتاب مقدمة في علم النفس التربوي">
      </div>
      <div class="field">
        <label for="item-category">التصنيف</label>
        <select id="item-category">
          ${ITEM_CATEGORIES.map(c =>
            `<option ${item && item.category === c ? 'selected' : ''}>${c}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field">
        <label for="item-unit">وحدة القياس</label>
        <select id="item-unit">
          ${ITEM_UNITS.map(u =>
            `<option ${item && item.unit === u ? 'selected' : ''}>${u}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field">
        <label for="item-sell">سعر البيع (ج.س)</label>
        <input id="item-sell" type="number" min="0" step="1" required
               value="${item ? item.sellPrice : ''}">
      </div>
      <div class="field">
        <label for="item-cost">سعر الشراء / التكلفة (ج.س)</label>
        <input id="item-cost" type="number" min="0" step="1" required
               value="${item ? item.costPrice : ''}">
      </div>
      <div class="field">
        <label for="item-qty">${editing ? 'الكمية الحالية' : 'الكمية الافتتاحية'}</label>
        <input id="item-qty" type="number" min="0" step="1"
               value="${item ? item.qty : 0}" ${editing ? 'disabled' : ''}>
        ${editing ? '<div class="hint">لتغيير الكمية استخدم "توريد" أو "جرد" من الجدول.</div>' : ''}
      </div>
      <div class="field">
        <label for="item-alert">حد التنبيه</label>
        <input id="item-alert" type="number" min="0" step="1"
               value="${item ? item.alertLevel : 3}">
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>إلغاء</button>
        <button type="submit" class="btn btn-primary">${editing ? 'حفظ التعديل' : 'إضافة الصنف'}</button>
      </div>
    </form>
  `);

  document.getElementById('item-form').addEventListener('submit', (ev) => {
    ev.preventDefault();

    const name = document.getElementById('item-name').value.trim();
    const category = document.getElementById('item-category').value;
    const unit = document.getElementById('item-unit').value;
    const sellPrice = parseFloat(document.getElementById('item-sell').value);
    const costPrice = parseFloat(document.getElementById('item-cost').value);
    const qty = parseInt(document.getElementById('item-qty').value, 10);
    const alertLevel = parseInt(document.getElementById('item-alert').value, 10) || 0;

    if (!name) { toast('أدخل اسم الصنف', 'error'); return; }
    if (!Number.isFinite(sellPrice) || sellPrice < 0) { toast('سعر بيع غير صحيح', 'error'); return; }
    if (!Number.isFinite(costPrice) || costPrice < 0) { toast('سعر تكلفة غير صحيح', 'error'); return; }
    if (!editing && (!Number.isFinite(qty) || qty < 0)) { toast('كمية غير صحيحة', 'error'); return; }

    if (editing) {
      item.name = name;
      item.category = category;
      item.unit = unit;
      item.sellPrice = sellPrice;
      item.costPrice = costPrice;
      item.alertLevel = alertLevel;
    } else {
      state.items.push({
        id: uid(),
        name, category, unit,
        sellPrice, costPrice,
        qty: Number.isFinite(qty) ? qty : 0,
        alertLevel,
        createdAt: new Date().toISOString()
      });
    }

    saveState();
    closeModal();
    toast(editing ? 'تم تحديث الصنف' : 'تمت إضافة الصنف', 'success');

    // تحديث العرض
    if (ui.tab === 'inventory') renderInventoryTableBody();
    if (ui.tab === 'sales') renderSales();
  });
}

function openRestockModal(itemId) {
  const item = getItem(itemId);
  if (!item) return;

  openModal('توريد كمية — ' + item.name, `
    <form id="restock-form" class="form-grid" novalidate>
      <div class="field full">
        <div class="info-line">الكمية الحالية: <strong>${fmtNum(item.qty)} ${escapeHtml(item.unit)}</strong></div>
      </div>
      <div class="field full">
        <label for="restock-qty">الكمية المضافة</label>
        <input id="restock-qty" type="number" min="1" step="1" required autofocus>
      </div>
      <div class="field full">
        <label for="restock-note">ملاحظة (اختياري)</label>
        <input id="restock-note" type="text" placeholder="مثال: شحنة من المورد">
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>إلغاء</button>
        <button type="submit" class="btn btn-primary">إضافة للكمية</button>
      </div>
    </form>
  `);

  document.getElementById('restock-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const qty = parseInt(document.getElementById('restock-qty').value, 10);
    if (!Number.isFinite(qty) || qty <= 0) { toast('كمية غير صحيحة', 'error'); return; }

    item.qty += qty;
    saveState();
    closeModal();
    toast(`تم توريد ${fmtNum(qty)} ${item.unit} إلى "${item.name}"`, 'success');
    renderInventoryTableBody();
  });
}

function openCountModal(itemId) {
  const item = getItem(itemId);
  if (!item) return;

  openModal('جرد فعلي — ' + item.name, `
    <form id="count-form" class="form-grid" novalidate>
      <div class="field full">
        <div class="info-line">الكمية المسجلة حالياً: <strong>${fmtNum(item.qty)} ${escapeHtml(item.unit)}</strong></div>
      </div>
      <div class="field full">
        <label for="count-qty">العدد الفعلي على الرف</label>
        <input id="count-qty" type="number" min="0" step="1" value="${item.qty}" required>
      </div>
      <div class="field full">
        <label for="count-reason">سبب التسوية</label>
        <select id="count-reason">
          <option>فقدان / تلف</option>
          <option>خطأ في الجرد السابق</option>
          <option>إرجاع من عميل</option>
          <option>تسوية عامة</option>
        </select>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>إلغاء</button>
        <button type="submit" class="btn btn-primary">تسوية الفرق</button>
      </div>
    </form>
  `);

  document.getElementById('count-form').addEventListener('submit', (ev) => {
    ev.preventDefault();

    const actual = parseInt(document.getElementById('count-qty').value, 10);
    const reason = document.getElementById('count-reason').value;

    if (!Number.isFinite(actual) || actual < 0) { toast('عدد غير صحيح', 'error'); return; }

    const before = item.qty;
    const diff = actual - before;

    if (diff === 0) {
      closeModal();
      toast('لا يوجد فرق للتسوية');
      return;
    }

    item.qty = actual;
    state.adjustments.push({
      id: uid(),
      itemId: item.id,
      itemName: item.name,
      before,
      after: actual,
      diff,
      reason,
      date: localDateISO(),
      createdAt: new Date().toISOString()
    });

    saveState();
    closeModal();
    toast(`تمت التسوية: ${diff > 0 ? '+' : ''}${fmtNum(diff)} ${item.unit}`, 'success');
    renderInventoryTableBody();
  });
}

function deleteItem(id) {
  const item = getItem(id);
  if (!item) return;

  const relatedSales = state.sales.filter(s => s.itemId === id);
  let msg = `حذف الصنف "${item.name}" من المخزون؟`;
  if (relatedSales.length > 0) {
    msg += `\nتنبيه: توجد ${relatedSales.length} عملية بيع مرتبطة به وستبقى محفوظة في السجل.`;
  }
  if (!confirm(msg)) return;

  state.items = state.items.filter(i => i.id !== id);
  saveState();
  toast('تم حذف الصنف', 'success');
  renderInventoryTableBody();
}

/* =========================================================
   المنصرفات
   ========================================================= */

function renderExpenses() {
  const el = document.getElementById('tab-expenses');
  el.innerHTML = `
    <div class="panel">
      <h2 class="section-title">تسجيل مصروف</h2>
      <form id="expense-form" class="form-grid" novalidate>
        <div class="field">
          <label for="exp-category">الفئة</label>
          <select id="exp-category" required>
            ${EXPENSE_CATEGORIES.map(c => `<option>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="exp-amount">المبلغ (ج.س)</label>
          <input id="exp-amount" type="number" min="0" step="1" required>
        </div>
        <div class="field">
          <label for="exp-date">التاريخ</label>
          <input id="exp-date" type="date" value="${localDateISO()}" required>
        </div>
        <div class="field full">
          <label for="exp-note">ملاحظة (اختياري)</label>
          <input id="exp-note" type="text" placeholder="مثال: فاتورة كهرباء شهر نوفمبر">
        </div>
        <div class="form-footer">
          <button type="submit" class="btn btn-primary">حفظ المصروف</button>
        </div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h2 class="section-title">سجل المنصرفات</h2>
        <div class="panel-actions">
          <select id="exp-period" class="select">
            ${['all', 'today', '7d', 'month'].map(p =>
              `<option value="${p}" ${ui.expensesPeriod === p ? 'selected' : ''}>${periodLabel(p)}</option>`
            ).join('')}
          </select>
        </div>
      </div>
      <div id="expenses-summary"></div>
      <div id="expenses-table-wrap"></div>
    </div>
  `;
  renderExpensesBody();
}

function renderExpensesBody() {
  const summaryEl = document.getElementById('expenses-summary');
  const wrapEl = document.getElementById('expenses-table-wrap');
  if (!summaryEl || !wrapEl) return;

  if (state.expenses.length === 0) {
    summaryEl.innerHTML = '';
    wrapEl.innerHTML = `
      <div class="empty empty-soft">
        <h3>لا توجد منصرفات بعد</h3>
        <p>سجّل أول مصروف من النموذج أعلاه (إيجار، كهرباء، نقل وشحن...).</p>
      </div>
    `;
    return;
  }

  let rows = filterByPeriod(state.expenses, ui.expensesPeriod);
  rows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  if (rows.length === 0) {
    summaryEl.innerHTML = '';
    wrapEl.innerHTML = `
      <div class="empty empty-soft">
        <h3>لا توجد منصرفات في هذه الفترة</h3>
        <p>جرّب تغيير الفترة لرؤية بيانات أخرى.</p>
      </div>
    `;
    return;
  }

  const byCat = {};
  rows.forEach(e => {
    byCat[e.category] = (byCat[e.category] || 0) + e.amount;
  });
  const totalSum = rows.reduce((a, e) => a + e.amount, 0);

  const catChips = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => `
      <div class="chip">
        <span class="chip-label">${escapeHtml(cat)}</span>
        <span class="chip-value">${fmtMoney(amt)}</span>
      </div>
    `).join('');

  summaryEl.innerHTML = `
    <div class="chips">
      <div class="chip chip-total">
        <span class="chip-label">الإجمالي (${periodLabel(ui.expensesPeriod)})</span>
        <span class="chip-value">${fmtMoney(totalSum)} ج.س</span>
      </div>
      ${catChips}
    </div>
  `;

  wrapEl.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>الفئة</th>
            <th class="num">المبلغ</th>
            <th>ملاحظة</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(e => `
            <tr>
              <td class="nowrap">${fmtDate(e.date)}</td>
              <td>${escapeHtml(e.category)}</td>
              <td class="num strong">${fmtMoneyFull(e.amount)}</td>
              <td>
                ${e.note
                  ? `<div class="cell-sub" title="${escapeHtml(e.note)}">${escapeHtml(e.note)}</div>`
                  : '<span class="muted">—</span>'}
              </td>
              <td class="actions">
                <div class="row-actions">
                  <button class="link-btn" data-action="edit-expense" data-id="${e.id}">تعديل</button>
                  <button class="link-btn danger" data-action="delete-expense" data-id="${e.id}">حذف</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------- أحداث المنصرفات ---------- */

function onExpensesClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'edit-expense') openEditExpenseModal(id);
  else if (action === 'delete-expense') deleteExpense(id);
}

function onExpensesChange(e) {
  const t = e.target;
  if (t.id === 'exp-period') {
    ui.expensesPeriod = t.value;
    renderExpensesBody();
  }
}

function onExpensesSubmit(e) {
  if (e.target.id === 'expense-form') {
    e.preventDefault();

    const category = document.getElementById('exp-category').value;
    const amount = parseFloat(document.getElementById('exp-amount').value);
    const date = document.getElementById('exp-date').value;
    const note = document.getElementById('exp-note').value.trim();

    if (!Number.isFinite(amount) || amount <= 0) { toast('أدخل مبلغاً صحيحاً', 'error'); return; }
    if (!date) { toast('اختر التاريخ', 'error'); return; }

    state.expenses.push({
      id: uid(),
      category, amount, date, note,
      createdAt: new Date().toISOString()
    });

    saveState();
    toast('تم حفظ المصروف', 'success');
    renderExpensesBody();

    const form = document.getElementById('expense-form');
    if (form) {
      form.reset();
      document.getElementById('exp-date').value = localDateISO();
      const amt = document.getElementById('exp-amount');
      if (amt) amt.focus();
    }
  }
}

function openEditExpenseModal(id) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;

  openModal('تعديل مصروف', `
    <form id="edit-expense-form" class="form-grid" novalidate>
      <div class="field">
        <label for="ee-category">الفئة</label>
        <select id="ee-category">
          ${EXPENSE_CATEGORIES.map(c =>
            `<option ${c === exp.category ? 'selected' : ''}>${c}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field">
        <label for="ee-amount">المبلغ (ج.س)</label>
        <input id="ee-amount" type="number" min="0" step="1" value="${exp.amount}" required>
      </div>
      <div class="field">
        <label for="ee-date">التاريخ</label>
        <input id="ee-date" type="date" value="${exp.date}" required>
      </div>
      <div class="field full">
        <label for="ee-note">ملاحظة</label>
        <input id="ee-note" type="text" value="${escapeHtml(exp.note || '')}">
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>إلغاء</button>
        <button type="submit" class="btn btn-primary">حفظ التعديل</button>
      </div>
    </form>
  `);

  document.getElementById('edit-expense-form').addEventListener('submit', (ev) => {
    ev.preventDefault();

    const amount = parseFloat(document.getElementById('ee-amount').value);
    const date = document.getElementById('ee-date').value;

    if (!Number.isFinite(amount) || amount <= 0) { toast('مبلغ غير صحيح', 'error'); return; }
    if (!date) { toast('التاريخ مطلوب', 'error'); return; }

    exp.category = document.getElementById('ee-category').value;
    exp.amount = amount;
    exp.date = date;
    exp.note = document.getElementById('ee-note').value.trim();

    saveState();
    closeModal();
    toast('تم تحديث المصروف', 'success');
    renderExpensesBody();
  });
}

function deleteExpense(id) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;

  if (!confirm(`حذف مصروف "${exp.category}" بمبلغ ${fmtMoneyFull(exp.amount)} ج.س؟`)) return;

  state.expenses = state.expenses.filter(e => e.id !== id);
  saveState();
  toast('تم حذف المصروف', 'success');
  renderExpensesBody();
}

/* =========================================================
   التنقل والعرض
   ========================================================= */

function switchTab(tab) {
  ui.tab = tab;
  document.querySelectorAll('#tabs .tab').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab)
  );
  document.querySelectorAll('.tab-panel').forEach(p => p.hidden = true);
  const panel = document.getElementById('tab-' + tab);
  if (panel) panel.hidden = false;
  renderAll();
}

function renderAll() {
  if (ui.tab === 'dashboard') renderDashboard();
  else if (ui.tab === 'sales') renderSales();
  else if (ui.tab === 'inventory') renderInventory();
  else if (ui.tab === 'expenses') renderExpenses();
}

/* =========================================================
   النسخ الاحتياطي والاستيراد
   ========================================================= */

function exportData() {
  const payload = {
    app: 'library_ledger',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `library-backup-${localDateISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  toast('تم تصدير النسخة الاحتياطية', 'success');
}

function importData(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const incoming = parsed.data || parsed;

      if (!incoming || typeof incoming !== 'object') throw new Error('bad');

      const hasAny = Array.isArray(incoming.items) ||
                     Array.isArray(incoming.sales) ||
                     Array.isArray(incoming.expenses);
      if (!hasAny) throw new Error('bad');

      if (!confirm('سيتم استبدال جميع البيانات الحالية بالبيانات المستوردة.\nهل تريد المتابعة؟')) return;

      state.items = Array.isArray(incoming.items) ? incoming.items : [];
      state.sales = Array.isArray(incoming.sales) ? incoming.sales : [];
      state.expenses = Array.isArray(incoming.expenses) ? incoming.expenses : [];
      state.adjustments = Array.isArray(incoming.adjustments) ? incoming.adjustments : [];

      saveState();
      renderAll();
      toast('تم استيراد البيانات بنجاح', 'success');
    } catch (err) {
      console.error(err);
      toast('الملف غير صالح أو تالف', 'error');
    }
  };
  reader.readAsText(file);

  e.target.value = '';
}

function clearData() {
  if (!confirm('سيتم حذف جميع الأصناف والمبيعات والمنصرفات نهائياً.\nهل أنت متأكد؟')) return;
  if (!confirm('تأكيد أخير: لا يمكن التراجع عن هذه العملية إلا من نسخة احتياطية.')) return;

  state.items = [];
  state.sales = [];
  state.expenses = [];
  state.adjustments = [];
  saveState();
  renderAll();
  toast('تم تفريغ البيانات', 'success');
}

/* =========================================================
   البيانات التجريبية
   ========================================================= */

function seedDemo() {
  const today = new Date();
  const d = (n) => {
    const x = new Date(today);
    x.setDate(x.getDate() - n);
    return localDateISO(x);
  };

  const items = [
    { name: 'كتاب "مقدمة في علم النفس التربوي" — د. عبد الرحمن صالح', category: 'كتب', unit: 'نسخة', sellPrice: 12000, costPrice: 8500, qty: 14, alertLevel: 3 },
    { name: 'كتاب "تاريخ الخرطوم الحديث" — أ. سلمى إبراهيم', category: 'كتب', unit: 'نسخة', sellPrice: 15000, costPrice: 10500, qty: 6, alertLevel: 2 },
    { name: 'كتاب "قواعد اللغة العربية المبسطة" — د. محمد الطيب', category: 'كتب', unit: 'نسخة', sellPrice: 9500, costPrice: 6500, qty: 22, alertLevel: 5 },
    { name: 'كتاب "أساسيات الرياضيات للصف الثامن" — أ. فاطمة عثمان', category: 'كتب', unit: 'نسخة', sellPrice: 11000, costPrice: 7800, qty: 2, alertLevel: 3 },
    { name: 'دفتر 200 ورقة مسطر — كولدين', category: 'دفاتر', unit: 'حبة', sellPrice: 1800, costPrice: 1200, qty: 85, alertLevel: 10 },
    { name: 'دفتر 100 ورقة بدون سطر — كولدين', category: 'دفاتر', unit: 'حبة', sellPrice: 1100, costPrice: 700, qty: 60, alertLevel: 10 },
    { name: 'قلم جاف أزرق — روترينج', category: 'أقلام', unit: 'حبة', sellPrice: 600, costPrice: 350, qty: 180, alertLevel: 20 },
    { name: 'قلم رصاص HB — فيبر كاستل', category: 'أقلام', unit: 'حبة', sellPrice: 450, costPrice: 250, qty: 140, alertLevel: 20 },
    { name: 'علبة ألوان خشبية 12 لون — فيبر كاستل', category: 'مستلزمات مكتبية', unit: 'علبة', sellPrice: 3500, costPrice: 2400, qty: 3, alertLevel: 4 },
    { name: 'ملف بلاستيك A4 — دبل بوكيت', category: 'مستلزمات مكتبية', unit: 'حبة', sellPrice: 800, costPrice: 500, qty: 55, alertLevel: 10 },
    { name: 'دباسة مكتبية متوسطة — ديلي', category: 'مستلزمات مكتبية', unit: 'حبة', sellPrice: 4200, costPrice: 3000, qty: 8, alertLevel: 3 },
    { name: 'مسطرة 30 سم شفافة', category: 'مستلزمات مكتبية', unit: 'حبة', sellPrice: 350, costPrice: 180, qty: 90, alertLevel: 15 }
  ].map(it => ({ id: uid(), ...it, createdAt: new Date().toISOString() }));

  const sales = [];
  const pick = (idx, qty, price, date, payment, note) => {
    const item = items[idx];
    if (!item || item.qty < qty) return;
    sales.push({
      id: uid(),
      itemId: item.id,
      itemName: item.name,
      unit: item.unit,
      qty,
      unitPrice: price,
      total: qty * price,
      payment,
      note,
      date,
      createdAt: new Date().toISOString()
    });
    item.qty -= qty;
  };

  pick(0, 2, 12000, d(0), 'نقدي', 'عميل من الحي الشرقي');
  pick(4, 10, 1800, d(0), 'نقدي', '');
  pick(6, 5, 600, d(0), 'نقدي', 'طالب مدرسة');
  pick(2, 1, 9500, d(1), 'تحويل بنكي', 'تحويل من بنك الخرطوم');
  pick(1, 1, 15000, d(1), 'نقدي', '');
  pick(3, 2, 11000, d(2), 'آجل', 'الأستاذ / خالد — آجل');
  pick(5, 6, 1100, d(2), 'نقدي', '');
  pick(7, 8, 450, d(3), 'نقدي', '');
  pick(4, 15, 1800, d(5), 'نقدي', 'طلبية مدرسة');
  pick(8, 1, 3500, d(6), 'تحويل بنكي', '');
  pick(0, 3, 12000, d(8), 'نقدي', '');
  pick(6, 10, 600, d(10), 'نقدي', '');
  pick(9, 4, 800, d(12), 'نقدي', '');
  pick(2, 2, 9500, d(15), 'آجل', 'عميل آجل — السيد / يوسف');
  pick(4, 20, 1800, d(18), 'نقدي', '');

  const expenses = [
    { category: 'إيجار', amount: 120000, date: d(1), note: 'إيجار المكتبة — شهر نوفمبر' },
    { category: 'كهرباء', amount: 18500, date: d(2), note: 'فاتورة كهرباء' },
    { category: 'نقل وشحن', amount: 12000, date: d(5), note: 'شحن كتب من الموزع' },
    { category: 'مستلزمات تشغيل', amount: 6500, date: d(6), note: 'أكياس وعلب تغليف' },
    { category: 'صيانة', amount: 8000, date: d(10), note: 'صيانة الرفوف' },
    { category: 'نقل وشحن', amount: 15000, date: d(15), note: 'شحنة دفاتر — أم درمان' }
  ].map(e => ({ id: uid(), ...e, createdAt: new Date().toISOString() }));

  state.items = items;
  state.sales = sales;
  state.expenses = expenses;
  state.adjustments = [];
  saveState();
  toast('تم تحميل البيانات التجريبية', 'success');
}

/* =========================================================
   تهيئة الأحداث
   ========================================================= */

function initListeners() {
  /* التبويبات */
  document.getElementById('tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  /* لوحة التحكم */
  document.getElementById('tab-dashboard').addEventListener('click', (e) => {
    const pb = e.target.closest('.period-btn');
    if (pb) {
      ui.dashboardPeriod = pb.dataset.period;
      renderDashboard();
      return;
    }
    const ab = e.target.closest('[data-action]');
    if (!ab) return;
    const a = ab.dataset.action;
    if (a === 'add-first-item') openItemModal();
    else if (a === 'load-demo') { seedDemo(); renderAll(); }
    else if (a === 'goto-sales') switchTab('sales');
    else if (a === 'goto-expenses') switchTab('expenses');
  });

  /* المبيعات */
  const salesPanel = document.getElementById('tab-sales');
  salesPanel.addEventListener('click', onSalesClick);
  salesPanel.addEventListener('input', onSalesInput);
  salesPanel.addEventListener('change', onSalesChange);
  salesPanel.addEventListener('submit', onSalesSubmit);

  /* المخزون */
  const invPanel = document.getElementById('tab-inventory');
  invPanel.addEventListener('click', onInventoryClick);
  invPanel.addEventListener('input', onInventoryInput);
  invPanel.addEventListener('change', onInventoryChange);

  /* المنصرفات */
  const expPanel = document.getElementById('tab-expenses');
  expPanel.addEventListener('click', onExpensesClick);
  expPanel.addEventListener('change', onExpensesChange);
  expPanel.addEventListener('submit', onExpensesSubmit);

  /* الشريط العلوي */
  document.getElementById('btn-export').addEventListener('click', exportData);
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', importData);
  document.getElementById('btn-demo').addEventListener('click', () => {
    if (state.items.length > 0 || state.sales.length > 0 || state.expenses.length > 0) {
      if (!confirm('سيتم استبدال البيانات الحالية بالبيانات التجريبية. هل تريد المتابعة؟')) return;
    }
    seedDemo();
    renderAll();
  });
  document.getElementById('btn-clear').addEventListener('click', clearData);

  /* إغلاق النوافذ المنبثقة */
  document.getElementById('modal-root').addEventListener('click', (e) => {
    if (e.target.closest('[data-close-modal]')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('modal-root').hidden) {
      closeModal();
    }
  });
}
/* =========================================================
   الرسوم البيانية
   ========================================================= */

/* --- أسماء أيام الأسبوع بالعربية --- */
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/* --- رسم أعمدة آخر 7 أيام (دائماً آخر 7 أيام بغض النظر عن الفترة) --- */
function renderLast7DaysChart() {
  const today = new Date();
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const iso = localDateISO(d);
    const total = state.sales
      .filter(s => s.date === iso)
      .reduce((a, s) => a + s.total, 0);
    days.push({
      iso,
      day: WEEKDAYS[d.getDay()],
      shortDate: `${d.getDate()} ${MONTHS[d.getMonth()]}`,
      total
    });
  }

  const max = Math.max(...days.map(d => d.total), 1);
  const hasAny = days.some(d => d.total > 0);

  const head = `
    <div class="chart-head">
      <h3 class="chart-title">المبيعات — آخر 7 أيام</h3>
      <span class="chart-sub">ج.س</span>
    </div>
  `;

  if (!hasAny) {
    return `
      <div class="chart-panel full">
        ${head}
        <div class="chart-empty">ابدأ بتسجيل أول عملية بيع لتظهر لك الحركة اليومية.</div>
      </div>
    `;
  }

  return `
    <div class="chart-panel full">
      ${head}
      <div class="bars">
        ${days.map(d => {
          const pct = (d.total / max) * 100;
          const isMax = d.total === max && d.total > 0;
          const fillHtml = d.total > 0
            ? `<div class="bar-fill" style="height: ${Math.max(pct, 4)}%"></div>`
            : '';
          const valueHtml = d.total > 0 ? fmtMoney(d.total) : '—';
          return `
            <div class="bar-col ${isMax ? 'is-max' : ''}"
                 title="${d.day} ${d.shortDate}: ${fmtMoneyFull(d.total)} ج.س">
              <div class="bar-value">${valueHtml}</div>
              <div class="bar-track">${fillHtml}</div>
              <div class="bar-label">${d.day}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/* --- رسم أشرطة أفقية عام (لطريقة الدفع وفئات المنصرفات) --- */
function renderHorizontalBars(title, subtitle, rows, emptyMsg) {
  const head = `
    <div class="chart-head">
      <h3 class="chart-title">${escapeHtml(title)}</h3>
      <span class="chart-sub">${escapeHtml(subtitle)}</span>
    </div>
  `;

  if (!rows || rows.length === 0 || rows.every(r => !r.value)) {
    return `
      <div class="chart-panel">
        ${head}
        <div class="chart-empty">${escapeHtml(emptyMsg)}</div>
      </div>
    `;
  }

  const total = rows.reduce((a, r) => a + r.value, 0);
  const sorted = rows
    .filter(r => r.value > 0)
    .sort((a, b) => b.value - a.value);

  return `
    <div class="chart-panel">
      ${head}
      <div class="hbars">
        ${sorted.map(r => {
          const pct = total > 0 ? (r.value / total) * 100 : 0;
          return `
            <div class="hbar-row">
              <div class="hbar-head">
                <span class="hbar-label" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</span>
                <span class="hbar-value">
                  <strong>${fmtMoney(r.value)}</strong> · ${Math.round(pct)}%
                </span>
              </div>
              <div class="hbar-track">
                <div class="hbar-fill" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/* --- المبيعات حسب طريقة الدفع (تتبع الفترة) --- */
function renderPaymentBreakdown(period) {
  const sales = filterByPeriod(state.sales, period);
  const totals = {};
  PAYMENT_TYPES.forEach(p => { totals[p] = 0; });
  sales.forEach(s => {
    totals[s.payment] = (totals[s.payment] || 0) + s.total;
  });

  const rows = PAYMENT_TYPES.map(p => ({ label: p, value: totals[p] || 0 }));
  return renderHorizontalBars(
    'المبيعات حسب طريقة الدفع',
    periodLabel(period),
    rows,
    'لا توجد مبيعات في هذه الفترة.'
  );
}

/* --- المنصرفات حسب الفئة (تتبع الفترة) --- */
function renderExpenseBreakdown(period) {
  const expenses = filterByPeriod(state.expenses, period);
  const totals = {};
  expenses.forEach(e => {
    totals[e.category] = (totals[e.category] || 0) + e.amount;
  });

  const rows = Object.entries(totals).map(([label, value]) => ({ label, value }));
  return renderHorizontalBars(
    'المنصرفات حسب الفئة',
    periodLabel(period),
    rows,
    'لا توجد منصرفات في هذه الفترة.'
  );
}

/* --- تجميع كل الرسوم --- */
function renderCharts(period) {
  return `
    <div class="charts-grid">
      ${renderLast7DaysChart()}
      ${renderPaymentBreakdown(period)}
      ${renderExpenseBreakdown(period)}
    </div>
  `;
}

/* =========================================================
   الإقلاع
   ========================================================= */

(function boot() {
  loadState();
  initListeners();
  renderAll();
})();