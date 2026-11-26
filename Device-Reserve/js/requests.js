// Fluxo de agendamento em 3 passos (data, faixas de horário das 07h às 18h e escolha de equipamentos)

import { State, STATUS, STATUS_LABELS, SCHOOL_PERIODS, formatDateISO, addDays } from './state.js';
import { Inventory } from './inventory.js';
import { Notifications } from './notifications.js';

export const Requests = {
  pickerDate: new Date(),          // Month being viewed in mini-calendar
  selectedDate: formatDateISO(new Date()), // Date selected for booking
  selectedPeriods: new Set(),      // Selected period IDs (e.g. 'h08', 'h09')
  trackingFilterStatus: 'all',
  trackingSearchQuery: '',

  init() {
    let today = new Date();
    if (today.getDay() === 6) today = addDays(today, 2);
    else if (today.getDay() === 0) today = addDays(today, 1);
    this.selectedDate = formatDateISO(today);

    this.renderMiniDatePicker();
    this.renderTimeSlotsForSelectedDate();
    this.bindFormEvents();
    this.bindTrackingEvents();
    this.renderTrackingList();
  },

  // ==========================================================================
  // STEP 1: MINI INTERACTIVE CALENDAR FOR DATE SELECTION
  // ==========================================================================
  renderMiniDatePicker() {
    const titleEl = document.getElementById('picker-month-title');
    const gridEl = document.getElementById('picker-days-grid');
    if (!titleEl || !gridEl) return;

    const year = this.pickerDate.getFullYear();
    const month = this.pickerDate.getMonth();

    const monthName = this.pickerDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    titleEl.textContent = monthName.charAt(0).toUpperCase() + monthName.slice(1);

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDay.getDay(); // 0 is Sun
    const totalDays = lastDay.getDate();

    const todayStr = formatDateISO(new Date());

    let html = '';

    // Empty cells before start of month
    for (let i = 0; i < startingDayOfWeek; i++) {
      html += `<div class="mini-cal-day disabled"></div>`;
    }

    // Month days
    for (let d = 1; d <= totalDays; d++) {
      const currentCellDate = new Date(year, month, d);
      const dateStr = formatDateISO(currentCellDate);
      const isSelected = dateStr === this.selectedDate;
      const isToday = dateStr === todayStr;
      const dayOfWeek = currentCellDate.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

      // Check if day has reservations
      const hasRes = State.requests.some(r => r.date === dateStr);

      html += `
        <div class="mini-cal-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${hasRes ? 'has-reservations' : ''} ${isWeekend ? 'disabled weekend' : ''}" 
             data-picker-date="${dateStr}" ${isWeekend ? 'title="Fim de semana (sem aulas)"' : ''}>
          <span>${d}</span>
        </div>
      `;
    }

    gridEl.innerHTML = html;

    // Attach click listeners to days
    gridEl.querySelectorAll('[data-picker-date]').forEach(dayEl => {
      dayEl.addEventListener('click', () => {
        const pickedDate = dayEl.dataset.pickerDate;
        this.selectDate(pickedDate);
      });
    });

    // Month navigation buttons
    const prevBtn = document.getElementById('picker-prev-month');
    const nextBtn = document.getElementById('picker-next-month');

    if (prevBtn && !prevBtn.dataset.bound) {
      prevBtn.dataset.bound = 'true';
      prevBtn.addEventListener('click', () => {
        this.pickerDate.setMonth(this.pickerDate.getMonth() - 1);
        this.renderMiniDatePicker();
      });
    }

    if (nextBtn && !nextBtn.dataset.bound) {
      nextBtn.dataset.bound = 'true';
      nextBtn.addEventListener('click', () => {
        this.pickerDate.setMonth(this.pickerDate.getMonth() + 1);
        this.renderMiniDatePicker();
      });
    }
  },

  selectDate(dateStr) {
    if (!dateStr) return;
    const d = new Date(dateStr + 'T00:00:00');
    const dayOfWeek = d.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      if (window.app) window.app.showToast('Não há agendamentos aos sábados e domingos.', 'warning');
      return;
    }

    this.selectedDate = dateStr;
    this.selectedPeriods.clear();

    document.querySelectorAll('.mini-cal-day').forEach(el => {
      el.classList.toggle('selected', el.dataset.pickerDate === dateStr);
    });

    const labelEl = document.getElementById('selected-date-display');
    if (labelEl) {
      const formatted = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
      labelEl.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }

    this.renderTimeSlotsForSelectedDate();
    this.updateLiveStockPreview();
  },

  // ==========================================================================
  // STEP 2: RENDER AVAILABLE TIME SLOTS (07:00 - 18:00) FOR SELECTED DATE
  // ==========================================================================
  renderTimeSlotsForSelectedDate() {
    const container = document.getElementById('time-slots-container');
    if (!container) return;

    let html = `<div class="slots-grid-container">`;

    SCHOOL_PERIODS.forEach(period => {
      const isSelected = this.selectedPeriods.has(period.id);
      const usage = Inventory.getSlotUsage(this.selectedDate, period.id);

      const nbAvail = usage.notebooks.available;
      const tbAvail = usage.tablets.available;

      html += `
        <div class="time-slot-card ${isSelected ? 'selected' : ''}" data-slot-id="${period.id}">
          <div class="time-slot-card-header">
            <div>
              <div class="time-slot-time">${period.label}</div>
              <div style="font-size: 0.725rem; color: var(--text-muted);">${period.desc}</div>
            </div>
            <div class="time-slot-check-icon">
              ${isSelected ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
            </div>
          </div>

          <div class="time-slot-availability">
            <div class="slot-stock-badge ${nbAvail > 5 ? 'available' : nbAvail > 0 ? 'tight' : 'full'}">
              <span>💻 Notebooks: <strong>${nbAvail}/${usage.notebooks.total}</strong> livres</span>
            </div>
            <div class="slot-stock-badge ${tbAvail > 5 ? 'available' : tbAvail > 0 ? 'tight' : 'full'}">
              <span>📱 Tablets: <strong>${tbAvail}/${usage.tablets.total}</strong> livres</span>
            </div>
          </div>
        </div>
      `;
    });

    html += `</div>`;
    container.innerHTML = html;

    container.querySelectorAll('.time-slot-card').forEach(card => {
      card.addEventListener('click', () => {
        const slotId = card.dataset.slotId;
        if (this.selectedPeriods.has(slotId)) {
          this.selectedPeriods.delete(slotId);
        } else {
          this.selectedPeriods.add(slotId);
        }
        this.renderTimeSlotsForSelectedDate();
        this.updateLiveStockPreview();
      });
    });

    const countEl = document.getElementById('selected-slots-count');
    if (countEl) {
      const count = this.selectedPeriods.size;
      countEl.textContent = count > 0 
        ? `${count} horário(s) selecionado(s)` 
        : 'Nenhum horário selecionado';
      countEl.className = count > 0 ? 'badge badge-approved' : 'badge badge-returned';
    }
  },

  // ==========================================================================
  // FORM EVENTS & DYNAMIC PREVIEW (MIXED DEVICES)
  // ==========================================================================
  bindFormEvents() {
    const form = document.getElementById('new-reservation-form');
    const nbQtyInput = document.getElementById('req-nb-quantity');
    const tbQtyInput = document.getElementById('req-tb-quantity');
    const isRecurringCheckbox = document.getElementById('req-is-recurring');
    const recurringOptionsBox = document.getElementById('recurring-options-box');

    if (isRecurringCheckbox && recurringOptionsBox) {
      isRecurringCheckbox.addEventListener('change', () => {
        recurringOptionsBox.style.display = isRecurringCheckbox.checked ? 'block' : 'none';
        this.updateLiveStockPreview();
      });
    }

    if (nbQtyInput) nbQtyInput.addEventListener('input', () => this.updateLiveStockPreview());
    if (tbQtyInput) tbQtyInput.addEventListener('input', () => this.updateLiveStockPreview());

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleFormSubmit();
      });
    }

    this.selectDate(this.selectedDate);
  },

  // Live Stock Preview Status
  updateLiveStockPreview() {
    const previewBox = document.getElementById('live-stock-preview');
    if (!previewBox) return;

    const nbQty = parseInt(document.getElementById('req-nb-quantity')?.value) || 0;
    const tbQty = parseInt(document.getElementById('req-tb-quantity')?.value) || 0;
    const totalQty = nbQty + tbQty;
    const isRecurring = document.getElementById('req-is-recurring')?.checked;
    const recurringWeeks = parseInt(document.getElementById('req-recurring-weeks')?.value) || 1;

    if (this.selectedPeriods.size === 0) {
      previewBox.innerHTML = `
        <div style="font-size: 0.825rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.4rem;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
          Clique em um ou mais horários disponíveis (07h às 18h) acima para reservar.
        </div>
      `;
      return;
    }

    const periodsArray = Array.from(this.selectedPeriods);
    const check = Inventory.checkAvailabilityForBooking(this.selectedDate, periodsArray, nbQty, tbQty);
    const sortedPeriods = periodsArray.map(pId => SCHOOL_PERIODS.find(p => p.id === pId)?.label).join(' • ');

    let html = `
      <div class="stock-preview-title" style="color: var(--text-main);">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
        Horários: <strong>${sortedPeriods}</strong> &bull; Total: <strong>${nbQty} Notebooks</strong> e <strong>${tbQty} Tablets</strong>
      </div>
    `;

    if (totalQty === 0) {
      html += `
        <div style="margin-top: 0.5rem; padding: 0.6rem 0.8rem; background: var(--status-pending-bg); border: 1px solid var(--status-pending-border); border-radius: var(--radius-sm); color: var(--status-pending); font-size: 0.8rem;">
          Informe a quantidade desejada de Notebooks e/ou Tablets abaixo.
        </div>
      `;
    } else if (!check.isAvailable) {
      const conflictMsgs = check.conflicts.map(c => `<strong>${c.device}</strong> (${c.requested} pedidos > ${c.available} livres no horário ${c.periodLabel})`).join(', ');
      html += `
        <div style="margin-top: 0.5rem; padding: 0.6rem 0.8rem; background: var(--status-rejected-bg); border: 1px solid var(--status-rejected-border); border-radius: var(--radius-sm); color: var(--status-rejected); font-size: 0.8rem; display: flex; align-items: center; gap: 0.5rem;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
          <div>
            <strong>Atenção:</strong> Quantidade solicitada excede o saldo livre em: ${conflictMsgs}.
          </div>
        </div>
      `;
    } else if (isRecurring) {
      html += `
        <div style="margin-top: 0.5rem; padding: 0.6rem 0.8rem; background: var(--status-pending-bg); border: 1px solid var(--status-pending-border); border-radius: var(--radius-sm); color: var(--status-pending); font-size: 0.8rem; display: flex; align-items: center; gap: 0.5rem;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
          <strong>Reserva Recorrente:</strong> Será repetida por ${recurringWeeks} semanas consecutivas neste mesmo dia e horários.
        </div>
      `;
    } else {
      html += `
        <div style="margin-top: 0.5rem; padding: 0.6rem 0.8rem; background: var(--status-approved-bg); border: 1px solid var(--status-approved-border); border-radius: var(--radius-sm); color: var(--status-approved); font-size: 0.8rem; display: flex; align-items: center; gap: 0.5rem;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          <strong>Tudo certo!</strong> Há saldo disponível para os aparelhos solicitados (${check.minNbAvailable} Notebooks e ${check.minTbAvailable} Tablets livres).
        </div>
      `;
    }

    previewBox.innerHTML = html;
  },

  // Submit Request Handler
  handleFormSubmit() {
    const teacherName = document.getElementById('req-teacher-name')?.value.trim();
    const email = document.getElementById('req-email')?.value.trim();
    const phone = document.getElementById('req-phone')?.value.trim();
    const discipline = document.getElementById('req-discipline')?.value.trim();
    const gradeClass = document.getElementById('req-grade-class')?.value.trim();
    
    const nbQty = parseInt(document.getElementById('req-nb-quantity')?.value) || 0;
    const tbQty = parseInt(document.getElementById('req-tb-quantity')?.value) || 0;
    const totalQuantity = nbQty + tbQty;

    const purpose = document.getElementById('req-purpose')?.value.trim();
    const notes = document.getElementById('req-notes')?.value.trim();

    const isRecurring = document.getElementById('req-is-recurring')?.checked;
    const recurringWeeks = parseInt(document.getElementById('req-recurring-weeks')?.value) || 1;

    if (!teacherName || !email || !discipline || !gradeClass) {
      window.app.showToast('Preencha os dados do professor, disciplina e turma.', 'error');
      return;
    }

    if (totalQuantity <= 0) {
      window.app.showToast('Informe a quantidade de Notebooks ou Tablets desejada (mínimo 1 aparelho).', 'error');
      return;
    }

    if (this.selectedPeriods.size === 0) {
      window.app.showToast('Selecione pelo menos um horário entre 07:00 e 18:00.', 'error');
      return;
    }

    const periodsArray = Array.from(this.selectedPeriods);
    periodsArray.sort();

    const periodLabels = periodsArray.map(pId => {
      const p = SCHOOL_PERIODS.find(x => x.id === pId);
      return p ? p.label : pId;
    });

    let deviceType = 'notebooks';
    if (nbQty > 0 && tbQty > 0) deviceType = 'both';
    else if (tbQty > 0) deviceType = 'tablets';

    let targetRequest = null;

    if (isRecurring && recurringWeeks > 1) {
      const requestsToCreate = [];
      const baseDate = new Date(this.selectedDate + 'T00:00:00');

      for (let i = 0; i < recurringWeeks; i++) {
        const currentDate = addDays(baseDate, i * 7);
        requestsToCreate.push({
          teacherName,
          email,
          phone,
          discipline,
          gradeClass,
          deviceType,
          notebooksQuantity: nbQty,
          tabletsQuantity: tbQty,
          quantity: totalQuantity,
          date: formatDateISO(currentDate),
          periods: periodsArray,
          periodLabels,
          purpose,
          notes,
          isRecurring: true,
          recurrentWeeks: recurringWeeks
        });
      }

      const createdList = State.addMultipleRequests(requestsToCreate);
      if (createdList.length > 0) {
        Notifications.notifyNewRequest(createdList[0]);
      }
      window.app.showToast(`Reserva recorrente com ${recurringWeeks} ocorrências criada com sucesso!`, 'success');
      targetRequest = createdList[0];
    } else {
      const created = State.addRequest({
        teacherName,
        email,
        phone,
        discipline,
        gradeClass,
        deviceType,
        notebooksQuantity: nbQty,
        tabletsQuantity: tbQty,
        quantity: totalQuantity,
        date: this.selectedDate,
        periods: periodsArray,
        periodLabels,
        purpose,
        notes,
        isRecurring: false
      });
      Notifications.notifyNewRequest(created);
      window.app.showToast('Solicitação de empréstimo enviada para aprovação!', 'success');
      targetRequest = created;
    }

    // Reset Form
    document.getElementById('new-reservation-form')?.reset();
    document.getElementById('req-nb-quantity').value = '10';
    document.getElementById('req-tb-quantity').value = '0';
    this.selectedPeriods.clear();
    const recurringOptionsBox = document.getElementById('recurring-options-box');
    if (recurringOptionsBox) recurringOptionsBox.style.display = 'none';

    // Refresh UI
    this.renderTimeSlotsForSelectedDate();
    this.updateLiveStockPreview();
    window.app.refreshAll();
    window.app.switchTab('tab-tracking');

    // Abre imediatamente o modal de aviso e envio pelo WhatsApp para a equipe de TI
    if (targetRequest) {
      window.app.showWhatsAppShareModal(targetRequest);
    }
  },

  // Format devices badge helper
  formatDeviceBadge(req) {
    const nbQty = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tbQty = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);

    if (nbQty > 0 && tbQty > 0) {
      return `
        <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
          <span class="device-tag notebook"><strong>${nbQty}x</strong> Notebooks</span>
          <span class="device-tag tablet"><strong>${tbQty}x</strong> Tablets</span>
        </div>
      `;
    } else if (tbQty > 0) {
      return `<span class="device-tag tablet"><strong>${tbQty}x</strong> Tablets</span>`;
    } else {
      return `<span class="device-tag notebook"><strong>${nbQty}x</strong> Notebooks</span>`;
    }
  },

  // Tracking Portal
  bindTrackingEvents() {
    const searchInput = document.getElementById('tracking-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.trackingSearchQuery = e.target.value.toLowerCase().trim();
        this.renderTrackingList();
      });
    }

    const filterPills = document.querySelectorAll('[data-tracking-filter]');
    filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.trackingFilterStatus = pill.dataset.trackingFilter;
        this.renderTrackingList();
      });
    });
  },

  renderTrackingList() {
    const container = document.getElementById('tracking-requests-container');
    if (!container) return;

    let filtered = State.requests.filter(req => {
      if (this.trackingFilterStatus !== 'all' && req.status !== this.trackingFilterStatus) {
        return false;
      }
      if (this.trackingSearchQuery) {
        const query = this.trackingSearchQuery;
        const matchName = req.teacherName.toLowerCase().includes(query);
        const matchId = req.id.toLowerCase().includes(query);
        const matchDisc = req.discipline.toLowerCase().includes(query);
        const matchClass = req.gradeClass.toLowerCase().includes(query);
        if (!matchName && !matchId && !matchDisc && !matchClass) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 3rem 1.5rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px dashed var(--border-color);">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--text-light); margin-bottom: 0.75rem;">
            <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <h3 style="font-size: 1.1rem; font-weight: 700; color: var(--text-main);">Nenhuma solicitação encontrada</h3>
          <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">Faça uma nova solicitação ou altere os filtros de busca.</p>
        </div>
      `;
      return;
    }

    let html = `
      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Código / Professor</th>
              <th>Dispositivos</th>
              <th>Data & Horários (07h às 18h)</th>
              <th>Turma & Disciplina</th>
              <th>Status</th>
              <th style="text-align: right;">Ações</th>
            </tr>
          </thead>
          <tbody>
    `;

    filtered.forEach(req => {
      const statusObj = STATUS_LABELS[req.status] || { label: req.status || 'Pendente', class: 'badge-pending' };
      const formattedDate = req.date ? req.date.split('-').reverse().join('/') : 'N/A';

      html += `
        <tr>
          <td>
            <div style="font-weight: 800; font-size: 0.85rem; color: var(--primary-600);">${req.id}</div>
            <div style="font-weight: 700; font-size: 0.9rem;">${req.teacherName}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${req.email}</div>
          </td>
          <td>
            ${this.formatDeviceBadge(req)}
            ${req.isRecurring ? `<div style="font-size: 0.7rem; color: var(--status-pending); font-weight: 600; margin-top: 0.2rem;">🔄 Recorrente</div>` : ''}
          </td>
          <td>
            <div style="font-weight: 700; font-size: 0.85rem;">📅 ${formattedDate}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${req.periodLabels ? req.periodLabels.join(', ') : (Array.isArray(req.periods) ? req.periods.join(', ') : (req.period || 'Horário integral'))}</div>
          </td>
          <td>
            <div style="font-weight: 600;">${req.gradeClass}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${req.discipline}</div>
          </td>
          <td>
            <span class="badge ${statusObj.class}">
              <span class="badge-dot"></span>
              ${statusObj.label}
            </span>
            ${req.status === STATUS.REJECTED && req.rejectionReason ? `
              <div style="font-size: 0.72rem; color: var(--status-rejected); max-width: 180px; margin-top: 0.25rem;" title="${req.rejectionReason}">
                ⚠️ ${req.rejectionReason.slice(0, 35)}...
              </div>
            ` : ''}
          </td>
          <td style="text-align: right;">
            <div style="display: flex; gap: 0.4rem; justify-content: flex-end;">
              <button class="btn btn-whatsapp btn-sm" onclick="window.app.showWhatsAppShareModalById('${req.id}')" title="Encaminhar pedido para equipe de TI no WhatsApp">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                WhatsApp
              </button>
              <button class="btn btn-secondary btn-sm" onclick="window.app.showRequestDetailsModal('${req.id}')" title="Ver Detalhes e Comprovante">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                Detalhes
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;
  }
};
