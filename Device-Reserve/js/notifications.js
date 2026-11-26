// Central de notificações internas, alertas sonoros via Web Audio API e Web Push

import { State, formatDateISO } from './state.js';

export const Notifications = {
  unreadCount: 0,
  notificationsList: [],

  init() {
    this.loadNotificationSettings();
    this.bindEvents();
    this.renderNotificationCenter();
  },

  loadNotificationSettings() {
    if (!State.settings.notifications) {
      State.settings.notifications = {
        browserPush: true,
        soundChime: true,
        whatsappNumber: '',
        notifyEmail: 'coordenacao@colegio.edu.br',
        notifyOnNewRequest: true,
        notifyOnStatusChange: true
      };
      State.saveSettings();
    }
  },

  bindEvents() {
    // Notification Bell Toggle
    const bellBtn = document.getElementById('notif-bell-btn');
    const dropdown = document.getElementById('notif-dropdown');

    if (bellBtn && dropdown) {
      bellBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dropdown.classList.contains('open');
        dropdown.classList.toggle('open', !isOpen);
        if (!isOpen) {
          this.markAllAsRead();
        }
      });

      document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target) && e.target !== bellBtn) {
          dropdown.classList.remove('open');
        }
      });
    }

    // Permission Request Button in Settings
    const reqPermBtn = document.getElementById('req-push-perm-btn');
    if (reqPermBtn) {
      reqPermBtn.addEventListener('click', () => this.requestBrowserPermission());
    }

    // Test Sound Button
    const testSoundBtn = document.getElementById('test-sound-btn');
    if (testSoundBtn) {
      testSoundBtn.addEventListener('click', () => {
        this.playChime();
        window.app.showToast('🔔 Som de notificação testado com sucesso!', 'info');
      });
    }

    // Save Notification Settings Form
    const notifForm = document.getElementById('notification-settings-form');
    if (notifForm) {
      notifForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveSettingsFromForm();
      });
    }
  },

  // Request Native Browser Desktop Notification Permission
  async requestBrowserPermission() {
    if (!('Notification' in window)) {
      window.app.showToast('Este navegador não suporta notificações de área de trabalho.', 'warning');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        window.app.showToast('Permissão concedida! Você receberá alertas na tela.', 'success');
        this.sendBrowserNotification('Device-Reserve Conectado', 'Você receberá alertas quando novas solicitações forem enviadas.');
      } else {
        window.app.showToast('Permissão para notificações foi negada.', 'warning');
      }
      this.updatePushPermissionUI();
    } catch (e) {
      console.error(e);
    }
  },

  updatePushPermissionUI() {
    const statusEl = document.getElementById('push-perm-status');
    if (!statusEl) return;

    if (!('Notification' in window)) {
      statusEl.textContent = 'Não suportado no navegador';
      statusEl.className = 'badge badge-rejected';
    } else if (Notification.permission === 'granted') {
      statusEl.textContent = 'Ativo (Permitido)';
      statusEl.className = 'badge badge-approved';
    } else if (Notification.permission === 'denied') {
      statusEl.textContent = 'Bloqueado no navegador';
      statusEl.className = 'badge badge-rejected';
    } else {
      statusEl.textContent = 'Pendente de autorização';
      statusEl.className = 'badge badge-pending';
    }
  },

  // Synthesize soft, elegant bell chime using Web Audio API (No audio assets required!)
  playChime() {
    if (!State.settings.notifications?.soundChime) return;

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;

      const ctx = new AudioContext();
      const now = ctx.currentTime;
      
      // Note 1 (High bell)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now); // A5
      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.6);

      // Note 2 (Higher harmony chime)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1318.51, now + 0.12); // E6
      gain2.gain.setValueAtTime(0.25, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.9);
    } catch (e) {
      console.warn('Audio chime could not play:', e);
    }
  },

  // Alerta Sonoro Duplo Exclusivo para TI
  playTiChime() {
    this.playChime();
    setTimeout(() => this.playChime(), 350);
  },

  // Send Native Desktop Notification
  sendBrowserNotification(title, body, icon = null) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!State.settings.notifications?.browserPush) return;

    try {
      const notification = new Notification(title, {
        body,
        icon: icon || 'https://cdn-icons-png.flaticon.com/512/3233/3233483.png',
        tag: 'device-reserve-alert'
      });

      notification.onclick = () => {
        window.focus();
        window.app.switchTab('tab-admin');
      };
    } catch (e) {
      console.warn('Browser notification error:', e);
    }
  },

  // Trigger when a new request is created or arrives via Cloud
  notifyNewRequest(request) {
    const nb = request.notebooksQuantity || 0;
    const tb = request.tabletsQuantity || 0;
    const deviceStr = nb > 0 && tb > 0 ? `${nb} Notebooks e ${tb} Tablets` : (nb > 0 ? `${nb} Notebooks` : `${tb} Tablets`);
    const formattedDate = request.date ? request.date.split('-').reverse().join('/') : '';

    const title = `🚨 [ALERTA TI] Nova Reserva: ${request.teacherName}`;
    const body = `${request.discipline} (${request.gradeClass}) solicitou ${deviceStr} para ${formattedDate}.`;

    // 1. Som de alerta exclusivo para TI
    this.playTiChime();

    // 2. Notificação Desktop de Área de Trabalho
    this.sendBrowserNotification(title, body);

    // 3. Adicionar à central interna
    this.addInAppNotification({
      id: 'NOTIF-' + Date.now(),
      title,
      body,
      requestId: request.id,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'new_request',
      requestData: request
    });

    // 4. Se a TI estiver logada, exibir o Banner de Alerta Exclusivo no topo
    this.showTiExclusiveBanner(request, deviceStr, formattedDate);
  },

  showTiExclusiveBanner(request, deviceStr, formattedDate) {
    let bannerContainer = document.getElementById('ti-alert-banner-container');
    if (!bannerContainer) {
      bannerContainer = document.createElement('div');
      bannerContainer.id = 'ti-alert-banner-container';
      bannerContainer.style.cssText = `
        position: fixed;
        top: 80px;
        right: 20px;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-width: 420px;
        width: calc(100% - 40px);
      `;
      document.body.appendChild(bannerContainer);
    }

    const banner = document.createElement('div');
    banner.className = 'ti-alert-card';
    banner.style.cssText = `
      background: #1e1b4b;
      color: #ffffff;
      padding: 1rem 1.25rem;
      border-radius: 12px;
      box-shadow: 0 10px 25px -5px rgba(30, 27, 75, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.3);
      border-left: 5px solid #6366f1;
      animation: slideInRight 0.3s ease-out;
    `;

    banner.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
        <span style="background: #4338ca; color: #e0e7ff; font-size: 0.7rem; font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 6px; text-transform: uppercase;">
          🚨 NOVO PEDIDO PENDENTE (TI)
        </span>
        <button style="background: none; border: none; color: #a5b4fc; cursor: pointer; font-size: 1.1rem; line-height: 1;" onclick="this.parentElement.parentElement.remove()">✕</button>
      </div>
      <div style="font-weight: 700; font-size: 1rem; color: #ffffff; margin-bottom: 0.25rem;">
        ${request.teacherName}
      </div>
      <div style="font-size: 0.85rem; color: #c7d2fe; margin-bottom: 0.75rem; line-height: 1.4;">
        📚 <strong>${request.discipline}</strong> (${request.gradeClass})<br>
        💻 <strong>${deviceStr}</strong> em 📅 <strong>${formattedDate}</strong>
      </div>
      <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
        <button class="btn btn-sm" style="background: #4f46e5; color: white; border: none; padding: 0.4rem 0.75rem; font-size: 0.8rem;" onclick="window.app.approveRequest('${request.id}'); this.parentElement.parentElement.remove();">
          ✓ Aprovar Agora
        </button>
        <button class="btn btn-sm" style="background: rgba(255,255,255,0.15); color: white; border: none; padding: 0.4rem 0.75rem; font-size: 0.8rem;" onclick="window.app.switchTab('tab-admin'); this.parentElement.parentElement.remove();">
          Ver no Painel
        </button>
      </div>
    `;

    bannerContainer.appendChild(banner);

    // Auto-remove banner after 12 seconds if unclicked
    setTimeout(() => {
      if (banner.parentNode) {
        banner.remove();
      }
    }, 12000);
  },

  addInAppNotification(notifObj) {
    this.notificationsList.unshift(notifObj);
    this.unreadCount++;
    this.renderNotificationCenter();
  },

  markAllAsRead() {
    this.unreadCount = 0;
    this.notificationsList.forEach(n => n.read = true);
    this.renderNotificationCenter();
  },

  renderNotificationCenter() {
    const badgeEl = document.getElementById('notif-badge-count');
    const listEl = document.getElementById('notif-items-list');

    if (badgeEl) {
      badgeEl.textContent = this.unreadCount;
      badgeEl.style.display = this.unreadCount > 0 ? 'flex' : 'none';
    }

    if (listEl) {
      if (this.notificationsList.length === 0) {
        listEl.innerHTML = `
          <div style="padding: 1.5rem; text-align: center; color: var(--text-light); font-size: 0.8rem;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-bottom: 0.35rem; opacity: 0.6;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
            <div>Nenhuma notificação recente</div>
          </div>
        `;
        return;
      }

      listEl.innerHTML = this.notificationsList.slice(0, 10).map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}" onclick="window.app.showRequestDetailsModal('${n.requestId}')">
          <div class="notif-item-header">
            <strong>${n.title}</strong>
            <span class="notif-time">${new Date(n.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div class="notif-body">${n.body}</div>
          ${n.requestData ? `
            <div style="margin-top: 0.4rem; display: flex; gap: 0.4rem;">
              <a href="${this.generateWhatsAppUrl(n.requestData)}" target="_blank" class="btn btn-secondary btn-sm" style="font-size: 0.7rem; padding: 0.2rem 0.5rem;" onclick="event.stopPropagation();">
                💬 Encaminhar WhatsApp
              </a>
            </div>
          ` : ''}
        </div>
      `).join('');
    }
  },

  // Generate formatted WhatsApp message URL
  generateWhatsAppUrl(request) {
    const nb = request.notebooksQuantity || 0;
    const tb = request.tabletsQuantity || 0;
    const deviceStr = nb > 0 && tb > 0 ? `${nb} Notebooks e ${tb} Tablets` : (nb > 0 ? `${nb} Notebooks` : `${tb} Tablets`);
    const dateFormatted = (request && request.date) ? request.date.split('-').reverse().join('/') : '';
    const hours = request.periodLabels ? request.periodLabels.join(', ') : (Array.isArray(request.periods) ? request.periods.join(', ') : (request.period || 'Horário integral'));

    const brandName = State.settings.schoolName || 'Device-Reserve';
    const text = encodeURIComponent(
      `*🔔 [${brandName}] Nova Solicitação de Equipamentos*\n\n` +
      `*Solicitante / Professor(a):* ${request.teacherName}\n` +
      `*Disciplina / Setor:* ${request.discipline} (${request.gradeClass})\n` +
      `*Aparelhos:* ${deviceStr}\n` +
      `*Data de Uso:* ${dateFormatted}\n` +
      `*Horários:* ${hours}\n` +
      `*Finalidade:* ${request.purpose || 'Atividade institucional'}\n` +
      `*Código do Pedido:* ${request.id}\n\n` +
      `Acesse o painel para aprovar ou consultar.`
    );

    const targetPhone = State.settings.notifications?.whatsappNumber?.replace(/\D/g, '') || '';
    if (targetPhone) {
      return `https://wa.me/55${targetPhone}?text=${text}`;
    }
    return `https://api.whatsapp.com/send?text=${text}`;
  },

  saveSettingsFromForm() {
    const sound = document.getElementById('notif-sound-toggle')?.checked;
    const push = document.getElementById('notif-push-toggle')?.checked;
    const phone = document.getElementById('notif-phone-input')?.value.trim();
    const email = document.getElementById('notif-email-input')?.value.trim();

    State.settings.notifications = {
      ...State.settings.notifications,
      soundChime: sound,
      browserPush: push,
      whatsappNumber: phone,
      notifyEmail: email
    };

    State.saveSettings();
    window.app.showToast('Configurações de alerta salvas com sucesso!', 'success');
  }
};
