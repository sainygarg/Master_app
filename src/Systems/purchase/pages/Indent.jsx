import React, { useEffect, useState, useMemo } from 'react';
import { PlusCircle, ClipboardList, X, Upload, Paperclip, Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import {
  fetchIndentList as fetchIndents,
  groupIndentsByNumber,
  createIndent,
  createIndentGroup,
  generateNextIndentNumber,
  uploadIndentAttachment
} from '../services/purchaseService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const UOMS = ['Meters', 'Yards', 'Pieces', 'Kg', 'Grams', 'Rolls', 'Sets', 'Boxes', 'Dozens', 'Liters'];

export default function Indent() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canCreateIndent = isApexAdmin(user) || canModify(user, '/purchase/indent');
  const [indents, setIndents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    indentNumber: '',
    indentDate: new Date().toISOString().split('T')[0],
    requester: user?.name || user?.username || '',
    priority: 'Medium',
    requiredDate: ''
  });

  const [items, setItems] = useState([
    {
      id: 1,
      materialName: '',
      color: '',
      size: '',
      uom: 'Meters',
      quantity: '',
      specification: '',
      attachmentMode: 'file',
      attachmentFile: null,
      attachmentUrlInput: ''
    }
  ]);

  useEffect(() => {
    fetchIndents()
      .then((rows) => setIndents(rows))
      .finally(() => setLoading(false));
  }, []);

  const openModal = () => {
    setForm({
      indentNumber: generateNextIndentNumber(indents),
      indentDate: new Date().toISOString().split('T')[0],
      requester: user?.name || user?.username || '',
      priority: 'Medium',
      requiredDate: '',
      specification: ''
    });
    setItems([
      {
        id: Date.now(),
        materialName: '',
        color: '',
        size: '',
        uom: 'Meters',
        quantity: '',
        specification: '',
        attachmentMode: 'file',
        attachmentFile: null,
        attachmentUrlInput: ''
      }
    ]);
    setIsModalOpen(true);
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        materialName: '',
        color: '',
        size: '',
        uom: 'Meters',
        quantity: '',
        specification: '',
        attachmentMode: 'file',
        attachmentFile: null,
        attachmentUrlInput: ''
      }
    ]);
  };

  const handleRemoveItem = (idx) => {
    if (items.length <= 1) {
      showToast('At least one material item is required.', 'info');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleItemFieldChange = (idx, field, value) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.indentNumber.trim()) {
      showToast('Please specify an Indent Number.', 'error');
      return;
    }

    // Validate that all items have Material Name and Quantity
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.materialName.trim()) {
        showToast(`Material #${i + 1}: Please enter a Material Name.`, 'error');
        return;
      }
      if (!it.quantity || Number(it.quantity) <= 0) {
        showToast(`Material #${i + 1}: Please specify a valid Quantity.`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      // Process attachments per material item
      const processedItems = await Promise.all(
        items.map(async (item) => {
          let attachmentUrl = '';
          let attachmentName = '';

          if (item.attachmentMode === 'file' && item.attachmentFile) {
            const uploaded = await uploadIndentAttachment(item.attachmentFile, form.indentNumber);
            attachmentUrl = uploaded.url;
            attachmentName = uploaded.name;
          } else if (item.attachmentMode === 'url' && item.attachmentUrlInput?.trim()) {
            attachmentUrl = item.attachmentUrlInput.trim();
            attachmentName = attachmentUrl.split('/').pop()?.split('?')[0] || 'External Link';
          }

          return {
            ...item,
            attachmentUrl,
            attachmentName,
            specification: (item.specification || '').trim()
          };
        })
      );

      const createdRows = await createIndentGroup({
        indentNumber: form.indentNumber.trim(),
        indentDate: form.indentDate,
        requester: form.requester,
        priority: form.priority,
        requiredDate: form.requiredDate,
        items: processedItems
      });

      setIndents((prev) => [...createdRows, ...prev]);
      showToast(
        `Indent ${form.indentNumber} created with ${items.length} material item(s) in group!`,
        'success'
      );
      setIsModalOpen(false);
    } catch (err) {
      showToast('Failed to create indent: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const groupedIndents = useMemo(() => groupIndentsByNumber(indents), [indents]);
  const [expandedIndents, setExpandedIndents] = useState({});

  const toggleExpand = (indentNumber) => {
    setExpandedIndents((prev) => ({ ...prev, [indentNumber]: !prev[indentNumber] }));
  };

  return (
    <div className="space-y-3.5">
      <div className="bg-white rounded-2xl p-5 border border-[#E8DFD3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021] flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#9B783E]" />
            <span>Purchase Indent</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            Raise material indents with specifications, priority, and required delivery dates.
          </p>
        </div>

        {canCreateIndent && (
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#5B172E] to-[#802243] hover:from-[#431021] hover:to-[#5B172E] shadow-xs transition-all cursor-pointer shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Create Indent</span>
          </button>
        )}
      </div>

      {/* Indents Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF7F2] border-b border-[#E8DFD3] text-[11px] font-bold uppercase tracking-wider text-stone-600 whitespace-nowrap">
                <th className="py-3.5 px-4">Indent No.</th>
                <th className="py-3.5 px-4">Indent Date</th>
                <th className="py-3.5 px-4">Requester</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Required Date</th>
                <th className="py-3.5 px-4">Material Name</th>
                <th className="py-3.5 px-4">Color / Size</th>
                <th className="py-3.5 px-4">Qty &amp; UOM</th>
                <th className="py-3.5 px-4">Attachment</th>
                <th className="py-3.5 px-4">Specification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7DC]">
              {!loading && groupedIndents.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-12 px-4 text-center text-stone-500">
                    No indents raised yet. Click <strong>+ Create Indent</strong> to add one.
                  </td>
                </tr>
              )}
              {groupedIndents.map((row) => {
                const isMulti = row.items.length > 1;
                const isExpanded = !!expandedIndents[row.indentNumber];
                const first = row.items[0] || row;
                return (
                  <React.Fragment key={row.indentNumber || row.id}>
                    <tr
                      onClick={() => isMulti && toggleExpand(row.indentNumber)}
                      className={`hover:bg-[#FCFAF7] ${isMulti ? 'cursor-pointer' : ''}`}
                    >
                      <td className="py-3 px-4 font-bold text-[#5B172E] whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isMulti && (
                            <span className="text-stone-400">
                              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            </span>
                          )}
                          <span>{row.indentNumber}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-stone-600 whitespace-nowrap">{row.indentDate || '—'}</td>
                      <td className="py-3 px-4 font-semibold text-stone-800 whitespace-nowrap">{row.requester || '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.priority === 'Urgent' ? 'bg-rose-100 text-rose-800' :
                          row.priority === 'High' ? 'bg-amber-100 text-amber-800' :
                          'bg-stone-100 text-stone-700'
                        }`}>
                          {row.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' :
                          row.status === 'Hold' ? 'bg-amber-100 text-amber-800' :
                          row.status === 'Rejected' ? 'bg-rose-100 text-rose-800' :
                          'bg-stone-100 text-stone-700'
                        }`}>
                          {row.status || 'Pending Approval'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-stone-600 whitespace-nowrap">{row.requiredDate || '—'}</td>
                      <td className="py-3 px-4 font-semibold text-stone-900">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate max-w-[180px]" title={row.items.map((i) => i.materialName).join(', ')}>
                            {first.materialName}
                          </span>
                          {isMulti && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 shrink-0">
                              +{row.items.length - 1} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-stone-600 whitespace-nowrap">
                        {isMulti ? 'Multiple' : ([first.color, first.size].filter(Boolean).join(' • ') || '—')}
                      </td>
                      <td className="py-3 px-4 font-bold text-stone-800 whitespace-nowrap">
                        {isMulti ? `${row.items.length} items` : `${first.quantity} ${first.uom}`}
                      </td>
                      <td className="py-3 px-4">
                        {!isMulti && first.attachmentUrl ? (
                          <a
                            href={first.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[#5B172E] hover:underline font-semibold"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            <span className="truncate max-w-[120px]">{first.attachmentName || 'View'}</span>
                          </a>
                        ) : (isMulti ? <span className="text-stone-400">—</span> : '—')}
                      </td>
                      <td className="py-3 px-4 text-stone-600 max-w-xs truncate" title={first.specification}>
                        {isMulti ? '—' : (first.specification || '—')}
                      </td>
                    </tr>

                    {isMulti && isExpanded && row.items.map((it, idx) => (
                      <tr key={it.id || idx} className="bg-[#FAF8F5] text-xs border-t border-[#EFE7DC]/60">
                        <td className="py-2 px-4 pl-9 text-stone-500 font-medium whitespace-nowrap">
                          Item #{idx + 1}
                        </td>
                        <td className="py-2 px-4 text-stone-500 whitespace-nowrap">{it.indentDate || row.indentDate || '—'}</td>
                        <td className="py-2 px-4 text-stone-700 whitespace-nowrap">{it.requester || row.requester || '—'}</td>
                        <td className="py-2 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            (it.priority || row.priority) === 'Urgent' ? 'bg-rose-100 text-rose-800' :
                            (it.priority || row.priority) === 'High' ? 'bg-amber-100 text-amber-800' :
                            'bg-stone-100 text-stone-700'
                          }`}>
                            {it.priority || row.priority}
                          </span>
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            (it.status || row.status) === 'Approved' ? 'bg-emerald-100 text-emerald-800' :
                            (it.status || row.status) === 'Hold' ? 'bg-amber-100 text-amber-800' :
                            (it.status || row.status) === 'Rejected' ? 'bg-rose-100 text-rose-800' :
                            'bg-stone-100 text-stone-700'
                          }`}>
                            {it.status || row.status || 'Pending Approval'}
                          </span>
                        </td>
                        <td className="py-2 px-4 text-stone-500 whitespace-nowrap">{it.requiredDate || row.requiredDate || '—'}</td>
                        <td className="py-2 px-4 font-semibold text-stone-800">{it.materialName}</td>
                        <td className="py-2 px-4 text-stone-600">{[it.color, it.size].filter(Boolean).join(' • ') || '—'}</td>
                        <td className="py-2 px-4 font-bold text-stone-800 whitespace-nowrap">{it.quantity} {it.uom}</td>
                        <td className="py-2 px-4">
                          {it.attachmentUrl ? (
                            <a
                              href={it.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#5B172E] hover:underline font-semibold"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span className="truncate max-w-[120px]">{it.attachmentName || 'View'}</span>
                            </a>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-4 text-stone-600 max-w-xs truncate" title={it.specification}>
                          {it.specification || '—'}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Indent Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#DECDB8]">
            <div className="flex items-center justify-between p-5 border-b border-[#E8DFD3] bg-[#FAF8F5]">
              <h2 className="font-serif text-lg font-bold text-[#431021]">Create Purchase Indent</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Indent Number <span className="text-stone-400 font-normal">(Auto-generated)</span>
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={form.indentNumber}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-stone-100 font-mono font-bold text-[#5B172E] cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Indent Date *</label>
                  <input
                    type="date"
                    required
                    value={form.indentDate}
                    onChange={(e) => setForm({ ...form, indentDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Requester *</label>
                  <input
                    type="text"
                    required
                    disabled
                    readOnly
                    value={form.requester}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-stone-100 text-stone-600 font-semibold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Priority *</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-white"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Required Date</label>
                  <input
                    type="date"
                    value={form.requiredDate}
                    onChange={(e) => setForm({ ...form, requiredDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-white"
                  />
                </div>

                {/* Dynamic Materials List */}
                <div className="sm:col-span-2 space-y-3">
                  <div className="border-b border-[#E8DFD3] pb-2">
                    <span className="font-bold text-xs uppercase tracking-wider text-[#5B172E]">
                      Material Items ({items.length})
                    </span>
                  </div>

                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl border border-[#DECDB8] bg-[#FAF8F5] relative transition-all"
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#DECDB8]/40 text-[#5B172E]">
                          Item #{idx + 1}
                        </span>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-stone-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                            title="Remove this item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Material Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={item.materialName}
                            onChange={(e) => handleItemFieldChange(idx, 'materialName', e.target.value)}
                            placeholder="e.g. Pure Organza Silk"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Color
                          </label>
                          <input
                            type="text"
                            value={item.color}
                            onChange={(e) => handleItemFieldChange(idx, 'color', e.target.value)}
                            placeholder="e.g. Ivory, Maroon"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Size
                          </label>
                          <input
                            type="text"
                            value={item.size}
                            onChange={(e) => handleItemFieldChange(idx, 'size', e.target.value)}
                            placeholder="e.g. 44 inch / M"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            UOM *
                          </label>
                          <select
                            value={item.uom}
                            onChange={(e) => handleItemFieldChange(idx, 'uom', e.target.value)}
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          >
                            {UOMS.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Quantity *
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            required
                            value={item.quantity}
                            onChange={(e) => handleItemFieldChange(idx, 'quantity', e.target.value)}
                            placeholder="e.g. 25"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>

                        {/* Specification per material */}
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Specification & Notes
                          </label>
                          <textarea
                            rows={2}
                            value={item.specification}
                            onChange={(e) => handleItemFieldChange(idx, 'specification', e.target.value)}
                            placeholder="Material grade, GSM, weave, or special instructions..."
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>

                        {/* Attachment per material */}
                        <div className="sm:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-semibold text-stone-700">
                              Attachment (Image / PDF / Doc / URL)
                            </label>
                            <div className="flex items-center gap-1 bg-[#FAF5EE] p-0.5 rounded-lg border border-[#DECDB8] text-[10px]">
                              <button
                                type="button"
                                onClick={() => handleItemFieldChange(idx, 'attachmentMode', 'file')}
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  item.attachmentMode === 'file' ? 'bg-[#5B172E] text-white' : 'text-stone-600'
                                }`}
                              >
                                File
                              </button>
                              <button
                                type="button"
                                onClick={() => handleItemFieldChange(idx, 'attachmentMode', 'url')}
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  item.attachmentMode === 'url' ? 'bg-[#5B172E] text-white' : 'text-stone-600'
                                }`}
                              >
                                URL
                              </button>
                            </div>
                          </div>

                          {item.attachmentMode === 'file' ? (
                            <label className="flex items-center justify-center gap-2 px-3 py-2 border-2 border-dashed border-[#DECDB8] hover:border-[#5B172E] rounded-xl bg-white text-stone-600 text-xs cursor-pointer">
                              <Upload className="w-3.5 h-3.5 text-[#C5A059]" />
                              <span className="truncate max-w-[280px]">
                                {item.attachmentFile
                                  ? item.attachmentFile.name
                                  : 'Upload Sample / PDF / Specs'}
                              </span>
                              <input
                                type="file"
                                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                                className="hidden"
                                onChange={(e) =>
                                  handleItemFieldChange(idx, 'attachmentFile', e.target.files?.[0] || null)
                                }
                              />
                            </label>
                          ) : (
                            <input
                              type="url"
                              value={item.attachmentUrlInput || ''}
                              onChange={(e) => handleItemFieldChange(idx, 'attachmentUrlInput', e.target.value)}
                              placeholder="https://..."
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#DECDB8] bg-white focus:outline-none focus:border-[#5B172E]"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#5B172E] hover:bg-[#431021] text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer hover:shadow"
                    >
                      <Plus className="w-4 h-4" />
                      Add Material
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl font-bold text-white bg-[#5B172E] hover:bg-[#431021] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Submit Indent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
