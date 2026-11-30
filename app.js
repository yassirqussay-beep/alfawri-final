/* الفوري للحسابات — تطبيق PWA محلي عربي RTL */
(() => {
  'use strict';

  const STORAGE_KEY = 'alfawri_state_v1';
  const THEME_KEY = 'alfawri_theme';
  const SECTION_META = {
    accessories: { label: 'الإكسسوارات', short: 'إكسسوارات', icon: '◈' },
    maintenance: { label: 'الصيانة', short: 'صيانة', icon: '⌁' },
    devices: { label: 'الأجهزة', short: 'أجهزة', icon: '▣' },
    iphones: { label: 'الأيفونات', short: 'أيفونات', icon: '●' }
  };
  const SECTION_KEYS = Object.keys(SECTION_META);
  const SECTION_ALIASES = {
    accessories: ['accessories', 'إكسسوارات', 'الاكسسوارات', 'إكسسوارات'],
    maintenance: ['maintenance', 'صيانة', 'الصيانة'],
    devices: ['devices', 'أجهزة', 'الاجهزة', 'الأجهزة'],
    iphones: ['iphones', 'أيفونات', 'الايفونات', 'الأيفونات', 'ايفون', 'آيفون']
  };

  let state = loadState();
  let currentView = 'dashboard';
  let currentSection = 'accessories';
  let activeStockTab = 'inventory';
  let activeAccountsTab = 'debts';
  let activeShortageTab = 'accessories';
  let activeDebtTab = 'all';
  let posQuery = '';
  let invoiceToShow = null;
  let onboardingStep = 0;
  let cameraScanner = null;

  function blankState() {
    return {
      settings: { storeName: '', dollarRate: 0, onboardingDone: false, lastInvoiceNo: 0, updatedAt: new Date().toISOString() },
      items: [],
      todaySales: [],
      closedDays: [],
      shortages: { accessories: [], maintenance: [], devices: [], iphones: [] },
      debts: [],
      settlements: [],
      cart: []
    };
  }

  function loadState() {
    const fallback = blankState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const saved = JSON.parse(raw);
      const merged = { ...fallback, ...saved, settings: { ...fallback.settings, ...(saved.settings || {}) } };
      merged.items = Array.isArray(saved.items) ? saved.items : [];
      merged.todaySales = Array.isArray(saved.todaySales) ? saved.todaySales : [];
      merged.closedDays = Array.isArray(saved.closedDays) ? saved.closedDays.map(day => ({ ...day, invoices: Array.isArray(day.invoices) ? day.invoices : [] })) : [];
      merged.debts = Array.isArray(saved.debts) ? saved.debts : [];
      merged.settlements = Array.isArray(saved.settlements) ? saved.settlements : [];
      merged.cart = Array.isArray(saved.cart) ? saved.cart : [];
      merged.shortages = { ...fallback.shortages, ...(saved.shortages || {}) };
      SECTION_KEYS.forEach(section => { if (!Array.isArray(merged.shortages[section])) merged.shortages[section] = []; });
      merged.items = merged.items.map(item => ({
        id: item.id || uid('item'), section: SECTION_KEYS.includes(item.section) ? item.section : 'accessories', name: String(item.name || 'مادة بدون اسم'),
        costIQD: parseNumber(item.costIQD), qty: parseNumber(item.qty), soldQty: parseNumber(item.soldQty), cashIQD: parseNumber(item.cashIQD),
        barcode: String(item.barcode || `628${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`), note: String(item.note || ''), createdAt: item.createdAt || new Date().toISOString()
      }));
      merged.todaySales = merged.todaySales.map(invoice => ({
        ...invoice, id: invoice.id || uid('invoice'), invoiceNo: String(invoice.invoiceNo || 'INV-0000'), createdAt: invoice.createdAt || new Date().toISOString(),
        items: Array.isArray(invoice.items) ? invoice.items.map(item => ({ ...item, section: SECTION_KEYS.includes(item.section) ? item.section : 'accessories', itemName: String(item.itemName || 'مادة'), note: String(item.note || ''), qty: parseNumber(item.qty), sellPriceIQD: parseNumber(item.sellPriceIQD), costIQD: parseNumber(item.costIQD), subtotalIQD: parseNumber(item.subtotalIQD), costTotalIQD: parseNumber(item.costTotalIQD), profitIQD: parseNumber(item.profitIQD) })) : [],
        totalIQD: parseNumber(invoice.totalIQD), costIQD: parseNumber(invoice.costIQD), profitIQD: parseNumber(invoice.profitIQD), paymentType: invoice.paymentType === 'credit' ? 'credit' : 'cash', customer: String(invoice.customer || ''), debtNote: String(invoice.debtNote || '')
      }));
      merged.debts = merged.debts.map(debt => ({ ...debt, type: debt.type === 'sale' ? 'sale' : 'manual', section: ['devices', 'iphones'].includes(debt.section) ? debt.section : (debt.type === 'sale' ? 'devices' : 'general'), amountIQD: parseNumber(debt.amountIQD), costIQD: parseNumber(debt.costIQD), profitIQD: parseNumber(debt.profitIQD), createdAt: debt.createdAt || new Date().toISOString(), items: Array.isArray(debt.items) ? debt.items : [] }));
      merged.settlements = merged.settlements.map(debt => ({ ...debt, type: debt.type === 'sale' ? 'sale' : 'manual', section: ['devices', 'iphones'].includes(debt.section) ? debt.section : (debt.type === 'sale' ? 'devices' : 'general'), amountIQD: parseNumber(debt.amountIQD), costIQD: parseNumber(debt.costIQD), profitIQD: parseNumber(debt.profitIQD), items: Array.isArray(debt.items) ? debt.items : [] }));
      merged.cart = merged.cart.filter(row => row && getItemFromList(merged.items, row.itemId)).map(row => ({ ...row, note: String(row.note || ''), qty: parseNumber(row.qty), sellPriceIQD: parseNumber(row.sellPriceIQD), costIQD: parseNumber(row.costIQD) }));
      return merged;
    } catch (error) {
      console.warn('تعذر قراءة التخزين المحلي', error);
      return fallback;
    }
  }

  function getItemFromList(items, id) { return items.find(item => item.id === id); }

  function saveState() {
    state.settings.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast('تعذر حفظ البيانات محلياً', 'تحقق من مساحة التخزين في المتصفح.', 'error');
    }
  }

  function uid(prefix = 'id') {
    if (window.crypto && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function parseNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const normalized = String(value ?? '').replace(/[٬,،\s]/g, '').replace(/[٫]/g, '.').replace(/د\.ع|IQD|USD|\$/gi, '');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatIQD(value) {
    return `${Math.round(parseNumber(value)).toLocaleString('ar-IQ')} د.ع`;
  }

  function formatUSD(value) {
    const iqd = parseNumber(value);
    if (!state.settings.dollarRate || state.settings.dollarRate <= 0) return '—';
    return `$${(iqd / state.settings.dollarRate).toFixed(2)}`;
  }

  function moneyHTML(value) {
    return `<strong class="money-main">${formatUSD(value)}</strong><small class="money-sub">${formatIQD(value)}</small>`;
  }

  function moneyText(value) {
    return `${formatUSD(value)} · ${formatIQD(value)}`;
  }

  function dateTime(value = new Date()) {
    return new Intl.DateTimeFormat('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  function dateOnly(value = new Date()) {
    return new Intl.DateTimeFormat('ar-IQ', { dateStyle: 'medium' }).format(new Date(value));
  }

  function timeOnly(value = new Date()) {
    return new Intl.DateTimeFormat('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
  }

  function sectionLabel(section) { return SECTION_META[section]?.label || section; }

  function uniqueBarcode() {
    let barcode = '';
    do {
      barcode = `628${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
    } while (state.items.some(item => item.barcode === barcode));
    return barcode;
  }

  function getItem(id) { return state.items.find(item => item.id === id); }
  function getSectionItems(section) { return state.items.filter(item => item.section === section); }
  function totalShortages() { return SECTION_KEYS.reduce((sum, section) => sum + state.shortages[section].length, 0); }

  function showToast(title, detail = '', type = 'success') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'error' : type === 'warn' ? 'warn' : ''}`;
    toast.innerHTML = `<span>${type === 'error' ? '!' : type === 'warn' ? '!' : '✓'}</span><div><strong>${escapeHTML(title)}</strong>${detail ? `<small>${escapeHTML(detail)}</small>` : ''}</div>`;
    stack.appendChild(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  function openModal(content) {
    document.getElementById('modalContent').innerHTML = content;
    document.getElementById('genericModal').hidden = false;
  }

  function closeModal() {
    document.getElementById('genericModal').hidden = true;
    stopCamera();
  }

  function updateTopbar() {
    const name = state.settings.storeName || 'الفوري للحسابات';
    document.getElementById('topStoreName').textContent = name;
    document.getElementById('dollarRate').value = state.settings.dollarRate || '';
    document.title = `${name} — الفوري للحسابات`;
    document.getElementById('currentDate').textContent = dateOnly();
    document.getElementById('currentTime').textContent = timeOnly();
    document.getElementById('navInventoryCount').textContent = state.items.reduce((sum, item) => sum + parseNumber(item.qty), 0).toLocaleString('ar-IQ');
    document.getElementById('navCartCount').textContent = state.cart.reduce((sum, item) => sum + item.qty, 0).toLocaleString('ar-IQ');
    document.getElementById('navSalesCount').textContent = state.todaySales.length.toLocaleString('ar-IQ');
    document.getElementById('navDebtsCount').textContent = state.debts.length.toLocaleString('ar-IQ');
  }

  function setView(view, section = currentSection) {
    if (view === 'inventory' || view === 'shortages') {
      activeStockTab = view;
      view = 'stock';
    }
    if (view === 'debts' || view === 'settlements') {
      activeAccountsTab = view;
      view = 'accounts';
    }
    currentView = view;
    currentSection = section || currentSection;
    document.querySelectorAll('.view').forEach(node => node.classList.toggle('active-view', node.id === `view-${view}`));
    document.querySelectorAll('.nav-item[data-view]').forEach(node => node.classList.toggle('active', node.dataset.view === view));
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentView() {
    updateTopbar();
    const renderers = { dashboard: renderDashboard, stock: renderStock, accounts: renderAccounts, inventory: renderInventory, pos: renderPOS, sales: renderSales, shortages: renderShortages, debts: renderDebts, settlements: renderSettlements, backup: renderBackup, settings: renderSettings };
    const renderer = renderers[currentView] || renderDashboard;
    document.getElementById(`view-${currentView}`).innerHTML = renderer();
    if (currentView === 'stock' && activeStockTab === 'inventory') hydrateBarcodes();
    if (currentView === 'inventory') hydrateBarcodes();
    if (currentView === 'pos') hydrateBarcodes();
    if (currentView === 'shortages') hydrateBarcodes();
  }

  function pageTitle(eyebrow, title, description, action = '') {
    return `<div class="page-title"><div class="title-copy"><div class="crumb"><span>${escapeHTML(eyebrow)}</span><b>•</b><span>اليوم</span></div><h1>${escapeHTML(title)}</h1><p>${escapeHTML(description)}</p></div>${action}</div>`;
  }

  function statCard(label, value, icon, sub = '') {
    return `<div class="stat-card"><div class="stat-top"><span>${escapeHTML(label)}</span><span class="stat-symbol">${icon}</span></div><h3>${value}</h3><p>${escapeHTML(sub)}</p></div>`;
  }

  function renderStats(items) {
    const total = items.reduce((sum, item) => sum + parseNumber(item.qty) + parseNumber(item.soldQty), 0);
    const sold = items.reduce((sum, item) => sum + parseNumber(item.soldQty), 0);
    const stock = items.reduce((sum, item) => sum + parseNumber(item.qty) * parseNumber(item.costIQD), 0);
    const cash = items.reduce((sum, item) => sum + parseNumber(item.cashIQD), 0);
    return `<div class="stats-grid">${statCard('العدد الكامل', total.toLocaleString('ar-IQ'), '∑', 'المتوفر + العدد المبيع')}${statCard('العدد المبيع', sold.toLocaleString('ar-IQ'), '↗', 'حركة هذا القسم')}${statCard('رصيد البضاعة الموجودة', moneyHTML(stock), '▤', 'بحسب سعر التكلفة')}${statCard('المفروض عندي كاش', moneyHTML(cash), '₿', 'مبالغ البيع المحصلة')}</div>`;
  }

  function renderDashboard() {
    const all = state.items;
    const stockValue = all.reduce((sum, item) => sum + parseNumber(item.qty) * parseNumber(item.costIQD), 0);
    const todayTotal = state.todaySales.reduce((sum, invoice) => sum + parseNumber(invoice.totalIQD), 0);
    const todayProfit = state.todaySales.reduce((sum, invoice) => sum + parseNumber(invoice.profitIQD), 0);
    const totalQty = all.reduce((sum, item) => sum + parseNumber(item.qty), 0);
    const recent = state.todaySales.slice(0, 5);
    const sectionRows = SECTION_KEYS.map(section => {
      const items = getSectionItems(section);
      const value = items.reduce((sum, item) => sum + parseNumber(item.qty) * parseNumber(item.costIQD), 0);
      return `<div class="activity-row"><div class="avatar">${SECTION_META[section].icon}</div><div class="activity-copy"><strong>${sectionLabel(section)}</strong><small>${items.length.toLocaleString('ar-IQ')} مواد · ${items.reduce((s, i) => s + parseNumber(i.qty), 0).toLocaleString('ar-IQ')} متوفر</small></div><div class="activity-value">${formatUSD(value)}</div></div>`;
    }).join('');
    const recentRows = recent.length ? recent.map(invoice => `<div class="activity-row"><div class="avatar">#</div><div class="activity-copy"><strong>فاتورة ${escapeHTML(invoice.invoiceNo)}</strong><small>${dateTime(invoice.createdAt)} · ${invoice.items.length.toLocaleString('ar-IQ')} مواد</small></div><div class="activity-value">${formatUSD(invoice.totalIQD)}</div></div>`).join('') : `<div class="empty-state"><div class="empty-icon">↗</div><strong>لا توجد مبيعات اليوم</strong><p>ابدأ أول فاتورة من الكاشير لتظهر هنا.</p></div>`;
    return `${pageTitle('لوحة القيادة', state.settings.storeName ? `أهلاً بك في ${state.settings.storeName}` : 'نظرة عامة', 'كل أرقام محلك في مكان واحد، محدثة مع كل حركة.', '<button class="btn primary" data-action="go-pos">+ بيع جديد</button>')}
      <div class="stats-grid">${statCard('المواد المتوفرة', totalQty.toLocaleString('ar-IQ'), '◈', `${all.length.toLocaleString('ar-IQ')} أصناف مسجلة`)}${statCard('قيمة المخزون', moneyHTML(stockValue), '▤', 'تكلفة البضاعة الحالية')}${statCard('مبيعات اليوم', moneyHTML(todayTotal), '↗', `${state.todaySales.length.toLocaleString('ar-IQ')} فواتير`)}${statCard('صافي الربح اليوم', moneyHTML(todayProfit), '✦', 'بعد خصم التكلفة')}</div>
      <div class="dashboard-grid"><div class="card"><div class="card-heading"><div><h2>توزيع المخزون</h2><p>نظرة سريعة على الأقسام الأربعة</p></div><button class="btn ghost small" data-view="inventory" data-section="accessories">إدارة المخزون</button></div><div class="activity-list">${sectionRows}</div></div><div class="card"><div class="card-heading"><div><h2>آخر الفواتير</h2><p>آخر حركات البيع اليومية</p></div><button class="btn ghost small" data-view="sales">عرض الكل</button></div><div class="activity-list">${recentRows}</div></div><div class="card wide"><div class="card-heading"><div><h2>ابدأ بخطوة سريعة</h2><p>اختصارات العمليات المتكررة</p></div></div><div class="quick-actions"><button class="btn secondary" data-view="inventory" data-section="accessories">+ إضافة مادة</button><button class="btn secondary" data-action="import-full">⇧ استيراد قاعدة Excel</button><button class="btn secondary" data-view="debts">≋ تسجيل دين</button><button class="btn secondary" data-view="backup">⇩ حفظ نسخة احتياطية</button></div></div></div>`;
  }

  function renderInventory() {
    const items = getSectionItems(currentSection);
    const search = (document.querySelector('#inventorySearch')?.value || '').toLowerCase();
    const filtered = items.filter(item => !search || `${item.name} ${item.barcode}`.toLowerCase().includes(search));
    const rows = filtered.length ? filtered.map(item => `<tr><td><div class="item-name"><span class="item-avatar">${escapeHTML((item.name || '?').slice(0, 1))}</span><div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.barcode)}${item.note ? ` · ${escapeHTML(item.note)}` : ''}</small></div></div></td><td>${moneyHTML(item.costIQD)}</td><td><span class="quantity-pill ${item.qty <= 2 ? 'low' : ''}">${parseNumber(item.qty).toLocaleString('ar-IQ')}</span></td><td>${parseNumber(item.soldQty).toLocaleString('ar-IQ')}</td><td><svg class="barcode" data-barcode="${escapeHTML(item.barcode)}" width="105" height="32"></svg></td><td><div class="item-actions"><button class="btn small secondary" data-action="sell-item" data-id="${item.id}">بيع</button><button class="btn small ghost" data-action="print-barcode" data-id="${item.id}">طباعة</button><button class="btn small ghost" data-action="edit-item" data-id="${item.id}">تعديل</button><button class="btn small danger" data-action="delete-item" data-id="${item.id}">حذف</button></div></td></tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">${SECTION_META[currentSection].icon}</div><strong>لا توجد مواد في ${sectionLabel(currentSection)}</strong><p>أضف أول مادة أو استورد نموذج القسم.</p></div></td></tr>`;
    const tabs = SECTION_KEYS.map(section => `<button class="section-tab ${section === currentSection ? 'active' : ''}" data-view="inventory" data-section="${section}">${SECTION_META[section].icon} ${sectionLabel(section)} <span>(${getSectionItems(section).length})</span></button>`).join('');
    return `${pageTitle('المخزون', sectionLabel(currentSection), 'راقب الكمية والتكلفة والباركود، واجعل كل صنف جاهزاً للبيع.', '<button class="btn primary" data-action="add-item">+ إضافة مادة جديدة</button>')}
      <div class="section-tabs">${tabs}</div>${renderStats(items)}<div class="card"><div class="toolbar"><div class="toolbar-search"><span>⌕</span><input id="inventorySearch" type="search" placeholder="فلترة مواد القسم..." value="${escapeHTML(search)}"></div><div class="button-row"><button class="btn secondary" data-action="import-section">⇧ إدراج ملف إكسل</button><button class="btn ghost" data-action="download-template">⇩ تنزيل نموذج</button></div></div><div class="table-wrap"><table class="item-table"><thead><tr><th>المادة</th><th>التكلفة</th><th>المتوفر</th><th>المبيع</th><th>الباركود</th><th>إجراءات</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }

  function renderStock() {
    const tabs = `<div class="stock-hub-tabs"><button class="section-tab ${activeStockTab === 'inventory' ? 'active' : ''}" data-action="stock-tab" data-stock-tab="inventory">◈ الجرودات وأقسامها</button><button class="section-tab ${activeStockTab === 'shortages' ? 'active' : ''}" data-action="stock-tab" data-stock-tab="shortages">△ النواقص وأقسامها <span>(${totalShortages()})</span></button></div>`;
    return `${tabs}${activeStockTab === 'inventory' ? renderInventory() : renderShortages()}`;
  }

  function renderPOS() {
    const cartQty = state.cart.reduce((sum, row) => sum + row.qty, 0);
    const cartTotal = state.cart.reduce((sum, row) => sum + row.sellPriceIQD * row.qty, 0);
    const results = posQuery ? state.items.filter(item => `${item.name} ${item.barcode} ${sectionLabel(item.section)}`.toLowerCase().includes(posQuery.toLowerCase())).slice(0, 7) : [];
    const resultHTML = results.map(item => `<div class="pos-result"><span class="item-avatar">${escapeHTML(item.name.slice(0, 1))}</span><div class="pos-result-copy"><strong>${escapeHTML(item.name)}</strong><small>${sectionLabel(item.section)} · ${parseNumber(item.qty).toLocaleString('ar-IQ')} متوفر · ${moneyText(item.costIQD)}</small></div><button class="btn small primary" data-action="sell-item" data-id="${item.id}">إضافة</button></div>`).join('');
    const cartHTML = state.cart.length ? state.cart.map(row => `<div class="cart-row"><div><strong>${escapeHTML(row.name)}</strong><small>${sectionLabel(row.section)} · ${row.qty.toLocaleString('ar-IQ')} × ${moneyText(row.sellPriceIQD)}${row.note ? ` · ${escapeHTML(row.note)}` : ''}</small></div><div class="cart-row-side"><b>${formatUSD(row.sellPriceIQD * row.qty)}</b><button class="cart-remove" data-action="remove-cart" data-id="${row.itemId}">إزالة</button></div></div>`).join('') : `<div class="empty-state"><div class="empty-icon">▣</div><strong>السلة فارغة</strong><p>ابحث بالاسم أو امسح باركود لإضافة مادة.</p></div>`;
    return `${pageTitle('نقطة البيع', 'الكاشير', 'سلة واحدة لفاتورة تجمع مواد من كل الأقسام.', '<span class="mini-note"><i></i> الحفظ محلي وفوري</span>')}
      <div class="pos-layout"><div class="pos-workspace"><div class="scanner-panel"><h2>ابدأ البيع بسرعة</h2><p>استخدم مسدس الباركود مع Enter، أو ابحث يدوياً باسم المادة.</p><div class="scanner-input"><span>⌕</span><input id="posSearch" type="search" value="${escapeHTML(posQuery)}" placeholder="امسح الباركود أو اكتب اسم المادة..." autocomplete="off"><button class="btn secondary small" data-action="camera-scan">مسح بالكاميرا</button></div><div class="pos-search-results">${resultHTML}</div></div><div class="card form-card" style="margin-top:16px"><div class="card-heading" style="padding:0 0 14px;border:0"><div><h2>تذكير التسعير</h2><p>سعر البيع يدخله البائع لكل عملية، بينما تبقى التكلفة الأصلية ثابتة للمحاسبة.</p></div><span class="stat-symbol">د.ع</span></div><div class="quick-actions"><button class="btn ghost" data-view="inventory" data-section="accessories">استعراض المخزون</button><button class="btn ghost" data-action="add-item">إضافة مادة جديدة</button></div></div></div><aside class="card cart-card"><div class="cart-head"><h2>الفاتورة الحالية</h2><span class="cart-count">${cartQty.toLocaleString('ar-IQ')} قطع</span></div><div class="cart-body">${cartHTML}</div><div class="cart-summary"><div class="summary-line"><span>عدد القطع</span><b>${cartQty.toLocaleString('ar-IQ')}</b></div><div class="summary-line"><span>الإجمالي بالعراقي</span><b>${formatIQD(cartTotal)}</b></div><div class="summary-line total"><span>الإجمالي</span><b>${formatUSD(cartTotal)}</b></div><button class="btn primary" data-action="checkout" ${state.cart.length ? '' : 'disabled'}>إتمام البيع <span>→</span></button></div></aside></div>`;
  }

  function renderSales() {
    const total = state.todaySales.reduce((sum, invoice) => sum + parseNumber(invoice.totalIQD), 0);
    const profit = state.todaySales.reduce((sum, invoice) => sum + parseNumber(invoice.profitIQD), 0);
    const qty = state.todaySales.reduce((sum, invoice) => sum + invoice.items.reduce((s, item) => s + parseNumber(item.qty), 0), 0);
    const rows = state.todaySales.length ? state.todaySales.map(invoice => `<div class="activity-row"><div class="avatar">#</div><div class="activity-copy"><strong>فاتورة ${escapeHTML(invoice.invoiceNo)} ${invoice.paymentType === 'credit' ? '<span class="status-badge warning">آجل</span>' : '<span class="status-badge success">نقد</span>'}</strong><small>${dateTime(invoice.createdAt)} · ${invoice.items.length.toLocaleString('ar-IQ')} مواد · ${qtyLabel(invoice.items)}${invoice.customer ? ` · الزبون: ${escapeHTML(invoice.customer)}` : ''}</small></div><div class="activity-value"><b>${formatUSD(invoice.totalIQD)}</b><button class="btn small ghost" data-action="view-invoice" data-id="${invoice.id}">عرض / إعادة طباعة</button></div></div>`).join('') : `<div class="empty-state"><div class="empty-icon">↗</div><strong>سجل اليوم فارغ</strong><p>عند إتمام أول بيع سيظهر هنا مع صافي الربح.</p></div>`;
    const endDayAction = `<button class="btn primary" data-action="end-day" ${state.todaySales.length ? '' : 'disabled'}>إغلاق حساب اليوم</button>`;
    return `${pageTitle('المبيعات', 'مبيعات اليوم', 'تابع الإيراد والربح وأغلق يومك بسجل واضح.', endDayAction)}<div class="stats-grid">${statCard('عدد الفواتير', state.todaySales.length.toLocaleString('ar-IQ'), '#', 'منذ آخر إغلاق')}${statCard('إجمالي المبيعات', moneyHTML(total), '↗', `${qty.toLocaleString('ar-IQ')} قطع مباعة`)}${statCard('صافي الربح اليومي', moneyHTML(profit), '✦', 'الإيراد ناقص التكلفة')}${statCard('آخر إغلاق', state.closedDays[0] ? dateOnly(state.closedDays[0].closedAt) : '—', '◷', state.closedDays.length ? `${state.closedDays.length} أيام محفوظة` : 'لم يغلق بعد')}</div><div class="card"><div class="card-heading"><div><h2>فواتير اليوم</h2><p>يمكنك فتح أي فاتورة وإعادة طباعتها.</p></div><span class="mini-note"><i></i> محفوظ محلياً</span></div><div class="activity-list">${rows}</div></div>`;
  }

  function qtyLabel(items) { return `${items.reduce((sum, item) => sum + parseNumber(item.qty), 0).toLocaleString('ar-IQ')} قطع`; }

  function renderShortages() {
    const list = state.shortages[activeShortageTab] || [];
    const tabs = SECTION_KEYS.map(section => `<button class="${activeShortageTab === section ? 'active' : ''}" data-action="shortage-tab" data-section="${section}">${sectionLabel(section)} (${state.shortages[section].length})</button>`).join('');
    const rows = list.length ? list.map(item => `<div class="debt-row"><div><strong>${escapeHTML(item.itemName)}</strong><small>${escapeHTML(item.barcode)} · ${dateTime(item.createdAt)}${item.note ? ` · ${escapeHTML(item.note)}` : ''}</small></div><div><small>القسم</small><strong>${sectionLabel(activeShortageTab)}</strong></div><div><small>الكمية</small><strong class="debt-value">${item.qty.toLocaleString('ar-IQ')}</strong></div><button class="btn small secondary" data-action="mark-shortage" data-id="${item.id}" data-section="${activeShortageTab}">تم التعويض</button></div>`).join('') : `<div class="empty-state"><div class="empty-icon">△</div><strong>لا توجد نقوصات في ${sectionLabel(activeShortageTab)}</strong><p>تظهر المواد تلقائياً عند إتمام البيع.</p></div>`;
    const clearAction = `<button class="btn danger" data-action="clear-shortages" data-section="${activeShortageTab}" ${list.length ? '' : 'disabled'}>تفريغ القسم</button>`;
    return `${pageTitle('المتابعة', 'قسم النقوصات', 'كل مادة مباعة تترك أثراً واضحاً لتتأكد من التعويض.', clearAction)}<div class="card"><div class="tab-strip">${tabs}</div><div class="activity-list">${rows}</div></div>`;
  }

  function renderDebts() {
    const currentTotal = state.debts.reduce((sum, debt) => sum + parseNumber(debt.amountIQD), 0);
    const saleDebts = state.debts.filter(debt => debt.type === 'sale' && (activeDebtTab === 'all' || debt.section === activeDebtTab));
    const manualDebts = state.debts.filter(debt => debt.type !== 'sale');
    const debtRows = saleDebts.length ? saleDebts.map(debt => debtRowHTML(debt, true)).join('') : `<div class="empty-state"><div class="empty-icon">≋</div><strong>لا توجد ديون مبيعات في هذا القسم</strong><p>عند اختيار «بيع بالأجل» من الكاشير ستظهر الفاتورة هنا.</p></div>`;
    const manualRows = manualDebts.length ? manualDebts.map(debt => debtRowHTML(debt, false)).join('') : `<div class="empty-state"><div class="empty-icon">＋</div><strong>لا توجد ديون يدوية</strong><p>أدخل اسم الزبون والمبلغ والملاحظة من النموذج.</p></div>`;
    const tabs = ['all', 'devices', 'iphones'].map(tab => `<button class="section-tab ${activeDebtTab === tab ? 'active' : ''}" data-action="debt-tab" data-section="${tab}">${tab === 'all' ? 'كل ديون المبيعات' : sectionLabel(tab)} <span>(${state.debts.filter(debt => debt.type === 'sale' && (tab === 'all' || debt.section === tab)).length})</span></button>`).join('');
    return `${pageTitle('الحسابات', 'الديون', 'قسم مستقل لكل الديون المفتوحة؛ البيع بالأجل يضيف الفاتورة هنا تلقائياً.', '<button class="btn primary" data-action="add-debt">+ إضافة دين</button>')}<div class="stats-grid">${statCard('إجمالي الديون الحالية', moneyHTML(currentTotal), '≋', `${state.debts.length} سجلات مفتوحة`)}${statCard('ديون المبيعات', moneyHTML(state.debts.filter(debt => debt.type === 'sale').reduce((sum, debt) => sum + debt.amountIQD, 0)), '↗', 'من الكاشير')}${statCard('أرباح البيع الآجل', moneyHTML(state.debts.filter(debt => debt.type === 'sale').reduce((sum, debt) => sum + debt.profitIQD, 0)), '✦', 'محفوظة ضمن الفواتير')}${statCard('تسديدات محفوظة', state.settlements.length.toLocaleString('ar-IQ'), '✓', 'افتح قسم التسديدات')}</div><div class="card" style="margin-bottom:20px"><div class="card-heading"><div><h2>ديون المبيعات الآجلة</h2><p>كل فاتورة فيها المواد والاسم والمبلغ الكلي والتكلفة وصافي الربح والقسم.</p></div></div><div class="section-tabs">${tabs}</div><div class="activity-list">${debtRows}</div></div><div class="debt-grid"><div class="card form-card"><div class="card-heading" style="padding:0 0 16px;border:0"><div><h2>إضافة دين يدوي</h2><p>أدخل كل المعلومات المحاسبية للدين.</p></div></div>${debtFormHTML()}</div><div class="card"><div class="card-heading"><div><h2>الديون اليدوية</h2><p>اسم الزبون، اسم الأيتم، السعر الكلي، التكلفة، الربح والملاحظة.</p></div></div>${manualRows}</div></div>`;
  }

  function debtRowHTML(debt, saleDebt) {
    const detail = saleDebt ? `<small>${escapeHTML(debt.invoiceNo || 'فاتورة')} · ${sectionLabel(debt.section)} · ${dateTime(debt.createdAt)}</small>` : `<small>${dateTime(debt.createdAt)} · ${debt.section && debt.section !== 'general' ? sectionLabel(debt.section) : 'عام'}</small>`;
    const extra = saleDebt ? `<div class="debt-note"><small>الأيتم / التكلفة / الربح</small><strong>${escapeHTML(debt.items?.map(item => item.itemName).join('، ') || 'فاتورة')} · ${moneyText(debt.costIQD)} / ${moneyText(debt.profitIQD)}</strong></div>` : `<div class="debt-note"><small>الأيتم / التكلفة / الربح</small><strong>${escapeHTML(debt.itemName || '—')} · ${moneyText(debt.costIQD)} / ${moneyText(debt.profitIQD)}</strong></div>`;
    return `<div class="debt-row"><div><strong>${escapeHTML(debt.person)}</strong>${detail}<small>${escapeHTML(debt.note || 'بدون ملاحظة')}</small></div>${extra}<div><small>المبلغ الكلي</small><strong class="debt-value">${moneyText(debt.amountIQD)}</strong></div><button class="btn small gold" data-action="settle-debt" data-id="${debt.id}">تسديد</button></div>`;
  }

  function debtFormHTML() {
    return `<form data-form="debt"><div class="form-grid"><div class="field full"><label for="debtPerson">اسم الزبون</label><input id="debtPerson" name="person" required placeholder="مثال: أحمد علي"></div><div class="field"><label for="debtItemName">اسم الأيتم</label><input id="debtItemName" name="itemName" required placeholder="مثال: iPhone 15 + شاحن"></div><div class="field"><label for="debtAmount">السعر الكلي بالعراقي</label><input id="debtAmount" name="amountIQD" required type="number" min="1" step="1" placeholder="900000"></div><div class="field"><label for="debtCost">سعر التكلفة</label><input id="debtCost" name="costIQD" required type="number" min="0" step="1" placeholder="700000"></div><div class="field"><label for="debtProfit">صافي الربح</label><input id="debtProfit" name="profitIQD" readonly placeholder="يُحسب تلقائياً"></div><div class="field"><label for="debtSection">القسم</label><select id="debtSection" name="section"><option value="general">دين عام</option><option value="devices">الأجهزة</option><option value="iphones">الأيفونات</option><option value="accessories">الإكسسوارات</option><option value="maintenance">الصيانة</option></select></div><div class="field full"><label for="debtNote">ملاحظة / تفاصيل</label><textarea id="debtNote" name="note" placeholder="سبب الدين أو موعد التسديد"></textarea></div></div><div class="form-actions"><button class="btn primary" type="submit">حفظ الدين</button></div></form>`;
  }

  function settlementRowsHTML() {
    if (!state.settlements.length) return `<div class="empty-state"><div class="empty-icon">✓</div><strong>لا توجد تسديدات بعد</strong><p>السجلات المسددة ستبقى محفوظة هنا.</p></div>`;
    return `<div class="activity-list">${state.settlements.slice(0, 10).map(debt => `<div class="activity-row"><div class="avatar">✓</div><div class="activity-copy"><strong>${escapeHTML(debt.person)} ${debt.type === 'sale' ? '<span class="status-badge success">فاتورة مبيعات</span>' : '<span class="status-badge">دين يدوي</span>'}</strong><small>أُغلق في ${dateTime(debt.paidAt)} · ${escapeHTML(debt.invoiceNo || debt.note || 'بدون ملاحظة')}${debt.type === 'sale' ? ` · التكلفة ${moneyText(debt.costIQD)} · الربح ${moneyText(debt.profitIQD)}` : ''}</small></div><div class="activity-value">${formatUSD(debt.amountIQD)}</div></div>`).join('')}</div>`;
  }

  function renderSettlements() {
    const total = state.settlements.reduce((sum, debt) => sum + parseNumber(debt.amountIQD), 0);
    const profit = state.settlements.reduce((sum, debt) => sum + parseNumber(debt.profitIQD), 0);
    const rows = state.settlements.length ? state.settlements.map(debt => `<div class="settlement-card"><div class="settlement-head"><div><strong>${escapeHTML(debt.person)}</strong><small>${dateTime(debt.paidAt)} · ${debt.invoiceNo ? `فاتورة ${escapeHTML(debt.invoiceNo)}` : 'دين يدوي'}</small></div><span class="status-badge success">تم التسديد</span></div><div class="settlement-details"><span>الأيتم: <b>${escapeHTML(debt.itemName || debt.items?.map(item => item.itemName).join('، ') || '—')}</b></span><span>الكلي: <b>${moneyText(debt.amountIQD)}</b></span><span>التكلفة: <b>${moneyText(debt.costIQD)}</b></span><span>صافي الربح: <b>${moneyText(debt.profitIQD)}</b></span></div><p>${escapeHTML(debt.note || 'بدون ملاحظة')}</p></div>`).join('') : `<div class="empty-state"><div class="empty-icon">✓</div><strong>لا توجد تسديدات بعد</strong><p>عند الضغط على تسديد من قسم الديون سيظهر السجل هنا بتاريخ اليوم.</p></div>`;
    return `${pageTitle('الحسابات', 'التسديدات', 'سجل مستقل لكل دين تم تسديده مع التاريخ والتفاصيل الكاملة.', '')}<div class="stats-grid">${statCard('إجمالي التسديدات', moneyHTML(total), '✓', `${state.settlements.length} عمليات مكتملة`)}${statCard('صافي أرباح المسدد', moneyHTML(profit), '✦', 'من فواتير البيع الآجل')}${statCard('آخر تسديد', state.settlements[0] ? dateOnly(state.settlements[0].paidAt) : '—', '◷', 'تاريخ اليوم')}${statCard('الديون المفتوحة', state.debts.length.toLocaleString('ar-IQ'), '≋', 'انتقل إلى قسم الديون')}</div><div class="settlement-list">${rows}</div>`;
  }

  function renderAccounts() {
    const tabs = `<div class="stock-hub-tabs"><button class="section-tab ${activeAccountsTab === 'debts' ? 'active' : ''}" data-action="accounts-tab" data-accounts-tab="debts">≋ المستحقات</button><button class="section-tab ${activeAccountsTab === 'settlements' ? 'active' : ''}" data-action="accounts-tab" data-accounts-tab="settlements">✓ التسديدات <span>(${state.settlements.length})</span></button></div>`;
    return `${tabs}${activeAccountsTab === 'debts' ? renderDebts() : renderSettlements()}`;
  }

  function renderBackup() {
    return `${pageTitle('البيانات', 'إكسل ونسخ احتياطي', 'نسخة واحدة تعيد بناء قاعدة بياناتك كاملة على هاتف جديد.', '<button class="btn primary" data-action="export-backup">⇩ تنزيل ملف Excel كامل</button>')}<div class="backup-grid"><div class="card backup-card"><div class="backup-icon">⇩</div><h2>نسخ واسترجاع</h2><p>صدّر الأقسام والديون والمبيعات والنقوصات والإعدادات إلى ملف واحد، ثم استورده لاحقاً لاستعادة كل شيء.</p><div class="button-row"><button class="btn primary" data-action="export-backup">تنزيل نسخة Excel</button><button class="btn secondary" data-action="share-backup">مشاركة النسخة</button></div><div class="form-actions"><button class="btn ghost" data-action="import-full">اختيار ملف للاسترجاع</button></div></div><div class="card backup-card"><div class="backup-icon">☁</div><h2>Google Drive وSheets</h2><p>احفظ الملف يدوياً في Drive أو افتحه في Sheets/Excel. الربط المباشر يحتاج Client ID من Google Cloud، لذلك لا يدّعي التطبيق نجاحاً غير متحقق.</p><div class="button-row"><button class="btn secondary" data-action="share-backup">حفظ / مزامنة إلى Google Drive</button><button class="btn ghost" data-action="restore-drive">استرجاع من Google Drive</button><button class="btn ghost" data-action="connect-drive">كيفية الربط المباشر</button></div><div class="link-list" style="margin-top:18px"><a href="https://play.google.com/store/apps/details?id=com.google.android.apps.docs.editors.sheets" target="_blank" rel="noopener">جداول بيانات Google <span>↗</span></a><a href="https://play.google.com/store/apps/details?id=com.microsoft.office.excel" target="_blank" rel="noopener">Microsoft Excel <span>↗</span></a></div></div><div class="card backup-card"><div class="backup-icon">▤</div><h2>نماذج الأقسام</h2><p>كل نموذج يلتزم بثلاثة أعمدة ثابتة: اسم المادة، سعر التكلفة بالعراقي، الكمية.</p><div class="button-row">${SECTION_KEYS.map(section => `<button class="btn ghost small" data-action="download-template" data-section="${section}">${SECTION_META[section].short}</button>`).join('')}</div></div><div class="card backup-card"><div class="backup-icon">ⓘ</div><h2>تذكير بالأمان</h2><p>البيانات محفوظة على هذا الجهاز. احتفظ بنسخة Excel دورية وشاركها في Drive أو أرسلها إلى جهازك الجديد.</p><span class="mini-note"><i></i> آخر تحديث: ${dateTime(state.settings.updatedAt)}</span></div></div>`;
  }

  function renderSettings() {
    const dark = document.body.classList.contains('dark');
    return `${pageTitle('التخصيص', 'الإعدادات', 'عدّل الهوية وطريقة العرض وأعد فتح المسار الأولي عند الحاجة.', '<button class="btn primary" data-action="reopen-onboarding">إعادة فتح البداية</button>')}<div class="card form-card"><div class="settings-list"><div class="settings-row"><div><strong>اسم المحل</strong><small>${escapeHTML(state.settings.storeName || 'لم يُحدد بعد')}</small></div><button class="btn ghost small" data-action="edit-store">تعديل</button></div><div class="settings-row"><div><strong>سعر الدولار</strong><small>${state.settings.dollarRate ? `${state.settings.dollarRate.toLocaleString('ar-IQ')} د.ع` : 'غير محدد — ستظهر الأسعار بالدينار فقط'}</small></div><button class="btn ghost small" data-action="focus-rate">تعديل</button></div><div class="settings-row"><div><strong>الوضع الليلي</strong><small>مريح للكاشير في الإضاءة المنخفضة.</small></div><button class="switch ${dark ? 'on' : ''}" data-action="toggle-theme" aria-label="الوضع الليلي"><i></i></button></div><div class="settings-row"><div><strong>مسح البيانات المحلية</strong><small>إجراء نهائي؛ صدّر نسخة Excel قبل المتابعة.</small></div><button class="btn danger small" data-action="reset-data">مسح وإعادة ضبط</button></div></div></div>`;
  }

  function showOnboarding(force = false) {
    if (!force && state.settings.onboardingDone) return;
    onboardingStep = 0;
    renderOnboarding();
    document.getElementById('onboardingModal').hidden = false;
  }

  function renderOnboarding() {
    const step = document.getElementById('onboardingStep');
    const indicators = document.querySelectorAll('.step-indicator i');
    indicators.forEach((indicator, index) => indicator.classList.toggle('active', index <= onboardingStep));
    if (onboardingStep === 0) {
      step.innerHTML = `<h2>لنرتّب البداية</h2><p>أدخل اسم محلك مرة واحدة، وسيظهر تلقائياً في الفواتير والباركود وملف Excel.</p><form data-form="onboarding-store"><div class="field"><label for="onboardingStoreName">اسم المحل</label><input id="onboardingStoreName" name="storeName" required autofocus placeholder="مثال: محل الفوري للهواتف"></div><div class="form-actions"><button class="btn primary" type="submit">حفظ ومتابعة <span>→</span></button></div></form>`;
    } else if (onboardingStep === 1) {
      step.innerHTML = `<h2>اجعل نسختك قريبة</h2><p>يمكنك العمل أوفلاين بالكامل، ثم مشاركة ملف Excel إلى Google Drive أو Sheets متى شئت.</p><div class="choice-grid"><button class="choice-card" data-action="onboarding-drive"><span class="choice-icon">☁</span><span><strong>إضافة حساب جوجل والربط تلقائياً</strong><small>إعداد OAuth اختياري عند تزويد Client ID.</small></span></button><button class="choice-card" data-action="onboarding-local"><span class="choice-icon">⌂</span><span><strong>المتابعة بدون ربط مباشر</strong><small>حفظ محلي ونسخ احتياطي يدوي آمن.</small></span></button></div>`;
    } else {
      step.innerHTML = `<h2>كيف تريد أن تبدأ؟</h2><p>ابدأ بقائمة فارغة وأضف موادك، أو استورد قاعدة Excel جاهزة بكل أوراقها.</p><div class="choice-grid"><button class="choice-card" data-action="onboarding-start"><span class="choice-icon">+</span><span><strong>بدء إضافة مواد</strong><small>اذهب مباشرة إلى أقسام المخزون.</small></span></button><button class="choice-card" data-action="onboarding-import"><span class="choice-icon">⇧</span><span><strong>إضافة قاعدة بيانات إكسل</strong><small>استعادة الأقسام والسجلات من ملف كامل.</small></span></button></div>`;
    }
  }

  function finishOnboarding() {
    state.settings.onboardingDone = true;
    saveState();
    document.getElementById('onboardingModal').hidden = true;
    renderCurrentView();
  }

  function openItemModal(item = null) {
    const editing = Boolean(item);
    const section = item?.section || currentSection;
    openModal(`<h2>${editing ? 'تعديل مادة' : 'إضافة مادة جديدة'}</h2><p class="modal-subtitle">${sectionLabel(section)} · أضف ملاحظة مثل لون الجهاز أو الشيء المستبدل.</p><form data-form="item" data-id="${item?.id || ''}"><div class="form-grid"><div class="field full"><label for="itemName">اسم المادة</label><input id="itemName" name="name" required value="${escapeHTML(item?.name || '')}" placeholder="مثال: iPhone 15 Pro"></div><div class="field"><label for="itemCost">سعر التكلفة بالعراقي</label><input id="itemCost" name="costIQD" type="number" min="0" required value="${item?.costIQD || ''}" placeholder="15000"></div><div class="field"><label for="itemQty">الكمية</label><input id="itemQty" name="qty" type="number" min="0" step="1" required value="${item?.qty ?? ''}" placeholder="10"></div><div class="field"><label for="itemBarcode">الباركود <small>(اختياري)</small></label><input id="itemBarcode" name="barcode" value="${escapeHTML(item?.barcode || '')}" placeholder="يولد CODE128 تلقائياً"></div><div class="field"><label for="itemSection">القسم</label><select id="itemSection" name="section">${SECTION_KEYS.map(key => `<option value="${key}" ${key === section ? 'selected' : ''}>${sectionLabel(key)}</option>`).join('')}</select></div><div class="field full"><label for="itemNote">ملاحظات المادة</label><textarea id="itemNote" name="note" placeholder="مثال: اللون أزرق · المستبدل بطارية أصلية">${escapeHTML(item?.note || '')}</textarea></div></div><div class="form-actions"><button type="button" class="btn ghost" data-action="close-modal">إلغاء</button><button type="submit" class="btn primary">${editing ? 'حفظ التعديل' : 'إضافة المادة'}</button></div></form>`);
  }

  function openSaleModal(item) {
    if (!item) return;
    if (parseNumber(item.qty) <= 0) { showToast('المادة نافدة', 'لا توجد كمية متوفرة للبيع حالياً.', 'warn'); return; }
    openModal(`<h2>إضافة إلى الفاتورة</h2><p class="modal-subtitle">${escapeHTML(item.name)} · ${sectionLabel(item.section)} · المتوفر ${parseNumber(item.qty).toLocaleString('ar-IQ')}</p><form data-form="sale" data-id="${item.id}"><div class="form-grid"><div class="field"><label for="salePrice">سعر البيع للمفرد بالعراقي</label><input id="salePrice" name="sellPriceIQD" type="number" min="1" required placeholder="مثال: 22000"></div><div class="field"><label for="saleQty">الكمية المباعة</label><input id="saleQty" name="qty" type="number" min="1" max="${Math.max(1, item.qty)}" value="1" required></div><div class="field full"><label for="saleNote">ملاحظة السطر</label><textarea id="saleNote" name="note" placeholder="مثال: لون الجهاز أزرق · استبدال بطارية">${escapeHTML(item.note || '')}</textarea></div></div><div class="form-actions"><button type="button" class="btn ghost" data-action="close-modal">إلغاء</button><button type="submit" class="btn primary">إضافة للسلة</button></div></form>`);
  }

  function openCheckoutConfirm() {
    const total = state.cart.reduce((sum, row) => sum + row.sellPriceIQD * row.qty, 0);
    const profit = state.cart.reduce((sum, row) => sum + (row.sellPriceIQD - row.costIQD) * row.qty, 0);
    openModal(`<h2>طريقة استلام المبلغ</h2><p class="modal-subtitle">سيتم خصم ${state.cart.reduce((sum, row) => sum + row.qty, 0)} قطع وتسجيل الفاتورة والنقوصات. اختر نقداً أو سجّلها على الحساب.</p><div class="summary-line"><span>إجمالي الفاتورة</span><b>${moneyText(total)}</b></div><div class="summary-line"><span>صافي الربح</span><b>${moneyText(profit)}</b></div><div class="choice-grid"><button class="choice-card" data-action="confirm-cash-checkout"><span class="choice-icon">د.ع</span><span><strong>بيع نقداً</strong><small>يُضاف المبلغ مباشرة إلى الكاش المحصل.</small></span></button><button class="choice-card" data-action="open-credit-checkout"><span class="choice-icon">≋</span><span><strong>بيع بالأجل</strong><small>أدخل اسم الزبون وتفاصيل الدين.</small></span></button></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">العودة للسلة</button></div>`);
  }

  function openCreditCheckout() {
    const total = state.cart.reduce((sum, row) => sum + row.sellPriceIQD * row.qty, 0);
    const cost = state.cart.reduce((sum, row) => sum + row.costIQD * row.qty, 0);
    const suggestedSection = state.cart.find(row => ['devices', 'iphones'].includes(row.section))?.section || 'devices';
    openModal(`<h2>بيع بالأجل</h2><p class="modal-subtitle">الفاتورة ستظهر في مبيعات اليوم كاملة، وسيُفتح بها دين قابل للتسديد.</p><form data-form="credit-sale"><div class="form-grid"><div class="field full"><label for="creditCustomer">اسم الزبون</label><input id="creditCustomer" name="customer" required placeholder="مثال: ياسر محمد"></div><div class="field"><label for="creditSection">قسم الدين</label><select id="creditSection" name="section"><option value="devices" ${suggestedSection === 'devices' ? 'selected' : ''}>ديون الأجهزة</option><option value="iphones" ${suggestedSection === 'iphones' ? 'selected' : ''}>ديون الأيفونات</option></select></div><div class="field"><label for="creditNote">ملاحظة / تفاصيل أكثر</label><input id="creditNote" name="note" placeholder="موعد التسديد أو رقم الهاتف"></div></div><div class="summary-line"><span>المبلغ الكلي</span><b>${moneyText(total)}</b></div><div class="summary-line"><span>سعر التكلفة</span><b>${moneyText(cost)}</b></div><div class="summary-line total"><span>صافي الربح</span><b>${moneyText(total - cost)}</b></div><div class="form-actions"><button type="button" class="btn ghost" data-action="close-modal">إلغاء</button><button type="submit" class="btn gold">حفظ البيع بالأجل</button></div></form>`);
    window.setTimeout(() => document.getElementById('creditCustomer')?.focus(), 50);
  }

  function openEndDayModal() {
    const total = state.todaySales.reduce((sum, invoice) => sum + invoice.totalIQD, 0);
    const profit = state.todaySales.reduce((sum, invoice) => sum + invoice.profitIQD, 0);
    openModal(`<h2>إغلاق حساب اليوم</h2><p class="modal-subtitle">سيُحفظ ملخص اليوم وتُصفّر مبيعات اليوم فقط، مع بقاء المخزون والديون كما هي.</p><div class="summary-line"><span>الفواتير</span><b>${state.todaySales.length}</b></div><div class="summary-line"><span>المبيعات</span><b>${moneyText(total)}</b></div><div class="summary-line"><span>صافي الربح</span><b>${moneyText(profit)}</b></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">إلغاء</button><button class="btn primary" data-action="confirm-close-day">حفظ وإغلاق اليوم</button></div>`);
  }

  function openDebtModal(id) {
    const debt = state.debts.find(row => row.id === id);
    if (!debt) return;
    const saleDetails = debt.type === 'sale' ? `<div class="summary-line"><span>الفاتورة</span><b>${escapeHTML(debt.invoiceNo || '—')}</b></div><div class="summary-line"><span>التكلفة / صافي الربح</span><b>${moneyText(debt.costIQD)} / ${moneyText(debt.profitIQD)}</b></div>` : '';
    openModal(`<h2>نقل الدين إلى التسديد</h2><p class="modal-subtitle">لن يُحذف نهائياً؛ سيُحفظ كسجل مسدد بتاريخ ووقت التنفيذ.</p><div class="summary-line"><span>الزبون</span><b>${escapeHTML(debt.person)}</b></div><div class="summary-line"><span>المبلغ الكلي</span><b>${moneyText(debt.amountIQD)}</b></div>${saleDetails}<div class="form-actions"><button class="btn ghost" data-action="close-modal">إلغاء</button><button class="btn gold" data-action="confirm-settle" data-id="${id}">تأكيد التسديد اليوم</button></div>`);
  }

  function openDeleteModal(item) {
    openModal(`<h2>حذف المادة؟</h2><p class="modal-subtitle">سيتم حذف «${escapeHTML(item.name)}» من المخزون. تأكد من أنك لا تحتاج سجلها.</p><div class="form-actions"><button class="btn ghost" data-action="close-modal">إلغاء</button><button class="btn danger" data-action="confirm-delete" data-id="${item.id}">حذف نهائياً</button></div>`);
  }

  function openResetModal() {
    openModal(`<h2>مسح البيانات المحلية؟</h2><p class="modal-subtitle">هذا الإجراء يمسح المخزون والمبيعات والديون من هذا الجهاز. صدّر نسخة Excel أولاً إذا احتجتها.</p><div class="form-actions"><button class="btn ghost" data-action="close-modal">إلغاء</button><button class="btn danger" data-action="confirm-reset">مسح وإعادة ضبط</button></div>`);
  }

  function openBarcodeModal(item) {
    openModal(`<div class="barcode-print-label"><div class="label-brand">${escapeHTML(state.settings.storeName || 'الفوري للحسابات')}</div><strong>${escapeHTML(item.name)}</strong><svg id="printBarcodeSvg" data-barcode="${escapeHTML(item.barcode)}" width="280" height="85"></svg><small>${escapeHTML(item.barcode)}</small></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">إغلاق</button><button class="btn primary" data-action="print-barcode-now">طباعة الملصق</button></div>`);
    hydrateBarcodes();
  }

  function openDriveInfo() {
    openModal(`<h2>الربط مع Google Drive</h2><p class="modal-subtitle">هذه النسخة تعمل دون خادم ولا تملك OAuth Client ID، لذلك لن نعرض حالة ربط وهمية. اضغط «مشاركة النسخة» بعد تصديرها واختر Drive أو Sheets من قائمة المشاركة.</p><div class="choice-grid"><button class="choice-card" data-action="share-backup"><span class="choice-icon">⇩</span><span><strong>إنشاء ملف ومشاركته الآن</strong><small>يفتح Web Share عند دعمه أو ينزّل النسخة مباشرة.</small></span></button><a class="choice-card" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener"><span class="choice-icon">☁</span><span><strong>إعداد OAuth لاحقاً</strong><small>أنشئ Client ID ثم اربط Google Drive API بصلاحية drive.file.</small></span></a></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">فهمت</button></div>`);
  }

  function openDriveRestoreInfo() {
    openModal(`<h2>استرجاع من Google Drive</h2><p class="modal-subtitle">نزّل ملف <strong>alfawri_backup.xlsx</strong> من Drive إلى الجهاز، ثم اختره هنا. بعد نجاح القراءة سيُستبدل محتوى التطبيق بالنسخة المستوردة لمنع التكرار.</p><div class="form-actions"><button class="btn ghost" data-action="close-modal">إلغاء</button><button class="btn primary" data-action="import-full">اختيار ملف Excel</button></div>`);
  }

  function addToCart(item, qty, sellPriceIQD, note = '') {
    const existing = state.cart.find(row => row.itemId === item.id);
    const requested = (existing?.qty || 0) + qty;
    if (requested > parseNumber(item.qty)) { showToast('الكمية أكبر من المتوفر', `المتاح من «${item.name}»: ${item.qty}`, 'warn'); return false; }
    if (existing) { existing.qty = requested; existing.sellPriceIQD = sellPriceIQD; existing.note = note; }
    else state.cart.push({ itemId: item.id, name: item.name, section: item.section, costIQD: parseNumber(item.costIQD), qty, sellPriceIQD, note });
    saveState();
    posQuery = '';
    setView('pos');
    showToast('أضيفت المادة للسلة', `${item.name} · ${qty} قطعة`);
    return true;
  }

  function completeSale(paymentType = 'cash', creditDetails = {}) {
    if (!state.cart.length) return;
    const createdAt = new Date().toISOString();
    const invoiceNo = `INV-${String((state.settings.lastInvoiceNo || 0) + 1).padStart(4, '0')}`;
    const invoiceItems = [];
    for (const row of state.cart) {
      const item = getItem(row.itemId);
      if (!item || row.qty < 1 || row.qty > parseNumber(item.qty)) {
        showToast('تعذر إتمام البيع', 'تغيرت كمية إحدى المواد؛ لم تُخصم أي مادة من المخزون.', 'error');
        closeModal();
        return;
      }
    }
    for (const row of state.cart) {
      const item = getItem(row.itemId);
      const subtotal = row.sellPriceIQD * row.qty;
      const costTotal = row.costIQD * row.qty;
      item.qty = parseNumber(item.qty) - row.qty;
      item.soldQty = parseNumber(item.soldQty) + row.qty;
      if (paymentType === 'cash') item.cashIQD = parseNumber(item.cashIQD) + subtotal;
      const shortage = { id: uid('short'), itemName: item.name, barcode: item.barcode, qty: row.qty, note: row.note || item.note || '', createdAt, invoiceNo };
      state.shortages[item.section].unshift(shortage);
      invoiceItems.push({ itemId: item.id, itemName: item.name, section: item.section, barcode: item.barcode, note: row.note || item.note || '', qty: row.qty, sellPriceIQD: row.sellPriceIQD, costIQD: row.costIQD, subtotalIQD: subtotal, costTotalIQD: costTotal, profitIQD: subtotal - costTotal });
    }
    const totalIQD = invoiceItems.reduce((sum, item) => sum + item.subtotalIQD, 0);
    const costIQD = invoiceItems.reduce((sum, item) => sum + item.costTotalIQD, 0);
    const invoice = { id: uid('invoice'), invoiceNo, createdAt, items: invoiceItems, totalIQD, costIQD, profitIQD: totalIQD - costIQD, paymentType, customer: paymentType === 'credit' ? creditDetails.customer : '', debtNote: paymentType === 'credit' ? creditDetails.note : '' };
    state.todaySales.unshift(invoice);
    if (paymentType === 'credit') {
      const debt = { id: uid('debt'), type: 'sale', section: creditDetails.section === 'iphones' ? 'iphones' : 'devices', person: creditDetails.customer, amountIQD: totalIQD, costIQD, profitIQD: totalIQD - costIQD, note: creditDetails.note, invoiceNo, sourceInvoiceId: invoice.id, items: invoiceItems.map(item => ({ ...item })), createdAt };
      state.debts.unshift(debt);
    }
    state.settings.lastInvoiceNo = (state.settings.lastInvoiceNo || 0) + 1;
    state.cart = [];
    saveState();
    closeModal();
    invoiceToShow = invoice;
    renderCurrentView();
    showInvoice(invoice);
    showToast(paymentType === 'credit' ? 'تم حفظ البيع بالأجل' : 'تم إتمام البيع', paymentType === 'credit' ? `${invoiceNo} · دين ${creditDetails.customer} بقيمة ${formatIQD(totalIQD)}` : `الفاتورة ${invoiceNo} حُفظت وخصمت من المخزون.`);
  }

  function showInvoice(invoice) {
    invoiceToShow = invoice;
    document.getElementById('invoicePreview').innerHTML = invoiceHTML(invoice);
    document.getElementById('invoiceModal').hidden = false;
  }

  function invoiceHTML(invoice) {
    const rows = invoice.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHTML(item.itemName)}${item.note ? `<small class="invoice-item-note">${escapeHTML(item.note)}</small>` : ''}</td><td>${sectionLabel(item.section)}</td><td>${item.qty}</td><td>${moneyText(item.sellPriceIQD)}</td><td>${moneyText(item.subtotalIQD)}</td></tr>`).join('');
    const qty = invoice.items.reduce((sum, item) => sum + item.qty, 0);
    return `<div class="invoice-sheet"><div class="invoice-header"><div><h1>${escapeHTML(state.settings.storeName || 'الفوري للحسابات')}</h1><p>فاتورة مبيعات رسمية · ${invoice.paymentType === 'credit' ? 'بيع بالأجل' : 'بيع نقدي'}${invoice.customer ? ` · الزبون: ${escapeHTML(invoice.customer)}` : ''}</p></div><div class="invoice-meta"><strong>${escapeHTML(invoice.invoiceNo)}</strong><span>${dateTime(invoice.createdAt)}</span></div></div><table class="invoice-table"><thead><tr><th>#</th><th>المادة / الملاحظة</th><th>القسم</th><th>الكمية</th><th>سعر المفرد</th><th>المجموع</th></tr></thead><tbody>${rows}</tbody></table><div class="invoice-totals"><div><span>عدد القطع</span><b>${qty}</b></div><div><span>الإجمالي بالدولار</span><b>${formatUSD(invoice.totalIQD)}</b></div><div><span>الإجمالي بالعراقي</span><b>${formatIQD(invoice.totalIQD)}</b></div></div><div class="invoice-footer">${escapeHTML(state.settings.storeName || 'الفوري للحسابات')} · ${invoice.paymentType === 'credit' ? 'المبلغ مسجل كدين قابل للتسديد' : 'المبلغ مستلم نقداً'}</div></div>`;
  }

  function closeInvoice() {
    document.getElementById('invoiceModal').hidden = true;
    invoiceToShow = null;
  }

  function closeDay() {
    const totalIQD = state.todaySales.reduce((sum, invoice) => sum + invoice.totalIQD, 0);
    const profitIQD = state.todaySales.reduce((sum, invoice) => sum + invoice.profitIQD, 0);
    state.closedDays.unshift({ id: uid('closed'), closedAt: new Date().toISOString(), invoiceCount: state.todaySales.length, totalIQD, profitIQD, invoices: JSON.parse(JSON.stringify(state.todaySales)) });
    state.todaySales = [];
    saveState();
    closeModal();
    renderCurrentView();
    showToast('أُغلق حساب اليوم', 'حُفظ الملخص وبدأت قائمة مبيعات يوم جديد.');
  }

  function settleDebt(id) {
    const index = state.debts.findIndex(row => row.id === id);
    if (index === -1) return;
    const debt = state.debts.splice(index, 1)[0];
    debt.paidAt = new Date().toISOString();
    if (debt.type === 'sale') {
      (debt.items || []).forEach(row => {
        const item = getItem(row.itemId);
        if (item) item.cashIQD = parseNumber(item.cashIQD) + parseNumber(row.subtotalIQD);
      });
    }
    state.settlements.unshift(debt);
    saveState();
    closeModal();
    setView('settlements');
    showToast('تم نقل الدين إلى التسديد', `${debt.person} · ${formatIQD(debt.amountIQD)}`);
  }

  function normalizedKey(value) { return String(value || '').toLowerCase().replace(/[\s_\-]/g, ''); }
  function findSectionFromName(name) {
    const normalized = normalizedKey(name);
    return SECTION_KEYS.find(section => SECTION_ALIASES[section].some(alias => normalizedKey(alias) === normalized)) || null;
  }
  function getRecordValue(record, names) {
    const entries = Object.entries(record || {});
    const wanted = names.map(normalizedKey);
    const match = entries.find(([key]) => wanted.includes(normalizedKey(key)));
    return match ? match[1] : '';
  }
  function parseJSONValue(value, fallback) { try { const parsed = JSON.parse(String(value || '')); return parsed; } catch (_) { return fallback; } }

  function csvRows(text) {
    return text.split(/\r?\n/).map(line => line.split(/[;,\t]/).map(cell => cell.trim().replace(/^"|"$/g, '')));
  }

  async function readWorkbook(file) {
    const buffer = await file.arrayBuffer();
    if (window.XLSX && file.name.toLowerCase().endsWith('.csv')) return { SheetNames: ['Sheet1'], Sheets: { Sheet1: XLSX.utils.aoa_to_sheet(csvRows(new TextDecoder().decode(buffer))) } };
    if (!window.XLSX) throw new Error('مكتبة Excel غير متاحة حالياً. يمكنك إعادة المحاولة مع اتصال بالإنترنت.');
    return XLSX.read(buffer, { type: 'array' });
  }

  function rowsFromSheet(sheet) {
    return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  }

  function importSectionRows(rows, section) {
    let count = 0;
    rows.forEach((row, index) => {
      const exportedShape = row?.length >= 4 && (String(row?.[0] ?? '').startsWith('item_') || String(row?.[0] ?? '').trim() === 'المعرف');
      const name = String(row?.[exportedShape ? 1 : 0] ?? '').trim();
      const costCell = row?.[exportedShape ? 2 : 1];
      const qtyCell = row?.[exportedShape ? 3 : 2];
      const cost = parseNumber(costCell);
      const qty = parseNumber(qtyCell);
      const numericCell = value => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(String(value).replace(/[٬,،\s]/g, '').replace(/[٫]/g, '.')));
      if (!name || !numericCell(costCell) || !numericCell(qtyCell) || (index === 0 && !exportedShape)) return;
      state.items.push({ id: uid('item'), section, name, costIQD: cost, qty, soldQty: exportedShape ? parseNumber(row?.[4]) : 0, cashIQD: exportedShape ? parseNumber(row?.[5]) : 0, barcode: exportedShape ? String(row?.[6] || uniqueBarcode()) : uniqueBarcode(), createdAt: exportedShape ? String(row?.[7] || new Date().toISOString()) : new Date().toISOString(), note: exportedShape ? String(row?.[8] || '') : '' });
      count += 1;
    });
    return count;
  }

  async function importSectionFile(file, section) {
    try {
      const workbook = await readWorkbook(file);
      const rows = rowsFromSheet(workbook.Sheets[workbook.SheetNames[0]]);
      const count = importSectionRows(rows, section);
      saveState(); renderCurrentView();
      showToast(count ? 'تم استيراد المواد' : 'لم تُستورد مواد', count ? `${count} مواد أضيفت إلى ${sectionLabel(section)}.` : 'تحقق من ترتيب الأعمدة: الاسم، التكلفة، الكمية.', count ? 'success' : 'warn');
    } catch (error) { showToast('تعذر قراءة الملف', error.message, 'error'); }
  }

  async function importFullFile(file) {
    const previousState = state;
    try {
      const workbook = await readWorkbook(file);
      state = blankState();
      let importedItems = 0;
      const salesSheets = [];
      workbook.SheetNames.forEach(sheetName => {
        const section = findSectionFromName(sheetName);
        const rows = rowsFromSheet(workbook.Sheets[sheetName]);
        if (section) importedItems += importSectionRows(rows, section);
        else if (normalizedKey(sheetName) === normalizedKey('الديون')) {
          const records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          records.forEach(record => { const person = getRecordValue(record, ['الشخص', 'اسم الشخص', 'person']); const amount = parseNumber(getRecordValue(record, ['المبلغ بالعراقي', 'المبلغ', 'amountIQD'])); const type = getRecordValue(record, ['النوع', 'type']).includes('آجل') || getRecordValue(record, ['النوع', 'type']) === 'sale' ? 'sale' : 'manual'; const section = findSectionFromName(getRecordValue(record, ['القسم', 'section'])) || (type === 'sale' ? 'devices' : 'general'); if (person && amount) state.debts.push({ id: uid('debt'), type, section, person, invoiceNo: getRecordValue(record, ['رقم الفاتورة', 'invoiceNo']), amountIQD: amount, costIQD: parseNumber(getRecordValue(record, ['التكلفة بالعراقي', 'التكلفة', 'costIQD'])), profitIQD: parseNumber(getRecordValue(record, ['الربح بالعراقي', 'الربح', 'profitIQD'])), note: getRecordValue(record, ['الملاحظة', 'التفاصيل', 'note']), createdAt: getRecordValue(record, ['تاريخ الإنشاء', 'createdAt']) || new Date().toISOString(), items: parseJSONValue(getRecordValue(record, ['تفاصيل المواد', 'items']), []) }); });
        } else if (normalizedKey(sheetName) === normalizedKey('التسديد')) {
          const records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          records.forEach(record => { const person = getRecordValue(record, ['الشخص', 'اسم الشخص', 'person']); const amount = parseNumber(getRecordValue(record, ['المبلغ بالعراقي', 'المبلغ', 'amountIQD'])); const type = getRecordValue(record, ['النوع', 'type']).includes('آجل') || getRecordValue(record, ['النوع', 'type']) === 'sale' ? 'sale' : 'manual'; const section = findSectionFromName(getRecordValue(record, ['القسم', 'section'])) || (type === 'sale' ? 'devices' : 'general'); if (person && amount) state.settlements.push({ id: uid('settled'), type, section, person, invoiceNo: getRecordValue(record, ['رقم الفاتورة', 'invoiceNo']), amountIQD: amount, costIQD: parseNumber(getRecordValue(record, ['التكلفة بالعراقي', 'التكلفة', 'costIQD'])), profitIQD: parseNumber(getRecordValue(record, ['الربح بالعراقي', 'الربح', 'profitIQD'])), note: getRecordValue(record, ['الملاحظة', 'التفاصيل', 'note']), createdAt: getRecordValue(record, ['تاريخ الإنشاء', 'createdAt']) || new Date().toISOString(), paidAt: getRecordValue(record, ['تاريخ التسديد', 'paidAt']) || new Date().toISOString(), items: parseJSONValue(getRecordValue(record, ['تفاصيل المواد', 'items']), []) }); });
        } else if (normalizedKey(sheetName) === normalizedKey('الإعدادات')) {
          const records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          records.forEach(record => { const key = normalizedKey(record['المفتاح'] || record.key); const value = record['القيمة'] ?? record.value; if (key.includes('اسمالمحل')) state.settings.storeName = String(value || state.settings.storeName); if (key.includes('سعرالدولار')) state.settings.dollarRate = parseNumber(value); });
        } else if (normalizedKey(sheetName) === normalizedKey('مبيعات اليوم')) {
          salesSheets.push(XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' }));
        } else if (normalizedKey(sheetName) === normalizedKey('الأيام المغلقة')) {
          const records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          records.forEach(record => { const closedAt = getRecordValue(record, ['تاريخ الإغلاق', 'closedAt']) || new Date().toISOString(); state.closedDays.push({ id: uid('closed'), closedAt, invoiceCount: parseNumber(getRecordValue(record, ['عدد الفواتير', 'invoiceCount'])), totalIQD: parseNumber(getRecordValue(record, ['الإجمالي بالعراقي', 'totalIQD'])), profitIQD: parseNumber(getRecordValue(record, ['صافي الربح بالعراقي', 'profitIQD'])), invoices: parseJSONValue(getRecordValue(record, ['تفاصيل الفواتير', 'invoices']), []) }); });
        } else if (normalizedKey(sheetName) === normalizedKey('النقوصات')) {
          const records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
          records.forEach(record => { const sectionKey = findSectionFromName(getRecordValue(record, ['القسم', 'section'])) || 'accessories'; const itemName = getRecordValue(record, ['المادة', 'اسم المادة', 'itemName']); if (itemName) state.shortages[sectionKey].push({ id: uid('short'), itemName, barcode: getRecordValue(record, ['الباركود', 'barcode']), qty: parseNumber(getRecordValue(record, ['الكمية', 'qty'])), note: getRecordValue(record, ['الملاحظة', 'note']), createdAt: getRecordValue(record, ['تاريخ العملية', 'createdAt']) || new Date().toISOString(), invoiceNo: getRecordValue(record, ['رقم الفاتورة', 'invoiceNo']) }); });
        }
      });
      salesSheets.flat().forEach(record => {
        const invoiceNo = String(getRecordValue(record, ['رقم الفاتورة', 'invoiceNo']) || '').trim();
        const itemName = String(getRecordValue(record, ['اسم المادة', 'المادة', 'itemName']) || '').trim();
        const qty = parseNumber(getRecordValue(record, ['الكمية', 'qty']));
        if (!invoiceNo || !itemName || qty <= 0) return;
        let invoice = state.todaySales.find(row => row.invoiceNo === invoiceNo);
        if (!invoice) { const payment = getRecordValue(record, ['طريقة الدفع', 'paymentType']); invoice = { id: uid('invoice'), invoiceNo, createdAt: getRecordValue(record, ['التاريخ', 'createdAt']) || new Date().toISOString(), items: [], totalIQD: 0, costIQD: 0, profitIQD: 0, paymentType: payment === 'آجل' || payment === 'credit' ? 'credit' : 'cash', customer: getRecordValue(record, ['اسم الزبون', 'customer']), debtNote: '' }; state.todaySales.push(invoice); }
        const section = findSectionFromName(getRecordValue(record, ['القسم', 'section'])) || state.items.find(item => item.name === itemName)?.section || 'accessories';
        const sellPriceIQD = parseNumber(getRecordValue(record, ['سعر البيع بالعراقي', 'سعر البيع', 'sellPriceIQD']));
        const costIQD = parseNumber(getRecordValue(record, ['التكلفة بالعراقي', 'التكلفة', 'costIQD']));
        const subtotalIQD = parseNumber(getRecordValue(record, ['المجموع بالعراقي', 'المجموع', 'subtotalIQD'])) || sellPriceIQD * qty;
        const costTotalIQD = costIQD * qty;
        const item = state.items.find(row => row.name === itemName && row.section === section);
        invoice.items.push({ itemId: item?.id || uid('item-ref'), itemName, section, barcode: item?.barcode || '', note: getRecordValue(record, ['ملاحظة السطر', 'note']), qty, sellPriceIQD, costIQD, subtotalIQD, costTotalIQD, profitIQD: subtotalIQD - costTotalIQD });
        invoice.totalIQD += subtotalIQD;
        invoice.costIQD += costTotalIQD;
        invoice.profitIQD += subtotalIQD - costTotalIQD;
        const numericInvoice = Number(invoiceNo.replace(/\D/g, ''));
        if (numericInvoice > (state.settings.lastInvoiceNo || 0)) state.settings.lastInvoiceNo = numericInvoice;
      });
      state.settings.onboardingDone = true;
      saveState();
      document.getElementById('onboardingModal').hidden = true;
      setView('inventory', currentSection);
      showToast('تم استرجاع قاعدة البيانات', `${importedItems} مواد أضيفت من ملف Excel.`);
    } catch (error) { state = previousState; showToast('تعذر استرجاع النسخة', error.message, 'error'); }
  }

  function openFilePicker(mode, section = currentSection) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xls,.csv';
    input.addEventListener('change', () => { const file = input.files?.[0]; if (!file) return; mode === 'section' ? importSectionFile(file, section) : importFullFile(file); });
    input.click();
  }

  function workbookForExport() {
    if (!window.XLSX) throw new Error('مكتبة Excel غير متاحة حالياً.');
    const book = XLSX.utils.book_new();
    SECTION_KEYS.forEach(section => {
      const rows = [['المعرف', 'اسم المادة', 'سعر التكلفة بالعراقي', 'الكمية', 'العدد المبيع', 'الكاش المحصل بالعراقي', 'الباركود', 'تاريخ الإضافة', 'ملاحظات المادة'], ...state.items.filter(item => item.section === section).map(item => [item.id, item.name, item.costIQD, item.qty, item.soldQty || 0, item.cashIQD || 0, item.barcode, item.createdAt, item.note || ''])];
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), SECTION_META[section].short);
    });
    const debtRows = [['المعرف', 'النوع', 'القسم', 'الشخص', 'رقم الفاتورة', 'المبلغ بالعراقي', 'التكلفة بالعراقي', 'الربح بالعراقي', 'الملاحظة', 'تاريخ الإنشاء', 'تفاصيل المواد'], ...state.debts.map(debt => [debt.id, debt.type === 'sale' ? 'بيع آجل' : 'دين يدوي', debt.section === 'general' ? 'عام' : sectionLabel(debt.section), debt.person, debt.invoiceNo || '', debt.amountIQD, debt.costIQD || 0, debt.profitIQD || 0, debt.note || '', debt.createdAt, JSON.stringify(debt.items || [])])];
    const settlementRows = [['المعرف', 'النوع', 'القسم', 'الشخص', 'رقم الفاتورة', 'المبلغ بالعراقي', 'التكلفة بالعراقي', 'الربح بالعراقي', 'الملاحظة', 'تاريخ الإنشاء', 'تاريخ التسديد', 'تفاصيل المواد'], ...state.settlements.map(debt => [debt.id, debt.type === 'sale' ? 'بيع آجل' : 'دين يدوي', debt.section === 'general' ? 'عام' : sectionLabel(debt.section), debt.person, debt.invoiceNo || '', debt.amountIQD, debt.costIQD || 0, debt.profitIQD || 0, debt.note || '', debt.createdAt, debt.paidAt, JSON.stringify(debt.items || [])])];
    const saleRows = [['رقم الفاتورة', 'التاريخ', 'طريقة الدفع', 'اسم الزبون', 'اسم المادة', 'ملاحظة السطر', 'القسم', 'الكمية', 'سعر البيع بالعراقي', 'التكلفة بالعراقي', 'المجموع بالعراقي', 'الربح بالعراقي'], ...state.todaySales.flatMap(invoice => invoice.items.map(item => [invoice.invoiceNo, invoice.createdAt, invoice.paymentType === 'credit' ? 'آجل' : 'نقد', invoice.customer || '', item.itemName, item.note || '', sectionLabel(item.section), item.qty, item.sellPriceIQD, item.costIQD, item.subtotalIQD, item.profitIQD]))];
    const closedRows = [['تاريخ الإغلاق', 'عدد الفواتير', 'الإجمالي بالعراقي', 'صافي الربح بالعراقي', 'تفاصيل الفواتير'], ...state.closedDays.map(day => [day.closedAt, day.invoiceCount, day.totalIQD, day.profitIQD, JSON.stringify(day.invoices || [])])];
    const shortageRows = [['القسم', 'المادة', 'الباركود', 'الكمية', 'ملاحظة', 'تاريخ العملية', 'رقم الفاتورة'], ...SECTION_KEYS.flatMap(section => state.shortages[section].map(item => [sectionLabel(section), item.itemName, item.barcode, item.qty, item.note || '', item.createdAt, item.invoiceNo]))];
    const settingsRows = [['المفتاح', 'القيمة'], ['اسم المحل', state.settings.storeName], ['سعر الدولار', state.settings.dollarRate], ['آخر رقم فاتورة', state.settings.lastInvoiceNo]];
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(debtRows), 'الديون');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(settlementRows), 'التسديد');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(saleRows), 'مبيعات اليوم');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(closedRows), 'الأيام المغلقة');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(shortageRows), 'النقوصات');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(settingsRows), 'الإعدادات');
    return book;
  }

  function exportBackup() {
    try { const book = workbookForExport(); XLSX.writeFile(book, `alfawri_backup_${new Date().toISOString().slice(0, 10)}.xlsx`); showToast('تم تنزيل النسخة الاحتياطية', 'احتفظ بها في Google Drive أو على جهاز آخر.'); }
    catch (error) { showToast('تعذر إنشاء ملف Excel', error.message, 'error'); }
  }

  async function shareBackup() {
    try {
      const book = workbookForExport();
      const array = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
      const file = new File([array], `alfawri_backup_${new Date().toISOString().slice(0, 10)}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { await navigator.share({ title: 'نسخة الفوري للحسابات', text: 'نسخة احتياطية لقاعدة بيانات المحل', files: [file] }); showToast('تم فتح المشاركة', 'اختر Google Drive أو Google Sheets من القائمة.'); }
      else { XLSX.writeFile(book, file.name); showToast('تم تنزيل النسخة', 'المتصفح لا يدعم المشاركة المباشرة؛ ارفع الملف إلى Drive يدوياً.', 'warn'); }
    } catch (error) { if (error.name !== 'AbortError') showToast('تعذرت المشاركة', error.message, 'error'); }
  }

  function downloadTemplate(section = currentSection) {
    try { if (!window.XLSX) throw new Error('مكتبة Excel غير متاحة حالياً.'); const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['اسم المادة', 'سعر التكلفة بالعراقي', 'الكمية'], ['مثال: شاحن سريع', 15000, 10]]), SECTION_META[section].short); XLSX.writeFile(book, `نموذج_${SECTION_META[section].short}.xlsx`); showToast('تم تنزيل النموذج', `رتّب بيانات ${sectionLabel(section)} في الأعمدة الثلاثة.`); }
    catch (error) { showToast('تعذر تنزيل النموذج', error.message, 'error'); }
  }

  function hydrateBarcodes() {
    if (!window.JsBarcode) return;
    document.querySelectorAll('svg[data-barcode]').forEach(svg => { try { JsBarcode(svg, svg.dataset.barcode, { format: 'CODE128', height: 30, width: 1.15, displayValue: false, margin: 0, background: 'transparent' }); } catch (_) {} });
  }

  function openCamera() {
    if (!window.Html5Qrcode) { showToast('الكاميرا غير متاحة الآن', 'استخدم البحث أو مسدس الباركود بدلاً منها.', 'warn'); return; }
    openModal(`<h2>مسح بالكاميرا</h2><p class="modal-subtitle">وجّه الكاميرا الخلفية إلى باركود المادة.</p><div id="reader" style="width:100%;min-height:230px;border-radius:14px;overflow:hidden;background:#142f33"></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">إغلاق</button></div>`);
    try {
      cameraScanner = new Html5Qrcode('reader');
      cameraScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 120 } }, code => { const item = state.items.find(row => row.barcode === code.trim()); stopCamera(); closeModal(); if (item) openSaleModal(item); else showToast('باركود غير مسجل', code, 'warn'); }, () => {}).catch(() => showToast('تعذر تشغيل الكاميرا', 'تحقق من إذن الكاميرا أو استخدم الإدخال اليدوي.', 'error'));
    } catch (error) { showToast('تعذر تشغيل الكاميرا', error.message, 'error'); }
  }

  function stopCamera() {
    if (!cameraScanner) return;
    try { cameraScanner.stop().catch(() => {}); } catch (_) {}
    cameraScanner = null;
  }

  document.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-view]');
    if (viewButton) { setView(viewButton.dataset.view, viewButton.dataset.section || currentSection); return; }
    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;
    const action = actionButton.dataset.action;
    if (action === 'toggle-theme') { document.body.classList.toggle('dark'); localStorage.setItem(THEME_KEY, document.body.classList.contains('dark') ? 'dark' : 'light'); if (currentView === 'settings') renderCurrentView(); }
    else if (action === 'toggle-sidebar') { document.querySelector('.sidebar').classList.toggle('compact'); document.body.classList.toggle('sidebar-compact'); }
    else if (action === 'close-modal') closeModal();
    else if (action === 'go-pos') setView('pos');
    else if (action === 'add-item') openItemModal();
    else if (action === 'edit-item') openItemModal(getItem(actionButton.dataset.id));
    else if (action === 'delete-item') openDeleteModal(getItem(actionButton.dataset.id));
    else if (action === 'confirm-delete') { state.items = state.items.filter(item => item.id !== actionButton.dataset.id); saveState(); closeModal(); renderCurrentView(); showToast('حُذفت المادة', 'تم تحديث المخزون.'); }
    else if (action === 'sell-item') openSaleModal(getItem(actionButton.dataset.id));
    else if (action === 'print-barcode') openBarcodeModal(getItem(actionButton.dataset.id));
    else if (action === 'print-barcode-now') { document.body.classList.add('barcode-print'); window.print(); window.setTimeout(() => document.body.classList.remove('barcode-print'), 500); }
    else if (action === 'import-section') openFilePicker('section');
    else if (action === 'import-full') { closeModal(); openFilePicker('full'); }
    else if (action === 'download-template') downloadTemplate(actionButton.dataset.section || currentSection);
    else if (action === 'camera-scan') openCamera();
    else if (action === 'checkout') openCheckoutConfirm();
    else if (action === 'confirm-checkout' || action === 'confirm-cash-checkout') completeSale('cash');
    else if (action === 'open-credit-checkout') openCreditCheckout();
    else if (action === 'remove-cart') { state.cart = state.cart.filter(row => row.itemId !== actionButton.dataset.id); saveState(); renderCurrentView(); }
    else if (action === 'view-invoice') { const invoice = state.todaySales.find(row => row.id === actionButton.dataset.id); if (invoice) showInvoice(invoice); }
    else if (action === 'close-invoice') closeInvoice();
    else if (action === 'print-invoice') window.print();
    else if (action === 'end-day') openEndDayModal();
    else if (action === 'confirm-close-day') closeDay();
    else if (action === 'stock-tab') { activeStockTab = actionButton.dataset.stockTab || 'inventory'; renderCurrentView(); }
    else if (action === 'accounts-tab') { activeAccountsTab = actionButton.dataset.accountsTab || 'debts'; renderCurrentView(); }
    else if (action === 'shortage-tab') { activeShortageTab = actionButton.dataset.section; renderCurrentView(); }
    else if (action === 'mark-shortage') { state.shortages[actionButton.dataset.section] = state.shortages[actionButton.dataset.section].filter(item => item.id !== actionButton.dataset.id); saveState(); renderCurrentView(); showToast('تم تسجيل التعويض', 'أزيلت المادة من قائمة النقوصات.'); }
    else if (action === 'clear-shortages') { state.shortages[actionButton.dataset.section] = []; saveState(); renderCurrentView(); showToast('تم تفريغ نقوصات القسم'); }
    else if (action === 'add-debt') { setView('debts'); window.setTimeout(() => document.getElementById('debtPerson')?.focus(), 50); }
    else if (action === 'settle-debt') openDebtModal(actionButton.dataset.id);
    else if (action === 'confirm-settle') settleDebt(actionButton.dataset.id);
    else if (action === 'debt-tab') { activeDebtTab = actionButton.dataset.section || 'all'; renderCurrentView(); }
    else if (action === 'export-backup') exportBackup();
    else if (action === 'share-backup') shareBackup();
    else if (action === 'connect-drive') openDriveInfo();
    else if (action === 'restore-drive') openDriveRestoreInfo();
    else if (action === 'reopen-onboarding') showOnboarding(true);
    else if (action === 'edit-store') openModal(`<h2>تعديل اسم المحل</h2><form data-form="store-edit"><div class="field"><label for="storeEditName">اسم المحل</label><input id="storeEditName" name="storeName" required value="${escapeHTML(state.settings.storeName)}"></div><div class="form-actions"><button class="btn ghost" data-action="close-modal" type="button">إلغاء</button><button class="btn primary" type="submit">حفظ الاسم</button></div></form>`);
    else if (action === 'focus-rate') { setTimeout(() => { document.getElementById('dollarRate')?.focus(); }, 30); }
    else if (action === 'reset-data') openResetModal();
    else if (action === 'confirm-reset') { state = blankState(); saveState(); closeModal(); renderCurrentView(); showOnboarding(); showToast('تمت إعادة الضبط', 'ابدأ بإدخال اسم المحل من جديد.', 'warn'); }
    else if (action === 'onboarding-drive') { showToast('الربط المباشر اختياري', 'سنكمل الآن محلياً ويمكنك مشاركة النسخة مع Drive لاحقاً.', 'warn'); onboardingStep = 2; renderOnboarding(); }
    else if (action === 'onboarding-local') { onboardingStep = 2; renderOnboarding(); }
    else if (action === 'onboarding-start') { finishOnboarding(); setView('inventory', 'accessories'); }
    else if (action === 'onboarding-import') { finishOnboarding(); openFilePicker('full'); }
  });

  document.addEventListener('submit', event => {
    const form = event.target;
    event.preventDefault();
    const data = new FormData(form);
    if (form.dataset.form === 'onboarding-store') { const name = String(data.get('storeName') || '').trim(); if (!name) return; state.settings.storeName = name; saveState(); onboardingStep = 1; renderOnboarding(); }
    else if (form.dataset.form === 'store-edit') { state.settings.storeName = String(data.get('storeName') || '').trim(); saveState(); closeModal(); renderCurrentView(); showToast('تم تحديث اسم المحل'); }
    else if (form.dataset.form === 'item') { const id = form.dataset.id; const payload = { name: String(data.get('name') || '').trim(), costIQD: parseNumber(data.get('costIQD')), qty: parseNumber(data.get('qty')), section: String(data.get('section') || currentSection), barcode: String(data.get('barcode') || '').trim() || uniqueBarcode(), note: String(data.get('note') || '').trim() }; if (!payload.name || payload.costIQD < 0 || payload.qty < 0) { showToast('تحقق من الحقول', 'الاسم والتكلفة والكمية مطلوبة.', 'warn'); return; } const duplicate = state.items.find(row => row.barcode === payload.barcode && row.id !== id); if (duplicate) { showToast('الباركود مستخدم', 'استخدم باركوداً مختلفاً.', 'warn'); return; } if (id) { const item = getItem(id); Object.assign(item, payload); } else state.items.push({ id: uid('item'), ...payload, soldQty: 0, cashIQD: 0, createdAt: new Date().toISOString() }); saveState(); closeModal(); renderCurrentView(); showToast(id ? 'تم تعديل المادة' : 'تمت إضافة المادة'); }
    else if (form.dataset.form === 'sale') { const item = getItem(form.dataset.id); const qty = parseNumber(data.get('qty')); const price = parseNumber(data.get('sellPriceIQD')); const note = String(data.get('note') || '').trim(); if (!item || qty < 1 || price < 1) { showToast('تحقق من السعر والكمية', 'أدخل أرقاماً صحيحة للبيع.', 'warn'); return; } addToCart(item, qty, price, note); closeModal(); }
    else if (form.dataset.form === 'credit-sale') { const customer = String(data.get('customer') || '').trim(); const note = String(data.get('note') || '').trim(); const section = String(data.get('section') || 'devices'); if (!customer) { showToast('اسم الزبون مطلوب', 'أدخل اسم الزبون قبل حفظ البيع بالأجل.', 'warn'); return; } completeSale('credit', { customer, note, section }); }
    else if (form.dataset.form === 'debt') { const person = String(data.get('person') || '').trim(); const itemName = String(data.get('itemName') || '').trim(); const amountIQD = parseNumber(data.get('amountIQD')); const costIQD = parseNumber(data.get('costIQD')); const profitIQD = amountIQD - costIQD; if (!person || !itemName || amountIQD <= 0 || costIQD < 0 || profitIQD < 0) { showToast('تحقق من بيانات الدين', 'أدخل الاسم والأيتم والمبلغ والتكلفة بشكل صحيح.', 'warn'); return; } state.debts.unshift({ id: uid('debt'), type: 'manual', section: String(data.get('section') || 'general'), person, itemName, amountIQD, costIQD, profitIQD, note: String(data.get('note') || '').trim(), createdAt: new Date().toISOString(), items: [] }); saveState(); renderCurrentView(); showToast('تم حفظ الدين اليدوي', `${person} · ${formatIQD(amountIQD)}`); }
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'globalSearch') renderGlobalSearch(event.target.value.trim());
    if (event.target.id === 'posSearch') { posQuery = event.target.value; renderCurrentView(); const input = document.getElementById('posSearch'); if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); } }
    if (event.target.id === 'inventorySearch') { const value = event.target.value; renderCurrentView(); const input = document.getElementById('inventorySearch'); if (input) { input.focus(); input.value = value; input.setSelectionRange(value.length, value.length); } }
    if (event.target.id === 'dollarRate') { state.settings.dollarRate = parseNumber(event.target.value); saveState(); renderCurrentView(); }
    if (event.target.id === 'debtAmount' || event.target.id === 'debtCost') { const amount = parseNumber(document.getElementById('debtAmount')?.value); const cost = parseNumber(document.getElementById('debtCost')?.value); const profit = document.getElementById('debtProfit'); if (profit) profit.value = Math.max(0, amount - cost); }
  });

  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.getElementById('globalSearch')?.focus(); }
    if (event.target.id === 'posSearch' && event.key === 'Enter') { const exact = state.items.find(item => item.barcode === event.target.value.trim()); if (exact) { openSaleModal(exact); posQuery = ''; } else if (event.target.value.trim()) showToast('لم نعثر على هذا الباركود', 'تحقق من الرقم أو ابحث باسم المادة.', 'warn'); }
  });

  function renderGlobalSearch(query) {
    const box = document.getElementById('globalSearchResults');
    if (!query) { box.hidden = true; box.innerHTML = ''; return; }
    const results = state.items.filter(item => `${item.name} ${item.barcode} ${sectionLabel(item.section)}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12);
    box.innerHTML = results.length ? results.map(item => `<div class="global-result"><span class="item-avatar">${escapeHTML(item.name.slice(0, 1))}</span><div class="global-result-main"><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.barcode)} · ${parseNumber(item.qty).toLocaleString('ar-IQ')} متوفر</small></div><span class="section-badge">${sectionLabel(item.section)}</span><button class="btn small secondary" data-action="sell-item" data-id="${item.id}">بيع</button><button class="btn small ghost" data-action="print-barcode" data-id="${item.id}">طباعة</button></div>`).join('') : `<div class="empty-state"><strong>لا توجد نتائج</strong><p>جرّب اسم مادة أو باركود مختلف.</p></div>`;
    box.hidden = false;
  }

  window.setInterval(() => { document.getElementById('currentDate').textContent = dateOnly(); document.getElementById('currentTime').textContent = timeOnly(); }, 1000);

  try { if (localStorage.getItem(THEME_KEY) === 'dark') document.body.classList.add('dark'); } catch (_) {}
  document.getElementById('dollarRate').addEventListener('change', event => { state.settings.dollarRate = parseNumber(event.target.value); saveState(); renderCurrentView(); showToast('تم تحديث سعر الدولار', `الأسعار المعروضة الآن محسوبة على ${state.settings.dollarRate.toLocaleString('ar-IQ')} د.ع.`); });
  document.getElementById('onboardingModal').addEventListener('click', event => { if (event.target.id === 'onboardingModal') return; });
  updateTopbar();
  renderCurrentView();
  if (!state.settings.onboardingDone) showOnboarding();
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js?v=5', { updateViaCache: 'none' }).catch(() => {}));
})();
