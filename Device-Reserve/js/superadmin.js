// Gestão exclusiva STI: controle de usuários (TI 1 e TI 2), links por unidade e visão consolidada

import { State, STATUS } from './state.js';
import { CloudSync } from './cloud-sync.js';

export const SuperAdmin = {
  init() {
    this.render();
    this.renderUsersManagement();
  },

  render() {
    const container = document.getElementById('superadmin-dashboard-container');
    if (!container) return;

    const tenants = State.tenants || {};
    const tenantList = Object.values(tenants);

    // Aggregate Global Network Metrics
    let totalUnits = tenantList.length;
    let globalNbTotal = 0;
    let globalNbMaint = 0;
    let globalTbTotal = 0;
    let globalTbMaint = 0;
    let globalPending = 0;
    let globalInUse = 0;
    let globalApproved = 0;
    let unitsWithAlerts = 0;

    const instabilities = [];
    const consolidatedLogs = [];

    tenantList.forEach(t => {
      const nbTotal = t.inventory?.notebooks?.total || 0;
      const nbMaint = t.inventory?.notebooks?.maintenance || 0;
      const tbTotal = t.inventory?.tablets?.total || 0;
      const tbMaint = t.inventory?.tablets?.maintenance || 0;

      globalNbTotal += nbTotal;
      globalNbMaint += nbMaint;
      globalTbTotal += tbTotal;
      globalTbMaint += tbMaint;

      const reqs = Array.isArray(t.requests) ? t.requests : [];
      const pendingCount = reqs.filter(r => r.status === STATUS.PENDING).length;
      const inUseCount = reqs.filter(r => r.status === STATUS.IN_USE).length;
      const approvedCount = reqs.filter(r => r.status === STATUS.APPROVED).length;

      globalPending += pendingCount;
      globalInUse += inUseCount;
      globalApproved += approvedCount;

      const totalMaint = nbMaint + tbMaint;
      if (totalMaint > 0 || pendingCount >= 3) {
        unitsWithAlerts++;
      }

      const normalizedLogs = (t.logs || []).slice(0, 8).map(log => ({
        ...log,
        tenantId: t.id,
        schoolName: t.name
      }));
      consolidatedLogs.push(...normalizedLogs);
    });

    consolidatedLogs.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

    container.innerHTML = `
      <!-- 1. RESUMO GERAL DAS UNIDADES -->
      <div class="stats-grid" style="margin-bottom: 1.5rem;">
        <div class="stat-card">
          <div class="stat-icon-wrapper blue">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M3 21h18"></path>
              <path d="M5 21V7l8-4v18"></path>
              <path d="M19 21V11l-6-4"></path>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${totalUnits}</div>
            <div class="stat-label">Unidades Cadastradas</div>
            <div class="stat-meta">Cada unidade possui seu próprio link</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper emerald">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
              <line x1="8" y1="21" x2="16" y2="21"></line>
              <line x1="12" y1="17" x2="12" y2="21"></line>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${(globalNbTotal - globalNbMaint) + (globalTbTotal - globalTbMaint)} <span style="font-size: 0.9rem; font-weight: 600; color: var(--text-muted);">/ ${globalNbTotal + globalTbTotal}</span></div>
            <div class="stat-label">Aparelhos Disponíveis</div>
            <div class="stat-meta">${globalNbTotal} Notebooks &bull; ${globalTbTotal} Tablets no total</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper amber">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${globalPending} <span style="font-size: 0.85rem; font-weight: 600; color: var(--primary-500);">(${globalInUse} em uso)</span></div>
            <div class="stat-label">Pedidos Pendentes</div>
            <div class="stat-meta">${globalApproved} aprovados aguardando retirada</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon-wrapper ${globalNbMaint + globalTbMaint > 0 ? 'purple' : 'emerald'}">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
            </svg>
          </div>
          <div class="stat-content">
            <div class="stat-value">${globalNbMaint + globalTbMaint}</div>
            <div class="stat-label">Aparelhos em Manutenção</div>
            <div class="stat-meta">${globalNbMaint} Notebook(s) &bull; ${globalTbMaint} Tablet(s) em reparo</div>
          </div>
        </div>
      </div>

      <!-- 2. UNIDADES GERENCIADAS E LINKS DE ACESSO -->
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <h2 style="font-size: 1.15rem; font-weight: 800; color: var(--text-main); margin: 0;">
            🏫 Unidades e Links de Acesso (${totalUnits})
          </h2>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin: 0.15rem 0 0 0;">
            Selecione uma unidade abaixo para visualizar sua agenda, atender a fila da TI ou copiar o link exclusivo para enviar aos professores.
          </p>
        </div>
      </div>

      <div class="tenant-cards-grid" style="margin-bottom: 1.75rem;">
        ${tenantList.map(t => {
          const isCurrent = t.id === State.currentTenantId;
          const nbTotal = t.inventory?.notebooks?.total || 0;
          const nbMaint = t.inventory?.notebooks?.maintenance || 0;
          const nbAvail = Math.max(0, nbTotal - nbMaint);

          const tbTotal = t.inventory?.tablets?.total || 0;
          const tbMaint = t.inventory?.tablets?.maintenance || 0;
          const tbAvail = Math.max(0, tbTotal - tbMaint);

          const reqs = Array.isArray(t.requests) ? t.requests : [];
          const pending = reqs.filter(r => r.status === STATUS.PENDING).length;
          const inUse = reqs.filter(r => r.status === STATUS.IN_USE).length;
          const approved = reqs.filter(r => r.status === STATUS.APPROVED).length;

          const totalMaint = nbMaint + tbMaint;
          const techTeam = Array.isArray(t.settings?.techTeam) ? t.settings.techTeam : [];
          const t1 = techTeam[0]?.name || 'Analista TI 01';
          const t2 = techTeam[1]?.name || 'Analista TI 02';
          const unitPwd = t.settings?.adminPassword || 'admin';

          return `
            <div class="tenant-unit-card ${isCurrent ? 'active-unit' : ''}">
              <div class="tenant-card-header">
                <div>
                  <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                    <h3 class="tenant-card-title">${t.name}</h3>
                    ${isCurrent ? `<span class="badge badge-inuse" style="font-size: 0.68rem;">📍 Selecionada Agora</span>` : ''}
                  </div>
                  <div class="tenant-card-subtitle">${t.city || t.subtitle || 'Unidade Escolar'} &bull; Código: <code>${t.id}</code></div>
                </div>
                <div>
                  ${totalMaint > 0
                    ? `<span class="badge badge-pending" title="${totalMaint} equipamento(s) em manutenção">⚠️ ${totalMaint} Manut.</span>`
                    : `<span class="badge badge-approved">🟢 100% Operacional</span>`
                  }
                </div>
              </div>

              <div class="tenant-card-metrics">
                <div class="tenant-metric-box">
                  <span class="tenant-metric-label">💻 Notebooks</span>
                  <strong class="tenant-metric-val" style="color: var(--notebook-color);">${nbAvail}/${nbTotal}</strong>
                  <span class="tenant-metric-sub">${nbMaint > 0 ? `${nbMaint} em manut.` : 'Todos ativos'}</span>
                </div>
                <div class="tenant-metric-box">
                  <span class="tenant-metric-label">📱 Tablets</span>
                  <strong class="tenant-metric-val" style="color: var(--tablet-color);">${tbAvail}/${tbTotal}</strong>
                  <span class="tenant-metric-sub">${tbMaint > 0 ? `${tbMaint} em manut.` : 'Todos ativos'}</span>
                </div>
                <div class="tenant-metric-box">
                  <span class="tenant-metric-label">⏳ Fila TI</span>
                  <strong class="tenant-metric-val" style="color: ${pending > 0 ? 'var(--status-pending)' : 'var(--text-main)'};">${pending}</strong>
                  <span class="tenant-metric-sub">${inUse} em sala / ${approved} aprov.</span>
                </div>
              </div>

              <div class="tenant-card-access-info">
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.4rem;">
                  <span>👨‍💻 <strong>Equipe Local:</strong> ${t1} &bull; ${t2}</span>
                  <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.15rem 0.45rem; font-size: 0.72rem; color: var(--primary-500);" onclick="window.app.copyTenantLink('${t.id}')" title="Copiar link direto desta unidade para enviar aos professores">
                    🔗 Copiar Link
                  </button>
                </div>
              </div>

              <div class="tenant-card-actions">
                <button class="btn btn-primary btn-sm" onclick="window.app.switchTenantAndTab('${t.id}', 'tab-calendar')">
                  📅 Ver Agenda
                </button>
                <button class="btn btn-secondary btn-sm" onclick="window.app.switchTenantAndTab('${t.id}', 'tab-admin')">
                  🛡️ Fila TI (${pending})
                </button>
                <button class="btn btn-secondary btn-sm" onclick="window.app.switchTenantAndTab('${t.id}', 'tab-users')" title="Gerenciar senhas e permissões de TI 1 e TI 2 desta unidade">
                  👥 Usuários
                </button>
                <button class="btn btn-secondary btn-sm" onclick="window.app.openTenantModal('${t.id}')" title="Editar Nome e Estoque desta Unidade">
                  ✏️ Editar
                </button>
                ${t.id !== 'matriz' ? `
                  <button class="btn btn-ghost btn-sm" style="color: var(--status-rejected);" onclick="window.app.deleteTenantUnit('${t.id}')" title="Remover Unidade">
                    🗑️
                  </button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- 4. AUDITORIA GLOBAL MULTI-UNIDADES -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title" style="font-size: 1rem;">
              🛡️ Trilha de Auditoria Consolidada (Todas as Escolas)
            </h2>
            <div class="card-subtitle">Últimos eventos operacionais, aprovações, manutenções e acessos registrados na rede.</div>
          </div>
        </div>
        <div class="card-body" style="padding: 0;">
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Horário</th>
                  <th>Unidade / Escola</th>
                  <th>Evento</th>
                  <th>Detalhes da Operação</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                ${consolidatedLogs.slice(0, 12).map(log => {
                  const dt = log.timestamp ? new Date(log.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
                  return `
                    <tr>
                      <td style="white-space: nowrap; font-size: 0.78rem; color: var(--text-muted);">${dt}</td>
                      <td><span class="badge badge-inuse" style="font-size: 0.7rem;">${log.schoolName}</span></td>
                      <td style="font-weight: 700; font-size: 0.82rem;">${log.action}</td>
                      <td style="font-size: 0.82rem; color: var(--text-muted);">${log.details}</td>
                      <td style="font-size: 0.78rem; font-weight: 600;">${log.actor || 'Sistema'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  renderUsersManagement() {
    const container = document.getElementById('sti-users-management-container');
    if (!container) return;

    const tenants = State.tenants || {};
    const tenantList = Object.values(tenants);
    const activeUnit = tenants[State.currentTenantId] || {};

    const defaultTeam = [
      {
        id: 'tech1',
        name: 'TI 1',
        role: 'Suporte Operacional',
        password: State.settings?.adminPassword || 'admin',
        active: true,
        phone: '5511999990101',
        displayPhone: '(11) 99999-0101',
        permissions: { canApprove: true, canHandover: true, canDelete: true }
      },
      {
        id: 'tech2',
        name: 'TI 2',
        role: 'Infraestrutura & Ativos',
        password: State.settings?.adminPassword || 'admin',
        active: true,
        phone: '5511999990202',
        displayPhone: '(11) 99999-0202',
        permissions: { canApprove: true, canHandover: true, canDelete: true }
      }
    ];

    const team = Array.isArray(State.settings?.techTeam) && State.settings.techTeam.length >= 2
      ? State.settings.techTeam
      : defaultTeam;

    const ti1 = { ...defaultTeam[0], ...team[0], permissions: { ...defaultTeam[0].permissions, ...(team[0]?.permissions || {}) } };
    const ti2 = { ...defaultTeam[1], ...team[1], permissions: { ...defaultTeam[1].permissions, ...(team[1]?.permissions || {}) } };

    const stiMasterPwd = State.settings?.stiPassword || localStorage.getItem('devicereserve_sti_pwd') || 'Pow0945@';

    // Filter recent auth/operation logs
    const authLogs = (State.logs || []).slice(0, 10);

    container.innerHTML = `
      <!-- Barra de Seleção de Unidade para Gerenciar TI 1 e TI 2 -->
      <div class="card" style="margin-bottom: 1.5rem; border-color: var(--primary-200);">
        <div class="card-body" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; padding: 1rem 1.25rem;">
          <div>
            <div style="font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: var(--primary-600); letter-spacing: 0.04em;">
              🏫 Unidade Selecionada para Gestão de Acessos
            </div>
            <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin-top: 0.15rem;">
              ${activeUnit.name || 'Device-Reserve (Unidade Matriz)'} <span style="font-size: 0.8rem; font-weight: 500; color: var(--text-muted);">(${State.currentTenantId})</span>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
            <label style="font-size: 0.82rem; font-weight: 700; color: var(--text-muted);">Alternar Unidade:</label>
            <select class="form-control" style="width: auto; min-width: 240px; font-weight: 700;" onchange="window.app.switchTenant(this.value)">
              ${tenantList.map(t => `<option value="${t.id}" ${t.id === State.currentTenantId ? 'selected' : ''}>${t.name} (?unidade=${t.id})</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- Cards de Configuração Individual: TI 1 e TI 2 -->
      <form id="sti-users-form" onsubmit="window.app.saveStiUsersManagement(event); return false;">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem;" class="settings-grid-layout">
          
          <!-- CARD USUÁRIO TI 1 -->
          <div class="card" style="border-top: 4px solid var(--notebook-color);">
            <div class="card-header" style="display: flex; align-items: center; justify-content: space-between;">
              <div>
                <h2 class="card-title" style="font-size: 1.05rem;">💻 Perfil de Usuário: TI 1</h2>
                <div class="card-subtitle">Credenciais, WhatsApp e permissões individuais do Analista 1</div>
              </div>
              <label style="display: inline-flex; align-items: center; gap: 0.4rem; cursor: pointer; font-size: 0.8rem; font-weight: 700; padding: 0.3rem 0.65rem; border-radius: 9999px; background: var(--bg-card-subtle); border: 1px solid var(--border-color);">
                <input type="checkbox" id="sti-ti1-active" ${ti1.active !== false ? 'checked' : ''} style="width: 15px; height: 15px; accent-color: var(--status-approved);">
                <span>Conta Ativa</span>
              </label>
            </div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Nome / Identificação</label>
                  <input type="text" id="sti-ti1-name" class="form-control" value="${ti1.name || 'TI 1'}" required>
                </div>
                <div class="form-group">
                  <label class="form-label">Cargo / Função</label>
                  <input type="text" id="sti-ti1-role" class="form-control" value="${ti1.role || 'Suporte Operacional'}">
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">🔑 Senha Exclusiva (TI 1)</label>
                  <div style="display: flex; gap: 0.4rem;">
                    <input type="text" id="sti-ti1-password" class="form-control" value="${ti1.password || 'admin'}" required>
                  </div>
                  <span class="form-hint">Senha usada ao entrar com o perfil TI 1.</span>
                </div>
                <div class="form-group">
                  <label class="form-label">📲 WhatsApp (TI 1)</label>
                  <input type="text" id="sti-ti1-phone" class="form-control" value="${ti1.displayPhone || '(11) 99999-0101'}">
                  <span class="form-hint">Recebe os alertas de reservas no WhatsApp.</span>
                </div>
              </div>

              <div style="background: var(--bg-card-subtle); padding: 0.85rem; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
                <div style="font-size: 0.78rem; font-weight: 800; color: var(--text-main); margin-bottom: 0.5rem;">
                  🛡️ Permissões Operacionais do TI 1
                </div>
                <div style="display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.82rem;">
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti1-perm-approve" ${ti1.permissions?.canApprove !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Aprovar e recusar solicitações de empréstimo</span>
                  </label>
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti1-perm-handover" ${ti1.permissions?.canHandover !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Registrar checklist de entrega, devolução e manutenção</span>
                  </label>
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti1-perm-delete" ${ti1.permissions?.canDelete !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Permitir excluir pedidos individuais da fila</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <!-- CARD USUÁRIO TI 2 -->
          <div class="card" style="border-top: 4px solid var(--tablet-color);">
            <div class="card-header" style="display: flex; align-items: center; justify-content: space-between;">
              <div>
                <h2 class="card-title" style="font-size: 1.05rem;">💻 Perfil de Usuário: TI 2</h2>
                <div class="card-subtitle">Credenciais, WhatsApp e permissões individuais do Analista 2</div>
              </div>
              <label style="display: inline-flex; align-items: center; gap: 0.4rem; cursor: pointer; font-size: 0.8rem; font-weight: 700; padding: 0.3rem 0.65rem; border-radius: 9999px; background: var(--bg-card-subtle); border: 1px solid var(--border-color);">
                <input type="checkbox" id="sti-ti2-active" ${ti2.active !== false ? 'checked' : ''} style="width: 15px; height: 15px; accent-color: var(--status-approved);">
                <span>Conta Ativa</span>
              </label>
            </div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Nome / Identificação</label>
                  <input type="text" id="sti-ti2-name" class="form-control" value="${ti2.name || 'TI 2'}" required>
                </div>
                <div class="form-group">
                  <label class="form-label">Cargo / Função</label>
                  <input type="text" id="sti-ti2-role" class="form-control" value="${ti2.role || 'Infraestrutura & Ativos'}">
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">🔑 Senha Exclusiva (TI 2)</label>
                  <div style="display: flex; gap: 0.4rem;">
                    <input type="text" id="sti-ti2-password" class="form-control" value="${ti2.password || 'admin'}" required>
                  </div>
                  <span class="form-hint">Senha usada ao entrar com o perfil TI 2.</span>
                </div>
                <div class="form-group">
                  <label class="form-label">📲 WhatsApp (TI 2)</label>
                  <input type="text" id="sti-ti2-phone" class="form-control" value="${ti2.displayPhone || '(11) 99999-0202'}">
                  <span class="form-hint">Recebe os alertas de reservas no WhatsApp.</span>
                </div>
              </div>

              <div style="background: var(--bg-card-subtle); padding: 0.85rem; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
                <div style="font-size: 0.78rem; font-weight: 800; color: var(--text-main); margin-bottom: 0.5rem;">
                  🛡️ Permissões Operacionais do TI 2
                </div>
                <div style="display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.82rem;">
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti2-perm-approve" ${ti2.permissions?.canApprove !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Aprovar e recusar solicitações de empréstimo</span>
                  </label>
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti2-perm-handover" ${ti2.permissions?.canHandover !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Registrar checklist de entrega, devolução e manutenção</span>
                  </label>
                  <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                    <input type="checkbox" id="sti-ti2-perm-delete" ${ti2.permissions?.canDelete !== false ? 'checked' : ''} style="accent-color: var(--primary-600);">
                    <span>Permitir excluir pedidos individuais da fila</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

        </div>

        <!-- Botão de Salvar Alterações de TI 1 e TI 2 -->
        <div class="card" style="margin-bottom: 1.5rem;">
          <div class="card-body" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; padding: 1rem 1.25rem;">
            <div style="font-size: 0.84rem; color: var(--text-muted);">
              💡 Ao clicar em salvar, as novas senhas, status de bloqueio, permissões e números de WhatsApp de <strong>TI 1</strong> e <strong>TI 2</strong> entram em vigor imediatamente nesta unidade.
            </div>
            <button type="submit" class="btn btn-primary">
              💾 Salvar Credenciais & Permissões (TI 1 e TI 2)
            </button>
          </div>
        </div>
      </form>

      <!-- Card Master STI + Auditoria de Acessos -->
      <div style="display: grid; grid-template-columns: 1fr 1.4fr; gap: 1.5rem;" class="settings-grid-layout">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title" style="font-size: 1rem;">👑 Credencial Master: STI (Super TI)</h2>
          </div>
          <form onsubmit="window.app.saveStiMasterPassword(event); return false;">
            <div class="card-body">
              <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.85rem;">
                Sua credencial <strong>STI</strong> possui acesso total a todas as unidades, criação de links e gerenciamento de TI 1 e TI 2.
              </p>
              <div class="form-group" style="margin-bottom: 0;">
                <label class="form-label">Senha Master STI Atual</label>
                <input type="text" id="sti-master-pwd-input" class="form-control" value="${stiMasterPwd}" required minlength="4">
              </div>
            </div>
            <div class="card-footer">
              <button type="submit" class="btn btn-secondary btn-sm">Atualizar Senha STI</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title" style="font-size: 1rem;">🕒 Últimas Atividades de Usuários (TI 1, TI 2 e STI)</h2>
          </div>
          <div class="card-body" style="padding: 0;">
            <div class="table-responsive">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Horário</th>
                    <th>Usuário</th>
                    <th>Ação</th>
                    <th>Detalhes</th>
                  </tr>
                </thead>
                <tbody>
                  ${authLogs.map(l => {
                    const dt = l.timestamp ? new Date(l.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
                    return `
                      <tr>
                        <td style="font-size: 0.76rem; color: var(--text-muted); white-space: nowrap;">${dt}</td>
                        <td><span class="badge badge-inuse" style="font-size: 0.7rem;">${l.actor || 'TI'}</span></td>
                        <td style="font-size: 0.8rem; font-weight: 700;">${l.action}</td>
                        <td style="font-size: 0.78rem; color: var(--text-muted);">${l.details}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  }
};

