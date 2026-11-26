// Sincronização em tempo real entre abas (BroadcastChannel) e dispositivos (/api/sync)

const BROADCAST_CHANNEL_NAME = 'device_reserve_channel';

class CloudSyncManager {
  constructor() {
    this.channel = null;
    this.listeners = [];
    this.isHydrating = false;
    this.lastLatencyMs = 14;
    this.lastSyncAt = Date.now();
    this.connectionStatus = 'online'; // 'online' | 'degraded' | 'offline'
  }

  init(onDataReceivedCallback) {
    if (onDataReceivedCallback) {
      this.listeners.push(onDataReceivedCallback);
    }

    // 1. Setup local tab synchronization via BroadcastChannel
    try {
      if ('BroadcastChannel' in window) {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          if (event.data && event.data.type === 'SYNC_STATE') {
            this.notifyListeners(event.data.payload, 'local_broadcast');
          }
        };
      }
    } catch (e) {
      console.warn('[CloudSync] BroadcastChannel unsupported:', e);
    }

    // 2. Initial fetch from cloud to ensure latest data on load
    this.pullLatestFromCloud();

    // 3. Mobile focus & tab re-activation listener (critical for smartphones)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.pullLatestFromCloud();
      }
    });

    window.addEventListener('focus', () => {
      this.pullLatestFromCloud();
    });

    // 4. Periodic polling backup (every 2.5 seconds for near-instant multi-device updates)
    setInterval(() => {
      this.pullLatestFromCloud();
    }, 2500);
  }

  notifyListeners(data, source) {
    this.listeners.forEach(cb => {
      try {
        cb(data, source);
      } catch (err) {
        console.error('[CloudSync] Listener error:', err);
      }
    });
  }

  async pullLatestFromCloud() {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/sync?t=' + Date.now(), {
        cache: 'no-store',
        headers: {
          'Accept': 'application/json',
          'Cache-Control': 'no-cache'
        }
      });
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      this.lastLatencyMs = elapsed;
      this.lastSyncAt = Date.now();
      this.connectionStatus = elapsed > 800 ? 'degraded' : 'online';

      if (res.ok) {
        const result = await res.json();
        if (result && result.data) {
          const payload = result.data;
          const hasRemoteTenants = payload.tenants && Object.keys(payload.tenants).length > 0;
          if (!payload.inventory && !hasRemoteTenants && window.State && window.State.inventory && !this.isHydrating) {
            this.isHydrating = true;
            await this.pushFullState({
              action: 'SYNC',
              tenantId: window.State.currentTenantId || 'matriz',
              tenants: window.State.tenants || {},
              inventory: window.State.inventory,
              requests: window.State.requests,
              logs: window.State.logs,
              settings: window.State.settings
            });
            this.isHydrating = false;
            return;
          }

          if (payload.inventory || hasRemoteTenants) {
            this.notifyListeners(payload, 'cloud_pull');
          }
        }
      }
    } catch (err) {
      this.connectionStatus = 'offline';
    }
  }

  async pushFullState(stateObj) {
    const timestamp = stateObj.timestamp || Date.now();
    const tenantId = stateObj.tenantId || (window.State ? window.State.currentTenantId : 'matriz') || 'matriz';

    const payload = {
      action: stateObj.action || 'SYNC',
      tenantId,
      deletedId: stateObj.deletedId || null,
      deletedTenantId: stateObj.deletedTenantId || null,
      tenants: stateObj.tenants || (window.State ? window.State.tenants : {}),
      inventory: stateObj.inventory,
      requests: stateObj.requests || [],
      logs: stateObj.logs || (window.State ? window.State.logs : []),
      settings: stateObj.settings || {},
      timestamp
    };

    if (this.channel) {
      try {
        this.channel.postMessage({ type: 'SYNC_STATE', payload });
      } catch (e) {}
    }

    const t0 = performance.now();
    try {
      const res = await fetch('/api/sync?t=' + Date.now(), {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      this.lastLatencyMs = Math.max(1, Math.round(performance.now() - t0));
      this.lastSyncAt = Date.now();
      this.connectionStatus = 'online';

      if (res.ok) {
        const result = await res.json();
        if (result && result.data) {
          this.notifyListeners(result.data, 'cloud_push_ack');
        }
      }
    } catch (err) {
      this.connectionStatus = 'offline';
    }
  }

  async pushRequests(requests, action = 'SYNC', deletedId = null) {
    const stateObj = {
      action,
      deletedId,
      tenantId: window.State ? window.State.currentTenantId : 'matriz',
      tenants: window.State ? window.State.tenants : {},
      inventory: window.State ? window.State.inventory : null,
      requests: requests,
      logs: window.State ? window.State.logs : [],
      settings: window.State ? window.State.settings : null
    };
    await this.pushFullState(stateObj);
  }

  async pushInventory(inventory) {
    const stateObj = {
      action: 'SYNC',
      tenantId: window.State ? window.State.currentTenantId : 'matriz',
      tenants: window.State ? window.State.tenants : {},
      inventory: inventory,
      requests: window.State ? window.State.requests : [],
      logs: window.State ? window.State.logs : [],
      settings: window.State ? window.State.settings : null
    };
    await this.pushFullState(stateObj);
  }
}

export const CloudSync = new CloudSyncManager();
