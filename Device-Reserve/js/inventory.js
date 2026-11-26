// Cálculo de disponibilidade por faixa horária, prevenção de conflitos e métricas de ocupação

import { State, STATUS, SCHOOL_PERIODS, formatDateISO } from './state.js';

export const Inventory = {
  // Get maximum active capacity for device type (Total - Maintenance)
  getTotalCapacity(deviceType) {
    const inv = State.inventory;
    if (!inv) return deviceType === 'notebooks' ? 30 : 20;
    if (deviceType === 'notebooks') {
      const nb = inv.notebooks || { total: 30, maintenance: 0 };
      const total = nb.total !== undefined ? Number(nb.total) : 30;
      const maint = nb.maintenance !== undefined ? Number(nb.maintenance) : 0;
      return Math.max(0, total - maint);
    } else if (deviceType === 'tablets') {
      const tb = inv.tablets || { total: 20, maintenance: 0 };
      const total = tb.total !== undefined ? Number(tb.total) : 20;
      const maint = tb.maintenance !== undefined ? Number(tb.maintenance) : 0;
      return Math.max(0, total - maint);
    }
    return 0;
  },

  // Helper to extract notebooks and tablets quantities from a request object
  getRequestDeviceCounts(req) {
    let nbQty = 0;
    let tbQty = 0;

    if (req.notebooksQuantity !== undefined || req.tabletsQuantity !== undefined) {
      nbQty = Number(req.notebooksQuantity || 0);
      tbQty = Number(req.tabletsQuantity || 0);
    } else {
      if (req.deviceType === 'notebooks') nbQty = Number(req.quantity || 0);
      else if (req.deviceType === 'tablets') tbQty = Number(req.quantity || 0);
      else if (req.deviceType === 'both') {
        nbQty = Number(req.notebooksQuantity || 0);
        tbQty = Number(req.tabletsQuantity || 0);
      }
    }
    return { nbQty, tbQty };
  },

  // Calculate device usage for a specific date and period
  // Active reservations (PENDING, APPROVED, IN_USE) all deduct from available slot stock in real time.
  // RETURNED and REJECTED requests release the stock back to the slot.
  getSlotUsage(dateStr, periodId, deviceType = null) {
    const confirmedStatuses = [STATUS.APPROVED, STATUS.IN_USE];
    const pendingStatuses = [STATUS.PENDING];

    const matchingRequests = (State.requests || []).filter(req => {
      if (req.date !== dateStr) return false;
      if (!Array.isArray(req.periods) || !req.periods.includes(periodId)) return false;
      return true;
    });

    const totalNb = this.getTotalCapacity('notebooks');
    const totalTb = this.getTotalCapacity('tablets');

    const result = {
      notebooks: {
        total: totalNb,
        confirmed: 0,
        pending: 0,
        allocated: 0,
        available: totalNb,
        requests: []
      },
      tablets: {
        total: totalTb,
        confirmed: 0,
        pending: 0,
        allocated: 0,
        available: totalTb,
        requests: []
      }
    };

    matchingRequests.forEach(req => {
      const { nbQty, tbQty } = this.getRequestDeviceCounts(req);

      if (nbQty > 0) {
        result.notebooks.requests.push(req);
        if (confirmedStatuses.includes(req.status)) {
          result.notebooks.confirmed += nbQty;
          result.notebooks.allocated += nbQty;
        } else if (pendingStatuses.includes(req.status)) {
          result.notebooks.pending += nbQty;
          result.notebooks.allocated += nbQty;
        }
      }

      if (tbQty > 0) {
        result.tablets.requests.push(req);
        if (confirmedStatuses.includes(req.status)) {
          result.tablets.confirmed += tbQty;
          result.tablets.allocated += tbQty;
        } else if (pendingStatuses.includes(req.status)) {
          result.tablets.pending += tbQty;
          result.tablets.allocated += tbQty;
        }
      }
    });

    result.notebooks.available = Math.max(0, result.notebooks.total - result.notebooks.allocated);
    result.tablets.available = Math.max(0, result.tablets.total - result.tablets.allocated);

    if (deviceType) {
      return result[deviceType];
    }
    return result;
  },

  // Get minimum remaining stock across all periods of a specific reservation
  getRemainingForRequestSlots(req) {
    const periods = Array.isArray(req.periods) && req.periods.length > 0 ? req.periods : ['h07'];
    let minNbAvail = this.getTotalCapacity('notebooks');
    let minTbAvail = this.getTotalCapacity('tablets');
    let maxNbUsed = 0;
    let maxTbUsed = 0;

    periods.forEach(pId => {
      const usage = this.getSlotUsage(req.date, pId);
      if (usage.notebooks.available < minNbAvail) minNbAvail = usage.notebooks.available;
      if (usage.tablets.available < minTbAvail) minTbAvail = usage.tablets.available;
      if (usage.notebooks.allocated > maxNbUsed) maxNbUsed = usage.notebooks.allocated;
      if (usage.tablets.allocated > maxTbUsed) maxTbUsed = usage.tablets.allocated;
    });

    return {
      nbAvailable: minNbAvail,
      nbAllocated: maxNbUsed,
      nbTotal: this.getTotalCapacity('notebooks'),
      tbAvailable: minTbAvail,
      tbAllocated: maxTbUsed,
      tbTotal: this.getTotalCapacity('tablets')
    };
  },

  // Check availability across multiple periods on a date for both notebooks and tablets
  checkAvailabilityForBooking(dateStr, periodIds, reqNbQty = 0, reqTbQty = 0) {
    const totalNbCap = this.getTotalCapacity('notebooks');
    const totalTbCap = this.getTotalCapacity('tablets');

    const conflicts = [];
    let minNbAvailable = totalNbCap;
    let minTbAvailable = totalTbCap;

    periodIds.forEach(pId => {
      const periodObj = SCHOOL_PERIODS.find(p => p.id === pId);
      const usage = this.getSlotUsage(dateStr, pId);

      if (usage.notebooks.available < minNbAvailable) minNbAvailable = usage.notebooks.available;
      if (usage.tablets.available < minTbAvailable) minTbAvailable = usage.tablets.available;

      if (reqNbQty > 0 && usage.notebooks.available < reqNbQty) {
        conflicts.push({
          periodId: pId,
          periodLabel: periodObj ? periodObj.label : pId,
          device: 'Notebooks',
          available: usage.notebooks.available,
          requested: reqNbQty
        });
      }

      if (reqTbQty > 0 && usage.tablets.available < reqTbQty) {
        conflicts.push({
          periodId: pId,
          periodLabel: periodObj ? periodObj.label : pId,
          device: 'Tablets',
          available: usage.tablets.available,
          requested: reqTbQty
        });
      }
    });

    const isAvailable = conflicts.length === 0;

    return {
      isAvailable,
      minNbAvailable,
      minTbAvailable,
      totalNbCap,
      totalTbCap,
      conflicts
    };
  },

  // Get daily summary for all periods on a date
  getDaySummary(dateStr) {
    const notebookCap = this.getTotalCapacity('notebooks');
    const tabletCap = this.getTotalCapacity('tablets');

    let maxNbAllocated = 0;
    let maxTbAllocated = 0;
    let totalDayRequests = 0;

    SCHOOL_PERIODS.forEach(period => {
      const usage = this.getSlotUsage(dateStr, period.id);
      if (usage.notebooks.allocated > maxNbAllocated) maxNbAllocated = usage.notebooks.allocated;
      if (usage.tablets.allocated > maxTbAllocated) maxTbAllocated = usage.tablets.allocated;
      totalDayRequests += usage.notebooks.requests.length + usage.tablets.requests.length;
    });

    return {
      date: dateStr,
      notebooks: {
        total: notebookCap,
        peakAllocated: maxNbAllocated,
        minAvailable: Math.max(0, notebookCap - maxNbAllocated)
      },
      tablets: {
        total: tabletCap,
        peakAllocated: maxTbAllocated,
        minAvailable: Math.max(0, tabletCap - maxTbAllocated)
      },
      totalRequests: totalDayRequests
    };
  },

  // Global Dashboard Metrics (Real-time Fleet & Active Reservations)
  getDashboardMetrics() {
    const today = formatDateISO(new Date());
    const requests = State.requests || [];

    const totalNotebooks = this.getTotalCapacity('notebooks');
    const totalTablets = this.getTotalCapacity('tablets');

    const activeStatuses = [STATUS.PENDING, STATUS.APPROVED, STATUS.IN_USE];
    const activeRequests = requests.filter(r => activeStatuses.includes(r.status));

    const pendingCount = requests.filter(r => r.status === STATUS.PENDING).length;
    const approvedCount = requests.filter(r => r.status === STATUS.APPROVED).length;
    const inUseRequests = requests.filter(r => r.status === STATUS.IN_USE);
    const inUseCount = inUseRequests.length;

    // Devices physically in classrooms right now (STATUS.IN_USE)
    let inUseNotebooksNow = 0;
    let inUseTabletsNow = 0;
    inUseRequests.forEach(r => {
      const { nbQty, tbQty } = this.getRequestDeviceCounts(r);
      inUseNotebooksNow += nbQty;
      inUseTabletsNow += tbQty;
    });

    // Peak devices committed today across all periods (PENDING + APPROVED + IN_USE)
    const todaySummary = this.getDaySummary(today);

    // If there are no requests specifically on today's date, check peak across active requests so demo/future bookings also reflect
    let peakCommittedNb = todaySummary.notebooks.peakAllocated;
    let peakCommittedTb = todaySummary.tablets.peakAllocated;

    if (peakCommittedNb === 0 && peakCommittedTb === 0 && activeRequests.length > 0) {
      activeRequests.forEach(r => {
        const rem = this.getRemainingForRequestSlots(r);
        if (rem.nbAllocated > peakCommittedNb) peakCommittedNb = rem.nbAllocated;
        if (rem.tbAllocated > peakCommittedTb) peakCommittedTb = rem.tbAllocated;
      });
    }

    const availableNotebooksNow = Math.max(0, totalNotebooks - peakCommittedNb);
    const availableTabletsNow = Math.max(0, totalTablets - peakCommittedTb);

    return {
      totalNotebooks,
      totalTablets,
      inUseNotebooksNow,
      inUseTabletsNow,
      peakCommittedNb,
      peakCommittedTb,
      availableNotebooksNow,
      availableTabletsNow,
      todayPeakNotebooks: todaySummary.notebooks.peakAllocated,
      todayPeakTablets: todaySummary.tablets.peakAllocated,
      todayMinFreeNotebooks: todaySummary.notebooks.minAvailable,
      todayMinFreeTablets: todaySummary.tablets.minAvailable,
      pendingCount,
      approvedCount,
      inUseCount,
      activeRequestsCount: activeRequests.length,
      totalRequestsCount: requests.length
    };
  }
};
