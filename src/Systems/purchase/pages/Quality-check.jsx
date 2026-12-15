import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, ShieldCheck, CheckCircle2, Clock, Search, Eye, X, Printer, Link2, Upload } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { fetchIndents } from '../services/purchaseService';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function QualityCheck() {
  const { showToast } = useToastAlert();
  const [indents, setIndents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingKey, setUpdatingKey] = useState(null);
  const [viewGroup, setViewGroup] = useState(null);
  const [qcGroup, setQcGroup] = useState(null);
  const [qcForm, setQcForm] = useState({
    colorCheck: 'Pass',
    fabricQuality: 'Good',
    damageQty: '0',
    remark: ''
  });
  const [qcImageFile, setQcImageFile] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchIndents();
      setIndents(data || []);
    } catch (err) {
      showToast('Failed to load quality check records: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const groupByPo = (list) => {
    const map = new Map();
    list.forEach((item) => {
      const key = item.poNumber || item.indentNumber || item.id;
      if (!map.has(key)) {
        map.set(key, {
          key,
          poNumber: item.poNumber || '—',
          indentNumber: item.indentNumber || '—',
          vendorName: item.vendorName || '—',
          deliveryDate: item.deliveryDate || '—',
          items: []
        });
      }
      map.get(key).items.push(item);
    });
    return Array.from(map.values());
  };

  const pendingGroups = useMemo(() => {
    const baseGroups = groupByPo(
      indents.filter((i) => {
        if (['return', 'completed'].includes(i.currentStage)) return false;
        if (i.currentStage === 'quality_check') return true;
        try {
          const p = JSON.parse(i.approvalRemarks || '{}');
          return Number(p?.receiving?.receivingQty ?? 0) > 0 || (Array.isArray(p?.logs) && p.logs.length > 0);
        } catch {
          return false;
        }
      })
    );

    const rows = [];
    baseGroups.forEach((g) => {
      let logs = [];
      try {
        const p = JSON.parse(g.items[0]?.approvalRemarks || '{}');
        if (Array.isArray(p?.logs) && p.logs.length > 0) logs = p.logs;
      } catch { /* ignore */ }

      if (logs.length > 0) {
        logs.forEach((log, idx) => {
          rows.push({
            ...g,
            key: `${g.key}_qc_${idx}`,
            logReceived: log.receivingQty,
            logRemaining: log.remainingQty
          });
        });
      } else {
        rows.push(g);
      }
    });
    return rows;
  }, [indents]);

  const historyGroups = useMemo(
    () => groupByPo(indents.filter((i) => ['return', 'completed'].includes(i.currentStage))),
    [indents]
  );

  const displayedGroups = useMemo(() => {
    const list = activeTab === 'pending' ? pendingGroups : historyGroups;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (g) =>
        String(g.poNumber).toLowerCase().includes(q) ||
        String(g.indentNumber).toLowerCase().includes(q) ||
        String(g.vendorName).toLowerCase().includes(q) ||
        g.items.some((i) => String(i.materialName || '').toLowerCase().includes(q))
    );
  }, [activeTab, pendingGroups, historyGroups, searchTerm]);

  const openQcModal = (group) => {
    setQcForm({
      colorCheck: 'Pass',
      fabricQuality: 'Good',
      damageQty: '0',
      remark: ''
    });
    setQcImageFile(null);
    setQcGroup(group);
  };

  const handleMarkQcPassed = async (e) => {
    e.preventDefault();
    if (!qcGroup) return;
    setUpdatingKey(qcGroup.key);
    try {
      let imageUrl = '';
      if (qcImageFile) {
        const ext = qcImageFile.name.split('.').pop() || 'jpg';
        const path = `qc-images/${qcGroup.poNumber}_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('order-images')
          .upload(path, qcImageFile, { upsert: true });
        if (!upErr) {
          const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
          imageUrl = urlData?.publicUrl || '';
        }
      }

      await Promise.all(
        qcGroup.items.map(async (item) => {
          let prev = {};
          try {
            prev = JSON.parse(item.approvalRemarks || '{}');
          } catch { /* ignore */ }
          const { error } = await supabase
            .from('purchase_indents')
            .update({
              current_stage: 'completed',
              status: 'Completed',
              approval_remarks: JSON.stringify({
                ...prev,
                qc: {
                  ...qcForm,
                  imageUrl,
                  checkedAt: new Date().toISOString()
                }
              })
            })
            .eq('id', item.id);
          if (error) throw error;
        })
      );
      showToast(`PO ${qcGroup.poNumber} passed Quality Check.`, 'success');
      setQcGroup(null);
      await loadData();
    } catch (err) {
      showToast('Failed to update QC status: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Quality Check</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Inspect received materials from Receiving History and approve quality.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-[#FAF6F0] p-1 rounded-xl border border-[#E8DFD3]">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'pending'
                  ? 'bg-[#5B172E] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#431021]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending ({pendingGroups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-[#5B172E] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#431021]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>History ({historyGroups.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2 rounded-xl bg-white border border-[#E8DFD3] text-stone-600 hover:text-[#5B172E] hover:bg-[#FAF6F0] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E8DFD3] rounded-2xl shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 bg-[#FAF6F0] border-b border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#431021] uppercase tracking-wider">
            {activeTab === 'pending' ? 'Pending Quality Check (From Receiving)' : 'QC Passed History'}
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search PO, Indent, Vendor..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-500 bg-white">
                <th className="px-4 py-3 font-bold">Action</th>
                <th className="px-4 py-3 font-bold">PO No.</th>
                <th className="px-4 py-3 font-bold">Indent No.</th>
                <th className="px-4 py-3 font-bold">Items</th>
                <th className="px-4 py-3 font-bold">Vendor</th>
                <th className="px-4 py-3 font-bold">Expected Delivery</th>
                <th className="px-4 py-3 font-bold text-center">Received Qty</th>
                <th className="px-4 py-3 font-bold text-center">Remaining Qty</th>
                <th className="px-4 py-3 font-bold">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-stone-400">
                    Loading quality check records...
                  </td>
                </tr>
              ) : displayedGroups.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-stone-400">
                    No {activeTab === 'pending' ? 'pending quality checks' : 'QC history'} found.
                  </td>
                </tr>
              ) : (
                displayedGroups.map((group) => (
                  <tr key={group.key} className="hover:bg-[#FAF6F0]/60 transition-colors">
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setViewGroup(group)}
                          className="p-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-stone-600 hover:text-[#5B172E] transition-colors cursor-pointer"
                          title="View PO Document"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {activeTab === 'pending' ? (
                          <button
                            type="button"
                            disabled={updatingKey === group.key}
                            onClick={() => openQcModal(group)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{updatingKey === group.key ? 'Updating...' : 'QC Passed'}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>QC Passed</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#5B172E]">{group.poNumber}</td>
                    <td className="px-4 py-3 font-mono text-stone-600">{group.indentNumber}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF6F0] border border-[#DECDB8] text-[11px] font-bold text-[#431021]">
                        {group.items.length} {group.items.length === 1 ? 'Item' : 'Items'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-stone-800">{group.vendorName}</td>
                    <td className="px-4 py-3 text-stone-600">{group.deliveryDate}</td>
                    <td className="px-4 py-3 text-center font-bold text-emerald-700 tabular-nums">
                      {group.logReceived !== undefined
                        ? group.logReceived
                        : group.items.reduce((sum, it) => {
                            try {
                              const p = JSON.parse(it.approvalRemarks || '{}');
                              return sum + Number(p?.receiving?.receivingQty ?? 0);
                            } catch { return sum; }
                          }, 0)}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-amber-700 tabular-nums">
                      {group.logRemaining !== undefined
                        ? group.logRemaining
                        : group.items.reduce((sum, it) => {
                            const poQ = Number(it.quantity ?? it.approvedQuantity ?? 0);
                            try {
                              const p = JSON.parse(it.approvalRemarks || '{}');
                              if (p?.receiving?.remainingQty !== undefined) {
                                return sum + Number(p.receiving.remainingQty);
                              }
                            } catch { /* ignore */ }
                            return sum + poQ;
                          }, 0)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          const first = group.items[0] || {};
                          const url = first.attachmentUrl || `${window.location.origin}/purchase/po?po=${encodeURIComponent(group.poNumber)}&view=pdf`;
                          navigator.clipboard?.writeText(url);
                          showToast(`PO Link copied: ${url}`, 'success');
                          if (first.attachmentUrl) window.open(first.attachmentUrl, '_blank');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[10px] font-bold text-[#5B172E] transition-colors cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Copy Link</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {qcGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-gradient-to-r from-[#5B172E] to-[#431021] text-white flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold">Quality Check Inspection</h2>
                <p className="text-[11px] text-white/75">
                  {qcGroup.poNumber} • {qcGroup.vendorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQcGroup(null)}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMarkQcPassed} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Items Table */}
              <div className="border border-[#E8DFD3] rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider font-bold text-[#431021]">
                  Items Under Inspection ({qcGroup.items.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                    <thead>
                      <tr className="bg-white border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500">
                        <th className="py-2 px-3 font-bold">S.No</th>
                        <th className="py-2 px-3 font-bold">Indent No.</th>
                        <th className="py-2 px-3 font-bold">Material Name</th>
                        <th className="py-2 px-3 font-bold">Color</th>
                        <th className="py-2 px-3 font-bold text-right">PO Qty</th>
                        <th className="py-2 px-3 font-bold">UOM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFD3] bg-white">
                      {qcGroup.items.map((item, idx) => (
                        <tr key={item.id}>
                          <td className="py-2 px-3 font-mono text-stone-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono text-[#5B172E] font-semibold">{item.indentNumber || '—'}</td>
                          <td className="py-2 px-3 font-semibold text-stone-800">{item.materialName || '—'}</td>
                          <td className="py-2 px-3 text-stone-600">{item.color || '—'}</td>
                          <td className="py-2 px-3 text-right font-medium text-stone-700">{item.quantity ?? item.approvedQuantity ?? '—'}</td>
                          <td className="py-2 px-3 text-stone-600">{item.uom || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Color Check *</label>
                  <select
                    value={qcForm.colorCheck}
                    onChange={(e) => setQcForm({ ...qcForm, colorCheck: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                  >
                    <option value="Pass">Pass</option>
                    <option value="Fail">Fail</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Fabric Quality *</label>
                  <select
                    value={qcForm.fabricQuality}
                    onChange={(e) => setQcForm({ ...qcForm, fabricQuality: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                  >
                    <option value="Good">Good</option>
                    <option value="Average">Average</option>
                    <option value="Poor">Poor</option>
                    <option value="Damage">Damage</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Damage Quantity *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={qcForm.damageQty}
                    onChange={(e) => setQcForm({ ...qcForm, damageQty: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Image Attach</label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 hover:bg-[#FAF6F0] cursor-pointer text-stone-700 truncate">
                    <Upload className="w-3.5 h-3.5 text-[#5B172E] shrink-0" />
                    <span className="truncate">{qcImageFile ? qcImageFile.name : 'Choose image...'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setQcImageFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Remark</label>
                <textarea
                  rows={2}
                  value={qcForm.remark}
                  onChange={(e) => setQcForm({ ...qcForm, remark: e.target.value })}
                  placeholder="Enter QC inspection remarks (optional)..."
                  className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setQcGroup(null)}
                  className="px-4 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-stone-50 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingKey === qcGroup.key}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{updatingKey === qcGroup.key ? 'Submitting...' : 'Submit QC'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between">
              <span className="font-bold text-sm text-[#431021]">{viewGroup.poNumber} — Items</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#DECDB8] bg-white text-xs font-bold text-[#431021] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewGroup(null)}
                  className="p-1 rounded-lg text-stone-500 hover:bg-stone-200/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500">
                    <th className="py-2 px-2">Indent No.</th>
                    <th className="py-2 px-2">Material</th>
                    <th className="py-2 px-2">Color</th>
                    <th className="py-2 px-2 text-right">PO Qty</th>
                    <th className="py-2 px-2">UOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFD3]">
                  {viewGroup.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-2 font-mono">{it.indentNumber}</td>
                      <td className="py-2 px-2 font-semibold">{it.materialName}</td>
                      <td className="py-2 px-2">{it.color || '—'}</td>
                      <td className="py-2 px-2 text-right">{it.quantity ?? it.approvedQuantity}</td>
                      <td className="py-2 px-2">{it.uom}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
