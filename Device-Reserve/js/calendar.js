// Visualização de agenda por dias úteis e calendário mensal com saldo por horário

import { State, STATUS, STATUS_LABELS, formatDateISO, addDays } from './state.js';
import { Inventory } from './inventory.js';

export const Calendar = {
  currentDate: new Date(),
  currentView: 'schedule', // 'schedule' (clean days) | 'month'
  currentDeviceFilter: 'all', // 'all' | 'notebooks' | 'tablets'

  init() {
    this.bindEvents();
    this.render();
  },

  bindEvents() {
    const prevBtn = document.getElementById('cal-prev-btn');
    const nextBtn = document.getElementById('cal-next-btn');
    const todayBtn = document.getElementById('cal-today-btn');

    if (prevBtn) prevBtn.addEventListener('click', () => this.navigate(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => this.navigate(1));
    if (todayBtn) todayBtn.addEventListener('click', () => {
      this.currentDate = new Date();
      this.render();
    });

    const viewBtns = document.querySelectorAll('[data-cal-view]');
    viewBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        viewBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentView = btn.dataset.calView;
        this.render();
      });
    });

    const deviceFilter = document.getElementById('cal-device-filter');
    if (deviceFilter) {
      deviceFilter.addEventListener('change', (e) => {
        this.currentDeviceFilter = e.target.value;
        this.render();
      });
    }
  },

  navigate(direction) {
    if (this.currentView === 'month') {
      this.currentDate.setMonth(this.currentDate.getMonth() + direction);
    } else {
      this.currentDate.setDate(this.currentDate.getDate() + (direction * 7));
    }
    this.render();
  },

  render() {
    this.updateTitle();
    const container = document.getElementById('calendar-render-area');
    if (!container) return;

    if (this.currentView === 'month') {
      container.innerHTML = this.renderMonthView();
    } else {
      container.innerHTML = this.renderCleanScheduleView();
    }

    this.attachCardListeners();
  },

  updateTitle() {
    const titleEl = document.getElementById('calendar-title');
    if (!titleEl) return;

    const options = { month: 'long', year: 'numeric' };
    const monthYear = this.currentDate.toLocaleDateString('pt-BR', options);

    if (this.currentView === 'month') {
      titleEl.textContent = monthYear.charAt(0).toUpperCase() + monthYear.slice(1);
    } else {
      const weekStart = this.getStartOfWeek(this.currentDate);
      const weekEnd = addDays(weekStart, 4);
      const startStr = weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
      const endStr = weekEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
      titleEl.textContent = `${startStr} a ${endStr}`;
    }
  },

  getStartOfWeek(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  },

  // Helper to format devices + real-time slot stock balance
  formatCardDevices(req) {
    const { nbQty, tbQty } = Inventory.getRequestDeviceCounts(req);

    if (nbQty > 0 && tbQty > 0) {
      return `
        <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
          <span class="device-tag notebook" style="font-size: 0.7rem; padding: 0.15rem 0.35rem;">${nbQty}x Notebooks</span>
          <span class="device-tag tablet" style="font-size: 0.7rem; padding: 0.15rem 0.35rem;">${tbQty}x Tablets</span>
        </div>
      `;
    } else if (tbQty > 0) {
      return `<span class="device-tag tablet" style="font-size: 0.7rem; padding: 0.15rem 0.35rem;">${tbQty}x Tablets</span>`;
    } else {
      return `<span class="device-tag notebook" style="font-size: 0.7rem; padding: 0.15rem 0.35rem;">${nbQty}x Notebooks</span>`;
    }
  },

  formatSlotBalanceChip(req) {
    if (req.status === STATUS.REJECTED || req.status === STATUS.RETURNED) {
      return `<span style="font-size: 0.68rem; color: var(--text-light);">Estoque liberado</span>`;
    }

    const { nbQty, tbQty } = Inventory.getRequestDeviceCounts(req);
    const rem = Inventory.getRemainingForRequestSlots(req);

    const parts = [];
    if (nbQty > 0) {
      parts.push(`💻 Restam <strong>${rem.nbAvailable}/${rem.nbTotal}</strong>`);
    }
    if (tbQty > 0) {
      parts.push(`📱 Restam <strong>${rem.tbAvailable}/${rem.tbTotal}</strong>`);
    }

    return `<span style="font-size: 0.7rem; color: var(--text-muted);">${parts.join(' &bull; ')}</span>`;
  },

  // CLEAN SCHEDULE VIEW
  renderCleanScheduleView() {
    const weekStart = this.getStartOfWeek(this.currentDate);
    const weekdaysNames = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira'];
    const todayStr = formatDateISO(new Date());

    let html = `<div class="clean-schedule-grid">`;

    for (let i = 0; i < 5; i++) {
      const d = addDays(weekStart, i);
      const dateStr = formatDateISO(d);
      const isToday = dateStr === todayStr;
      const dayFormatted = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const daySummary = Inventory.getDaySummary(dateStr);

      // Filter requests for day and device filter
      const dayRequests = (State.requests || []).filter(r => {
        if (r.date !== dateStr) return false;
        const { nbQty, tbQty } = Inventory.getRequestDeviceCounts(r);
        if (this.currentDeviceFilter === 'notebooks' && nbQty <= 0) return false;
        if (this.currentDeviceFilter === 'tablets' && tbQty <= 0) return false;
        return true;
      });

      dayRequests.sort((a, b) => ((a.periods && a.periods[0]) || '').localeCompare((b.periods && b.periods[0]) || ''));

      html += `
        <div class="clean-day-column ${isToday ? 'today' : ''}">
          <div class="clean-day-header" style="flex-direction: column; align-items: stretch; gap: 0.45rem;">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <div>
                <div class="clean-day-title">${weekdaysNames[i]}</div>
                <div class="clean-day-date">${dayFormatted}</div>
              </div>
              ${dayRequests.length > 0 ? `
                <span class="badge ${isToday ? 'badge-approved' : 'badge-pending'}" style="font-size: 0.7rem;">
                  ${dayRequests.length} reserva(s)
                </span>
              ` : `
                <span style="font-size: 0.725rem; color: var(--status-approved); font-weight: 700;">100% Livre</span>
              `}
            </div>
            <!-- Barra de Saldo Mínimo do Dia em Tempo Real -->
            <div style="display: flex; align-items: center; justify-content: space-between; font-size: 0.7rem; padding-top: 0.35rem; border-top: 1px dashed var(--border-color); color: var(--text-muted);">
              <span title="Menor saldo livre nos horários de pico deste dia">💻 Pico livre: <strong style="color: var(--notebook-color);">${daySummary.notebooks.minAvailable}/${daySummary.notebooks.total}</strong></span>
              <span title="Menor saldo livre nos horários de pico deste dia">📱 Pico livre: <strong style="color: var(--tablet-color);">${daySummary.tablets.minAvailable}/${daySummary.tablets.total}</strong></span>
            </div>
          </div>

          <div class="clean-day-body">
            ${dayRequests.length === 0 ? `
              <div class="no-reservations-placeholder">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 14 14"></polyline>
                </svg>
                <span>Nenhum empréstimo agendado</span>
                <small style="font-size: 0.7rem; color: var(--text-light);">${daySummary.notebooks.total} NB e ${daySummary.tablets.total} TB disponíveis</small>
              </div>
            ` : dayRequests.map(req => {
              const statusObj = STATUS_LABELS[req.status] || { label: req.status || 'Pendente', class: 'badge-pending' };
              const timesFormatted = req.periodLabels ? req.periodLabels.join(', ') : (req.periods ? req.periods.join(', ') : '');

              return `
                <div class="clean-res-card ${req.deviceType || 'notebooks'}" data-request-id="${req.id}" title="Clique para ver detalhes do agendamento">
                  <div class="clean-res-top">
                    <div class="clean-res-time">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                      ${timesFormatted}
                    </div>
                    <span class="badge ${statusObj.class}" style="font-size: 0.625rem; padding: 0.15rem 0.4rem;">
                      ${statusObj.label}
                    </span>
                  </div>

                  <div class="clean-res-teacher">${req.teacherName}</div>

                  <div class="clean-res-info">
                    ${this.formatCardDevices(req)}
                    <span style="font-weight: 600; color: var(--text-muted);">${req.gradeClass}</span>
                  </div>

                  <div style="margin-top: 0.35rem; padding-top: 0.3rem; border-top: 1px dotted var(--border-color); display: flex; justify-content: space-between; align-items: center;">
                    ${this.formatSlotBalanceChip(req)}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    html += `</div>`;
    return html;
  },

  // MONTH VIEW
  renderMonthView() {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDay.getDay();
    const totalDays = lastDay.getDate();

    const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    let html = `
      <div class="month-calendar-wrapper">
        <div class="month-weekdays-header">
          ${weekdays.map(w => `<div class="month-weekday-cell">${w}</div>`).join('')}
        </div>
        <div class="month-days-grid">
    `;

    for (let i = 0; i < startingDayOfWeek; i++) {
      const prevDate = new Date(year, month, 0 - (startingDayOfWeek - 1 - i));
      html += `<div class="month-day-cell other-month">
        <div class="month-day-header">
          <span class="month-day-number">${prevDate.getDate()}</span>
        </div>
      </div>`;
    }

    const todayStr = formatDateISO(new Date());

    for (let d = 1; d <= totalDays; d++) {
      const currentCellDate = new Date(year, month, d);
      const dateStr = formatDateISO(currentCellDate);
      const isToday = dateStr === todayStr;

      const dayRequests = (State.requests || []).filter(r => {
        if (r.date !== dateStr) return false;
        const { nbQty, tbQty } = Inventory.getRequestDeviceCounts(r);
        if (this.currentDeviceFilter === 'notebooks' && nbQty <= 0) return false;
        if (this.currentDeviceFilter === 'tablets' && tbQty <= 0) return false;
        return true;
      });

      html += `
        <div class="month-day-cell ${isToday ? 'today' : ''}" data-day-date="${dateStr}">
          <div class="month-day-header">
            <span class="month-day-number">${d}</span>
            ${dayRequests.length > 0 ? `
              <span class="badge badge-approved" style="font-size: 0.65rem;">
                ${dayRequests.length} res.
              </span>
            ` : ''}
          </div>
          <div class="month-day-events">
            ${dayRequests.slice(0, 3).map(req => {
              const { nbQty, tbQty } = Inventory.getRequestDeviceCounts(req);
              const label = nbQty > 0 && tbQty > 0 ? `${nbQty}N+${tbQty}T` : (nbQty > 0 ? `${nbQty}x Notebooks` : `${tbQty}x Tablets`);
              return `
                <div class="event-chip ${req.deviceType || 'notebook'}" data-request-id="${req.id}" title="${req.teacherName} (${label})">
                  <span>${label} - ${req.teacherName.split(' ')[0]}</span>
                  <span class="event-chip-time">${req.periods.length}h</span>
                </div>
              `;
            }).join('')}
            ${dayRequests.length > 3 ? `<span class="more-events-link">+${dayRequests.length - 3} mais...</span>` : ''}
          </div>
        </div>
      `;
    }

    const totalRendered = startingDayOfWeek + totalDays;
    const remaining = totalRendered <= 35 ? 35 - totalRendered : 42 - totalRendered;
    for (let j = 1; j <= remaining; j++) {
      html += `<div class="month-day-cell other-month">
        <div class="month-day-header">
          <span class="month-day-number">${j}</span>
        </div>
      </div>`;
    }

    html += `</div></div>`;
    return html;
  },

  attachCardListeners() {
    document.querySelectorAll('[data-request-id]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const reqId = el.dataset.requestId;
        window.app.showRequestDetailsModal(reqId);
      });
    });

    document.querySelectorAll('.month-day-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const dateStr = cell.dataset.dayDate;
        if (dateStr) {
          this.currentDate = new Date(dateStr + 'T00:00:00');
          this.currentView = 'schedule';
          document.querySelectorAll('[data-cal-view]').forEach(b => {
            b.classList.toggle('active', b.dataset.calView === 'schedule');
          });
          this.render();
        }
      });
    });
  }
};
