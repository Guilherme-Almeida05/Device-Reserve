// Painel de indicadores operacionais, mapa de calor por horário e estatísticas de uso da frota

import { State, STATUS, SCHOOL_PERIODS } from './state.js';
import { Inventory } from './inventory.js';

export const Analytics = {
  init() {
    this.render();
  },

  computeMetrics() {
    const requests = State.requests || [];
    const inv = State.inventory || { notebooks: { total: 18, maintenance: 0 }, tablets: { total: 16, maintenance: 0 } };

    const totalNb = inv.notebooks?.total ?? 18;
    const maintNb = inv.notebooks?.maintenance || 0;
    const totalTb = inv.tablets?.total ?? 16;
    const maintTb = inv.tablets?.maintenance || 0;

    const totalFleet = totalNb + totalTb;
    const totalMaint = maintNb + maintTb;
    const fleetHealthPct = totalFleet > 0 ? Math.round(((totalFleet - totalMaint) / totalFleet) * 100) : 100;

    const totalRequests = requests.length;
    const approvedOrActive = requests.filter(r =>
      r.status === STATUS.APPROVED || r.status === STATUS.IN_USE || r.status === STATUS.RETURNED
    );
    const rejectedCount = requests.filter(r => r.status === STATUS.REJECTED).length;
    const pendingCount = requests.filter(r => r.status === STATUS.PENDING).length;

    const decidedCount = approvedOrActive.length + rejectedCount;
    const approvalRate = decidedCount > 0 ? Math.round((approvedOrActive.length / decidedCount) * 100) : 100;

    // Total device-hours (aparelhos * horários reservados)
    let totalNbAllocated = 0;
    let totalTbAllocated = 0;
    let morningBookings = 0;
    let afternoonBookings = 0;

    // Period usage map
    const periodMap = {};
    SCHOOL_PERIODS.forEach(p => {
      periodMap[p.id] = { ...p, count: 0, devices: 0 };
    });

    // Teacher & Discipline rankings
    const teacherMap = {};
    const disciplineMap = {};

    requests.forEach(r => {
      if (r.status === STATUS.REJECTED) return;

      const nb = r.notebooksQuantity !== undefined ? Number(r.notebooksQuantity) : (r.deviceType === 'notebooks' ? Number(r.quantity || 0) : 0);
      const tb = r.tabletsQuantity !== undefined ? Number(r.tabletsQuantity) : (r.deviceType === 'tablets' ? Number(r.quantity || 0) : 0);
      const slotsCount = Array.isArray(r.periods) ? r.periods.length : 1;

      totalNbAllocated += nb * slotsCount;
      totalTbAllocated += tb * slotsCount;

      if (Array.isArray(r.periods)) {
        r.periods.forEach(pId => {
          if (periodMap[pId]) {
            periodMap[pId].count += 1;
            periodMap[pId].devices += (nb + tb);
            if (periodMap[pId].shift === 'morning') morningBookings += 1;
            else afternoonBookings += 1;
          }
        });
      }

      const tName = (r.teacherName || 'Não informado').trim();
      if (!teacherMap[tName]) {
        teacherMap[tName] = { name: tName, discipline: r.discipline || '', count: 0, devices: 0 };
      }
      teacherMap[tName].count += 1;
      teacherMap[tName].devices += (nb + tb);

      const dName = (r.discipline || 'Geral').trim();
      if (!disciplineMap[dName]) {
        disciplineMap[dName] = { name: dName, count: 0, devices: 0 };
      }
      disciplineMap[dName].count += 1;
      disciplineMap[dName].devices += (nb + tb);
    });

    const topTeachers = Object.values(teacherMap).sort((a, b) => b.devices - a.devices || b.count - a.count).slice(0, 5);
    const topDisciplines = Object.values(disciplineMap).sort((a, b) => b.devices - a.devices || b.count - a.count).slice(0, 5);

    return {
      totalRequests,
      approvedCount: approvedOrActive.length,
      pendingCount,
      rejectedCount,
      approvalRate,
      fleetHealthPct,
      totalFleet,
      totalMaint,
      totalNbAllocated,
      totalTbAllocated,
      totalDeviceHours: totalNbAllocated + totalTbAllocated,
      morningBookings,
      afternoonBookings,
      periodsUsage: Object.values(periodMap),
      topTeachers,
      topDisciplines
    };
  },

  render() {
    const container = document.getElementById('analytics-dashboard-container');
    if (!container) return;

    const data = this.computeMetrics();
    const maxPeriodDevices = Math.max(1, ...data.periodsUsage.map(p => p.devices));
    const totalDevicesMix = Math.max(1, data.totalNbAllocated + data.totalTbAllocated);
    const nbPct = Math.round((data.totalNbAllocated / totalDevicesMix) * 100);
    const tbPct = 100 - nbPct;

    const totalShifts = Math.max(1, data.morningBookings + data.afternoonBookings);
    const morningPct = Math.round((data.morningBookings / totalShifts) * 100);
    const afternoonPct = 100 - morningPct;

    container.innerHTML = `
      <!-- KPI ROW -->
      <div class="stats-grid" style="margin-bottom: 1.5rem;">
        <div class="stat-card">
          <div class="stat-icon-wrapper blue">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${data.totalRequests}</div>
            <div class="stat-label">Total de Solicitações</div>
            <div class="stat-meta">${data.approvedCount} aprovadas/concluídas &bull; ${data.pendingCount} pendentes</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper emerald">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${data.approvalRate}%</div>
            <div class="stat-label">Taxa de Atendimento (SLA)</div>
            <div class="stat-meta">Índice de pedidos atendidos pela TI</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper purple">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
              <line x1="8" y1="21" x2="16" y2="21"></line>
              <line x1="12" y1="17" x2="12" y2="21"></line>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${data.totalDeviceHours}</div>
            <div class="stat-label">Aparelhos-Aula Alocados</div>
            <div class="stat-meta">${data.totalNbAllocated} Notebooks &bull; ${data.totalTbAllocated} Tablets</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper amber">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${data.fleetHealthPct}%</div>
            <div class="stat-label">Disponibilidade da Frota</div>
            <div class="stat-meta">${data.totalFleet - data.totalMaint} ativos de ${data.totalFleet} (${data.totalMaint} em manut.)</div>
          </div>
        </div>
      </div>

      <!-- CHARTS ROW 1: PEAK HOURS HEATMAP + DEVICE & SHIFT MIX -->
      <div class="analytics-grid-2col" style="margin-bottom: 1.5rem;">
        <!-- Hourly Demand Bar Chart -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="20" x2="18" y2="10"></line>
                  <line x1="12" y1="20" x2="12" y2="4"></line>
                  <line x1="6" y1="20" x2="6" y2="14"></line>
                </svg>
                Mapa de Demanda por Horário (07:00 às 18:00)
              </h2>
              <div class="card-subtitle">Volume total de dispositivos requisitados em cada horário de aula</div>
            </div>
          </div>
          <div class="card-body">
            <div class="analytics-bars-list">
              ${data.periodsUsage.map(p => {
                const widthPct = Math.round((p.devices / maxPeriodDevices) * 100);
                const isPeak = p.devices > 0 && p.devices === maxPeriodDevices;
                return `
                  <div class="analytics-bar-row">
                    <div class="analytics-bar-label">
                      <strong>${p.shortLabel}</strong>
                      <span>${p.desc}</span>
                    </div>
                    <div class="analytics-bar-track">
                      <div class="analytics-bar-fill ${isPeak ? 'peak' : ''}" style="width: ${Math.max(widthPct, p.devices > 0 ? 6 : 0)}%;"></div>
                    </div>
                    <div class="analytics-bar-value">
                      <strong>${p.devices}</strong> <small>disp.</small>
                      ${isPeak ? '<span class="peak-pill">🔥 Pico</span>' : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- Device Mix & Shift Distribution -->
        <div style="display: flex; flex-direction: column; gap: 1.5rem;">
          <!-- Proportion Notebooks vs Tablets -->
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">💻 Proporção de Uso por Tipo de Equipamento</h2>
                <div class="card-subtitle">Preferência pedagógica entre Notebooks e Tablets</div>
              </div>
            </div>
            <div class="card-body">
              <div style="display: flex; justify-content: space-between; font-size: 0.875rem; font-weight: 700; margin-bottom: 0.5rem;">
                <span style="color: var(--notebook-color);">💻 Notebooks (${nbPct}%)</span>
                <span style="color: var(--tablet-color);">📱 Tablets (${tbPct}%)</span>
              </div>
              <div class="split-progress-bar">
                <div class="split-progress-segment notebook" style="width: ${nbPct}%;"></div>
                <div class="split-progress-segment tablet" style="width: ${tbPct}%;"></div>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 0.775rem; color: var(--text-muted); margin-top: 0.5rem;">
                <span>${data.totalNbAllocated} aparelhos-aula</span>
                <span>${data.totalTbAllocated} aparelhos-aula</span>
              </div>
            </div>
          </div>

          <!-- Shift Distribution (Morning vs Afternoon) -->
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">☀️ Ocupação por Turno Escolar</h2>
                <div class="card-subtitle">Distribuição de agendamentos entre Manhã e Tarde</div>
              </div>
            </div>
            <div class="card-body">
              <div style="display: flex; justify-content: space-between; font-size: 0.875rem; font-weight: 700; margin-bottom: 0.5rem;">
                <span style="color: #d97706;">🌅 Turno Manhã (${morningPct}%)</span>
                <span style="color: #2563eb;">🌇 Turno Tarde (${afternoonPct}%)</span>
              </div>
              <div class="split-progress-bar">
                <div class="split-progress-segment morning" style="width: ${morningPct}%;"></div>
                <div class="split-progress-segment afternoon" style="width: ${afternoonPct}%;"></div>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 0.775rem; color: var(--text-muted); margin-top: 0.5rem;">
                <span>${data.morningBookings} horários reservados</span>
                <span>${data.afternoonBookings} horários reservados</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- CHARTS ROW 2: TOP TEACHERS & TOP DISCIPLINES -->
      <div class="analytics-grid-2col">
        <!-- Top Teachers -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">🏆 Professores que Mais Utilizam Tecnologia</h2>
              <div class="card-subtitle">Ranking de engajamento docente por volume de aparelhos reservados</div>
            </div>
          </div>
          <div class="card-body">
            ${data.topTeachers.length === 0 ? `
              <div style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Sem dados suficientes para exibir o ranking.</div>
            ` : `
              <div class="ranking-list">
                ${data.topTeachers.map((t, idx) => `
                  <div class="ranking-item">
                    <div class="ranking-pos ${idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : ''}">${idx + 1}º</div>
                    <div class="ranking-info">
                      <div class="ranking-name">${t.name}</div>
                      <div class="ranking-sub">${t.discipline} &bull; ${t.count} reserva(s)</div>
                    </div>
                    <div class="ranking-metric">
                      <strong>${t.devices}</strong> <span>disp.</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <!-- Top Disciplines -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📚 Disciplinas Mais Conectadas</h2>
              <div class="card-subtitle">Áreas do conhecimento com maior demanda de recursos digitais</div>
            </div>
          </div>
          <div class="card-body">
            ${data.topDisciplines.length === 0 ? `
              <div style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Sem dados suficientes para exibir o ranking.</div>
            ` : `
              <div class="ranking-list">
                ${data.topDisciplines.map((d, idx) => `
                  <div class="ranking-item">
                    <div class="ranking-pos">${idx + 1}º</div>
                    <div class="ranking-info">
                      <div class="ranking-name">${d.name}</div>
                      <div class="ranking-sub">${d.count} agendamento(s) registrado(s)</div>
                    </div>
                    <div class="ranking-metric">
                      <strong>${d.devices}</strong> <span>disp.</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }
};

