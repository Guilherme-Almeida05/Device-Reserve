// Controlador principal da interface, navegação por perfil (TI 1, TI 2 e STI), modais e comprovante QR

import { State, STATUS, STATUS_LABELS } from './state.js';
import { Calendar } from './calendar.js';
import { Requests } from './requests.js';
import { Admin } from './admin.js';
import { Notifications } from './notifications.js';
import { Analytics } from './analytics.js';
import { Inventory } from './inventory.js';
import { SuperAdmin } from './superadmin.js';

class AppController {
  constructor() {
    this.currentRejectingId = null;
    this.currentHandoverId = null;
    this.currentHandoverMode = 'pickup'; // 'pickup' | 'return'
    this.pendingTargetTab = null;
    this.hasSignatureStroke = false;
    this.maintenanceMode = 'repair'; // 'repair' | 'send'
    this.cmdPaletteItems = [];
    this.cmdSelectedIndex = 0;
  }

  init() {
    State.init();
    this.renderTenantSelector();
    this.applyWhiteLabelBranding();
    this.setupThemeToggle();
    this.setupNavigation();
    Notifications.init();
    Calendar.init();
    Requests.init();
    Admin.init();
    Analytics.init();
    SuperAdmin.init();
    this.updateHeaderStock();
    this.populateInventoryFormInputs();
    Admin.populateTechTeamInputs();
    this.updateAdminHeaderStatus();
    this.setupModals();
    this.setupAdminAuth();
    this.setupHandoverForm();
    this.setupCommandPalette();
    this.setupGlobalSyncListeners();
    this.registerServiceWorker();
    console.log('Device-Reserve inicializado com sucesso.');
  }

  renderTenantSelector() {
    const userSelect = document.getElementById('admin-user-select');
    if (userSelect) {
      userSelect.innerHTML = `
        <option value="ti1">💻 TI 1</option>
        <option value="ti2">💻 TI 2</option>
        <option value="sti">💻 STI</option>
      `;
    }
  }

  switchTenant(tenantId) {
    if (!tenantId || !State.tenants[tenantId]) return;
    State.switchTenant(tenantId);
    const newUrl = `${window.location.pathname}?unidade=${encodeURIComponent(tenantId)}`;
    window.history.replaceState({ tenantId }, '', newUrl);
    this.renderTenantSelector();
    this.refreshAll();
    const unitName = State.tenants[tenantId]?.name || tenantId;
    this.showToast(`🔗 Acessando link da unidade: ${unitName}`, 'info');
  }

  switchTenantAndTab(tenantId, tabId) {
    if (tenantId && State.tenants[tenantId]) {
      State.switchTenant(tenantId);
      const newUrl = `${window.location.pathname}?unidade=${encodeURIComponent(tenantId)}`;
      window.history.replaceState({ tenantId }, '', newUrl);
      this.renderTenantSelector();
      this.refreshAll();
    }
    this.switchTab(tabId || 'tab-calendar');
    const unitName = State.tenants[tenantId]?.name || tenantId;
    this.showToast(`📍 Unidade ativa: ${unitName}`, 'info');
  }

  openTenantModal(tenantId = null) {
    const titleEl = document.getElementById('tenant-modal-title');
    const editIdEl = document.getElementById('tenant-edit-id');
    const nameEl = document.getElementById('tenant-name-input');
    const cityEl = document.getElementById('tenant-city-input');
    const slugEl = document.getElementById('tenant-slug-input');
    const pwdEl = document.getElementById('tenant-password-input');
    const nbTotalEl = document.getElementById('tenant-nb-total');
    const nbMaintEl = document.getElementById('tenant-nb-maint');
    const tbTotalEl = document.getElementById('tenant-tb-total');
    const tbMaintEl = document.getElementById('tenant-tb-maint');
    const t1NameEl = document.getElementById('tenant-tech1-name');
    const t1PhoneEl = document.getElementById('tenant-tech1-phone');
    const t2NameEl = document.getElementById('tenant-tech2-name');
    const t2PhoneEl = document.getElementById('tenant-tech2-phone');

    if (tenantId && State.tenants[tenantId]) {
      const t = State.tenants[tenantId];
      if (titleEl) titleEl.textContent = `✏️ Configurar Unidade: ${t.name}`;
      if (editIdEl) editIdEl.value = t.id;
      if (nameEl) nameEl.value = t.name || '';
      if (cityEl) cityEl.value = t.city || t.subtitle || '';
      if (slugEl) {
        slugEl.value = t.id;
        slugEl.disabled = true;
      }
      if (pwdEl) pwdEl.value = t.settings?.adminPassword || 'admin';
      if (nbTotalEl) nbTotalEl.value = t.inventory?.notebooks?.total ?? 25;
      if (nbMaintEl) nbMaintEl.value = t.inventory?.notebooks?.maintenance ?? 0;
      if (tbTotalEl) tbTotalEl.value = t.inventory?.tablets?.total ?? 20;
      if (tbMaintEl) tbMaintEl.value = t.inventory?.tablets?.maintenance ?? 0;

      const team = Array.isArray(t.settings?.techTeam) ? t.settings.techTeam : [];
      if (t1NameEl) t1NameEl.value = team[0]?.name || 'Analista TI 01';
      if (t1PhoneEl) t1PhoneEl.value = team[0]?.displayPhone || '(61) 99999-0101';
      if (t2NameEl) t2NameEl.value = team[1]?.name || 'Analista TI 02';
      if (t2PhoneEl) t2PhoneEl.value = team[1]?.displayPhone || '(61) 99999-0202';
    } else {
      if (titleEl) titleEl.textContent = '🏫 Cadastrar Nova Escola / Unidade';
      if (editIdEl) editIdEl.value = '';
      if (nameEl) nameEl.value = '';
      if (cityEl) cityEl.value = '';
      if (slugEl) {
        slugEl.value = '';
        slugEl.disabled = false;
      }
      if (pwdEl) pwdEl.value = 'admin';
      if (nbTotalEl) nbTotalEl.value = 25;
      if (nbMaintEl) nbMaintEl.value = 0;
      if (tbTotalEl) tbTotalEl.value = 20;
      if (tbMaintEl) tbMaintEl.value = 0;
      if (t1NameEl) t1NameEl.value = 'Analista TI 01 (Unidade)';
      if (t1PhoneEl) t1PhoneEl.value = '(61) 99999-0101';
      if (t2NameEl) t2NameEl.value = 'Analista TI 02 (Unidade)';
      if (t2PhoneEl) t2PhoneEl.value = '(61) 99999-0202';
    }

    this.openModal('tenant-modal');
  }

  submitTenantForm(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const editId = document.getElementById('tenant-edit-id')?.value.trim();
    const name = document.getElementById('tenant-name-input')?.value.trim();
    const city = document.getElementById('tenant-city-input')?.value.trim();
    const slug = document.getElementById('tenant-slug-input')?.value.trim();
    const adminPassword = document.getElementById('tenant-password-input')?.value.trim() || 'admin';
    const notebooksTotal = parseInt(document.getElementById('tenant-nb-total')?.value) || 0;
    const notebooksMaint = parseInt(document.getElementById('tenant-nb-maint')?.value) || 0;
    const tabletsTotal = parseInt(document.getElementById('tenant-tb-total')?.value) || 0;
    const tabletsMaint = parseInt(document.getElementById('tenant-tb-maint')?.value) || 0;
    const tech1Name = document.getElementById('tenant-tech1-name')?.value.trim() || 'Analista TI 01';
    const tech1Phone = document.getElementById('tenant-tech1-phone')?.value.trim() || '(61) 99999-0101';
    const tech2Name = document.getElementById('tenant-tech2-name')?.value.trim() || 'Analista TI 02';
    const tech2Phone = document.getElementById('tenant-tech2-phone')?.value.trim() || '(61) 99999-0202';

    if (!name) {
      this.showToast('Informe o nome da escola / unidade.', 'warning');
      return;
    }

    const savedId = State.createOrUpdateTenant({
      id: editId || slug || name,
      name,
      city: city || 'Unidade Escolar',
      subtitle: city || 'Gestão de Ativos & Empréstimos de TI',
      adminPassword,
      notebooksTotal,
      notebooksMaint,
      tabletsTotal,
      tabletsMaint,
      tech1Name,
      tech1Phone,
      tech2Name,
      tech2Phone
    });

    this.closeModal('tenant-modal');
    this.renderTenantSelector();
    this.refreshAll();
    this.showToast(`✅ Escola "${name}" (${savedId}) salva e sincronizada no Sistema Mãe!`, 'success');
  }

  deleteTenantUnit(tenantId) {
    if (!tenantId || tenantId === 'matriz') return;
    const unitName = State.tenants[tenantId]?.name || tenantId;
    if (confirm(`Deseja realmente remover a unidade "${unitName}" do Sistema Mãe?`)) {
      State.deleteTenant(tenantId);
      this.renderTenantSelector();
      this.refreshAll();
      this.showToast(`Unidade "${unitName}" removida.`, 'info');
    }
  }

