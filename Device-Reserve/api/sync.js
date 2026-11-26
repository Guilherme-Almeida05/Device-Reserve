// Endpoint serverless (/api/sync) para sincronização de estado e isolamento por unidade

import fs from 'fs';
import path from 'path';

const TMP_FILE = path.join('/tmp', 'device_reserve_sync_state.json');

let globalState = {
  tenants: {},
  inventory: null,
  requests: [],
  deletedIds: [],
  lastClearedAt: 0,
  logs: [],
  settings: {},
  timestamp: 0
};

function loadState() {
  try {
    if (fs.existsSync(TMP_FILE)) {
      const raw = fs.readFileSync(TMP_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        globalState = { ...globalState, ...parsed };
        if (!globalState.tenants || typeof globalState.tenants !== 'object') {
          globalState.tenants = {};
        }
      }
    }
  } catch (e) {
    // Ignore read errors in restricted environments
  }
  return globalState;
}

function saveState(state) {
  globalState = state;
  try {
    fs.writeFileSync(TMP_FILE, JSON.stringify(globalState), 'utf8');
  } catch (e) {
    // Ignore write errors if /tmp is unavailable
  }
}

function mergeRequests(existingList = [], incomingList = [], deletedIds = []) {
  const deletedSet = new Set(deletedIds || []);
  const map = new Map();

  existingList.forEach(req => {
    if (req && req.id && !deletedSet.has(req.id)) {
      map.set(req.id, req);
    }
  });

  incomingList.forEach(req => {
    if (!req || !req.id || deletedSet.has(req.id)) return;
    const current = map.get(req.id);
    if (!current) {
      map.set(req.id, req);
    } else {
      const tIn = new Date(req.updatedAt || req.createdAt || 0).getTime();
      const tCur = new Date(current.updatedAt || current.createdAt || 0).getTime();
      if (tIn >= tCur) {
        map.set(req.id, { ...current, ...req });
      }
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

function mergeLogs(existingLogs = [], incomingLogs = []) {
  const logMap = new Map();
  (existingLogs || []).forEach(l => { if (l && l.id) logMap.set(l.id, l); });
  (incomingLogs || []).forEach(l => { if (l && l.id) logMap.set(l.id, l); });
  return Array.from(logMap.values())
    .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
    .slice(0, 200);
}

function mergeTenantUnit(existingUnit = {}, incomingUnit = {}, action = 'SYNC', deletedId = null) {
  const unit = {
    id: incomingUnit.id || existingUnit.id || 'matriz',
    name: incomingUnit.name || existingUnit.name || 'Unidade Matriz',
    inventory: incomingUnit.inventory || existingUnit.inventory || null,
    requests: Array.isArray(existingUnit.requests) ? existingUnit.requests : [],
    deletedIds: Array.isArray(existingUnit.deletedIds) ? existingUnit.deletedIds : [],
    lastClearedAt: existingUnit.lastClearedAt || 0,
    logs: Array.isArray(existingUnit.logs) ? existingUnit.logs : [],
    settings: { ...(existingUnit.settings || {}), ...(incomingUnit.settings || {}) },
    lastSyncAt: Date.now()
  };

  if (action === 'CLEAR_ALL') {
    unit.requests = [];
    unit.deletedIds = [];
    unit.lastClearedAt = Date.now();
  } else if (action === 'RESET_DEMO') {
    unit.requests = Array.isArray(incomingUnit.requests) ? incomingUnit.requests : [];
    unit.deletedIds = [];
    unit.lastClearedAt = Date.now();
  } else if (action === 'DELETE_ONE' && deletedId) {
    if (!unit.deletedIds.includes(deletedId)) unit.deletedIds.push(deletedId);
    unit.requests = unit.requests.filter(r => r.id !== deletedId);
  } else if (Array.isArray(incomingUnit.requests)) {
    unit.requests = mergeRequests(unit.requests, incomingUnit.requests, unit.deletedIds);
  }

  if (Array.isArray(incomingUnit.logs) && incomingUnit.logs.length > 0) {
    unit.logs = mergeLogs(unit.logs, incomingUnit.logs);
  }

  return unit;
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const state = loadState();

  if (req.method === 'POST' || req.method === 'PUT') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (body) {
        const tenantId = body.tenantId || 'matriz';
        const action = body.action || 'SYNC';

        // 1. Merge incoming tenants dictionary if provided (e.g. Super Admin creating/updating units)
        if (body.tenants && typeof body.tenants === 'object') {
          Object.keys(body.tenants).forEach(tKey => {
            if (body.deletedTenantId && tKey === body.deletedTenantId) return;
            const incUnit = body.tenants[tKey];
            const exUnit = state.tenants[tKey] || {};
            const unitAction = tKey === tenantId ? action : 'SYNC';
            const unitDelId = tKey === tenantId ? body.deletedId : null;
            state.tenants[tKey] = mergeTenantUnit(exUnit, incUnit, unitAction, unitDelId);
          });
        }

        if (body.deletedTenantId && state.tenants[body.deletedTenantId]) {
          delete state.tenants[body.deletedTenantId];
        }

        // 2. Also update the active tenantId directly from top-level payload
        if (body.inventory && body.inventory.notebooks) {
          state.inventory = body.inventory;
          const exUnit = state.tenants[tenantId] || {};
          state.tenants[tenantId] = mergeTenantUnit(
            exUnit,
            {
              id: tenantId,
              name: (body.settings && body.settings.schoolName) || exUnit.name || 'Unidade Matriz',
              inventory: body.inventory,
              requests: body.requests,
              logs: body.logs,
              settings: body.settings
            },
            action,
            body.deletedId
          );
        }

        // Keep top-level fields synced for backward compatibility
        const activeUnit = state.tenants[tenantId];
        if (activeUnit) {
          state.inventory = activeUnit.inventory;
          state.requests = activeUnit.requests;
          state.deletedIds = activeUnit.deletedIds;
          state.lastClearedAt = activeUnit.lastClearedAt;
          state.logs = activeUnit.logs;
          state.settings = activeUnit.settings;
        }

        state.timestamp = Date.now();
        saveState(state);
      }
      return res.status(200).json({ success: true, data: state });
    } catch (e) {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
  }

  return res.status(200).json({ success: true, data: state });
}
