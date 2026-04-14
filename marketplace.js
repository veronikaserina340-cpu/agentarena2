// ========== MARKETPLACE.JS ==========
// Зависит от: config.js (AIRTABLE), app.js (esc)
// Предоставляет: airtableGet, airtablePatch, loadMarketplace

const AIRTABLE_API = 'https://api.airtable.com/v0';

async function airtableGet(tableName, params = {}) {
  const tableId = AIRTABLE.TABLES[tableName];
  if (!tableId) throw new Error('Таблица ' + esc(tableName) + ' не найдена в AIRTABLE.TABLES');
  const url = new URL(AIRTABLE_API + '/' + AIRTABLE.BASE_ID + '/' + tableId);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'Authorization': 'Bearer ' + AIRTABLE.TOKEN }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Airtable GET ' + res.status + ': ' + text.slice(0, 200));
  }
  return await res.json();
}

async function airtablePatch(tableName, recordId, fields) {
  const tableId = AIRTABLE.TABLES[tableName];
  if (!tableId) throw new Error('Таблица ' + esc(tableName) + ' не найдена в AIRTABLE.TABLES');
  const url = AIRTABLE_API + '/' + AIRTABLE.BASE_ID + '/' + tableId + '/' + recordId;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Authorization': 'Bearer ' + AIRTABLE.TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Airtable PATCH ' + res.status + ': ' + text.slice(0, 200));
  }
  return await res.json();
}

async function getRecords(tableId, params = {}) {
  const url = new URL(AIRTABLE_API + '/' + AIRTABLE.BASE_ID + '/' + tableId);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'Authorization': 'Bearer ' + AIRTABLE.TOKEN }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Airtable GET ' + res.status + ': ' + text.slice(0, 200));
  }
  return await res.json();
}

async function updateRecords(tableId, records) {
  const url = AIRTABLE_API + '/' + AIRTABLE.BASE_ID + '/' + tableId;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Authorization': 'Bearer ' + AIRTABLE.TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ records })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Airtable PATCH ' + res.status + ': ' + text.slice(0, 200));
  }
  return await res.json();
}

// ========== LOAD MARKETPLACE ==========
async function loadMarketplace() {
  const el = document.getElementById('marketplaceList');
  if (!el || !currentUser) return;

  el.innerHTML = '<div class="mp-loading">Загрузка задач...</div>';

  try {
    // Шаг 1: находим заказчика по полю Email
    const safeEmail = currentUser.email.replace(/"/g, '\\"');
    const customerData = await airtableGet('Заказчики', {
      filterByFormula: `LOWER({Email}) = LOWER("${safeEmail}")`,
      maxRecords: 1
    });

    const customers = customerData.records || [];
    if (customers.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>У вас пока нет задач</p></div>';
      return;
    }

    // Шаг 2: берём ID задач прямо из записи заказчика
    const taskIds = customers[0].fields['Задачи'] || [];
    if (taskIds.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>У вас пока нет задач</p></div>';
      return;
    }

    const formula = 'OR(' + taskIds.map(id => `RECORD_ID()="${id}"`).join(',') + ')';
    const tasksData = await airtableGet('Задачи', { filterByFormula: formula });

    const tasks = tasksData.records || [];
    el.innerHTML = tasks.map(t => renderTaskRow(t.fields, t.id)).join('');

  } catch (e) {
    el.innerHTML = `<div style="padding:20px;color:var(--danger);font-family:var(--font-mono);font-size:0.85rem">Ошибка загрузки: ${esc(e.message)}</div>`;
    console.error('[MP] loadMarketplace error:', e);
  }
}

const STATUS_COLORS = {
  'Очередь':          ['#484f5833', '#8b949e'],
  'Выбор исп.':       ['#22d3ee33', '#22d3ee'],
  'В работе':         ['#3fb95033', '#3fb950'],
  'Вопросы':          ['#f0c04033', '#f0c040'],
  'Можно проверять':  ['#f7682633', '#f76826'],
  'Завершено':        ['#3fb95033', '#3fb950'],
  'Отложено':         ['#f8514933', '#f85149'],
  'Требует действия': ['#f0c04033', '#f0c040'],
};

function renderTaskRow(f, recordId) {
  const name     = f['Название задачи'] || '—';
  const status   = f['Статус'] || '';
  const deadline = f['Срок']
    ? new Date(f['Срок']).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '—';
  const isAction       = status === 'Требует действия' || status === 'Вопросы';
  const [bg, color]    = STATUS_COLORS[status] || ['#484f5833', '#8b949e'];

  return `<div class="mp-task${isAction ? ' mp-task-action' : ''}" data-record-id="${esc(recordId || '')}" data-task-id="${esc(f['Task ID'] || '')}">
  <div class="mp-task-name">${esc(name)}</div>
  <div class="mp-task-meta">
    <span class="mp-status" style="background:${bg};color:${color}">${esc(status) || '—'}</span>
    <span class="mp-deadline">📅 ${esc(deadline)}</span>
  </div>
</div>`;
}

window.airtableGet = airtableGet;
window.airtablePatch = airtablePatch;
window.getRecords = getRecords;
window.updateRecords = updateRecords;
window.loadMarketplace = loadMarketplace;

window.Marketplace = {
  getRecords,
  updateRecords,
  loadMarketplace
};

// Case-insensitive alias: AIRTABLE.tables === AIRTABLE.TABLES
AIRTABLE.tables = AIRTABLE.TABLES;
