import { useEffect, useState } from 'react';
import { fetchPurchaseStageCounts } from '../services/purchaseService';

const EMPTY_PURCHASE_COUNTS = {
  approval: 0,
  vendorSelection: 0,
  threeParty: 0,
  po: 0,
  vendorFollowUp: 0,
  receiving: 0,
  qualityCheck: 0,
  return: 0,
  totalPending: 0
};

let currentCounts = EMPTY_PURCHASE_COUNTS;
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener(currentCounts);
    } catch {
      /* ignore */
    }
  });
}

export async function refreshPurchasePendingCounts() {
  try {
    const indents = await fetchPurchaseStageCounts();
    if (!Array.isArray(indents)) return currentCounts;

    // 1. Approval pending count (Stage 2: Pending Approval or Hold)
    const approvalCount = indents.filter(
      (i) => i.currentStage === 'approval' || i.status === 'Pending Approval' || i.status === 'Hold'
    ).length;

    // 2. Vendor Selection pending count (Stage 3: Approved indents needing vendor)
    const vendorSelectionCount = indents.filter(
      (i) => i.currentStage === 'vendor_selection' || (i.status === 'Approved' && !i.vendorName && i.currentStage !== 'approval' && i.currentStage !== 'three_party' && i.currentStage !== 'po')
    ).length;

    // 3. Three Party Approval pending count (Stage 4: submitted 3-party quotes awaiting winning vendor choice)
    const threePartyCount = indents.filter(
      (i) => i.currentStage === 'three_party'
    ).length;

    // 4. PO pending count (Stage 5: direct regular vendor indents + approved three party indents)
    const poCount = indents.filter((i) => i.currentStage === 'po').length;

    // 5. Vendor follow-up pending count
    const vendorFollowUpCount = indents.filter((i) => i.currentStage === 'vendor_follow_up').length;

    // 6. Receiving pending count
    const receivingCount = indents.filter((i) => i.currentStage === 'receiving').length;

    // 7. Quality check pending count
    const qcCount = indents.filter((i) => i.currentStage === 'quality_check').length;

    // 8. Return pending count
    const returnCount = indents.filter((i) => i.currentStage === 'return').length;

    const total = approvalCount + vendorSelectionCount + threePartyCount + poCount + vendorFollowUpCount + receivingCount + qcCount + returnCount;

    currentCounts = {
      approval: approvalCount,
      vendorSelection: vendorSelectionCount,
      threeParty: threePartyCount,
      po: poCount,
      vendorFollowUp: vendorFollowUpCount,
      receiving: receivingCount,
      qualityCheck: qcCount,
      return: returnCount,
      totalPending: total
    };

    notifyListeners();
    return currentCounts;
  } catch (e) {
    return currentCounts;
  }
}

export function usePurchasePendingCounts(enabled = true) {
  const [counts, setCounts] = useState(currentCounts);

  useEffect(() => {
    listeners.add(setCounts);
    if (!enabled) {
      return () => {
        listeners.delete(setCounts);
      };
    }

    refreshPurchasePendingCounts();

    const interval = setInterval(refreshPurchasePendingCounts, 30000);
    return () => {
      listeners.delete(setCounts);
      clearInterval(interval);
    };
  }, [enabled]);

  return counts;
}
