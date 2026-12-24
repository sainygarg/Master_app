import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, PackageCheck, CheckCircle2, Clock, Search, Eye, X, Printer, Link2 } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { fetchIndents } from '../services/purchaseService';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function Receiving() {
  const { showToast } = useToastAlert();
  const [indents, setIndents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingKey, setUpdatingKey] = useState(null);
  const [viewGroup, setViewGroup] = useState(null);
  const [receivingGroup, setReceivingGroup] = useState(null);
  const [receivingQtys, setReceivingQtys] = useState({});
  const [receivingRemark, setReceivingRemark] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchIndents();
      setIndents(data || []);
    } catch (err) {
      showToast('Failed to load receiving records: ' + (err.message || 'Unknown error'), 'error');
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

  const pendingGroups = useMemo(
    () => groupByPo(indents.filter((i) => i.currentStage === 'receiving')),
    [indents]
  );

  const historyGroups = useMemo(() => {
    const baseGroups = groupByPo(
      indents.filter((i) => {
        if (['quality_check', 'return', 'completed'].includes(i.currentStage)) return true;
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
            key: `${g.key}_log_${idx}`,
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

  const openReceivingModal = (group) => {
    const qtyMap = {};
    group.items.forEach((it) => {
      qtyMap[it.id] = '';
    });
    setReceivingQtys(qtyMap);
    setReceivingRemark('');
    setReceivingGroup(group);
  };

  const handleMarkReceived = async (e) => {
    e.preventDefault();
    if (!receivingGroup) return;
    setUpdatingKey(receivingGroup.key);
    try {
      let anyRemaining = false;
      const updates = receivingGroup.items.map((item) => {
        const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
        let prevRec = 0;
        let prevLogs = [];
        try {
          const parsed = JSON.parse(item.approvalRemarks || '{}');
          prevRec = Number(parsed?.receiving?.receivingQty ?? 0);
          if (Array.isArray(parsed?.logs)) prevLogs = parsed.logs;
          if (prevLogs.length === 0 && prevRec > 0) {
            prevLogs = [{ receivingQty: prevRec, remainingQty: Math.max(0, poQty - prevRec), remark: '' }];
          }
        } catch { /* ignore */ }
        const curRec = Number(receivingQtys[item.id] ?? 0);
        const totalRec = prevRec + curRec;
        const remQty = Math.max(0, poQty - totalRec);
        if (remQty > 0) anyRemaining = true;
        return { item, curRec, totalRec, remQty, prevLogs };
      });

      const nextStage = anyRemaining ? 'receiving' : 'quality_check';

      await Promise.all(
        updates.map(async ({ item, curRec, totalRec, remQty, prevLogs }) => {
          const newLog = {
            receivingQty: curRec,
            remainingQty: remQty,
            remark: receivingRemark,
            receivedAt: new Date().toISOString()
          };
          const { error } = await supabase
            .from('purchase_indents')
            .update({
              current_stage: nextStage,
              approval_remarks: JSON.stringify({
                receiving: {
                  receivingQty: totalRec,
                  remainingQty: remQty,
                  remark: receivingRemark
                },
                logs: [...prevLogs, newLog]
              })
            })
            .eq('id', item.id);
          if (error) throw error;
        })
      );
      showToast(
        anyRemaining
          ? `PO ${receivingGroup.poNumber} partially received. Remaining qty stays in Pending.`
          : `PO ${receivingGroup.poNumber} fully received & moved to Quality Check.`,
        'success'
      );
      setReceivingGroup(null);
      await loadData();
    } catch (err) {
      showToast('Failed to update receiving status: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Receiving</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Verify delivered Purchase Orders and move them to Quality Check.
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

      {/* Table Card */}
      <div className="bg-white border border-[#E8DFD3] rounded-2xl shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 bg-[#FAF6F0] border-b border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#431021] uppercase tracking-wider">
            {activeTab === 'pending' ? 'Pending Receiving (From Delivery)' : 'Received History'}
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
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-500 bg-white">
                <th className="px-4 py-3 font-bold">Action</th>
                <th className="px-4 py-3 font-bold">PO No.</th>
                <th className="px-4 py-3 font-bold">Indent No.</th>
                <th className="px-4 py-3 font-bold">Items</th>
                <th className="px-4 py-3 font-bold">Vendor</th>
                <th className="px-4 py-3 font-bold">Expected Delivery</th>
                <th className="px-4 py-3 font-bold text-center">Total Received</th>
                <th className="px-4 py-3 font-bold text-center">Remaining Qty</th>
                <th className="px-4 py-3 font-bold">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-stone-400">
                    Loading receiving records...
                  </td>
                </tr>
              ) : displayedGroups.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-stone-400">
                    No {activeTab === 'pending' ? 'pending receiving' : 'receiving history'} found.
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
                            onClick={() => openReceivingModal(group)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>{updatingKey === group.key ? 'Updating...' : 'Mark Received'}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Received</span>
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
                    <td className="px-4 py-3 text-stone-600">
                      {group.deliveryDate}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-emerald-700 tabular-nums">
                      {activeTab === 'history' && group.logReceived !== undefined
                        ? group.logReceived
                        : group.items.reduce((sum, it) => {
                            try {
                              const p = JSON.parse(it.approvalRemarks || '{}');
                              return sum + Number(p?.receiving?.receivingQty ?? 0);
                            } catch { return sum; }
                          }, 0)}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-amber-700 tabular-nums">
                      {activeTab === 'history' && group.logRemaining !== undefined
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
                          if (first.attachmentUrl) {
                            window.open(first.attachmentUrl, '_blank');
                            return;
                          }
                          const subtotal = group.items.reduce((s, it) => s + Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0), 0);
                          const taxAmt = group.items.reduce((s, it) => s + (Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0) * Number(it.tax ?? 0)) / 100, 0);
                          const grand = subtotal + taxAmt;
                          const poDate = first.createdAt ? new Date(first.createdAt).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');
                          const rowsHtml = group.items.map((it, idx) => {
                            const q = Number(it.quantity ?? it.approvedQuantity ?? 0);
                            const r = Number(it.rate ?? 0);
                            const t = Number(it.tax ?? 0);
                            const tot = q * r * (1 + t / 100);
                            return `<tr><td>${idx + 1}</td><td>${it.indentNumber || '—'}</td><td><strong>${it.materialName || '—'}</strong></td><td>${it.color || '—'}</td><td style="text-align:right">${it.approvedQuantity ?? '—'}</td><td style="text-align:right">${q || '—'}</td><td>${it.uom || '—'}</td><td style="text-align:right">₹${r}</td><td style="text-align:right">${t}%</td><td style="text-align:right"><strong>₹${tot.toFixed(2)}</strong></td></tr>`;
                          }).join('');
                          const win = window.open('', '_blank');
                          if (win) {
                            win.document.write(`<!DOCTYPE html><html><head><title>${group.poNumber} - Purchase Order</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:32px;color:#292524;max-width:960px;margin:auto}h1{color:#431021;margin:0;text-align:center;font-size:26px}.sub{text-align:center;font-size:11px;letter-spacing:2px;color:#78716c;margin-bottom:20px}.bar{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #431021;padding-bottom:8px;margin-bottom:16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px}.card{border:1px solid #e8dfd3;border-radius:10px;padding:12px;background:#FAF6F0;font-size:12px;line-height:1.6}table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px}th,td{border-bottom:1px solid #e8dfd3;padding:8px;text-align:left}th{background:#FAF6F0;font-size:10px;text-transform:uppercase;color:#57534e}.sum{width:300px;margin-left:auto;border:1px solid #e8dfd3;border-radius:10px;padding:12px;background:#FAF6F0;font-size:12px}.sum div{display:flex;justify-content:space-between;margin-bottom:6px}.grand{border-top:1px solid #decbd8;padding-top:6px;font-weight:800;color:#431021;font-size:14px}.btn{background:#5B172E;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;margin-bottom:16px}@media print{.btn{display:none}}</style></head><body><button class="btn" onclick="window.print()">Download / Print PDF</button><h1>SAINY COUTURE</h1><div class="sub">LUXURY HAUTE COUTURE ATELIER • PROCUREMENT DESK</div><div class="bar"><div><strong style="font-size:18px;color:#431021">PURCHASE ORDER</strong><div style="font-size:10px;color:#78716c">ORIGINAL FOR TRADER / TRANSPORTER / SUPPLIER</div></div><div style="text-align:right;font-size:12px"><div><strong>PO No: ${group.poNumber}</strong></div><div>PO Date: ${poDate}</div></div></div><div class="grid"><div class="card"><strong>VENDOR</strong><br/>${group.vendorName}<br/>Address: ${first.vendorAddress || '—'}<br/>GSTIN: ${first.vendorGst || '—'}<br/>Contact: ${first.vendorPhone || '—'}<br/>Payment Term: ${first.paymentTerm || '—'}</div><div class="card"><strong>SHIP TO: SAINY COUTURE ATELIER</strong><br/>Main Avenue, Civil Lines, Raipur, CG - 492001<br/>GSTIN: 22AAAAA0000A1Z5<br/>Contact: +91 1234567890<br/><strong>Expected Delivery: ${group.deliveryDate}</strong></div></div><table><thead><tr><th>S.No</th><th>Indent No.</th><th>Material Name</th><th>Color</th><th style="text-align:right">Approved Qty</th><th style="text-align:right">PO Qty</th><th>UOM</th><th style="text-align:right">Rate</th><th style="text-align:right">Tax</th><th style="text-align:right">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table><div class="sum"><div><span>Taxable Subtotal:</span><span>₹${subtotal.toFixed(2)}</span></div><div><span>Tax Amount:</span><span>₹${taxAmt.toFixed(2)}</span></div><div class="grand"><span>Grand Total:</span><span>₹${grand.toFixed(2)}</span></div></div></body></html>`);
                            win.document.close();
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[10px] font-bold text-[#5B172E] transition-colors cursor-pointer"
                        title="Copy PO Link"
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

      {/* Material Receiving Details Modal */}
      {receivingGroup && (() => {
        const firstItem = receivingGroup.items[0] || {};
        const subtotal = receivingGroup.items.reduce((sum, item) => {
          const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
          const rate = Number(item.rate ?? 0);
          return sum + poQty * rate;
        }, 0);
        const taxAmount = receivingGroup.items.reduce((sum, item) => {
          const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
          const rate = Number(item.rate ?? 0);
          const tax = Number(item.tax ?? 0);
          return sum + (poQty * rate * tax) / 100;
        }, 0);
        const grandTotal = subtotal + taxAmount;
        const indentNums = [...new Set(receivingGroup.items.map((i) => i.indentNumber).filter(Boolean))];

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-gradient-to-r from-[#5B172E] to-[#431021] text-white flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold">Material Receiving Details</h2>
                <p className="text-[11px] text-white/75">
                  {receivingGroup.poNumber} • {receivingGroup.vendorName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (firstItem.attachmentUrl) {
                      window.open(firstItem.attachmentUrl, '_blank');
                    } else {
                      setViewGroup(receivingGroup);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#431021] hover:bg-[#FAF6F0] text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview PO Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceivingGroup(null)}
                  className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleMarkReceived} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Vendor Details */}
              <div className="border border-[#E8DFD3] rounded-xl p-3.5 bg-[#FAF6F0]/40 space-y-1">
                <div className="flex items-center justify-between pb-1 border-b border-[#E8DFD3]">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500">Vendor</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-stone-500 font-medium">
                      Expected Delivery: <strong className="font-mono text-stone-800">{receivingGroup.deliveryDate}</strong>
                    </span>
                    {firstItem.vendorType && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#DECDB8] text-[10px] font-bold text-[#5B172E]">
                        {firstItem.vendorType}
                      </span>
                    )}
                  </div>
                </div>
                <div className="pt-0.5 font-bold text-sm text-[#431021]">
                  {receivingGroup.vendorName}{' '}
                  {firstItem.vendorPhone && (
                    <span className="text-xs font-normal text-stone-500">({firstItem.vendorPhone})</span>
                  )}
                </div>
                <div className="text-stone-600"><span className="text-stone-400">Address:</span> {firstItem.vendorAddress || '—'}</div>
                <div className="text-stone-600"><span className="text-stone-400">GSTIN:</span> <span className="font-semibold text-stone-800">{firstItem.vendorGst || '—'}</span></div>
                <div className="text-stone-600"><span className="text-stone-400">Contact Name:</span> {firstItem.vendorContactPerson || '—'}</div>
                <div className="text-stone-600"><span className="text-stone-400">Payment Term:</span> <span className="font-semibold text-[#5B172E]">{firstItem.paymentTerm || '—'}</span></div>
              </div>

              <div className="border border-[#E8DFD3] rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider font-bold text-[#431021]">
                  Items & Receiving Quantity ({receivingGroup.items.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-white border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500">
                        <th className="py-2 px-3 font-bold">S.No</th>
                        <th className="py-2 px-3 font-bold">Indent No.</th>
                        <th className="py-2 px-3 font-bold">Material Name</th>
                        <th className="py-2 px-3 font-bold">Color</th>
                        <th className="py-2 px-3 font-bold text-right">PO Qty</th>
                        <th className="py-2 px-3 font-bold">UOM</th>
                        <th className="py-2 px-3 font-bold text-right">Total Received</th>
                        <th className="py-2 px-3 font-bold text-right">Receiving Qty *</th>
                        <th className="py-2 px-3 font-bold text-right">Remaining Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFD3] bg-white">
                      {receivingGroup.items.map((item, idx) => {
                        const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
                        let prevRec = 0;
                        try {
                          const parsed = JSON.parse(item.approvalRemarks || '{}');
                          prevRec = Number(parsed?.receiving?.receivingQty ?? 0);
                        } catch { /* ignore */ }
                        const curRec = Number(receivingQtys[item.id] || 0);
                        const totalRec = prevRec + curRec;
                        const remQty = Math.max(0, poQty - totalRec);
                        return (
                          <tr key={item.id}>
                            <td className="py-2 px-3 font-mono text-stone-500">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono text-[#5B172E] font-semibold">{item.indentNumber || '—'}</td>
                            <td className="py-2 px-3 font-semibold text-stone-800">{item.materialName || '—'}</td>
                            <td className="py-2 px-3 text-stone-600">{item.color || '—'}</td>
                            <td className="py-2 px-3 text-right font-medium text-stone-700">{poQty || '—'}</td>
                            <td className="py-2 px-3 text-stone-600">{item.uom || '—'}</td>
                            <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums">
                              {totalRec}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                required
                                min="0"
                                step="any"
                                placeholder="0"
                                value={receivingQtys[item.id] ?? ''}
                                onChange={(e) =>
                                  setReceivingQtys((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                className="w-24 px-2.5 py-1 text-right rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-bold text-[#431021]"
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-amber-700 tabular-nums">
                              {remQty}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Terms & Summary of Charges */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-7">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500 block mb-1">
                    Terms & Special Notes
                  </span>
                  <div className="border border-[#E8DFD3] rounded-xl p-3 bg-[#FAF6F0]/40 text-xs text-stone-600 min-h-[76px]">
                    Ref Indents: {indentNums.join(', ') || '—'}. Please supply strictly as per specifications.
                  </div>
                </div>
                <div className="md:col-span-5 border border-[#E8DFD3] rounded-xl p-3.5 bg-[#FAF6F0]/40 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between pb-1 border-b border-[#E8DFD3]">
                    <span className="font-bold text-[#431021]">Summary of Charges</span>
                    <span className="text-[10px] text-stone-400 font-bold">INR (₹)</span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Taxable Subtotal:</span>
                    <span className="font-bold text-stone-800 tabular-nums">₹{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Tax Amount:</span>
                    <span className="font-bold text-stone-800 tabular-nums">₹{taxAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E8DFD3] text-sm">
                    <span className="font-bold text-[#431021]">Grand Total:</span>
                    <span className="font-black text-[#431021] tabular-nums">₹{grandTotal.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={receivingRemark}
                  onChange={(e) => setReceivingRemark(e.target.value)}
                  placeholder="Any receiving remarks, shortage/damage notes (optional)..."
                  className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setReceivingGroup(null)}
                  className="px-4 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-stone-50 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingKey === receivingGroup.key}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{updatingKey === receivingGroup.key ? 'Submitting...' : 'Submit & Mark Received'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* View PO Document Modal */}
      {viewGroup && (() => {
        const firstItem = viewGroup.items[0] || {};
        const subtotal = viewGroup.items.reduce((sum, item) => {
          const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
          const rate = Number(item.rate ?? 0);
          return sum + poQty * rate;
        }, 0);
        const taxAmount = viewGroup.items.reduce((sum, item) => {
          const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
          const rate = Number(item.rate ?? 0);
          const tax = Number(item.tax ?? 0);
          return sum + (poQty * rate * tax) / 100;
        }, 0);
        const grandTotal = subtotal + taxAmount;
        const indentNums = [...new Set(viewGroup.items.map((i) => i.indentNumber).filter(Boolean))];
        const poDateStr = firstItem.createdAt
          ? new Date(firstItem.createdAt).toLocaleDateString('en-GB')
          : new Date().toLocaleDateString('en-GB');

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-xs print:static print:p-0 print:bg-white print:block">
            <div className="bg-[#FAF8F5] border border-[#DECDB8] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none print:overflow-visible print:block">
              <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#E8DFD3] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
                <div>
                  <span className="text-[10px] uppercase tracking-widest font-bold text-stone-400 block">
                    Purchase Order Document
                  </span>
                  <span className="text-xs font-bold text-[#431021]">{viewGroup.poNumber}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#431021] shadow-2xs transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Preview PDF / Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewGroup(null)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-8 overflow-y-auto flex-1 bg-white">
                <div className="text-center pb-5">
                  <h2 className="font-serif text-2xl sm:text-3xl font-black tracking-wide text-[#431021]">
                    SAINY COUTURE
                  </h2>
                  <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500 mt-1">
                    Luxury Haute Couture Atelier • Procurement Desk
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between pb-3 border-b-2 border-[#431021] gap-2">
                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">PURCHASE ORDER</h3>
                    <p className="text-[10px] uppercase tracking-wider text-stone-500">
                      Original for Trader / Transporter / Supplier
                    </p>
                  </div>
                  <div className="sm:text-right text-xs">
                    <div className="font-bold text-[#431021]">
                      PO No: <span className="font-mono">{viewGroup.poNumber}</span>
                    </div>
                    <div className="text-stone-500 text-[11px]">
                      PO Date: <span className="font-mono font-semibold text-stone-700">{poDateStr}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                  <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#E8DFD3]">
                      <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500">Vendor</span>
                      {firstItem.vendorType && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#DECDB8] text-[10px] font-bold text-[#5B172E]">
                          {firstItem.vendorType}
                        </span>
                      )}
                    </div>
                    <div className="pt-1 font-bold text-sm text-[#431021]">
                      {viewGroup.vendorName}{' '}
                      {firstItem.vendorPhone && (
                        <span className="text-xs font-normal text-stone-500">({firstItem.vendorPhone})</span>
                      )}
                    </div>
                    <div className="text-stone-600"><span className="text-stone-400">Address:</span> {firstItem.vendorAddress || '—'}</div>
                    <div className="text-stone-600"><span className="text-stone-400">GSTIN:</span> <span className="font-semibold text-stone-800">{firstItem.vendorGst || '—'}</span></div>
                    <div className="text-stone-600"><span className="text-stone-400">Contact Name:</span> {firstItem.vendorContactPerson || '—'}</div>
                    <div className="text-stone-600"><span className="text-stone-400">Contact:</span> {firstItem.vendorPhone || '—'}</div>
                    <div className="text-stone-600"><span className="text-stone-400">Payment Term:</span> <span className="font-semibold text-[#5B172E]">{firstItem.paymentTerm || '—'}</span></div>
                  </div>

                  <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 flex flex-col justify-between text-xs">
                    <div className="space-y-1.5">
                      <div className="pb-1.5 border-b border-[#E8DFD3]">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500">Ship To:</span>
                      </div>
                      <div className="pt-1 font-bold text-sm text-[#431021]">SAINY COUTURE ATELIER</div>
                      <div className="text-stone-600">Address: Sainy Couture Atelier, Main Avenue, Civil Lines, Raipur, Chhattisgarh - 492001</div>
                      <div className="text-stone-600">GSTIN: <span className="font-semibold text-stone-800">22AAAAA0000A1Z5</span></div>
                      <div className="text-stone-600">Contact: +91 1234567890</div>
                      <div className="text-stone-600">Email: purchase@sainycouture.com</div>
                    </div>
                    <div className="pt-3 mt-3 border-t border-[#E8DFD3] flex items-center justify-between">
                      <span className="text-stone-500 font-medium">Expected Delivery:</span>
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-[#DECDB8] font-mono font-bold text-stone-800">
                        {viewGroup.deliveryDate}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 border border-[#E8DFD3] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[780px] print:min-w-0">
                    <thead>
                      <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-600">
                        <th className="py-2.5 px-3 font-bold">S.No</th>
                        <th className="py-2.5 px-3 font-bold">Indent No.</th>
                        <th className="py-2.5 px-3 font-bold">Material Name</th>
                        <th className="py-2.5 px-3 font-bold">Color</th>
                        <th className="py-2.5 px-3 font-bold text-right">Approved Qty</th>
                        <th className="py-2.5 px-3 font-bold text-right">PO Qty</th>
                        <th className="py-2.5 px-3 font-bold">UOM</th>
                        <th className="py-2.5 px-3 font-bold text-right">Rate / Unit (₹)</th>
                        <th className="py-2.5 px-3 font-bold text-right">Tax (%)</th>
                        <th className="py-2.5 px-3 font-bold text-right">Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFD3] bg-white">
                      {viewGroup.items.map((item, idx) => {
                        const poQty = Number(item.quantity ?? item.approvedQuantity ?? 0);
                        const rate = Number(item.rate ?? 0);
                        const tax = Number(item.tax ?? 0);
                        const total = poQty * rate * (1 + tax / 100);
                        return (
                          <tr key={item.id}>
                            <td className="py-2.5 px-3 font-mono text-stone-500">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#5B172E]">{item.indentNumber || '—'}</td>
                            <td className="py-2.5 px-3 font-semibold text-stone-800">{item.materialName || '—'}</td>
                            <td className="py-2.5 px-3 text-stone-600">{item.color || '—'}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-700 tabular-nums">{item.approvedQuantity ?? '—'}</td>
                            <td className="py-2.5 px-3 text-right font-semibold text-stone-800 tabular-nums">{poQty || '—'}</td>
                            <td className="py-2.5 px-3 text-stone-600">{item.uom || '—'}</td>
                            <td className="py-2.5 px-3 text-right font-medium text-stone-800 tabular-nums">{item.rate != null ? `₹${rate}` : '—'}</td>
                            <td className="py-2.5 px-3 text-right text-stone-600 tabular-nums">{item.tax != null ? `${tax}%` : '0%'}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-[#431021] tabular-nums">₹{total.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-5">
                  <div className="md:col-span-7">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500 block mb-1.5">
                      Terms & Special Notes
                    </span>
                    <div className="border border-[#E8DFD3] rounded-xl p-3.5 bg-[#FAF6F0]/40 text-xs text-stone-600 min-h-[84px]">
                      Ref Indents: {indentNums.join(', ') || '—'}. Please supply strictly as per specifications.
                    </div>
                  </div>
                  <div className="md:col-span-5 border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#E8DFD3]">
                      <span className="font-bold text-[#431021]">Summary of Charges</span>
                      <span className="text-[10px] text-stone-400 font-bold">INR (₹)</span>
                    </div>
                    <div className="flex items-center justify-between text-stone-600">
                      <span>Taxable Subtotal:</span>
                      <span className="font-bold text-stone-800 tabular-nums">₹{subtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between text-stone-600">
                      <span>Tax Amount:</span>
                      <span className="font-bold text-stone-800 tabular-nums">₹{taxAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E8DFD3] text-sm">
                      <span className="font-bold text-[#431021]">Grand Total:</span>
                      <span className="font-black text-[#431021] tabular-nums">₹{grandTotal.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-6 py-3 bg-[#FAF6F0] border-t border-[#E8DFD3] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
                <span className="text-[11px] text-stone-500">
                  PO Reference: <strong className="text-[#431021]">{viewGroup.poNumber}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setViewGroup(null)}
                  className="px-4 py-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-stone-50 text-xs font-bold text-stone-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
