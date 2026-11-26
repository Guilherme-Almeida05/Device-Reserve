// Fila de aprovação da TI, checklists de entrega/devolução, logs de auditoria e exportação CSV/JSON

import { State, STATUS, STATUS_LABELS, formatDateISO } from './state.js';
import { Inventory } from './inventory.js';

export const Admin = {
  adminFilterStatus: 'pending',
  adminSearchQuery: '',

  init() {
    this.bindEvents();
    this.renderStats();
    this.renderAdminQueue();
  },

  bindEvents() {
    const statusTabs = document.querySelectorAll('[data-admin-view], [data-admin-filter]');
    statusTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        statusTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const view = tab.dataset.adminView || tab.dataset.adminFilter;
        if (view === 'inventory') {
          window.app.switchTab('tab-settings');
        } else {
          this.adminFilterStatus = view === 'active' ? 'in_use' : view;
          this.renderAdminQueue();
        }
      });
    });

    const adminSearchInput = document.getElementById('admin-search-input');
    if (adminSearchInput) {
      adminSearchInput.addEventListener('input', (e) => {
        this.adminSearchQuery = e.target.value.toLowerCase().trim();
        this.renderAdminQueue();
      });
    }

    const importJsonInput = document.getElementById('import-json-input');
    if (importJsonInput) {
      importJsonInput.addEventListener('change', (e) => this.importJSON(e));
    }

    const exportJsonBtn = document.getElementById('export-json-btn');
    const exportCsvBtn = document.getElementById('export-csv-btn');
    const resetDataBtn = document.getElementById('reset-demo-data-btn');

    if (exportJsonBtn) exportJsonBtn.addEventListener('click', () => this.exportJSON());
    if (exportCsvBtn) exportCsvBtn.addEventListener('click', () => this.exportCSV());

    if (resetDataBtn) {
      resetDataBtn.addEventListener('click', () => {
        if (confirm('Deseja restaurar os dados de demonstração originais?')) {
          State.resetAllData();
          window.app.refreshAll();
          window.app.showToast('Dados restaurados para o padrão de demonstração!', 'info');
        }
      });
    }

    // Formulário de alteração rápida da senha Master STI na aba de Governança
    const pwdForm = document.getElementById('admin-password-form');
    if (pwdForm) {
      pwdForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const newPwd = document.getElementById('new-admin-password')?.value.trim();
        if (newPwd && newPwd.length >= 4) {
          State.settings.stiPassword = newPwd;
          localStorage.setItem('devicereserve_sti_pwd', newPwd);
          Object.values(State.tenants || {}).forEach(unit => {
            if (unit && unit.settings) {
              unit.settings.stiPassword = newPwd;
            }
          });
          State.addLog('Segurança Atualizada', 'Senha Master STI alterada nas configurações.', 'security');
          State.saveSettings();
          window.app.refreshAll();
          window.app.showToast('Senha Master STI atualizada e sincronizada com sucesso!', 'success');
          document.getElementById('new-admin-password').value = '';
        } else {
          window.app.showToast('A senha deve ter no mínimo 4 caracteres.', 'warning');
        }
      });
    }

    // White-Label Brand & Organization Form
    const wlForm = document.getElementById('whitelabel-settings-form');
    if (wlForm) {
      wlForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveWhiteLabelSettings();
      });
    }

    // Tech Team & Demo Privacy Form
    const techForm = document.getElementById('tech-team-settings-form');
    if (techForm) {
      techForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveTechTeamSettings();
      });
    }
  },

  populateWhiteLabelInputs() {
    const orgNameEl = document.getElementById('wl-org-name');
    const orgSubEl = document.getElementById('wl-org-subtitle');

    if (orgNameEl) orgNameEl.value = State.settings.schoolName || 'Device-Reserve';
    if (orgSubEl) orgSubEl.value = State.settings.department || 'Plataforma de Gerenciamento e Empréstimo de Equipamentos';
  },

  saveWhiteLabelSettings() {
    const orgName = document.getElementById('wl-org-name')?.value.trim() || 'Device-Reserve';
    const orgSub = document.getElementById('wl-org-subtitle')?.value.trim() || 'Plataforma de Gerenciamento e Empréstimo de Equipamentos';

    State.settings.schoolName = orgName;
    State.settings.department = orgSub;

    State.addLog('Identidade Institucional Atualizada', `Organização definida como "${orgName}".`, 'settings');
    State.saveSettings();
    window.app.applyWhiteLabelBranding();
    window.app.showToast('Identidade institucional aplicada com sucesso!', 'success');
  },

  populateTechTeamInputs() {
    const team = State.settings.techTeam || [];
    const t1 = team[0] || { name: 'Analista TI 01 (Suporte)', phone: '5511999990101', displayPhone: '(11) 99999-0101' };
    const t2 = team[1] || { name: 'Analista TI 02 (Infra)', phone: '5511999990202', displayPhone: '(11) 99999-0202' };

    const t1NameEl = document.getElementById('tech1-name');
    const t1PhoneEl = document.getElementById('tech1-phone');
    const t2NameEl = document.getElementById('tech2-name');
    const t2PhoneEl = document.getElementById('tech2-phone');
    const maskToggle = document.getElementById('demo-mask-phones-toggle');

    if (t1NameEl) t1NameEl.value = t1.name;
    if (t1PhoneEl) t1PhoneEl.value = t1.displayPhone || t1.phone;
    if (t2NameEl) t2NameEl.value = t2.name;
    if (t2PhoneEl) t2PhoneEl.value = t2.displayPhone || t2.phone;
    if (maskToggle) maskToggle.checked = !!State.settings.demoModeMaskPhones;
    this.populateWhiteLabelInputs();
  },

  saveTechTeamSettings() {
    const t1Name = document.getElementById('tech1-name')?.value.trim() || 'TI 1';
    const t1Raw = document.getElementById('tech1-phone')?.value.trim() || '(11) 99999-0101';
    const t2Name = document.getElementById('tech2-name')?.value.trim() || 'TI 2';
    const t2Raw = document.getElementById('tech2-phone')?.value.trim() || '(11) 99999-0202';
    const maskPhones = !!document.getElementById('demo-mask-phones-toggle')?.checked;

    const cleanPhone = (val) => {
      const digits = val.replace(/\D/g, '');
      if (!digits) return '';
      return digits.startsWith('55') ? digits : '55' + digits;
    };

    const existingT1 = (State.settings.techTeam && State.settings.techTeam[0]) || {};
    const existingT2 = (State.settings.techTeam && State.settings.techTeam[1]) || {};

    State.settings.techTeam = [
      { ...existingT1, id: 'tech1', name: t1Name, phone: cleanPhone(t1Raw), displayPhone: t1Raw },
      { ...existingT2, id: 'tech2', name: t2Name, phone: cleanPhone(t2Raw), displayPhone: t2Raw }
    ];
    State.settings.demoModeMaskPhones = maskPhones;

    State.addLog('Contatos TI Atualizados', `Contatos da equipe (${t1Name}, ${t2Name}) e modo privacidade salvos.`, 'settings');
    State.saveSettings();
    window.app.refreshAll();
    window.app.showToast('Contatos da Equipe de TI e preferências salvos!', 'success');
  },

  renderStats() {
    const metrics = Inventory.getDashboardMetrics();

    const pendingEl = document.getElementById('stat-pending-count');
    const inUseEl = document.getElementById('stat-inuse-count');
    const nbTotalEl = document.getElementById('stat-total-notebooks');
    const tbTotalEl = document.getElementById('stat-total-tablets');

    if (pendingEl) pendingEl.textContent = metrics.pendingCount;
    if (inUseEl) inUseEl.textContent = metrics.inUseCount;
    if (nbTotalEl) {
      nbTotalEl.textContent = `${metrics.availableNotebooksNow}/${metrics.totalNotebooks}`;
      const metaEl = nbTotalEl.parentElement?.querySelector('.stat-meta');
      if (metaEl) {
        metaEl.textContent = `${metrics.inUseNotebooksNow} em sala agora • Pico hoje: ${metrics.todayPeakNotebooks} res.`;
      }
    }
    if (tbTotalEl) {
      tbTotalEl.textContent = `${metrics.availableTabletsNow}/${metrics.totalTablets}`;
      const metaEl = tbTotalEl.parentElement?.querySelector('.stat-meta');
      if (metaEl) {
        metaEl.textContent = `${metrics.inUseTabletsNow} em sala agora • Pico hoje: ${metrics.todayPeakTablets} res.`;
      }
    }

    const badgePending = document.getElementById('pending-badge-counter');
    if (badgePending) {
      badgePending.textContent = metrics.pendingCount;
      badgePending.style.display = metrics.pendingCount > 0 ? 'inline-block' : 'none';
    }

    const maintBadge = document.getElementById('admin-maint-badge');
    if (maintBadge) {
      const totalMaint = (State.inventory?.notebooks?.maintenance || 0) + (State.inventory?.tablets?.maintenance || 0);
      maintBadge.textContent = totalMaint;
      maintBadge.style.display = totalMaint > 0 ? 'inline-block' : 'none';
    }
  },

  formatAdminDeviceBadge(req) {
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

  getTeacherWhatsAppUrl(req) {
    const nb = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tb = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);
    const deviceStr = nb > 0 && tb > 0 ? `${nb} Notebooks e ${tb} Tablets` : (nb > 0 ? `${nb} Notebooks` : `${tb} Tablets`);
    const formattedDate = req.date ? req.date.split('-').reverse().join('/') : '';
    const hours = req.periodLabels ? req.periodLabels.join(' • ') : (Array.isArray(req.periods) ? req.periods.join(', ') : '');

    let statusMsg = '';
    if (req.status === STATUS.APPROVED) {
      statusMsg = `✅ Sua reserva *#${req.id}* (${deviceStr}) para *${formattedDate}* (${hours}) foi *APROVADA* pela equipe de TI! Os equipamentos estarão separados para sua aula.`;
    } else if (req.status === STATUS.REJECTED) {
      statusMsg = `⚠️ Sobre sua solicitação *#${req.id}* para *${formattedDate}*: não conseguimos aprovar neste horário (${req.rejectionReason || 'indisponibilidade de estoque'}). Podemos verificar outro horário?`;
    } else if (req.status === STATUS.IN_USE) {
      statusMsg = `💻 Registro de entrega confirmado para a reserva *#${req.id}* (${deviceStr}). Boa aula!`;
    } else {
      statusMsg = `📋 Informamos que recebemos sua solicitação *#${req.id}* (${deviceStr}) para *${formattedDate}* (${hours}).`;
    }

    const text = encodeURIComponent(`Olá, *${req.teacherName}*! Tudo bem?\n\n${statusMsg}\n\n— *Equipe de TI (${State.settings.schoolName || 'Device-Reserve'})*`);
    const digits = (req.phone || '').replace(/\D/g, '');
    const phoneParam = digits ? (digits.startsWith('55') ? digits : '55' + digits) : '';
    return phoneParam ? `https://wa.me/${phoneParam}?text=${text}` : `https://api.whatsapp.com/send?text=${text}`;
  },

  renderAuditLogs(container) {
    let logs = State.logs || [];
    if (this.adminSearchQuery) {
      const q = this.adminSearchQuery;
      logs = logs.filter(l =>
        (l.actor || '').toLowerCase().includes(q) ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q)
      );
    }

    if (logs.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 3rem 1.5rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px dashed var(--border-color);">
          <h3 style="font-size: 1.1rem; font-weight: 700; color: var(--text-main);">Nenhum registro de auditoria ainda</h3>
          <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">Todas as ações da TI e dos professores aparecerão aqui.</p>
        </div>
      `;
      return;
    }

    let html = `
      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Data & Hora</th>
              <th>Responsável (Ator)</th>
              <th>Evento / Ação</th>
              <th>Detalhes da Operação</th>
            </tr>
          </thead>
          <tbody>
    `;

    logs.forEach(log => {
      const dt = new Date(log.timestamp);
      const formattedTime = dt.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });

      let badgeClass = 'badge-returned';
      if (log.category === 'approve' || log.category === 'approved') badgeClass = 'badge-approved';
      else if (log.category === 'handover' || log.category === 'in_use') badgeClass = 'badge-inuse';
      else if (log.category === 'rejected' || log.category === 'delete' || log.category === 'maintenance') badgeClass = 'badge-rejected';
      else if (log.category === 'request') badgeClass = 'badge-pending';

      html += `
        <tr>
          <td style="white-space: nowrap; font-size: 0.8rem; color: var(--text-muted); font-weight: 600;">
            🕒 ${formattedTime}
          </td>
          <td>
            <span style="font-weight: 700; font-size: 0.85rem; color: var(--text-main);">${log.actor}</span>
          </td>
          <td>
            <span class="badge ${badgeClass}">${log.action}</span>
          </td>
          <td style="font-size: 0.85rem; color: var(--text-muted);">
            ${log.details}
          </td>
        </tr>
      `;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;
  },

  renderAdminQueue() {
    const container = document.getElementById('admin-requests-container') || document.getElementById('admin-view-container');
    if (!container) return;

    if (this.adminFilterStatus === 'logs') {
      this.renderAuditLogs(container);
      return;
    }

    let list = State.requests;
    if (this.adminFilterStatus !== 'all') {
      list = list.filter(r => r.status === this.adminFilterStatus);
    }
    if (this.adminSearchQuery) {
      const q = this.adminSearchQuery;
      list = list.filter(r =>
        (r.teacherName || '').toLowerCase().includes(q) ||
        (r.id || '').toLowerCase().includes(q) ||
        (r.discipline || '').toLowerCase().includes(q) ||
        (r.gradeClass || '').toLowerCase().includes(q)
      );
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 3rem 1.5rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px dashed var(--border-color);">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--status-approved); margin-bottom: 0.75rem;">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>
          </svg>
          <h3 style="font-size: 1.1rem; font-weight: 700; color: var(--text-main);">Nenhum pedido nesta fila</h3>
          <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">Tudo em dia para o filtro selecionado.</p>
        </div>
      `;
      return;
    }

    let html = `
      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Pedido / Professor</th>
              <th>Aparelhos & Origem</th>
              <th>Data & Horários (07h às 18h)</th>
              <th>Status & Logística</th>
              <th style="text-align: right;">Ações de Gestão (ITSM)</th>
            </tr>
          </thead>
          <tbody>
    `;

    list.forEach(req => {
      const statusObj = STATUS_LABELS[req.status] || { label: req.status, class: 'badge-pending' };
      const formattedDate = req.date ? req.date.split('-').reverse().join('/') : 'N/A';

      html += `
        <tr>
          <td>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <strong style="color: var(--primary-600);">${req.id}</strong>
              <span style="font-size: 0.75rem; color: var(--text-muted);">${req.gradeClass}</span>
            </div>
            <div style="font-weight: 700; font-size: 0.95rem;">${req.teacherName}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${req.discipline}</div>
          </td>
          <td>
            ${this.formatAdminDeviceBadge(req)}
            ${req.cabinetUsed ? `<div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.25rem;">🗄️ <strong>${req.cabinetUsed}</strong></div>` : ''}
            ${req.isRecurring ? `<div style="font-size: 0.7rem; color: var(--status-pending); font-weight: 600; margin-top: 0.2rem;">🔄 Recorrente</div>` : ''}
          </td>
          <td>
            <div style="font-weight: 700; font-size: 0.85rem;">📅 ${formattedDate}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${req.periodLabels ? req.periodLabels.join(', ') : (Array.isArray(req.periods) ? req.periods.join(', ') : (req.period || 'Horário integral'))}</div>
          </td>
          <td>
            <span class="badge ${statusObj.class}">
              <span class="badge-dot"></span>
              ${statusObj.label}
            </span>
            ${req.approvedBy ? `<div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.25rem;">👤 Por: ${req.approvedBy}</div>` : ''}
            ${req.signatureDataUrl ? `<div style="font-size: 0.7rem; color: var(--status-approved); font-weight: 700; margin-top: 0.15rem;">✍️ Assinado Digitalmente</div>` : ''}
            ${req.pickupNotes ? `<div style="font-size: 0.7rem; color: var(--primary-600); margin-top: 0.15rem;">📤 ${req.pickupNotes}</div>` : ''}
            ${req.returnNotes ? `<div style="font-size: 0.7rem; color: var(--status-approved); margin-top: 0.15rem;">📥 ${req.returnNotes}</div>` : ''}
          </td>
          <td style="text-align: right;">
            <div style="display: flex; gap: 0.4rem; justify-content: flex-end; flex-wrap: wrap;">
              ${req.status === STATUS.PENDING ? `
                <button class="btn btn-success btn-sm" onclick="window.app.approveRequest('${req.id}')" title="Aprovar Empréstimo">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  Aprovar
                </button>
                <button class="btn btn-danger btn-sm" onclick="window.app.openRejectModal('${req.id}')" title="Recusar com Justificativa">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                  Recusar
                </button>
              ` : ''}

              ${req.status === STATUS.APPROVED ? `
                <button class="btn btn-primary btn-sm" onclick="window.app.openHandoverModal('${req.id}', 'pickup')" title="Abrir Checklist de Entrega Física">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>
                  Entregar (Checklist)
                </button>
              ` : ''}

              ${req.status === STATUS.IN_USE ? `
                <button class="btn btn-secondary btn-sm" style="color: var(--status-approved); border-color: var(--status-approved);" onclick="window.app.openHandoverModal('${req.id}', 'return')" title="Conferir Devolução e Integridade">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                  Receber Devolução
                </button>
              ` : ''}

              <a href="${this.getTeacherWhatsAppUrl(req)}" target="_blank" class="btn btn-whatsapp btn-sm" title="Avisar professor(a) no WhatsApp sobre o status">
                📲 Avisar Prof.
              </a>

              <button class="btn btn-secondary btn-sm" onclick="window.app.showRequestDetailsModal('${req.id}')" title="Ver Comprovante, QR Code e Termo">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              </button>

              <button class="btn btn-ghost btn-sm" style="color: var(--status-rejected); padding: 0.35rem 0.5rem;" onclick="window.app.deleteSingleRequest('${req.id}')" title="Excluir este pedido permanentemente">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;
  },

  renderInventorySettings() {
    window.app.switchTab('tab-settings');
  },

  saveInventorySettings(e) {
    window.app.saveInventoryForm(e);
  },

  exportJSON() {
    const data = {
      inventory: State.inventory,
      requests: State.requests,
      logs: State.logs,
      settings: State.settings,
      exportedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `device-reserve-backup-${formatDateISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    State.addLog('Backup Exportado', 'Arquivo JSON completo de backup baixado.', 'export');
    window.app.showToast('Backup JSON completo (com auditoria) exportado!', 'success');
  },

  importJSON(event) {
    const file = event.target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed.inventory && Array.isArray(parsed.requests)) {
          State.inventory = parsed.inventory;
          State.requests = parsed.requests;
          if (Array.isArray(parsed.logs)) State.logs = parsed.logs;
          if (parsed.settings) State.settings = { ...State.settings, ...parsed.settings };

          State.addLog('Backup Restaurado', `Arquivo "${file.name}" (${parsed.requests.length} reservas) restaurado com sucesso.`, 'system');
          State.saveInventory();
          State.saveRequests();
          State.saveSettings();
          window.app.refreshAll();
          window.app.showToast('Backup JSON restaurado com sucesso!', 'success');
        } else {
          window.app.showToast('Arquivo JSON inválido ou incompatível.', 'error');
        }
      } catch (err) {
        window.app.showToast('Erro ao ler o arquivo JSON.', 'error');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  },

  exportCSV() {
    const headers = ['ID', 'Professor', 'Email', 'Telefone', 'Disciplina', 'Turma', 'Notebooks', 'Tablets', 'Data', 'Horários', 'Status', 'AprovadoPor', 'Armario', 'Recorrente', 'CriadoEm'];
    const rows = State.requests.map(r => {
      const nb = r.notebooksQuantity !== undefined ? r.notebooksQuantity : (r.deviceType === 'notebooks' ? r.quantity : 0);
      const tb = r.tabletsQuantity !== undefined ? r.tabletsQuantity : (r.deviceType === 'tablets' ? r.quantity : 0);

      return [
        `"${r.id}"`,
        `"${r.teacherName}"`,
        `"${r.email}"`,
        `"${r.phone || ''}"`,
        `"${r.discipline}"`,
        `"${r.gradeClass}"`,
        nb,
        tb,
        `"${r.date}"`,
        `"${r.periodLabels ? r.periodLabels.join('; ') : (Array.isArray(r.periods) ? r.periods.join('; ') : (r.period || ''))}"`,
        `"${r.status}"`,
        `"${r.approvedBy || ''}"`,
        `"${r.cabinetUsed || ''}"`,
        r.isRecurring ? 'Sim' : 'Não',
        `"${r.createdAt}"`
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `device-reserve-relatorio-${formatDateISO(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    State.addLog('Relatório CSV Exportado', 'Planilha de empréstimos exportada para Excel.', 'export');
    window.app.showToast('Relatório CSV exportado com sucesso!', 'success');
  }
};
