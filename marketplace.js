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
    const safeEmail = currentUser.email.replace(/"/g, '\\"');
    const customerData = await airtableGet('Заказчики', {
      filterByFormula: `LOWER({Email}) = LOWER("${safeEmail}")`,
      maxRecords: 1
    });

    const customers = customerData.records || [];
    if (customers.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>У вас пока нет задач</p></div>';
      renderAttentionBlock([]);
      return;
    }

    const taskIds = customers[0].fields['Задачи'] || [];
    if (taskIds.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>У вас пока нет задач</p></div>';
      renderAttentionBlock([]);
      return;
    }

    const formula = 'OR(' + taskIds.map(id => `RECORD_ID()="${id}"`).join(',') + ')';
    const tasksData = await airtableGet('Задачи', { filterByFormula: formula });

    const tasks = tasksData.records || [];
    el.innerHTML = tasks.map(t => renderTaskRow(t.fields, t.id)).join('');
    renderAttentionBlock(tasks);

  } catch (e) {
    el.innerHTML = `<div style="padding:20px;color:var(--danger);font-family:var(--font-mono);font-size:0.85rem">Ошибка загрузки: ${esc(e.message)}</div>`;
    renderAttentionBlock([]);
    console.error('[MP] loadMarketplace error:', e);
  }
}

// ========== ATTENTION BLOCK ==========
function getTaskAttentionType(task) {
  const f = task.fields || {};

  // Проверяем вопросы: есть ли со статусом !== 'Отвечен'
  const questions = f['Вопросы'] || [];
  if (Array.isArray(questions) && questions.length > 0) {
    // Вопросы — это linked records, нужно проверить их статус
    // Если в структуре Airtable вопросы хранятся как массив ID,
    // предполагаем что есть отдельная проверка через getRecords
    // Для упрощения: если есть непустые вопросы — считаем что нужен attention
    // В реальной реализации здесь нужен запрос к таблице Вопросов
    const hasUnanswered = questions.some(q => {
      if (typeof q === 'object' && q.fields) {
        return q.fields['Статус'] !== 'Отвечен';
      }
      return true; // Если просто ID — считаем что требует внимания
    });
    if (hasUnanswered) return 'question';
  }

  // Проверяем итерации: status === 'Проверка' и reviewType === 'Проверка заказчика'
  const iterations = f['Итерации'] || [];
  if (Array.isArray(iterations) && iterations.length > 0) {
    const hasReview = iterations.some(iter => {
      if (typeof iter === 'object' && iter.fields) {
        return iter.fields['Статус'] === 'Проверка' && iter.fields['Тип проверки'] === 'Проверка заказчика';
      }
      return false;
    });
    if (hasReview) return 'review';
  }

  return null;
}

function renderAttentionBlock(tasks) {
  const el = document.getElementById('attentionBlock');
  if (!el) return;

  const attentionTasks = [];
  for (const task of tasks) {
    const type = getTaskAttentionType(task);
    if (type) attentionTasks.push({ ...task, attentionType: type });
  }

  if (attentionTasks.length === 0) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  el.classList.remove('hidden');
  el.innerHTML = '<h3 style="font-size:0.95rem;font-weight:700;margin-bottom:8px;color:var(--text)">⚡ Требует внимания</h3>' +
    attentionTasks.map(t => {
      const name = t.fields['Название задачи'] || '—';
      const type = t.attentionType;
      const icon = type === 'question' ? '❓' : '🔍';
      const label = type === 'question' ? 'Есть неотвеченные вопросы' : 'Ожидает проверку заказчика';
      return `<div class="attention-item ${esc(type)}" data-task-id="${esc(t.id || '')}">${icon} ${esc(name)} — ${esc(label)}</div>`;
    }).join('');

  // Обработчики кликов
  el.querySelectorAll('.attention-item').forEach(item => {
    item.addEventListener('click', () => {
      const taskId = item.dataset.taskId;
      console.log('[Attention] Clicked task:', taskId);
      // TODO: навигация к задаче, открытие модалки и т.д.
    });
  });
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
window.getTaskAttentionType = getTaskAttentionType;
window.renderAttentionBlock = renderAttentionBlock;

window.Marketplace = {
  getRecords,
  updateRecords,
  loadMarketplace
};

// Case-insensitive alias: AIRTABLE.tables === AIRTABLE.TABLES
AIRTABLE.tables = AIRTABLE.TABLES;
