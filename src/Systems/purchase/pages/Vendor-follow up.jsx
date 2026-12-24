import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Truck, CheckCircle2, Clock, Search, Eye, X, Printer, Upload, ExternalLink, Link2 } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { fetchIndents } from '../services/purchaseService';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function VendorFollowUp() {
  const { showToast } = useToastAlert();
  const [indents, setIndents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingKey, setUpdatingKey] = useState(null);
  const [viewGroup, setViewGroup] = useState(null);
  const [deliveryGroup, setDeliveryGroup] = useState(null);
  const [transporterForm, setTransporterForm] = useState({
    transporterName: '',
    vehicleNo: '',
    driverName: '',
    driverNumber: '',
    trackingNumber: '',
    freightCharges: 'No',
    freightAmount: '',
    advanceAmount: '',
    remarks: ''
  });
  const [dispatchQtys, setDispatchQtys] = useState({});
  const [poCopyFile, setPoCopyFile] = useState(null);
  const [uploadingCopy, setUploadingCopy] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchIndents();
      setIndents(data || []);
    } catch (err) {
      showToast('Failed to load delivery records: ' + (err.message || 'Unknown error'), 'error');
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
    () => groupByPo(indents.filter((i) => i.currentStage === 'vendor_follow_up')),
    [indents]
  );

  const historyGroups = useMemo(
    () =>
      groupByPo(
        indents.filter((i) =>
          ['receiving', 'quality_check', 'return', 'completed'].includes(i.currentStage)
        )
      ),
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

  const openDeliveryModal = (group) => {
    const qtyMap = {};
    group.items.forEach((it) => {
      qtyMap[it.id] = String(it.quantity ?? it.approvedQuantity ?? '');
    });
    setDispatchQtys(qtyMap);
    setTransporterForm({
      transporterName: '',
      vehicleNo: '',
      driverName: '',
      driverNumber: '',
      trackingNumber: '',
      freightCharges: 'No',
      freightAmount: ''
      ,advanceAmount: '',
      remarks: ''
    });
    setDeliveryGroup(group);
  };

  const handleMarkDelivered = async (e) => {
    e.preventDefault();
    if (!deliveryGroup) return;
    if (transporterForm.freightCharges === 'Yes' && !String(transporterForm.freightAmount).trim()) {
      showToast('Please enter Freight Charges amount.', 'error');
      return;
    }
    setUpdatingKey(deliveryGroup.key);
    try {
      await Promise.all(
        deliveryGroup.items.map(async (item) => {
          const { error } = await supabase
            .from('purchase_indents')
            .update({
              current_stage: 'receiving',
              vendor_selection_remarks: JSON.stringify({
                transporter: {
                  ...transporterForm,
                  dispatchQty: dispatchQtys[item.id] ?? item.quantity ?? ''
                }
              })
            })
            .eq('id', item.id);
          if (error) throw error;
        })
      );
      showToast(`PO ${deliveryGroup.poNumber} marked as Delivered & moved to Receiving.`, 'success');
      setDeliveryGroup(null);
      await loadData();
    } catch (err) {
      showToast('Failed to update delivery status: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleUploadPoCopy = async () => {
    if (!viewGroup || !poCopyFile) return;
    setUploadingCopy(true);
    try {
      const ext = poCopyFile.name.split('.').pop() || 'pdf';
      const path = `purchase-po-copies/${viewGroup.poNumber}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('order-images')
        .upload(path, poCopyFile, { upsert: true });
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl || '';

      const ids = viewGroup.items.map((i) => i.id);
      const { error: dbErr } = await supabase
        .from('purchase_indents')
        .update({ attachment_url: publicUrl, attachment_name: poCopyFile.name })
        .in('id', ids);
      if (dbErr) throw dbErr;

      showToast(`PO Copy uploaded & saved for ${viewGroup.poNumber}.`, 'success');
      setPoCopyFile(null);
      setViewGroup((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((i) => ({
                ...i,
                attachmentUrl: publicUrl,
                attachmentName: poCopyFile.name
              }))
            }
          : null
      );
      await loadData();
    } catch (err) {
      showToast('Failed to upload PO Copy: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setUploadingCopy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Delivery</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Track generated Purchase Orders awaiting delivery and move them to Receiving.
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
            {activeTab === 'pending' ? 'Pending Deliveries (From PO)' : 'Delivered History'}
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
                <th className="px-4 py-3 font-bold">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-stone-400">
                    Loading delivery records...
                  </td>
                </tr>
              ) : displayedGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-stone-400">
                    No {activeTab === 'pending' ? 'pending deliveries' : 'delivery history'} found.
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
                          title="View PO Items"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {activeTab === 'pending' ? (
                          <button
                            type="button"
                            disabled={updatingKey === group.key}
                            onClick={() => openDeliveryModal(group)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>{updatingKey === group.key ? 'Updating...' : 'Mark Delivered'}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Delivered</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#5B172E]">
                      {group.poNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-stone-600">
                      {group.indentNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF6F0] border border-[#DECDB8] text-[11px] font-bold text-[#431021]">
                        {group.items.length} {group.items.length === 1 ? 'Item' : 'Items'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-stone-800">
                      {group.vendorName}
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {group.deliveryDate}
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

      {/* Transporter Details Modal */}
      {deliveryGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-gradient-to-r from-[#5B172E] to-[#431021] text-white flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold">Transporter & Dispatch Details</h2>
                <p className="text-[11px] text-white/75">
                  {deliveryGroup.poNumber} • {deliveryGroup.vendorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryGroup(null)}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMarkDelivered} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Transporter Name *</label>
                  <input
                    type="text"
                    required
                    value={transporterForm.transporterName}
                    onChange={(e) => setTransporterForm({ ...transporterForm, transporterName: e.target.value })}
                    placeholder="e.g. Blue Dart / Delhivery"
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Vehicle No *</label>
                  <input
                    type="text"
                    required
                    value={transporterForm.vehicleNo}
                    onChange={(e) => setTransporterForm({ ...transporterForm, vehicleNo: e.target.value })}
                    placeholder="e.g. CG04AB1234"
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Tracking Number</label>
                  <input
                    type="text"
                    value={transporterForm.trackingNumber}
                    onChange={(e) => setTransporterForm({ ...transporterForm, trackingNumber: e.target.value })}
                    placeholder="AWB / LR / Tracking No."
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Driver Name</label>
                  <input
                    type="text"
                    value={transporterForm.driverName}
                    onChange={(e) => setTransporterForm({ ...transporterForm, driverName: e.target.value })}
                    placeholder="Driver full name (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Driver Number</label>
                  <input
                    type="tel"
                    value={transporterForm.driverNumber}
                    onChange={(e) => setTransporterForm({ ...transporterForm, driverNumber: e.target.value })}
                    placeholder="10-digit mobile number (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Freight Charges *</label>
                  <select
                    value={transporterForm.freightCharges}
                    onChange={(e) =>
                      setTransporterForm({
                        ...transporterForm,
                        freightCharges: e.target.value,
                        freightAmount: e.target.value === 'No' ? '' : transporterForm.freightAmount
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                  >
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
                {transporterForm.freightCharges === 'Yes' && (
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Freight Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={transporterForm.freightAmount}
                      onChange={(e) => setTransporterForm({ ...transporterForm, freightAmount: e.target.value })}
                      placeholder="Enter amount in ₹"
                      className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-bold text-stone-700 mb-1">If Any Advance (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={transporterForm.advanceAmount}
                    onChange={(e) => setTransporterForm({ ...transporterForm, advanceAmount: e.target.value })}
                    placeholder="Advance amount (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Remarks</label>
                  <textarea
                    rows={2}
                    value={transporterForm.remarks}
                    onChange={(e) => setTransporterForm({ ...transporterForm, remarks: e.target.value })}
                    placeholder="Any dispatch or transporter remarks (optional)..."
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
              </div>

              {/* Items & Dispatch Qty Table */}
              <div className="border border-[#E8DFD3] rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider font-bold text-[#431021]">
                  Items & Dispatch Quantity ({deliveryGroup.items.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[620px]">
                    <thead>
                      <tr className="bg-white border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500">
                        <th className="py-2 px-3 font-bold">S.No</th>
                        <th className="py-2 px-3 font-bold">Indent No.</th>
                        <th className="py-2 px-3 font-bold">Material Name</th>
                        <th className="py-2 px-3 font-bold">Color</th>
                        <th className="py-2 px-3 font-bold text-right">PO Qty</th>
                        <th className="py-2 px-3 font-bold">UOM</th>
                        <th className="py-2 px-3 font-bold text-right">Dispatch Qty *</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DFD3] bg-white">
                      {deliveryGroup.items.map((item, idx) => (
                        <tr key={item.id}>
                          <td className="py-2 px-3 font-mono text-stone-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono text-[#5B172E] font-semibold">{item.indentNumber || '—'}</td>
                          <td className="py-2 px-3 font-semibold text-stone-800">{item.materialName || '—'}</td>
                          <td className="py-2 px-3 text-stone-600">{item.color || '—'}</td>
                          <td className="py-2 px-3 text-right font-medium text-stone-700">{item.quantity ?? item.approvedQuantity ?? '—'}</td>
                          <td className="py-2 px-3 text-stone-600">{item.uom || '—'}</td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              required
                              min="0"
                              step="any"
                              value={dispatchQtys[item.id] ?? ''}
                              onChange={(e) =>
                                setDispatchQtys((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              className="w-24 px-2.5 py-1 text-right rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-bold text-[#431021]"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setDeliveryGroup(null)}
                  className="px-4 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-stone-50 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingKey === deliveryGroup.key}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{updatingKey === deliveryGroup.key ? 'Submitting...' : 'Submit & Mark Delivered'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
              {/* Top Action Bar */}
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
                    onClick={() => {
                      setPoCopyFile(null);
                      setViewGroup(null);
                    }}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable PO Document Body */}
              <div className="p-5 sm:p-8 overflow-y-auto flex-1 bg-white">
                {/* Brand Header */}
                <div className="text-center pb-5">
                  <h2 className="font-serif text-2xl sm:text-3xl font-black tracking-wide text-[#431021]">
                    SAINY COUTURE
                  </h2>
                  <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500 mt-1">
                    Luxury Haute Couture Atelier • Procurement Desk
                  </p>
                </div>

                {/* PO Title & Number */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between pb-3 border-b-2 border-[#431021] gap-2">
                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">
                      PURCHASE ORDER
                    </h3>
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

                {/* Vendor & Ship To Cards */}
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
                    <div className="text-stone-600">
                      <span className="text-stone-400">Address:</span> {firstItem.vendorAddress || '—'}
                    </div>
                    <div className="text-stone-600">
                      <span className="text-stone-400">GSTIN:</span>{' '}
                      <span className="font-semibold text-stone-800">{firstItem.vendorGst || '—'}</span>
                    </div>
                    <div className="text-stone-600">
                      <span className="text-stone-400">Contact Name:</span> {firstItem.vendorContactPerson || '—'}
                    </div>
                    <div className="text-stone-600">
                      <span className="text-stone-400">Contact:</span> {firstItem.vendorPhone || '—'}
                    </div>
                    <div className="text-stone-600">
                      <span className="text-stone-400">Payment Term:</span>{' '}
                      <span className="font-semibold text-[#5B172E]">{firstItem.paymentTerm || '—'}</span>
                    </div>
                  </div>

                  <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 flex flex-col justify-between text-xs">
                    <div className="space-y-1.5">
                      <div className="pb-1.5 border-b border-[#E8DFD3]">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500">Ship To:</span>
                      </div>
                      <div className="pt-1 font-bold text-sm text-[#431021]">SAINY COUTURE ATELIER</div>
                      <div className="text-stone-600">
                        Address: Sainy Couture Atelier, Main Avenue, Civil Lines, Raipur, Chhattisgarh - 492001
                      </div>
                      <div className="text-stone-600">
                        GSTIN: <span className="font-semibold text-stone-800">22AAAAA0000A1Z5</span>
                      </div>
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

                {/* Items Table */}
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

                {/* Terms & Summary of Charges */}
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

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 mt-10 pt-4 border-t border-[#E8DFD3] text-center text-xs">
                  <div>
                    <div className="italic text-stone-400 text-[11px] pb-2 border-b border-stone-300">
                      {viewGroup.vendorName}'s Sign & Stamp
                    </div>
                    <div className="font-bold text-stone-800 mt-1.5">Vendor Acceptance</div>
                    <div className="text-[10px] text-stone-400">Date & Stamp</div>
                  </div>
                  <div>
                    <div className="font-bold text-[#431021] text-[11px] pb-2 border-b border-stone-300">
                      For SAINY COUTURE
                    </div>
                    <div className="font-bold text-stone-800 mt-1.5">Authorized Signatory</div>
                    <div className="text-[10px] text-stone-400">Purchase Department</div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-4 sm:px-6 py-3 bg-[#FAF6F0] border-t border-[#E8DFD3] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
                <span className="text-[11px] text-stone-500">
                  PO Reference: <strong className="text-[#431021]">{viewGroup.poNumber}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPoCopyFile(null);
                    setViewGroup(null);
                  }}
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