  copyTenantLink(tenantId) {
    const url = `${window.location.origin}${window.location.pathname}?unidade=${encodeURIComponent(tenantId)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        this.showToast(`🔗 Link exclusivo da escola copiado: ${url}`, 'success');
      }).catch(() => {
        prompt('Copie o link direto desta escola:', url);
      });
    } else {
      prompt('Copie o link direto desta escola:', url);
    }
  }

  applyWhiteLabelBranding() {
    const orgName = State.settings.schoolName || 'Device-Reserve';
    const orgSub = State.settings.department || 'Plataforma de Gerenciamento e Empréstimo de Equipamentos';

    const hTitle = document.getElementById('header-brand-title');
    const hSub = document.getElementById('header-brand-subtitle');
    const fTitle = document.getElementById('footer-brand-title');
    const fSub = document.getElementById('footer-brand-subtitle');

    if (hTitle) hTitle.textContent = orgName;
    if (hSub) hSub.textContent = orgSub;
    if (fTitle) fTitle.textContent = orgName;
    if (fSub) fSub.textContent = orgSub;
    document.title = `${orgName} | ${orgSub}`;
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  setupThemeToggle() {
    const themeBtn = document.getElementById('theme-toggle-btn');
    this.updateThemeToggleUI();
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const newTheme = State.toggleTheme();
        this.updateThemeToggleUI();
        this.showToast(
          newTheme === 'dark' ? '🌙 Modo Escuro ativado!' : '☀️ Modo Claro ativado!',
          'info'
        );
      });
    }
  }

  updateThemeToggleUI() {
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (!themeBtn) return;
    const isDark = State.theme === 'dark';
    themeBtn.innerHTML = isDark
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
    themeBtn.title = isDark ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro';
  }

  setupNavigation() {
    const navButtons = document.querySelectorAll('.nav-tab-btn');
    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTabId = btn.dataset.tab;

        if ((targetTabId === 'tab-admin' || targetTabId === 'tab-settings' || targetTabId === 'tab-users') && !State.isAdmin) {
          this.pendingTargetTab = targetTabId;
          const userSelect = document.getElementById('admin-user-select');
          if (userSelect && (targetTabId === 'tab-settings' || targetTabId === 'tab-users')) {
            userSelect.value = 'sti';
          }
          this.openModal('admin-login-modal');
          return;
        }

        this.switchTab(targetTabId);
      });
    });
  }

  setupGlobalSyncListeners() {
    let lastKnownRequestIds = new Set((State.requests || []).map(r => r.id));

    window.addEventListener('device-reserve:state-updated', (e) => {
      const source = e.detail ? e.detail.source : null;

      const currentRequestIds = new Set((State.requests || []).map(r => r.id));
      const newlyAdded = (State.requests || []).filter(r => !lastKnownRequestIds.has(r.id) && r.status === 'pending');
      lastKnownRequestIds = currentRequestIds;

      if (newlyAdded.length > 0 && source !== 'local') {
        newlyAdded.forEach(req => Notifications.notifyNewRequest(req));
      }

      this.refreshAll();
    });
  }

  toggleAdminAuth() {
    if (State.isAdmin) {
      State.setAdminAuth(false);
      this.updateAdminHeaderStatus();
      this.switchTab('tab-calendar');
      this.showToast('Sessão encerrada. Você saiu do Painel TI.', 'info');
    } else {
      this.pendingTargetTab = 'tab-admin';
      this.openModal('admin-login-modal');
    }
  }

  enterDemoAdminMode() {
    const demoUser = State.adminUsers.find(u => u.id === 'demo') || {
      id: 'demo',
      username: 'demo',
      name: 'Visitante (Demo)',
      role: 'Visualização Portfólio'
    };
    State.setAdminAuth(true, demoUser);
    this.closeModal('admin-login-modal');
    this.updateAdminHeaderStatus();
    const targetTab = this.pendingTargetTab || 'tab-admin';
    this.pendingTargetTab = null;
    this.switchTab(targetTab);
    this.togglePortfolioTour(true);
    this.showToast('✨ Modo Demonstração ativado! Use o Tour Guiado no topo para explorar os diferenciais.', 'success');
  }

  setupAdminAuth() {
    const loginForm = document.getElementById('admin-login-form');
    const authBtn = document.getElementById('header-admin-auth-btn');

    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this.submitAdminLogin(e));
    }

    if (authBtn) {
      authBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggleAdminAuth();
      });
    }
  }

  updateAdminHeaderStatus() {
    const authBtn = document.getElementById('header-admin-auth-btn');
    const usersNavBtn = document.getElementById('nav-btn-users');
    const settingsNavBtn = document.getElementById('nav-btn-settings');
    const adminGotoSettingsBtn = document.getElementById('admin-btn-goto-settings');

    // Exclusive Super Admin (STI) UI elements (hidden from teachers and local unit techs)
    const showSuperControls = State.isAdmin && State.isSuperAdmin;
    if (usersNavBtn) {
      usersNavBtn.style.display = showSuperControls ? 'flex' : 'none';
    }
    if (settingsNavBtn) {
      settingsNavBtn.style.display = showSuperControls ? 'flex' : 'none';
    }
    if (adminGotoSettingsBtn) {
      adminGotoSettingsBtn.style.display = showSuperControls ? 'inline-flex' : 'none';
    }

    if (!authBtn) return;

    if (State.isAdmin) {
      const actorName = State.getAdminActorName();
      const rolePrefix = State.isSuperAdmin ? '👑 ' : '';
      authBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
        <span>${rolePrefix}${actorName} (Sair)</span>
      `;
      authBtn.className = 'btn btn-secondary btn-sm admin-logged';
    } else {
      authBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
        <span>Acesso TI</span>
      `;
      authBtn.className = 'btn btn-secondary btn-sm';
    }
  }

  switchTab(tabId) {
    // Guard Super Admin (STI) exclusive tabs
    if ((tabId === 'tab-settings' || tabId === 'tab-users') && (!State.isAdmin || !State.isSuperAdmin)) {
      this.showToast('Área exclusiva do usuário STI.', 'warning');
      return;
    }

    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === tabId);
    });

    if (tabId === 'tab-calendar') {
      Calendar.render();
    } else if (tabId === 'tab-tracking') {
      Requests.renderTrackingList();
    } else if (tabId === 'tab-admin') {
      Admin.renderAdminQueue();
      Admin.renderStats();
    } else if (tabId === 'tab-analytics') {
      Analytics.render();
    } else if (tabId === 'tab-request') {
      Requests.renderTimeSlotsForSelectedDate();
      Requests.updateLiveStockPreview();
    } else if (tabId === 'tab-users') {
      SuperAdmin.renderUsersManagement();
    } else if (tabId === 'tab-settings') {
      SuperAdmin.render();
      this.populateInventoryFormInputs();
      Admin.populateTechTeamInputs();
    }
  }

  openNewRequestTab(prefillData = null) {
    this.switchTab('tab-request');
    if (prefillData && prefillData.date) {
      Requests.selectDate(prefillData.date);
    }
  }

  populateInventoryFormInputs() {
    const inv = State.inventory;
    if (!inv) return;

    document.querySelectorAll('#inv-nb-total').forEach(el => el.value = inv.notebooks?.total ?? 30);
    document.querySelectorAll('#inv-nb-maint').forEach(el => el.value = inv.notebooks?.maintenance ?? 0);
    document.querySelectorAll('#inv-tb-total').forEach(el => el.value = inv.tablets?.total ?? 20);
    document.querySelectorAll('#inv-tb-maint').forEach(el => el.value = inv.tablets?.maintenance ?? 0);
  }

  saveInventoryForm(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const nbTotalInput = document.getElementById('inv-nb-total');
    const nbMaintInput = document.getElementById('inv-nb-maint');
    const tbTotalInput = document.getElementById('inv-tb-total');
    const tbMaintInput = document.getElementById('inv-tb-maint');

    const nbTotal = parseInt(nbTotalInput ? nbTotalInput.value : 30) || 0;
    const nbMaint = parseInt(nbMaintInput ? nbMaintInput.value : 0) || 0;
    const tbTotal = parseInt(tbTotalInput ? tbTotalInput.value : 20) || 0;
    const tbMaint = parseInt(tbMaintInput ? tbMaintInput.value : 0) || 0;

    State.inventory = {
      notebooks: {
        total: nbTotal,
        maintenance: nbMaint,
        available: Math.max(0, nbTotal - nbMaint),
        name: 'Notebooks',
        model: 'Portáteis'
      },
      tablets: {
        total: tbTotal,
        maintenance: tbMaint,
        available: Math.max(0, tbTotal - tbMaint),
        name: 'Tablets',
        model: 'Android / iPad'
      }
    };

    State.addLog(
      'Inventário Atualizado',
      `Estoque definido: ${nbTotal} Notebooks (${nbMaint} em manut.) e ${tbTotal} Tablets (${tbMaint} em manut.).`,
      'inventory'
    );
    State.saveInventory();
    this.refreshAll();
    this.populateInventoryFormInputs();
    this.showToast('Estoque atualizado e sincronizado com sucesso!', 'success');
  }

  updateHeaderStock() {
    const metrics = Inventory.getDashboardMetrics();
    const nbEl = document.getElementById('header-stock-nb');
    const tbEl = document.getElementById('header-stock-tb');
    const pillGroup = document.querySelector('.stock-pill-group');

    if (nbEl) {
      nbEl.textContent = metrics.availableNotebooksNow < metrics.totalNotebooks
        ? `${metrics.availableNotebooksNow}/${metrics.totalNotebooks} Notebooks`
        : `${metrics.totalNotebooks} Notebooks`;
    }
    if (tbEl) {
      tbEl.textContent = metrics.availableTabletsNow < metrics.totalTablets
        ? `${metrics.availableTabletsNow}/${metrics.totalTablets} Tablets`
        : `${metrics.totalTablets} Tablets`;
    }
    if (pillGroup) {
      pillGroup.title = `Disponíveis no pico: ${metrics.availableNotebooksNow}/${metrics.totalNotebooks} Notebooks e ${metrics.availableTabletsNow}/${metrics.totalTablets} Tablets (${metrics.inUseNotebooksNow} NB e ${metrics.inUseTabletsNow} TB em sala agora)`;
    }
  }

  refreshAll() {
    this.renderTenantSelector();
    this.applyWhiteLabelBranding();
    this.updateHeaderStock();
    this.populateInventoryFormInputs();
    Admin.populateTechTeamInputs();
    Calendar.render();
    Requests.renderMiniDatePicker();
    Requests.renderTimeSlotsForSelectedDate();
    Requests.updateLiveStockPreview();
    Requests.renderTrackingList();
    Admin.renderStats();
    Admin.renderAdminQueue();
    Analytics.render();
    SuperAdmin.render();
    SuperAdmin.renderUsersManagement();
  }

  // Toast Notification System
  showToast(message, type = 'info', title = null) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    } else if (type === 'error') {
      iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
    } else if (type === 'warning') {
      iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    } else {
      iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
    }

    toast.innerHTML = `
      <div class="toast-icon">${iconSvg}</div>
      <div class="toast-content">
        ${title ? `<div class="toast-title">${title}</div>` : ''}
        <div class="toast-message">${message}</div>
      </div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('hide');
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  setupModals() {
    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('.modal-close-btn, [data-close-modal]');
      if (closeBtn) {
        const modal = closeBtn.closest('.modal-backdrop');
        if (modal) this.closeModal(modal.id);
        return;
      }

      if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
        this.closeModal(e.target.id);
      }
    });

    const rejectForm = document.getElementById('reject-form');
    if (rejectForm) {
      rejectForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const reason = document.getElementById('reject-reason-input')?.value.trim();
        if (!reason) {
          this.showToast('Informe o motivo da recusa.', 'warning');
          return;
        }
        this.confirmRejection(this.currentRejectingId, reason);
      });
    }
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('open');
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('open');
  }

  // Helper: Format display phone (supports privacy masking for LinkedIn Demo)
  formatDisplayPhone(displayPhone) {
    if (!displayPhone) return '';
    if (State.settings.demoModeMaskPhones) {
      return displayPhone.replace(/(\d{4,5})-(\d{4})$/, '9****-$2');
    }
    return displayPhone;
  }

  // WhatsApp Direct Helper
  getWhatsAppUrlForRequest(phone, req) {
    const nb = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tb = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);

    let deviceStr = '';
    if (nb > 0 && tb > 0) deviceStr = `${nb} Notebooks e ${tb} Tablets`;
    else if (tb > 0) deviceStr = `${tb} Tablets`;
    else deviceStr = `${nb} Notebooks`;

    const formattedDate = req.date ? req.date.split('-').reverse().join('/') : '';
    const hours = req.periodLabels ? req.periodLabels.join(' • ') : (Array.isArray(req.periods) ? req.periods.join(', ') : (req.period || 'Horário integral'));

    const brandTitle = State.settings.schoolName || 'Device-Reserve';
    const text = encodeURIComponent(
      `*📋 ${brandTitle} - Solicitação de Equipamentos*\n\n` +
      `*Código da Reserva:* #${req.id}\n` +
      `*Solicitante / Professor(a):* ${req.teacherName}\n` +
      `*Disciplina / Turma:* ${req.discipline} (${req.gradeClass})\n` +
      `*Data de Uso:* ${formattedDate}\n` +
      `*Horários:* ${hours}\n` +
      `*Aparelhos:* ${deviceStr}\n` +
      (req.purpose ? `*Finalidade:* ${req.purpose}\n` : '') +
      (req.isRecurring ? `*Recorrência:* ${req.recurrentWeeks || 1} semanas\n` : '') +
      `\nOlá! Acabei de registrar esta reserva no sistema e gostaria de solicitar a liberação/separação dos aparelhos. Muito obrigado!`
    );

    const targetPhone = State.settings.demoModeMaskPhones ? '' : (phone || '');
    return targetPhone ? `https://wa.me/${targetPhone}?text=${text}` : `https://api.whatsapp.com/send?text=${text}`;
  }

  getTechTeamContacts() {
    const defaultTeam = [
      { id: 'tech1', name: 'TI 1', phone: '5511999990101', displayPhone: '(11) 99999-0101' },
      { id: 'tech2', name: 'TI 2', phone: '5511999990202', displayPhone: '(11) 99999-0202' }
    ];
    return Array.isArray(State.settings.techTeam) && State.settings.techTeam.length >= 2
      ? State.settings.techTeam
      : defaultTeam;
  }

  // Pos-Reserva: Modal de Envio para WhatsApp da TI
  showWhatsAppShareModal(req) {
    if (!req) return;

    const modalBody = document.getElementById('whatsapp-share-modal-body');
    const viewVoucherBtn = document.getElementById('whatsapp-share-view-voucher-btn');
    if (!modalBody) return;

    const nb = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tb = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);

    let deviceStr = '';
    if (nb > 0 && tb > 0) deviceStr = `<strong>${nb}x</strong> Notebooks + <strong>${tb}x</strong> Tablets`;
    else if (tb > 0) deviceStr = `<strong>${tb}x</strong> Tablets`;
    else deviceStr = `<strong>${nb}x</strong> Notebooks`;

    const formattedDate = req.date ? req.date.split('-').reverse().join('/') : '';
    const hours = req.periodLabels ? req.periodLabels.join(' • ') : (Array.isArray(req.periods) ? req.periods.join(', ') : (req.period || 'Horário integral'));

    const [tech1, tech2] = this.getTechTeamContacts();
    const urlTech1 = this.getWhatsAppUrlForRequest(tech1.phone, req);
    const urlTech2 = this.getWhatsAppUrlForRequest(tech2.phone, req);

    modalBody.innerHTML = `
      <div style="text-align: center; margin-bottom: 1.25rem;">
        <div style="display: inline-block; background: #dcfce7; color: #15803d; font-size: 0.75rem; font-weight: 800; padding: 0.25rem 0.75rem; border-radius: 9999px; text-transform: uppercase; margin-bottom: 0.5rem;">
          Pedido Gravado com Sucesso
        </div>
        <h2 style="font-size: 1.35rem; font-weight: 800; color: var(--text-main); margin: 0 0 0.25rem 0;">#${req.id} &bull; ${req.teacherName}</h2>
        <div style="font-size: 0.85rem; color: var(--text-muted);">${req.discipline} (${req.gradeClass})</div>
      </div>

      <!-- Resumo do Pedido -->
      <div style="background: var(--bg-card-subtle); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 0.875rem 1rem; margin-bottom: 1.25rem;">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; font-size: 0.85rem;">
          <div>
            <span style="color: var(--text-muted); font-size: 0.75rem; display: block;">Data de Utilização:</span>
            <strong>📅 ${formattedDate}</strong>
          </div>
          <div>
            <span style="color: var(--text-muted); font-size: 0.75rem; display: block;">Aparelhos:</span>
            <span style="color: var(--primary-500);">${deviceStr}</span>
          </div>
          <div style="grid-column: span 2;">
            <span style="color: var(--text-muted); font-size: 0.75rem; display: block;">Horários Escolhidos:</span>
            <strong>⏰ ${hours}</strong>
          </div>
        </div>
      </div>

      <!-- Alerta Explicativo -->
      <div style="background: rgba(22, 163, 74, 0.1); border: 1px solid rgba(22, 163, 74, 0.3); border-radius: var(--radius-md); padding: 0.875rem 1rem; margin-bottom: 1.25rem;">
        <div style="display: flex; align-items: flex-start; gap: 0.6rem;">
          <span style="font-size: 1.3rem; line-height: 1;">💬</span>
          <div>
            <strong style="color: var(--status-approved); font-size: 0.875rem; display: block; margin-bottom: 0.2rem;">
              Avise a equipe de TI no WhatsApp para agilizar a liberação!
            </strong>
            <p style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4; margin: 0;">
              Clique abaixo para encaminhar o resumo formatado da reserva diretamente para um dos analistas:
            </p>
          </div>
        </div>
      </div>

      <!-- Botões de Envio Direto -->
      <div style="display: flex; flex-direction: column; gap: 0.75rem;">
        <a href="${urlTech1}" target="_blank" class="btn btn-whatsapp" style="padding: 0.85rem 1rem; font-size: 0.925rem; justify-content: center; border-radius: var(--radius-md); text-decoration: none;">
          <span>📲 Enviar para <strong>${tech1.name}</strong> &bull; ${this.formatDisplayPhone(tech1.displayPhone)}</span>
        </a>

        <a href="${urlTech2}" target="_blank" class="btn btn-whatsapp" style="padding: 0.85rem 1rem; font-size: 0.925rem; justify-content: center; border-radius: var(--radius-md); text-decoration: none;">
          <span>📲 Enviar para <strong>${tech2.name}</strong> &bull; ${this.formatDisplayPhone(tech2.displayPhone)}</span>
        </a>
      </div>
    `;

    if (viewVoucherBtn) {
      viewVoucherBtn.onclick = () => {
        this.closeModal('whatsapp-share-modal');
        this.showRequestDetailsModal(req.id);
      };
    }

    this.openModal('whatsapp-share-modal');
  }

  showWhatsAppShareModalById(requestId) {
    const req = State.requests.find(r => r.id === requestId);
    if (req) {
      this.showWhatsAppShareModal(req);
    }
  }

  // Generate Deterministic SVG QR Code for Digital Voucher
  generateQrCodeSvg(codeText) {
    const size = 11;
    let hash = 2166136261;
    for (let i = 0; i < codeText.length; i++) {
      hash ^= codeText.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const isFinder = (r, c) => {
      const inTL = r < 3 && c < 3;
      const inTR = r < 3 && c >= size - 3;
      const inBL = r >= size - 3 && c < 3;
      return inTL || inTR || inBL;
    };

    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let filled = false;
        if (isFinder(r, c)) {
          filled = true;
        } else {
          const bitIdx = (r * size + c) % 31;
          filled = ((hash >> bitIdx) & 1) === 1 || ((r + c + hash) % 3 === 0);
        }
        if (filled) {
          rects += `<rect x="${c * 6 + 4}" y="${r * 6 + 4}" width="5" height="5" rx="1" fill="currentColor"/>`;
        }
      }
    }

    return `
      <svg width="74" height="74" viewBox="0 0 74 74" style="color: var(--text-main); border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-card); padding: 2px;">
        ${rects}
      </svg>
    `;
  }

  // Request Details & Printable Voucher Modal with QR Code & Responsibility Term
  showRequestDetailsModal(requestId) {
    const req = State.requests.find(r => r.id === requestId);
    if (!req) return;

    const modalBody = document.getElementById('details-modal-body');
    const modalFooter = document.getElementById('details-modal-footer');
    if (!modalBody) return;

    const statusObj = STATUS_LABELS[req.status] || { label: req.status, class: 'badge-pending' };
    const formattedDate = req.date.split('-').reverse().join('/');
    const createdDate = new Date(req.createdAt).toLocaleString('pt-BR');

    const nbQty = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tbQty = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);

    let deviceDisplay = '';
    if (nbQty > 0 && tbQty > 0) {
      deviceDisplay = `<strong>${nbQty}x</strong> Notebooks + <strong>${tbQty}x</strong> Tablets`;
    } else if (tbQty > 0) {
      deviceDisplay = `<strong>${tbQty}x</strong> Tablets`;
    } else {
      deviceDisplay = `<strong>${nbQty}x</strong> Notebooks`;
    }

    const qrSvg = this.generateQrCodeSvg(`${req.id}-${req.teacherName}-${req.date}`);

    modalBody.innerHTML = `
      <div id="printable-voucher">
        <div class="voucher-card">
          <div class="voucher-header">
            <div>
              <div style="font-size: 0.725rem; color: var(--primary-600); font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em;">
                💻 ${State.settings.schoolName || 'Device-Reserve'} &bull; Gestão de Ativos de TI
              </div>
              <h2 style="font-size: 1.25rem; font-weight: 800; color: var(--text-main); margin-top: 0.15rem;">
                Comprovante & Termo de Empréstimo #${req.id}
              </h2>
              <span class="badge ${statusObj.class}" style="margin-top: 0.4rem;">
                <span class="badge-dot"></span>
                ${statusObj.label}
              </span>
            </div>
            <div style="text-align: center;">
              ${qrSvg}
              <div style="font-size: 0.65rem; font-weight: 700; color: var(--text-muted); margin-top: 2px;">${req.id}</div>
            </div>
          </div>

          <div class="voucher-field-grid">
            <div class="voucher-field">
              <label>Professor(a) Responsável</label>
              <span>${req.teacherName}</span>
            </div>
            <div class="voucher-field">
              <label>Disciplina / Turma</label>
              <span>${req.discipline} (${req.gradeClass})</span>
            </div>
            <div class="voucher-field">
              <label>Equipamentos Solicitados</label>
              <div style="font-size: 0.95rem; color: var(--primary-600);">${deviceDisplay}</div>
            </div>
            <div class="voucher-field">
              <label>Origem / Armário</label>
              <span>${req.cabinetUsed || 'Definido na entrega pela TI'}</span>
            </div>
            <div class="voucher-field">
              <label>Data de Utilização</label>
              <span>📅 ${formattedDate}</span>
            </div>
            <div class="voucher-field">
              <label>Horários Solicitados (07h às 18h)</label>
              <span>${req.periodLabels ? req.periodLabels.join(' • ') : (Array.isArray(req.periods) ? req.periods.join(', ') : (req.period || 'Horário integral'))}</span>
            </div>
            <div class="voucher-field" style="grid-column: span 2;">
              <label>Objetivo Pedagógico / Finalidade</label>
              <div style="font-size: 0.85rem; color: var(--text-main); margin-top: 0.2rem; background: var(--bg-card-subtle); padding: 0.6rem; border-radius: var(--radius-sm);">
                ${req.purpose || 'Não especificado.'}
              </div>
            </div>
            ${req.pickupNotes || req.returnNotes ? `
              <div class="voucher-field" style="grid-column: span 2;">
                <label>Registro Técnico de Entrega / Devolução (ITSM)</label>
                <div style="font-size: 0.8rem; color: var(--text-muted); background: var(--bg-card-subtle); padding: 0.6rem; border-radius: var(--radius-sm);">
                  ${req.approvedBy ? `<div><strong>Responsável TI:</strong> ${req.approvedBy}</div>` : ''}
                  ${req.pickupNotes ? `<div>📤 <strong>Retirada:</strong> ${req.pickupNotes}</div>` : ''}
                  ${req.returnNotes ? `<div>📥 <strong>Devolução:</strong> ${req.returnNotes}</div>` : ''}
                </div>
              </div>
            ` : ''}
            ${req.rejectionReason ? `
              <div class="voucher-field" style="grid-column: span 2;">
                <label style="color: var(--status-rejected);">Motivo da Recusa (Coordenação/TI)</label>
                <div style="font-size: 0.875rem; color: var(--status-rejected); background: var(--status-rejected-bg); padding: 0.6rem; border-radius: var(--radius-sm); border: 1px solid var(--status-rejected-border);">
                  ${req.rejectionReason}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Termo de Responsabilidade e Assinatura para Impressão -->
          <div style="margin-top: 1.25rem; padding-top: 1rem; border-top: 1px dashed var(--border-color);">
            <div style="font-size: 0.725rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 0.4rem;">
              Termo de Responsabilidade & Conferência Física
            </div>
            <p style="font-size: 0.75rem; color: var(--text-muted); line-height: 1.4; margin-bottom: 1.25rem;">
              Declaro ter recebido os equipamentos acima descritos em perfeito estado de funcionamento e conservação, comprometendo-me a zelar pelo seu uso em sala de aula e devolvê-los ao setor de TI ao término do horário agendado.
            </p>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-top: 1.5rem; text-align: center; align-items: end;">
              <div>
                ${req.signatureDataUrl ? `
                  <div style="margin-bottom: 0.25rem;">
                    <img src="${req.signatureDataUrl}" alt="Assinatura Digital" style="max-height: 48px; max-width: 190px; display: block; margin: 0 auto;">
                    <span style="display: inline-block; font-size: 0.64rem; font-weight: 700; color: var(--status-approved);">✍️ Assinado digitalmente na retirada</span>
                  </div>
                ` : ''}
                <div style="border-top: 1px solid var(--text-light); padding-top: 0.35rem; font-size: 0.75rem; font-weight: 600; color: var(--text-main);">
                  Assinatura do(a) Professor(a)
                </div>
                <div style="font-size: 0.68rem; color: var(--text-muted);">${req.teacherName}</div>
              </div>
              <div>
                <div style="border-top: 1px solid var(--text-light); padding-top: 0.35rem; font-size: 0.75rem; font-weight: 600; color: var(--text-main);">
                  Visto da Equipe de TI (Entrega / Devolução)
                </div>
                <div style="font-size: 0.68rem; color: var(--text-muted);">${req.approvedBy || 'Suporte de TI'}</div>
              </div>
            </div>
          </div>

          <div style="margin-top: 1rem; padding-top: 0.6rem; border-top: 1px solid var(--border-color); font-size: 0.72rem; color: var(--text-light); display: flex; justify-content: space-between;">
            <span>Registrado em: ${createdDate}</span>
            ${req.isRecurring ? `<span style="color: var(--status-pending); font-weight: 700;">🔄 Pedido Recorrente</span>` : `<span>Autenticação Digital #${req.id}</span>`}
          </div>
        </div>
      </div>
    `;

    const [tech1, tech2] = this.getTechTeamContacts();
    const urlTech1 = this.getWhatsAppUrlForRequest(tech1.phone, req);
    const urlTech2 = this.getWhatsAppUrlForRequest(tech2.phone, req);

    if (modalFooter) {
      modalFooter.innerHTML = `
        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; justify-content: space-between; width: 100%;">
          <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
            <a href="${urlTech1}" target="_blank" class="btn btn-whatsapp btn-sm" title="Encaminhar reserva no WhatsApp">
              📲 ${tech1.name}
            </a>
            <a href="${urlTech2}" target="_blank" class="btn btn-whatsapp btn-sm" title="Encaminhar reserva no WhatsApp">
              📲 ${tech2.name}
            </a>
          </div>
          <div style="display: flex; gap: 0.5rem;">
            <button class="btn btn-secondary btn-sm" onclick="window.print()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
              Imprimir Termo / PDF
            </button>
            <button class="btn btn-primary btn-sm" data-close-modal>Fechar</button>
          </div>
        </div>
      `;
    }

    this.openModal('request-details-modal');
  }

  // ==========================================================================
  // ITSM HANDOVER & RETURN CHECKLIST MODAL
  // ==========================================================================
  openHandoverModal(requestId, mode = 'pickup') {
    const req = State.requests.find(r => r.id === requestId);
    if (!req) return;

    this.currentHandoverId = requestId;
    this.currentHandoverMode = mode;

    const titleEl = document.getElementById('handover-modal-title');
    const bodyEl = document.getElementById('handover-modal-body');
    const submitBtn = document.getElementById('handover-submit-btn');

    if (!bodyEl) return;

    const nbQty = req.notebooksQuantity !== undefined ? req.notebooksQuantity : (req.deviceType === 'notebooks' ? req.quantity : 0);
    const tbQty = req.tabletsQuantity !== undefined ? req.tabletsQuantity : (req.deviceType === 'tablets' ? req.quantity : 0);
    const deviceSummary = nbQty > 0 && tbQty > 0 ? `${nbQty} Notebooks + ${tbQty} Tablets` : (nbQty > 0 ? `${nbQty} Notebooks` : `${tbQty} Tablets`);

    if (mode === 'pickup') {
      if (titleEl) titleEl.innerHTML = `📤 Checklist de Entrega Física (#${req.id})`;
      if (submitBtn) {
        submitBtn.textContent = 'Confirmar Entrega ao Professor';
        submitBtn.className = 'btn btn-primary';
      }

      bodyEl.innerHTML = `
        <div style="background: var(--bg-card-subtle); padding: 0.85rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-color); margin-bottom: 1.1rem; font-size: 0.85rem;">
          <div><strong>Professor(a):</strong> ${req.teacherName} (${req.discipline} - ${req.gradeClass})</div>
          <div style="color: var(--primary-600); font-weight: 700; margin-top: 0.2rem;">💻 Equipamentos: ${deviceSummary}</div>
        </div>

        <div class="form-group">
          <label class="form-label">Armário / Carrinho de Origem</label>
          <select id="handover-cabinet-select" class="form-control">
            <option value="Armário 01 (Notebooks)">🗄️ Armário 01 (Notebooks)</option>
            <option value="Armário 02 (Notebooks)">🗄️ Armário 02 (Notebooks)</option>
            <option value="Carrinho 01 (Tablets)">🛒 Carrinho 01 (Tablets)</option>
            <option value="Armário 01 + Carrinho 01">🔄 Armário 01 + Carrinho 01 (Misto)</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Conferência Técnica de Saída (ITSM)</label>
          <div style="display: flex; flex-direction: column; gap: 0.55rem; background: var(--bg-card-subtle); padding: 0.85rem; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-pickup-charged" checked style="width: 16px; height: 16px; accent-color: var(--primary-600);">
              <span>Baterias revisadas e carregadas</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-pickup-chargers" checked style="width: 16px; height: 16px; accent-color: var(--primary-600);">
              <span>Fontes / carregadores e cabos entregues</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-pickup-intact" checked style="width: 16px; height: 16px; accent-color: var(--primary-600);">
              <span>Telas e carcaças íntegras na saída</span>
            </label>
          </div>
        </div>

        <div class="form-group">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.35rem;">
            <label class="form-label" style="margin-bottom: 0;">✍️ Assinatura Digital do(a) Professor(a) na Tela</label>
            <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.15rem 0.5rem; font-size: 0.72rem;" onclick="window.app.clearSignaturePad()">
              Limpar Assinatura
            </button>
          </div>
          <div class="signature-pad-wrapper">
            <canvas id="handover-signature-canvas" class="signature-canvas" width="440" height="115"></canvas>
          </div>
          <span class="form-hint">Assine com o dedo (celular/tablet) ou mouse para gravar no Comprovante Digital.</span>
        </div>

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label">Observações de Entrega (Opcional)</label>
          <input type="text" id="handover-notes-input" class="form-control" placeholder="Ex: Entregue em mãos, levou extensão elétrica...">
        </div>
      `;
      setTimeout(() => this.initSignaturePad(), 50);
    } else {
      if (titleEl) titleEl.innerHTML = `📥 Conferência de Devolução (#${req.id})`;
      if (submitBtn) {
        submitBtn.textContent = 'Concluir Devolução e Liberar Estoque';
        submitBtn.className = 'btn btn-success';
      }

      bodyEl.innerHTML = `
        <div style="background: var(--bg-card-subtle); padding: 0.85rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-color); margin-bottom: 1.1rem; font-size: 0.85rem;">
          <div><strong>Professor(a):</strong> ${req.teacherName} (${req.gradeClass})</div>
          <div style="color: var(--primary-600); font-weight: 700; margin-top: 0.2rem;">💻 Devolvendo: ${deviceSummary} ${req.cabinetUsed ? `(${req.cabinetUsed})` : ''}</div>
        </div>

        <div class="form-group">
          <label class="form-label">Checklist de Recebimento</label>
          <div style="display: flex; flex-direction: column; gap: 0.55rem; background: var(--bg-card-subtle); padding: 0.85rem; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-return-qty" checked style="width: 16px; height: 16px; accent-color: var(--status-approved);">
              <span>Quantidade total de aparelhos conferida</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-return-chargers" checked style="width: 16px; height: 16px; accent-color: var(--status-approved);">
              <span>Todos os carregadores/acessórios devolvidos</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer;">
              <input type="checkbox" id="chk-return-charging" checked style="width: 16px; height: 16px; accent-color: var(--status-approved);">
              <span>Reconectados às docas de recarga no armário</span>
            </label>
          </div>
        </div>

        <!-- Reportar Avaria / Enviar para Manutenção -->
        <div style="background: rgba(220, 38, 38, 0.06); border: 1px solid var(--status-rejected-border); border-radius: var(--radius-md); padding: 0.85rem; margin-bottom: 1rem;">
          <label style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 700; color: var(--status-rejected); cursor: pointer;">
            <input type="checkbox" id="chk-return-has-damage" style="width: 16px; height: 16px; accent-color: var(--status-rejected);" onchange="document.getElementById('damage-inputs-box').style.display = this.checked ? 'grid' : 'none'">
            <span>⚠️ Algum aparelho retornou com defeito ou avaria?</span>
          </label>
          <div id="damage-inputs-box" style="display: none; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 0.75rem;">
            <div>
              <label class="form-label" style="font-size: 0.75rem;">Notebooks p/ Manutenção</label>
              <input type="number" id="dmg-nb-count" class="form-control" min="0" max="30" value="0">
            </div>
            <div>
              <label class="form-label" style="font-size: 0.75rem;">Tablets p/ Manutenção</label>
              <input type="number" id="dmg-tb-count" class="form-control" min="0" max="20" value="0">
            </div>
          </div>
        </div>

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label">Observações na Devolução</label>
          <input type="text" id="handover-notes-input" class="form-control" placeholder="Ex: Tudo devolvido em perfeito estado.">
        </div>
      `;
    }

    this.openModal('handover-modal');
  }

  setupHandoverForm() {
    const form = document.getElementById('handover-form');
    if (!form) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const reqId = this.currentHandoverId;
      const mode = this.currentHandoverMode;
      if (!reqId) return;

      const timeNow = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const notes = document.getElementById('handover-notes-input')?.value.trim() || '';

      if (mode === 'pickup') {
        const cabinet = document.getElementById('handover-cabinet-select')?.value || 'Armário 01';
        const summaryNote = `Entregue às ${timeNow} (${cabinet})${notes ? ` - ${notes}` : ''}`;
        const canvas = document.getElementById('handover-signature-canvas');
        const signatureDataUrl = (this.hasSignatureStroke && canvas) ? canvas.toDataURL('image/png') : null;

        State.updateRequestStatus(reqId, STATUS.IN_USE, {
          cabinetUsed: cabinet,
          pickupNotes: summaryNote,
          ...(signatureDataUrl ? { signatureDataUrl } : {})
        });

        this.closeModal('handover-modal');
        this.refreshAll();
        this.showToast(`Equipamentos do pedido #${reqId} entregues${signatureDataUrl ? ' com assinatura digital' : ''}!`, 'success');
      } else {
        const hasDamage = document.getElementById('chk-return-has-damage')?.checked;
        const dmgNb = hasDamage ? (parseInt(document.getElementById('dmg-nb-count')?.value) || 0) : 0;
        const dmgTb = hasDamage ? (parseInt(document.getElementById('dmg-tb-count')?.value) || 0) : 0;

        let dmgSummary = '';
        if (dmgNb > 0 || dmgTb > 0) {
          if (State.inventory?.notebooks) {
            State.inventory.notebooks.maintenance = (State.inventory.notebooks.maintenance || 0) + dmgNb;
            State.inventory.notebooks.available = Math.max(0, State.inventory.notebooks.total - State.inventory.notebooks.maintenance);
          }
          if (State.inventory?.tablets) {
            State.inventory.tablets.maintenance = (State.inventory.tablets.maintenance || 0) + dmgTb;
            State.inventory.tablets.available = Math.max(0, State.inventory.tablets.total - State.inventory.tablets.maintenance);
          }
          State.saveInventory();
          dmgSummary = ` [Avaria registrada: ${dmgNb > 0 ? `${dmgNb} NB ` : ''}${dmgTb > 0 ? `${dmgTb} TB ` : ''}enviado(s) p/ manutenção]`;
          State.addLog(
            'Avaria / Manutenção Registrada',
            `Na devolução do pedido #${reqId}, ${dmgNb} Notebook(s) e ${dmgTb} Tablet(s) foram movidos para manutenção.`,
            'maintenance'
          );
        }

        const returnSummary = `Devolvido e conferido às ${timeNow}${notes ? ` - ${notes}` : ''}${dmgSummary}`;
        State.updateRequestStatus(reqId, STATUS.RETURNED, {
          returnNotes: returnSummary
        });

        this.closeModal('handover-modal');
        this.refreshAll();
        this.showToast(`Devolução #${reqId} concluída e estoque liberado!`, 'success');
      }
    });
  }

  deleteSingleRequest(requestId) {
    if (!this.hasUserPermission('canDelete')) {
      this.showToast('Seu perfil não possui permissão para excluir pedidos (restrito pelo STI).', 'warning');
      return;
    }
    if (confirm(`Deseja realmente excluir o pedido ${requestId} permanentemente?`)) {
      State.deleteRequest(requestId);
      this.refreshAll();
      this.showToast(`Pedido ${requestId} excluído com sucesso.`, 'info');
    }
  }

  // Clear & Reset Handlers
  clearAllRequests() {
    this.openModal('clear-confirm-modal');
  }

  confirmClearAll() {
    State.clearAllRequests();
    this.closeModal('clear-confirm-modal');
    this.refreshAll();
    this.showToast('Todas as reservas foram apagadas com sucesso! A agenda está 100% limpa.', 'success');
  }

  resetDemoData() {
    State.resetAllData();
    this.refreshAll();
    this.showToast('Dados de demonstração recarregados!', 'info');
  }

  exportCSV() {
    Admin.exportCSV();
  }

  exportJSON() {
    Admin.exportJSON();
  }

  saveStiUsersManagement(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const cleanPhone = (val) => {
      const digits = (val || '').replace(/\D/g, '');
      if (!digits) return '';
      return digits.startsWith('55') ? digits : '55' + digits;
    };

    const ti1Name = document.getElementById('sti-ti1-name')?.value.trim() || 'TI 1';
    const ti1Role = document.getElementById('sti-ti1-role')?.value.trim() || 'Suporte Operacional';
    const ti1Password = document.getElementById('sti-ti1-password')?.value.trim() || 'admin';
    const ti1Phone = document.getElementById('sti-ti1-phone')?.value.trim() || '(11) 99999-0101';
    const ti1Active = !!document.getElementById('sti-ti1-active')?.checked;
    const ti1PermApprove = !!document.getElementById('sti-ti1-perm-approve')?.checked;
    const ti1PermHandover = !!document.getElementById('sti-ti1-perm-handover')?.checked;
    const ti1PermDelete = !!document.getElementById('sti-ti1-perm-delete')?.checked;

    const ti2Name = document.getElementById('sti-ti2-name')?.value.trim() || 'TI 2';
    const ti2Role = document.getElementById('sti-ti2-role')?.value.trim() || 'Infraestrutura & Ativos';
    const ti2Password = document.getElementById('sti-ti2-password')?.value.trim() || 'admin';
    const ti2Phone = document.getElementById('sti-ti2-phone')?.value.trim() || '(11) 99999-0202';
    const ti2Active = !!document.getElementById('sti-ti2-active')?.checked;
    const ti2PermApprove = !!document.getElementById('sti-ti2-perm-approve')?.checked;
    const ti2PermHandover = !!document.getElementById('sti-ti2-perm-handover')?.checked;
    const ti2PermDelete = !!document.getElementById('sti-ti2-perm-delete')?.checked;

    State.settings.techTeam = [
      {
        id: 'tech1',
        name: ti1Name,
        role: ti1Role,
        password: ti1Password,
        active: ti1Active,
        phone: cleanPhone(ti1Phone),
        displayPhone: ti1Phone,
        permissions: {
          canApprove: ti1PermApprove,
          canHandover: ti1PermHandover,
          canDelete: ti1PermDelete
        }
      },
      {
        id: 'tech2',
        name: ti2Name,
        role: ti2Role,
        password: ti2Password,
        active: ti2Active,
        phone: cleanPhone(ti2Phone),
        displayPhone: ti2Phone,
        permissions: {
          canApprove: ti2PermApprove,
          canHandover: ti2PermHandover,
          canDelete: ti2PermDelete
        }
      }
    ];

    State.addLog(
      'Usuários TI Atualizados (STI)',
      `Credenciais e permissões de ${ti1Name} e ${ti2Name} atualizadas pelo STI.`,
      'auth'
    );
    State.saveSettings();
    this.renderTenantSelector();
    this.refreshAll();
    this.showToast(`✅ Credenciais e permissões de ${ti1Name} e ${ti2Name} salvas com sucesso!`, 'success');
  }

  saveStiMasterPassword(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const newMasterPwd = document.getElementById('sti-master-pwd-input')?.value.trim();
    if (!newMasterPwd || newMasterPwd.length < 4) {
      this.showToast('A senha Master STI deve ter pelo menos 4 caracteres.', 'warning');
      return;
    }
    State.settings.stiPassword = newMasterPwd;
    localStorage.setItem('devicereserve_sti_pwd', newMasterPwd);
    // Also propagate stiPassword to all tenants so STI login works with the new password on every unit
    Object.values(State.tenants || {}).forEach(unit => {
      if (unit && unit.settings) {
        unit.settings.stiPassword = newMasterPwd;
      }
    });
    State.addLog('Senha Master STI Alterada', 'Credencial Master do perfil STI foi atualizada e sincronizada.', 'auth');
    State.saveSettings();
    this.refreshAll();
    this.showToast('🔑 Nova senha do STI salva e sincronizada em todos os dispositivos!', 'success');
  }

  submitAdminLogin(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const pwdInput = document.getElementById('admin-password-input');
    const userSelect = document.getElementById('admin-user-select');
    const enteredPwd = pwdInput ? pwdInput.value.trim() : '';
    const selectedUserId = userSelect ? userSelect.value : 'ti1';

    const stiMasterPwd = State.settings.stiPassword || localStorage.getItem('devicereserve_sti_pwd') || 'Pow0945@';
    const isStiSelected = selectedUserId === 'sti';

    // 1. STI (Super TI) Login: strictly checks against the current active STI password
    if (enteredPwd === stiMasterPwd) {
      const superUser = {
        id: 'sti',
        username: 'sti',
        name: 'STI',
        role: 'Super TI (Governança Global)',
        isSuper: true,
        permissions: { canApprove: true, canHandover: true, canDelete: true }
      };
      State.setAdminAuth(true, superUser);
      this.closeModal('admin-login-modal');
      if (pwdInput) pwdInput.value = '';
      this.updateAdminHeaderStatus();
      const targetTab = this.pendingTargetTab || 'tab-users';
      this.pendingTargetTab = null;
      this.switchTab(targetTab);
      this.showToast('👑 Acesso STI (Super TI) liberado! Abas de Usuários e Governança ativas.', 'success');
      return;
    }

    // 2. Local Unit IT Login (TI 1 or TI 2) with individual password & active status check
    if (!isStiSelected) {
      const [t1, t2] = this.getTechTeamContacts();
      const targetProfile = selectedUserId === 'ti2' ? t2 : t1;
      const profilePwd = targetProfile?.password || State.settings.adminPassword || 'admin';

      if (targetProfile && targetProfile.active === false) {
        this.showToast(`🚫 O acesso do usuário ${targetProfile.name} está suspenso pelo STI.`, 'error');
        return;
      }

      if (enteredPwd === profilePwd) {
        const localUser = {
          id: selectedUserId,
          username: selectedUserId,
          name: targetProfile?.name || (selectedUserId === 'ti2' ? 'TI 2' : 'TI 1'),
          role: targetProfile?.role || 'Analista de TI da Unidade',
          isSuper: false,
          permissions: targetProfile?.permissions || { canApprove: true, canHandover: true, canDelete: true }
        };
        State.setAdminAuth(true, localUser);
        this.closeModal('admin-login-modal');
        if (pwdInput) pwdInput.value = '';
        this.updateAdminHeaderStatus();
        this.pendingTargetTab = null;
        this.switchTab('tab-admin');
        this.showToast(`Bem-vindo, ${localUser.name}! Acesso liberado.`, 'success');
        return;
      }
    }

    this.showToast('Credenciais inválidas para o perfil selecionado.', 'error');
  }

  hasUserPermission(permKey) {
    if (State.isSuperAdmin) return true;
    const perms = State.currentAdminUser?.permissions;
    if (!perms) return true;
    return perms[permKey] !== false;
  }

  // Admin Actions
  approveRequest(requestId) {
    if (!this.hasUserPermission('canApprove')) {
      this.showToast('Seu perfil não possui permissão para aprovar solicitações (restrito pelo STI).', 'warning');
      return;
    }
    State.updateRequestStatus(requestId, STATUS.APPROVED, {
      approvedBy: State.getAdminActorName()
    });
    this.refreshAll();
    this.showToast(`Solicitação #${requestId} aprovada com sucesso!`, 'success');
  }

  openRejectModal(requestId) {
    if (!this.hasUserPermission('canApprove')) {
      this.showToast('Seu perfil não possui permissão para recusar solicitações (restrito pelo STI).', 'warning');
      return;
    }
    this.currentRejectingId = requestId;
    const input = document.getElementById('reject-reason-input');
    if (input) input.value = '';
    this.openModal('reject-modal');
  }

  confirmRejection(requestId, reason) {
    State.updateRequestStatus(requestId, STATUS.REJECTED, {
      approvedBy: State.getAdminActorName(),
      rejectionReason: reason
    });
    this.closeModal('reject-modal');
    this.refreshAll();
    this.showToast(`Solicitação #${requestId} recusada.`, 'info');
  }

  markInUse(requestId) {
    if (!this.hasUserPermission('canHandover')) {
      this.showToast('Seu perfil não possui permissão para registrar entregas físicas (restrito pelo STI).', 'warning');
      return;
    }
    this.openHandoverModal(requestId, 'pickup');
  }

  markReturned(requestId) {
    if (!this.hasUserPermission('canHandover')) {
      this.showToast('Seu perfil não possui permissão para registrar devoluções (restrito pelo STI).', 'warning');
      return;
    }
    this.openHandoverModal(requestId, 'return');
  }

  // Quadro de Assinatura Digital (Canvas Touch & Mouse)
  initSignaturePad() {
    const canvas = document.getElementById('handover-signature-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    this.hasSignatureStroke = false;

    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) {
      canvas.width = Math.round(rect.width);
      canvas.height = 115;
    }

    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawing = false;

    const getPos = (evt) => {
      const r = canvas.getBoundingClientRect();
      const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
      const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
      return {
        x: clientX - r.left,
        y: clientY - r.top
      };
    };

    const startDraw = (evt) => {
      if (evt.cancelable) evt.preventDefault();
      drawing = true;
      this.hasSignatureStroke = true;
      const pos = getPos(evt);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };

    const moveDraw = (evt) => {
      if (!drawing) return;
      if (evt.cancelable) evt.preventDefault();
      const pos = getPos(evt);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };

    const endDraw = () => {
      drawing = false;
    };

    canvas.onmousedown = startDraw;
    canvas.onmousemove = moveDraw;
    window.addEventListener('mouseup', endDraw);

    canvas.ontouchstart = startDraw;
    canvas.ontouchmove = moveDraw;
    canvas.ontouchend = endDraw;
  }

  clearSignaturePad() {
    const canvas = document.getElementById('handover-signature-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.hasSignatureStroke = false;
  }

  // Fluxo ITSM de Manutenção & Alta de Equipamentos
  openMaintenanceModal(mode = null) {
    if (!this.hasUserPermission('canHandover')) {
      this.showToast('Seu perfil não possui permissão para movimentar estoque de manutenção.', 'warning');
      return;
    }

    const nbMaint = State.inventory?.notebooks?.maintenance || 0;
    const tbMaint = State.inventory?.tablets?.maintenance || 0;
    const nbAvail = Math.max(0, (State.inventory?.notebooks?.total || 0) - nbMaint);
    const tbAvail = Math.max(0, (State.inventory?.tablets?.total || 0) - tbMaint);

    if (mode) {
      this.maintenanceMode = mode;
    } else {
      this.maintenanceMode = (nbMaint > 0 || tbMaint > 0) ? 'repair' : 'send';
    }

    const bodyEl = document.getElementById('maintenance-modal-body');
    const submitBtn = document.getElementById('maintenance-submit-btn');
    if (!bodyEl) return;

    const isRepair = this.maintenanceMode === 'repair';
    if (submitBtn) {
      submitBtn.textContent = isRepair ? 'Concluir Reparo e Devolver ao Estoque' : 'Enviar para Manutenção';
      submitBtn.className = isRepair ? 'btn btn-success' : 'btn btn-danger';
    }

    bodyEl.innerHTML = `
      <div style="display: flex; gap: 0.5rem; margin-bottom: 1.1rem;">
        <button type="button" class="btn ${isRepair ? 'btn-primary' : 'btn-secondary'} btn-sm" style="flex: 1;" onclick="window.app.openMaintenanceModal('repair')">
          ✅ Dar Alta / Concluir Reparo (${nbMaint + tbMaint})
        </button>
        <button type="button" class="btn ${!isRepair ? 'btn-primary' : 'btn-secondary'} btn-sm" style="flex: 1;" onclick="window.app.openMaintenanceModal('send')">
          ⚠️ Registrar Nova Manutenção
        </button>
      </div>

      <div style="background: var(--bg-card-subtle); padding: 0.85rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-color); margin-bottom: 1.1rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; font-size: 0.82rem;">
        <div>
          <span style="color: var(--text-muted); display: block;">💻 Notebooks em Manutenção:</span>
          <strong style="font-size: 1rem; color: var(--notebook-color);">${nbMaint} unid.</strong>
          <span style="color: var(--text-light); font-size: 0.72rem;">(${nbAvail} disponíveis)</span>
        </div>
        <div>
          <span style="color: var(--text-muted); display: block;">📱 Tablets em Manutenção:</span>
          <strong style="font-size: 1rem; color: var(--tablet-color);">${tbMaint} unid.</strong>
          <span style="color: var(--text-light); font-size: 0.72rem;">(${tbAvail} disponíveis)</span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${isRepair ? 'Notebooks Reparados (Alta)' : 'Notebooks p/ Manutenção'}</label>
          <input type="number" id="maint-nb-qty" class="form-control" min="0" max="${isRepair ? nbMaint : nbAvail}" value="${isRepair && nbMaint > 0 ? 1 : 0}" required>
        </div>
        <div class="form-group">
          <label class="form-label">${isRepair ? 'Tablets Reparados (Alta)' : 'Tablets p/ Manutenção'}</label>
          <input type="number" id="maint-tb-qty" class="form-control" min="0" max="${isRepair ? tbMaint : tbAvail}" value="${isRepair && nbMaint === 0 && tbMaint > 0 ? 1 : 0}" required>
        </div>
      </div>

      <div class="form-group" style="margin-bottom: 0;">
        <label class="form-label">${isRepair ? 'Laudo Técnico / Reparo Executado' : 'Motivo da Manutenção / Defeito'}</label>
        <input type="text" id="maint-reason-input" class="form-control" placeholder="${isRepair ? 'Ex: Bateria trocada, sistema redefinido e testado OK' : 'Ex: Fonte com mau contato / atualização de imagem'}" required>
      </div>
    `;

    this.openModal('maintenance-modal');
  }

  submitMaintenanceForm(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const nbQty = Math.max(0, parseInt(document.getElementById('maint-nb-qty')?.value) || 0);
    const tbQty = Math.max(0, parseInt(document.getElementById('maint-tb-qty')?.value) || 0);
    const reason = document.getElementById('maint-reason-input')?.value.trim() || 'Procedimento técnico padrão';

    if (nbQty === 0 && tbQty === 0) {
      this.showToast('Informe pelo menos 1 equipamento para movimentar.', 'warning');
      return;
    }

    const inv = State.inventory;
    if (!inv) return;

    if (this.maintenanceMode === 'repair') {
      const curNbM = inv.notebooks?.maintenance || 0;
      const curTbM = inv.tablets?.maintenance || 0;
      if (nbQty > curNbM || tbQty > curTbM) {
        this.showToast('A quantidade informada excede o total atualmente em manutenção.', 'warning');
        return;
      }

      inv.notebooks.maintenance = Math.max(0, curNbM - nbQty);
      inv.notebooks.available = Math.max(0, inv.notebooks.total - inv.notebooks.maintenance);

      inv.tablets.maintenance = Math.max(0, curTbM - tbQty);
      inv.tablets.available = Math.max(0, inv.tablets.total - inv.tablets.maintenance);

      State.addLog(
        'Manutenção Concluída (Alta)',
        `Retorno ao estoque ativo: ${nbQty} Notebook(s) e ${tbQty} Tablet(s). Laudo: ${reason}.`,
        'approve'
      );
      State.saveInventory();
      this.closeModal('maintenance-modal');
      this.refreshAll();
      this.showToast(`✅ Reparo concluído! Aparelhos devolvidos ao estoque disponível.`, 'success');
    } else {
      const curNbM = inv.notebooks?.maintenance || 0;
      const curTbM = inv.tablets?.maintenance || 0;
      inv.notebooks.maintenance = Math.min(inv.notebooks.total, curNbM + nbQty);
      inv.notebooks.available = Math.max(0, inv.notebooks.total - inv.notebooks.maintenance);

      inv.tablets.maintenance = Math.min(inv.tablets.total, curTbM + tbQty);
      inv.tablets.available = Math.max(0, inv.tablets.total - inv.tablets.maintenance);

      State.addLog(
        'Envio para Manutenção',
        `Movidos para manutenção: ${nbQty} Notebook(s) e ${tbQty} Tablet(s). Motivo: ${reason}.`,
        'maintenance'
      );
      State.saveInventory();
      this.closeModal('maintenance-modal');
      this.refreshAll();
      this.showToast(`⚠️ Equipamentos registrados em manutenção.`, 'info');
    }
  }

  // Command Palette (Ctrl + K)
  setupCommandPalette() {
    const input = document.getElementById('cmd-palette-input');

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.openCommandPalette();
      }
    });

    if (input) {
      input.addEventListener('input', (e) => {
        this.cmdSelectedIndex = 0;
        this.renderCommandPaletteResults(e.target.value);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (this.cmdPaletteItems.length > 0) {
            this.cmdSelectedIndex = (this.cmdSelectedIndex + 1) % this.cmdPaletteItems.length;
            this.highlightCommandPaletteItem();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (this.cmdPaletteItems.length > 0) {
            this.cmdSelectedIndex = (this.cmdSelectedIndex - 1 + this.cmdPaletteItems.length) % this.cmdPaletteItems.length;
            this.highlightCommandPaletteItem();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          this.executeCommandPaletteItem(this.cmdSelectedIndex);
        }
      });
    }
  }

  openCommandPalette() {
    this.openModal('command-palette-modal');
    const input = document.getElementById('cmd-palette-input');
    if (input) {
      input.value = '';
      this.cmdSelectedIndex = 0;
      this.renderCommandPaletteResults('');
      setTimeout(() => input.focus(), 40);
    }
  }

  renderCommandPaletteResults(rawQuery = '') {
    const container = document.getElementById('cmd-palette-results');
    if (!container) return;

    const q = rawQuery.toLowerCase().trim();
    const actions = [
      { type: 'action', icon: '➕', title: 'Fazer Nova Solicitação de Equipamentos', sub: 'Abrir passo a passo de agendamento (07h às 18h)', run: () => this.switchTab('tab-request') },
      { type: 'action', icon: '📅', title: 'Ir para Visão Geral & Agenda', sub: 'Consultar ocupação diária e mensal', run: () => this.switchTab('tab-calendar') },
      { type: 'action', icon: '🛡️', title: 'Abrir Central ITSM (Fila da TI)', sub: 'Aprovar pedidos, registrar entrega com assinatura e devolução', run: () => State.isAdmin ? this.switchTab('tab-admin') : this.toggleAdminAuth() },
      { type: 'action', icon: '🔧', title: 'Gerenciar Manutenção & Reparos', sub: 'Dar alta em aparelhos consertados ou registrar defeito', run: () => State.isAdmin ? this.openMaintenanceModal() : this.toggleAdminAuth() },
      { type: 'action', icon: '📊', title: 'Abrir Painel BI & Analytics', sub: 'Mapa de calor por horário, saúde da frota e rankings', run: () => this.switchTab('tab-analytics') },
      { type: 'action', icon: '🌓', title: 'Alternar Tema Claro / Escuro', sub: 'Mudar aparência visual da plataforma', run: () => { State.toggleTheme(); this.updateThemeToggleUI(); } },
      { type: 'action', icon: '📥', title: 'Exportar Relatório Excel (CSV)', sub: 'Baixar planilha completa de reservas e auditoria', run: () => this.exportCSV() },
      { type: 'action', icon: '🎯', title: 'Iniciar Tour Guiado do Projeto', sub: 'Ativar barra de apresentação para visitantes do LinkedIn', run: () => this.togglePortfolioTour(true) }
    ];

    const filteredActions = actions.filter(a =>
      !q || a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)
    );

    const matchingReqs = (State.requests || []).filter(r =>
      !q ||
      (r.id || '').toLowerCase().includes(q) ||
      (r.teacherName || '').toLowerCase().includes(q) ||
      (r.discipline || '').toLowerCase().includes(q) ||
      (r.gradeClass || '').toLowerCase().includes(q)
    ).slice(0, 6).map(r => {
      const st = STATUS_LABELS[r.status]?.label || r.status;
      return {
        type: 'request',
        icon: '📄',
        title: `#${r.id} • ${r.teacherName}`,
        sub: `${r.discipline} (${r.gradeClass}) — ${r.date.split('-').reverse().join('/')} [${st}]`,
        run: () => this.showRequestDetailsModal(r.id)
      };
    });

    this.cmdPaletteItems = [...matchingReqs, ...filteredActions];

    if (this.cmdPaletteItems.length === 0) {
      container.innerHTML = `<div style="padding: 1.5rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">Nenhum resultado encontrado para "${rawQuery}".</div>`;
      return;
    }

    let idx = 0;
    let html = '';

    if (matchingReqs.length > 0) {
      html += `<div class="cmd-group-label">Reservas & Comprovantes Digitais</div>`;
      matchingReqs.forEach(item => {
        const curIdx = idx++;
        html += `
          <button type="button" class="cmd-result-item ${curIdx === this.cmdSelectedIndex ? 'active' : ''}" data-cmd-idx="${curIdx}" onclick="window.app.executeCommandPaletteItem(${curIdx})">
            <div>
              <div style="font-weight: 700; font-size: 0.86rem;">${item.icon} ${item.title}</div>
              <div style="font-size: 0.74rem; color: var(--text-muted);">${item.sub}</div>
            </div>
            <span style="font-size: 0.7rem; color: var(--primary-600); font-weight: 700;">Abrir Termo ↵</span>
          </button>
        `;
      });
    }

    if (filteredActions.length > 0) {
      html += `<div class="cmd-group-label">Comandos Rápidos do Sistema</div>`;
      filteredActions.forEach(item => {
        const curIdx = idx++;
        html += `
          <button type="button" class="cmd-result-item ${curIdx === this.cmdSelectedIndex ? 'active' : ''}" data-cmd-idx="${curIdx}" onclick="window.app.executeCommandPaletteItem(${curIdx})">
            <div>
              <div style="font-weight: 700; font-size: 0.86rem;">${item.icon} ${item.title}</div>
              <div style="font-size: 0.74rem; color: var(--text-muted);">${item.sub}</div>
            </div>
            <span style="font-size: 0.7rem; color: var(--text-light); font-weight: 700;">Executar ↵</span>
          </button>
        `;
      });
    }

    container.innerHTML = html;
  }

  highlightCommandPaletteItem() {
    document.querySelectorAll('#cmd-palette-results .cmd-result-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === this.cmdSelectedIndex);
      if (idx === this.cmdSelectedIndex) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  executeCommandPaletteItem(index) {
    const item = this.cmdPaletteItems[index];
    if (!item) return;
    this.closeModal('command-palette-modal');
    item.run();
  }

  // Tour Interativo para Visitantes / Recrutadores (LinkedIn)
  togglePortfolioTour(show = true) {
    const banner = document.getElementById('portfolio-tour-banner');
    if (banner) {
      banner.style.display = show ? 'block' : 'none';
    }
  }

  runTourStep(step) {
    if (step === 1) {
      this.switchTab('tab-calendar');
      const sampleReq = State.requests[0];
      if (sampleReq) {
        this.showRequestDetailsModal(sampleReq.id);
      }
      this.showToast('Passo 1: Veja o Comprovante Digital com QR Code e Assinatura!', 'info');
    } else if (step === 2) {
      this.switchTab('tab-request');
      this.showToast('Passo 2: Escolha horários das 07h às 18h e veja o cálculo de saldo ao vivo.', 'info');
    } else if (step === 3) {
      if (!State.isAdmin) {
        this.enterDemoAdminMode();
      } else {
        this.switchTab('tab-admin');
      }
      const approvedReq = State.requests.find(r => r.status === STATUS.APPROVED) || State.requests[0];
      if (approvedReq) {
        this.openHandoverModal(approvedReq.id, 'pickup');
      }
      this.showToast('Passo 3: Teste a Assinatura Digital na Tela dentro do Checklist ITSM!', 'info');
    } else if (step === 4) {
      this.switchTab('tab-analytics');
      this.showToast('Passo 4: Mapa de calor de demanda horária e indicadores executivos.', 'info');
    }
  }
}

window.app = new AppController();
window.State = State;
window.Notifications = Notifications;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => window.app.init());
} else {
  window.app.init();
}
