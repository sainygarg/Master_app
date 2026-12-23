import React, { useEffect, useState, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Filter,
  Search,
  ChevronRight,
  Paperclip,
  ExternalLink,
  ShieldCheck,
  UserCheck,
  Check,
  RotateCcw,
  Building2,
  X,
  FileText,
  Eye,
  Layers,
  Trash2
} from 'lucide-react';
import { fetchApprovalIndents, groupIndentsByNumber, submitApproval, deletePurchaseIndent } from '../services/purchaseService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

const VENDOR_TYPES = ['Regular', 'Three Party'];

export default function Approval() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canApprove = isApexAdmin(user) || canModify(user, '/purchase/approval');

  const [indents, setIndents] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'

  // Modal State
  const [selectedIndent, setSelectedIndent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // The required parameters in Approval
  const [decisionStatus, setDecisionStatus] = useState('Approved'); // 'Approved' | 'Hold' | 'Rejected'
  const [vendorType, setVendorType] = useState('Regular'); // 'Regular' | 'Three Party'
  const [approvedQuantity, setApprovedQuantity] = useState('');
  const [itemQuantities, setItemQuantities] = useState({});
  const [itemDecisions, setItemDecisions] = useState({});
  const [remarks, setRemarks] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const rows = await fetchApprovalIndents();
      setRawRows(rows);
      setIndents(groupIndentsByNumber(rows));
    } catch {
      showToast('Could not load purchase indents.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered indents based on active tab and search query
  const pendingGrouped = useMemo(
    () => groupIndentsByNumber(rawRows.filter((r) => r.status === 'Pending Approval' || r.status === 'Hold')),
    [rawRows]
  );
  const historyGrouped = useMemo(
    () => groupIndentsByNumber(rawRows.filter((r) => r.status === 'Approved' || r.status === 'Rejected')),
    [rawRows]
  );

  const filteredIndents = useMemo(() => {
    const source = activeTab === 'pending' ? pendingGrouped : historyGrouped;
    return source.filter((item) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.indentNumber?.toLowerCase().includes(q) ||
        item.requester?.toLowerCase().includes(q) ||
        item.materialName?.toLowerCase().includes(q) ||
        item.specification?.toLowerCase().includes(q) ||
        item.status?.toLowerCase().includes(q) ||
        item.vendorType?.toLowerCase().includes(q)
      );
    });
  }, [pendingGrouped, historyGrouped, activeTab, searchQuery]);

  // Counts for metric badges
  const counts = useMemo(() => {
    return {
      pending: pendingGrouped.length,
      history: historyGrouped.length,
      hold: rawRows.filter((i) => i.status === 'Hold').length,
      approved: historyGrouped.filter((i) => i.status === 'Approved').length,
      rejected: historyGrouped.filter((i) => i.status === 'Rejected').length,
      total: indents.length
    };
  }, [pendingGrouped, historyGrouped, rawRows, indents]);

  const openDecisionModal = (indent) => {
    setSelectedIndent(indent);
    // Initialize form with existing values or defaults
    setDecisionStatus(indent.status === 'Hold' ? 'Hold' : 'Approved');
    setVendorType(indent.vendorType || 'Regular');
    setApprovedQuantity(indent.quantity);
    const qMap = {};
    const dMap = {};
    (indent.items || [indent]).forEach((it) => {
      qMap[it.id] = it.approvedQuantity ?? it.quantity ?? '';
      dMap[it.id] = it.status === 'Hold' ? 'Hold' : it.status === 'Rejected' ? 'Rejected' : 'Approved';
    });
    setItemQuantities(qMap);
    setItemDecisions(dMap);
    setRemarks(indent.approvalRemarks || '');
    setIsModalOpen(true);
  };

  const handleDeleteIndent = async (indentNumber) => {
    if (!window.confirm(`Delete indent ${indentNumber}?`)) return;
    try {
      await deletePurchaseIndent(indentNumber);
      showToast(`Indent ${indentNumber} deleted.`, 'success');
      loadData();
    } catch (err) {
      showToast('Failed to delete: ' + err.message, 'error');
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedIndent(null);
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;

    if (!decisionStatus) {
      showToast('Please select a status decision (Approved, Hold, or Rejected).', 'error');
      return;
    }

    if (!vendorType) {
      showToast('Please select a Vendor Type (Regular or Three Party).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const approverName = user?.name || user?.username || 'Approver';
      const itemList = selectedIndent.items || [selectedIndent];
      const allSameStatus = itemList.every((m) => (itemDecisions[m.id] || decisionStatus) === (itemDecisions[itemList[0].id] || decisionStatus));

      if (allSameStatus) {
        const singleStatus = itemDecisions[itemList[0].id] || decisionStatus;
        await submitApproval({
          indentId: selectedIndent.id,
          indentNumber: selectedIndent.indentNumber,
          itemQuantities: singleStatus === 'Approved' ? itemQuantities : undefined,
          status: singleStatus,
          vendorType,
          approvedQuantity: singleStatus === 'Approved' ? approvedQuantity : selectedIndent.quantity,
          remarks,
          approverName
        });
      } else {
        await Promise.all(
          itemList.map((mat) => {
            const st = itemDecisions[mat.id] || decisionStatus;
            const qty = itemQuantities[mat.id] ?? mat.quantity;
            const reqQty = Number(mat.quantity || 0);
            const finalApprovedQty =
              st === 'Approved'
                ? qty
                : st === 'Rejected'
                  ? Math.max(0, reqQty - Math.min(reqQty, Math.max(0, Number(qty || 0))))
                  : mat.quantity;
            return submitApproval({
              indentId: mat.id,
              indentNumber: undefined,
              itemQuantities: st === 'Approved' ? { [mat.id]: qty } : undefined,
              status: st,
              vendorType,
              approvedQuantity: finalApprovedQty,
              remarks,
              approverName
            });
          })
        );
      }

      // Update state locally immediately
      setIndents((prev) =>
        prev.map((item) => {
          if (item.indentNumber === selectedIndent.indentNumber || item.id === selectedIndent.id) {
            return {
              ...item,
              status: decisionStatus,
              currentStage: decisionStatus === 'Approved' ? 'vendor_selection' : 'approval',
              vendorType,
              approvedQuantity: decisionStatus === 'Approved' && approvedQuantity ? Number(approvedQuantity) : item.quantity,
              approvalRemarks: remarks,
              approvedBy: approverName,
              approvedAt: new Date().toISOString()
            };
          }
          return item;
        })
      );

      if (decisionStatus === 'Approved') {
        showToast(
          `Indent ${selectedIndent.indentNumber} Approved! Moved forward to Vendor Selection (${vendorType}).`,
          'success'
        );
      } else if (decisionStatus === 'Hold') {
        showToast(
          `Indent ${selectedIndent.indentNumber} set to Hold. It remains on the Approval page.`,
          'info'
        );
      } else {
        showToast(
          `Indent ${selectedIndent.indentNumber} Rejected. It will not advance to the next stage.`,
          'warning'
        );
      }

      closeModal();
    } catch (err) {
      showToast('Failed to record approval decision: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (status) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approved
          </span>
        );
      case 'Hold':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" />
            Hold
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
            Pending Approval
          </span>
        );
    }
  };

  const renderPriorityBadge = (p) => {
    const colors = {
      Urgent: 'bg-red-50 text-red-700 border-red-200',
      High: 'bg-orange-50 text-orange-700 border-orange-200',
      Medium: 'bg-blue-50 text-blue-700 border-blue-200',
      Low: 'bg-stone-100 text-stone-600 border-stone-200'
    };
    return (
      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${colors[p] || colors.Medium}`}>
        {p || 'Medium'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#431021]">Purchase Approval</h1>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Review incoming indents. Approved items move forward to Vendor Selection; Hold items remain for re-evaluation; Rejected items are halted.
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

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-amber-50/70 border-amber-300 shadow-xs ring-1 ring-amber-300'
              : 'bg-white border-[#E8DFD3] hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">Pending Review</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-stone-900 font-serif">{counts.pending}</div>
          <div className="text-[11px] text-amber-700 mt-1">
            Requires approval decision
          </div>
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
          <div className="text-2xl font-bold text-[#5B172E] font-serif">{counts.history}</div>
          <div className="text-[11px] text-[#9B783E] mt-1">Approved &amp; Rejected logs</div>
        </button>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">Approved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-serif">{counts.approved}</div>
          <div className="text-[11px] text-emerald-600 mt-1">Advanced to Vendor Selection</div>
        </div>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">Rejected / Hold</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-700 font-serif">
            {counts.rejected} <span className="text-xs text-stone-400 font-normal">/ {counts.hold} Hold</span>
          </div>
          <div className="text-[11px] text-rose-600 mt-1">Halted or on-hold indents</div>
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
              Pending ({counts.pending})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#5B172E] shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              History ({counts.history})
            </button>
          </div>

          {/* Search box */}
          <div className="relative min-w-[260px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Indent #, Material, Requester..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E8DFD3] bg-stone-50/50 focus:bg-white focus:outline-hidden focus:border-[#9B783E] transition-all"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-stone-500">
            <RotateCcw className="w-6 h-6 animate-spin text-[#9B783E] mx-auto mb-2" />
            Loading approval indents...
          </div>
        ) : filteredIndents.length === 0 ? (
          <div className="p-12 text-center text-stone-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-stone-300" />
            <div className="text-sm font-semibold text-stone-700">No Indents Found</div>
            <p className="text-xs text-stone-500 mt-1">
              {activeTab === 'pending'
                ? 'All indents have been reviewed! There are currently no pending or hold items.'
                : 'No past approval records match your search.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FAF6F0] text-stone-600 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                <tr>
                  <th className="px-4 py-3 font-semibold text-left">Action</th>
                  <th className="px-4 py-3 font-semibold">Indent Info</th>
                  <th className="px-4 py-3 font-semibold">Requester & Date</th>
                  <th className="px-4 py-3 font-semibold">Material & Spec</th>
                  <th className="px-4 py-3 font-semibold">Qty & UOM</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Vendor Type</th>
                  <th className="px-4 py-3 font-semibold">Attachment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD3]/60">
                {filteredIndents.map((indent) => {
                  const isActionable = indent.status === 'Pending Approval' || indent.status === 'Hold';
                  return (
                    <tr
                      key={indent.id || indent.indentNumber}
                      className="hover:bg-[#FDFBF7] transition-colors"
                    >
                      {/* Action Button (First column) */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                        {isActionable ? (
                          <button
                            onClick={() => openDecisionModal(indent)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs ${
                              indent.status === 'Hold'
                                ? 'bg-orange-600 hover:bg-orange-700 text-white'
                                : 'bg-[#5B172E] hover:bg-[#431021] text-white'
                            }`}
                          >
                            <span>{indent.status === 'Hold' ? 'Review Hold' : 'Review '}</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <button
                            onClick={() => openDecisionModal(indent)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 bg-stone-100 hover:bg-stone-200 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Details</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteIndent(indent.indentNumber)}
                          title="Delete Indent"
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        </div>
                      </td>

                      {/* Indent Info */}
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-[#5B172E] text-xs">
                          {indent.indentNumber}
                        </span>
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          Stage: <span className="font-medium text-stone-600">{indent.currentStage || 'approval'}</span>
                        </div>
                      </td>

                      {/* Requester & Date */}
                      <td className="px-4 py-3">
                        <div className="font-medium text-stone-900">{indent.requester || '—'}</div>
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          {indent.indentDate || indent.createdAt?.split('T')[0] || '—'}
                        </div>
                      </td>

                      {/* Material & Spec */}
                      <td className="px-4 py-3 max-w-[220px]">
                        <div className="font-semibold text-stone-900 truncate" title={indent.materialName}>
                          {indent.materialName}
                        </div>
                        <div className="text-[10px] text-stone-500 truncate mt-0.5">
                          {[indent.color, indent.size].filter(Boolean).join(' • ') || indent.specification || '—'}
                        </div>
                      </td>

                      {/* Qty & UOM */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-stone-900 text-xs">
                          {Number(indent.quantity).toLocaleString()}
                        </span>{' '}
                        <span className="text-[11px] text-stone-500">{indent.uom}</span>
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderPriorityBadge(indent.priority)}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderStatusBadge(indent.status)}
                      </td>

                      {/* Vendor Type */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {indent.vendorType ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]">
                            <Building2 className="w-3 h-3 text-[#9B783E]" />
                            {indent.vendorType}
                          </span>
                        ) : (
                          <span className="text-stone-400 text-[11px] italic">Not Assigned</span>
                        )}
                      </td>

                      {/* Attachment */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {indent.attachmentUrl ? (
                          <a
                            href={indent.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#5B172E] hover:underline font-medium"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>{indent.attachmentName ? indent.attachmentName.slice(0, 14) + '...' : 'View file'}</span>
                            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                          </a>
                        ) : (
                          <span className="text-stone-300 text-[11px]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {isModalOpen && selectedIndent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Decoupled Full-Screen Backdrop: Eliminates thin half-page overshadow bug */}
          <div
            className="fixed inset-0 bg-black/40 transition-opacity"
            onClick={closeModal}
          />

          <div className="relative z-10 bg-white rounded-2xl max-w-3xl w-full border border-[#E8DFD3] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-serif text-lg font-bold text-[#431021]">
                    Approval Decision
                  </h3>
                  <span className="font-mono font-bold text-xs bg-[#5B172E] text-white px-2 py-0.5 rounded">
                    {selectedIndent.indentNumber}
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  Set decision status, approved quantity, vendor routing type, and remarks.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleDecisionSubmit} className="p-6 overflow-y-auto space-y-4">
              {/* Indent Summary Card */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200/80 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-stone-800">
                  <span className="text-sm font-serif">{selectedIndent.materialName}</span>
                  <span className="font-bold text-[#5B172E]">
                    Requested: {Number(selectedIndent.quantity).toLocaleString()} {selectedIndent.uom}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-600 pt-1 border-t border-stone-200/60">
                  <div>
                    <span className="text-stone-400">Requester:</span> {selectedIndent.requester || '—'}
                  </div>
                  <div>
                    <span className="text-stone-400">Required Date:</span> {selectedIndent.requiredDate || '—'}
                  </div>
                  <div>
                    <span className="text-stone-400">Priority:</span> {selectedIndent.priority}
                  </div>
                  <div>
                    <span className="text-stone-400">Attachment:</span>{' '}
                    {selectedIndent.attachmentUrl ? (
                      <a
                        href={selectedIndent.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5B172E] underline inline-flex items-center gap-0.5"
                      >
                        View <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ) : (
                      'None'
                    )}
                  </div>
                </div>
                {selectedIndent.specification && (
                  <div className="text-[11px] text-stone-600 pt-1 border-t border-stone-200/60">
                    <span className="text-stone-400">Specification:</span> {selectedIndent.specification}
                  </div>
                )}
              </div>

              {/* Materials Row-wise List with per-row Approved Qty & Decision Status */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-700 uppercase tracking-wide">
                  Materials ({(selectedIndent.items || [selectedIndent]).length})
                </div>
                <div className="border border-[#E8DFD3] rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500 font-bold">
                      <tr>
                        <th className="px-3 py-2 text-left w-8">#</th>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-left">Requested</th>
                        <th className="px-3 py-2 text-left w-24">Qty</th>
                        <th className="px-3 py-2 text-left w-32">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFD3]">
                      {(selectedIndent.items || [selectedIndent]).map((mat, idx) => (
                        <tr key={mat.id || idx} className="hover:bg-[#FAF6F0]/40">
                          <td className="px-3 py-2.5 font-semibold text-stone-500">{idx + 1}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#431021]">{mat.materialName}</div>
                            {mat.specification && (
                              <div className="text-[11px] text-stone-500">{mat.specification}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#5B172E] whitespace-nowrap">
                            {Number(mat.quantity).toLocaleString()} {mat.uom}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={itemQuantities[mat.id] ?? mat.quantity ?? ''}
                              onChange={(e) =>
                                setItemQuantities((prev) => ({ ...prev, [mat.id]: e.target.value }))
                              }
                              placeholder="Qty"
                              className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 text-stone-800 focus:outline-hidden focus:border-[#5B172E]"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              value={itemDecisions[mat.id] || decisionStatus}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemDecisions((prev) => ({ ...prev, [mat.id]: val }));
                                setDecisionStatus(val);
                              }}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white text-stone-800 font-semibold focus:outline-hidden focus:border-[#5B172E] cursor-pointer"
                            >
                              <option value="Approved">Approved</option>
                              <option value="Hold">Hold</option>
                              <option value="Rejected">Rejected</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(() => {
                  const items = selectedIndent.items || [selectedIndent];
                  const totalOrder = items.reduce((s, m) => s + Number(m.quantity || 0), 0);
                  const totalRejected = items.reduce((s, m) => {
                    const st = itemDecisions[m.id] || decisionStatus;
                    const req = Number(m.quantity || 0);
                    if (st === 'Rejected') {
                      const rej = Number(itemQuantities[m.id] ?? req);
                      return s + Math.min(req, Math.max(0, rej));
                    }
                    if (st === 'Approved') {
                      const appr = Number(itemQuantities[m.id] ?? req);
                      return s + Math.max(0, req - appr);
                    }
                    return s;
                  }, 0);
                  const totalApproved = items.reduce((s, m) => {
                    const st = itemDecisions[m.id] || decisionStatus;
                    const req = Number(m.quantity || 0);
                    if (st === 'Rejected') {
                      const rej = Number(itemQuantities[m.id] ?? req);
                      return s + Math.max(0, req - Math.min(req, Math.max(0, rej)));
                    }
                    if (st === 'Approved') {
                      return s + Number(itemQuantities[m.id] ?? req);
                    }
                    return s;
                  }, 0);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] text-[11px] font-semibold">
                      <span className="text-stone-600">Order Qty: <strong className="text-[#431021]">{totalOrder}</strong></span>
                      <span className="text-emerald-700">Approved Qty: <strong>{totalApproved}</strong></span>
                      <span className="text-rose-600">Rejected Qty: <strong>{totalRejected}</strong></span>
                    </div>
                  );
                })()}
              </div>

              {/* Parameter 2: Vendor Type (Regular vs Three Party) */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5 uppercase tracking-wide">
                  2. Vendor Type <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={vendorType}
                    onChange={(e) => setVendorType(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#DECDB8] bg-white text-stone-800 focus:outline-hidden focus:border-[#9B783E] focus:ring-1 focus:ring-[#9B783E] shadow-2xs font-medium cursor-pointer"
                  >
                    {VENDOR_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] text-stone-400 mt-1">
                  Select <span className="font-semibold text-stone-600">Regular</span> for standard approved vendors or{' '}
                  <span className="font-semibold text-stone-600">Three Party</span> when third-party sign-off is required.
                </p>
              </div>

              {/* Parameter 3: Remark Field (Optional) */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5 uppercase tracking-wide">
                  3. Remark / Comments <span className="text-stone-400 font-normal lowercase">(optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={
                    decisionStatus === 'Rejected'
                      ? 'Note reason for rejection (optional)...'
                      : decisionStatus === 'Hold'
                      ? 'Note what clarification or action is awaited (optional)...'
                      : 'Approval remarks or special instructions (optional)...'
                  }
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#DECDB8] bg-white text-stone-800 focus:outline-hidden focus:border-[#9B783E] focus:ring-1 focus:ring-[#9B783E] shadow-2xs resize-none"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                {canApprove ? (
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer transition-all disabled:opacity-50 ${
                      decisionStatus === 'Approved'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : decisionStatus === 'Hold'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Submit {decisionStatus}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="text-xs text-stone-400 italic">
                    View only (You lack approval modify permission)
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
