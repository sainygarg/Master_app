import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
  Building2,
  Search,
  Check,
  X,
  Phone,
  Calendar,
  CreditCard,
  FileText,
  ArrowRight,
  UserCheck,
  Layers,
  Eye
} from 'lucide-react';
import { fetchIndents, approveThreePartyVendor } from '../services/purchaseService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

export default function ThreePartyApproval() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canEdit = isApexAdmin(user) || canModify(user, '/purchase/three-party-approval');

  const [indents, setIndents] = useState([]);
  const [historyIndents, setHistoryIndents] = useState([]);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Decision Modal State
  const [selectedIndent, setSelectedIndent] = useState(null);
  const [selectedVendorIdx, setSelectedVendorIdx] = useState(0); // 0, 1, or 2
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const allIndents = await fetchIndents();

      // Pending Tab: indents waiting in Stage 4: Three Party Approval
      const pendingThreeParty = (allIndents || []).filter(
        (i) => i.currentStage === 'three_party'
      );
      setIndents(pendingThreeParty);

      // History Tab: three party indents that have been processed/approved to PO or beyond
      const processedThreeParty = (allIndents || []).filter(
        (i) => (i.vendorType || '').toLowerCase().includes('party') && (i.threePartyApprovedAt || (i.currentStage !== 'three_party' && i.currentStage !== 'vendor_selection' && i.currentStage !== 'approval'))
      );
      setHistoryIndents(processedThreeParty);
    } catch (e) {
      console.error('Error loading three party approval data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openDecisionModal = (indent) => {
    setSelectedIndent(indent);
    setSelectedVendorIdx(0);
    setDecisionRemarks('');
  };

  const closeDecisionModal = () => {
    setSelectedIndent(null);
    setSelectedVendorIdx(0);
    setDecisionRemarks('');
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;

    const quotations = Array.isArray(selectedIndent.threePartyQuotations) ? selectedIndent.threePartyQuotations : [];
    const winningVendor = quotations[selectedVendorIdx];

    if (!winningVendor || !winningVendor.vendorName) {
      showToast('Please select a valid winning vendor.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await approveThreePartyVendor({
        indentId: selectedIndent.id,
        winningVendor,
        decisionRemarks: decisionRemarks.trim(),
        approverName: user?.name || user?.username || 'Approver'
      });

      showToast(
        `Selected ${winningVendor.vendorName} for ${selectedIndent.indentNumber}! Moved to PO.`,
        'success'
      );
      closeDecisionModal();
      loadData();
    } catch (err) {
      showToast('Error approving vendor: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const currentList = activeTab === 'pending' ? indents : historyIndents;

  const filtered = currentList.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.indentNumber?.toLowerCase().includes(q) ||
      item.materialName?.toLowerCase().includes(q) ||
      item.requester?.toLowerCase().includes(q) ||
      item.vendorName?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#431021]">Three Party Approval</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-200">
              Stage 4
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Review 3-way vendor quotations submitted from Stage 3. Select the winning vendor to release for Purchase Order (PO).
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 bg-white border border-[#E8DFD3] hover:bg-[#FDFBF7] shadow-2xs cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#9B783E]' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-purple-50/80 border-purple-300 shadow-xs ring-1 ring-purple-300'
              : 'bg-white border-[#E8DFD3] hover:border-purple-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">Pending Decision</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 font-serif">{indents.length}</div>
          <div className="text-[11px] text-purple-700 mt-1">3 quotations awaiting final selection</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'history'
              ? 'bg-[#F3ECE2] border-[#DECDB8] shadow-xs ring-1 ring-[#DECDB8]'
              : 'bg-white border-[#E8DFD3] hover:border-[#DECDB8]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">History (Processed)</span>
            <Layers className="w-4 h-4 text-[#9B783E]" />
          </div>
          <div className="text-2xl font-bold text-[#5B172E] font-serif">{historyIndents.length}</div>
          <div className="text-[11px] text-[#9B783E] mt-1">Vendor selected &amp; moved to PO</div>
        </button>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>Workflow Status</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-700 font-serif">In Review</div>
          <div className="text-[11px] text-stone-500 mt-1">Advances directly to PO on sign-off</div>
        </div>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>Standard Routing</span>
            <Building2 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-800 font-serif">PO Next</div>
          <div className="text-[11px] text-stone-500 mt-1">Regular indents bypass this stage</div>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Tab buttons: strictly 2 tabs: Pending and History */}
          <div className="flex items-center gap-1.5 p-1 bg-stone-100/80 rounded-xl">
            <button
              onClick={() => setActiveTab('pending')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-white text-[#5B172E] shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Pending ({indents.length})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#5B172E] shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              History ({historyIndents.length})
            </button>
          </div>

          {/* Search box */}
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by indent, material, vendor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[#E8DFD3] bg-stone-50/50 focus:bg-white focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Indents Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-stone-500">Loading three-party queue...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-stone-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-stone-300" />
            <div className="text-sm font-semibold text-stone-700">
              {activeTab === 'pending' ? 'No Indents Pending Three-Party Approval' : 'No Processed Three-Party Records'}
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {activeTab === 'pending'
                ? 'When 3 quotations are submitted for a Three Party indent in Stage 3, it will appear here for comparison.'
                : 'Approved three-party indents released to PO appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FAF6F0] text-stone-600 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                <tr>
                  <th className="px-4 py-3 font-semibold text-left">Action</th>
                  <th className="px-4 py-3 font-semibold">Indent No.</th>
                  <th className="px-4 py-3 font-semibold">Material &amp; Spec</th>
                  <th className="px-4 py-3 font-semibold">Qty &amp; UOM</th>
                  <th className="px-4 py-3 font-semibold">Requester</th>
                  <th className="px-4 py-3 font-semibold">Vendor Type</th>
                  <th className="px-4 py-3 font-semibold">Assigned By</th>
                  {activeTab === 'history' && (
                    <>
                      <th className="px-4 py-3 font-semibold">Winning Vendor</th>
                      <th className="px-4 py-3 font-semibold">Rate</th>
                      <th className="px-4 py-3 font-semibold">Approved By</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD3]/60">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FDFBF7]">
                    {/* Action Column */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {activeTab === 'pending' ? (
                        canEdit ? (
                          <button
                            type="button"
                            onClick={() => openDecisionModal(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#5B172E] text-white hover:bg-[#431021] transition-all shadow-2xs cursor-pointer active:scale-95"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
                            <span>Select Vendor</span>
                          </button>
                        ) : (
                          <span className="text-stone-400 text-[11px] italic">View only</span>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => openDecisionModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 border border-stone-300 transition-all shadow-2xs cursor-pointer active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5 text-stone-500" />
                          <span>View Quotes</span>
                        </button>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-bold text-[#5B172E]">{item.indentNumber}</td>

                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{item.materialName}</div>
                      {item.color && (
                        <div className="text-[10px] text-stone-500">Color: {item.color}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-medium text-stone-700">
                      {Number(item.approvedQuantity || item.quantity).toLocaleString()} {item.uom}
                    </td>

                    <td className="px-4 py-3 font-medium text-stone-800">{item.requester}</td>

                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                        <Building2 className="w-3 h-3 text-purple-600" />
                        Three Party
                      </span>
                    </td>

                    <td className="px-4 py-3 text-stone-600">
                      <div>{item.vendorSelectedBy || item.approvedBy || 'Purchaser'}</div>
                      <div className="text-[10px] text-stone-400">
                        {item.vendorSelectedAt ? new Date(item.vendorSelectedAt).toLocaleDateString() : ''}
                      </div>
                    </td>

                    {activeTab === 'history' && (
                      <>
                        <td className="px-4 py-3 font-bold text-stone-900">
                          {item.vendorName || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-emerald-800">
                          {item.rate ? `₹${Number(item.rate).toLocaleString()}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-stone-600">
                          <div>{item.threePartyApprovedBy || 'Approver'}</div>
                          <div className="text-[10px] text-stone-400">
                            {item.threePartyApprovedAt ? new Date(item.threePartyApprovedAt).toLocaleDateString() : ''}
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Decision Modal: Wide 3-column input-aspect comparison */}
      {selectedIndent && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-4 pt-4 sm:pt-8 pb-6 overflow-y-auto">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-2xs transition-opacity" onClick={closeDecisionModal} />
          <div className="relative w-full max-w-6xl bg-white rounded-2xl shadow-2xl border border-[#DECDB8] overflow-hidden z-10 my-0 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 px-6 bg-gradient-to-r from-[#FAF6F0] via-[#F6EFE6] to-[#F3ECE2] border-b border-[#E8DFD3] flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-base text-[#431021] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#9B783E]" />
                  <span>Three-Party Quotation Comparison &amp; Winning Selection</span>
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Indent: <strong className="text-[#5B172E] font-mono">{selectedIndent.indentNumber}</strong> • {selectedIndent.materialName} ({selectedIndent.approvedQuantity || selectedIndent.quantity} {selectedIndent.uom})
                </p>
              </div>
              <button
                type="button"
                onClick={closeDecisionModal}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleDecisionSubmit} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-xs text-[#431021] block">Compare All 3 Vendor Input Aspects</span>
                  <span className="text-[11px] text-stone-500">
                    Click any vendor column below to select it as the winning vendor for PO release.
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#FAF5EE] text-[#5B172E] border border-[#DECDB8]">
                  Selected: Vendor {selectedVendorIdx + 1}
                </span>
              </div>

              {/* 3 Columns Input-Aspect Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(Array.isArray(selectedIndent.threePartyQuotations) ? selectedIndent.threePartyQuotations : []).map((q, idx) => {
                  const isSelected = selectedVendorIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedVendorIdx(idx)}
                      className={`rounded-2xl p-4 flex flex-col justify-between space-y-3.5 transition-all cursor-pointer relative shadow-xs ${
                        isSelected
                          ? 'border-2 border-[#5B172E] bg-[#FAF5EE] ring-2 ring-[#5B172E]/20'
                          : 'border border-[#DECDB8] bg-[#FAF8F5] hover:border-stone-400'
                      }`}
                    >
                      {/* Column Header */}
                      <div className="flex items-center justify-between pb-2 border-b border-[#E8DFD3]">
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="winningVendor"
                            checked={isSelected}
                            onChange={() => setSelectedVendorIdx(idx)}
                            className="w-4 h-4 accent-[#5B172E] cursor-pointer"
                          />
                          <span className="font-bold text-[#431021] text-xs">
                            Vendor {idx + 1}
                          </span>
                        </div>
                        {isSelected ? (
                          <span className="text-[10px] text-emerald-800 font-bold bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                            Winning Choice
                          </span>
                        ) : (
                          <span className="text-[10px] text-stone-400 font-medium">Click to pick</span>
                        )}
                      </div>

                      {/* Input Aspects (Disabled / Read-only display matching Vendor page) */}
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Vendor Name</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] font-bold text-[#431021]">
                            {q.vendorName || '—'}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Contact Person</label>
                            <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-700 truncate">
                              {q.contactPerson || '—'}
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Phone Number</label>
                            <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-700 font-mono">
                              {q.phone || '—'}
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-stone-600 mb-0.5">GST Number</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-700 font-mono">
                            {q.gstNo || '—'}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Address</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-700 truncate">
                            {q.address || '—'}
                          </div>
                        </div>

                        {/* Rate / Unit */}
                        <div>
                          <label className="block text-[10px] font-bold text-stone-700 mb-0.5">Rate / Unit</label>
                          <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-bold text-sm">
                            ₹{q.rate ? Number(q.rate).toLocaleString() : '—'} <span className="text-[10px] font-normal text-stone-500">per {selectedIndent.uom}</span>
                          </div>
                        </div>

                        {/* Delivery Date */}
                        <div>
                          <label className="block text-[10px] font-bold text-stone-700 mb-0.5">Delivery Date</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-800 font-medium">
                            {q.deliveryDate || '—'}
                          </div>
                        </div>

                        {/* Payment Term */}
                        <div>
                          <label className="block text-[10px] font-bold text-stone-700 mb-0.5">Payment Term</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-800 font-medium">
                            {q.paymentTerm === 'Custom' ? (q.paymentTermCustom || 'Custom') : (q.paymentTerm || '—')}
                          </div>
                        </div>

                        {/* Remark */}
                        <div>
                          <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Remark</label>
                          <div className="p-2 rounded-lg bg-white border border-[#DECDB8] text-stone-600 italic min-h-[44px]">
                            {q.remarks ? `"${q.remarks}"` : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Approval Remarks */}
              <div>
                <label className="block text-stone-700 font-bold mb-1">Approval Remark (Optional)</label>
                <textarea
                  rows={2}
                  value={decisionRemarks}
                  onChange={(e) => setDecisionRemarks(e.target.value)}
                  placeholder="Reason for choosing this vendor, negotiated discounts, special delivery notes..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs resize-none"
                />
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={closeDecisionModal}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-[#5B172E] hover:bg-[#431021] shadow-xs cursor-pointer transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting Approval...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Selected Vendor &amp; Send to PO</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
