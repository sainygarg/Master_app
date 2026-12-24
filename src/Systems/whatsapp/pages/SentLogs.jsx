import React, { useState, useEffect, useMemo } from 'react';
import { Send, Search, RefreshCw, CheckCheck, Clock, AlertCircle, Phone, RotateCw, X, Upload, Paperclip } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import {
  normalizeWhatsAppPhone,
  getTemplateMeta,
  interpolateTemplateText,
  buildTemplatePayload,
  extractMetaErrorMessage,
  fetchMetaTemplates
} from '../utils/whatsappTemplateUtils';
   
export default function SentLogs() {
  const { showToast } = useToastAlert();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resendingId, setResendingId] = useState(null);
  const [resendTargets, setResendTargets] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [waTemplates, setWaTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [resendHeaderMediaUrl, setResendHeaderMediaUrl] = useState('');
  const [resendHeaderParams, setResendHeaderParams] = useState({});
  const [resendBodyParams, setResendBodyParams] = useState({});
  const [uploadingResendHeader, setUploadingResendHeader] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const selectResendTemplate = (tpl) => {
    setSelectedTemplate(tpl?.name || '');
    setResendHeaderMediaUrl('');
    setResendHeaderParams({});
    setResendBodyParams({});
  };

  const loadSentLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('whatsapp_logs')
        .select('id, recipient_name, phone_number, message_type, message_content, status, error_message, created_at')
        .eq('direction', 'outbound')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      setLogs(data || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSentLogs();
    const fetchTemplates = async () => {
      try {
        const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
        const wabaId = import.meta.env.VITE_WHATSAPP_WABA_ID;
        const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
        if (!wabaId || !token) return;
        const { approved } = await fetchMetaTemplates({ apiUrl, wabaId, token });
        setWaTemplates(approved);
        if (approved[0]) selectResendTemplate(approved[0]);
      } catch {
        // ignore
      }
    };
    fetchTemplates();
  }, []);

  const openResendModal = (targets) => {
    const list = Array.isArray(targets) ? targets : [targets];
    if (list.length === 0) return;
    const content = String(list[0].message_content || '').trim();
    const matched = waTemplates.find((t) => {
      const body = String(t.components?.find((c) => c.type === 'BODY')?.text || t.body || '').trim();
      return (body && content && body === content) || content === `[Template: ${t.name}]`;
    });
    if (matched) {
      selectResendTemplate(matched);
    } else if (waTemplates[0]) {
      selectResendTemplate(waTemplates[0]);
    }
    setResendTargets(list);
  };

  const handleResendHeaderUpload = async (e, format) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingResendHeader(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `whatsapp-media/tpl_${Date.now()}_${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('order-images')
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
      if (!urlData?.publicUrl) throw new Error('Failed to get public URL');
      setResendHeaderMediaUrl(urlData.publicUrl);
      showToast(`${format} uploaded!`, 'success');
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error');
    } finally {
      setUploadingResendHeader(false);
    }
  };

  const handleResendSubmit = async (e) => {
    e.preventDefault();
    if (resendTargets.length === 0 || !selectedTemplate) return;
    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    const tplObj = waTemplates.find((t) => t.name === selectedTemplate);
    let built;
    try {
      built = buildTemplatePayload({
        template: tplObj,
        headerMediaUrl: resendHeaderMediaUrl,
        headerParams: resendHeaderParams,
        bodyParams: resendBodyParams
      });
    } catch (validationErr) {
      showToast(validationErr.message, 'error');
      return;
    }

    setResendingId('bulk');
    try {
      const results = await Promise.all(
        resendTargets.map(async (item) => {
          const toPhone = normalizeWhatsAppPhone(item.phone_number);
          if (!toPhone) return { ok: false, error: 'Invalid phone number' };
          try {
            const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: toPhone,
                type: 'template',
                template: built.payload
              })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(extractMetaErrorMessage(data, res.status));

            await supabase
              .from('whatsapp_logs')
              .update({
                status: 'sent',
                error_message: null,
                message_type: 'Template',
                message_content: built.previewText,
                message_id: data?.messages?.[0]?.id || null,
                created_at: new Date().toISOString()
              })
              .eq('id', item.id);
            return { ok: true };
          } catch (err) {
            await supabase
              .from('whatsapp_logs')
              .update({
                status: 'failed',
                error_message: err.message
              })
              .eq('id', item.id);
            return { ok: false, error: err.message };
          }
        })
      );

      const okCount = results.filter((r) => r.ok).length;
      const failCount = results.length - okCount;
      if (okCount > 0) {
        showToast(
          failCount > 0
            ? `Resent ${okCount}, failed ${failCount}: ${results.find((r) => !r.ok)?.error}`
            : `Resent "${selectedTemplate}" to ${okCount} contact(s)!`,
          failCount > 0 ? 'error' : 'success'
        );
        setResendTargets([]);
        setSelectedIds([]);
        await loadSentLogs();
      } else {
        await loadSentLogs();
        showToast(`Resend failed: ${results[0]?.error || 'Unknown error'}`, 'error');
      }
    } finally {
      setResendingId(null);
    }
  };

  const duplicateIds = useMemo(() => {
    const counts = new Map();
    logs.forEach((l) => {
      const key = `${String(l.phone_number || '').trim()}__${String(l.message_content || '').trim()}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const ids = new Set();
    logs.forEach((l) => {
      const key = `${String(l.phone_number || '').trim()}__${String(l.message_content || '').trim()}`;
      if ((counts.get(key) || 0) > 1) ids.add(l.id);
    });
    return ids;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const st = String(l.status || 'sent').toLowerCase();
      if (statusFilter === 'duplicate') {
        if (!duplicateIds.has(l.id)) return false;
      } else if (statusFilter !== 'all' && st !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(l.recipient_name || '').toLowerCase().includes(q) ||
        String(l.phone_number || '').toLowerCase().includes(q) ||
        String(l.message_content || '').toLowerCase().includes(q) ||
        String(l.message_type || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, statusFilter]);

  const getStatusBadge = (status) => {
    const st = String(status || 'sent').toLowerCase();
    if (st === 'read') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          <CheckCheck className="w-3 h-3 text-sky-500" />
          Read
        </span>
      );
    }
    if (st === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCheck className="w-3 h-3" />
          Delivered
        </span>
      );
    }
    if (st === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <AlertCircle className="w-3 h-3" />
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF6F0] text-[#5B172E] border border-[#DECDB8]">
        <Clock className="w-3 h-3" />
        Sent
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-xl font-bold text-[#431021]">Sent Messages</h1>
          <p className="text-xs text-stone-500">
            Track outbound WhatsApp messages, templates, and delivery status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => openResendModal(filtered.filter((l) => selectedIds.includes(l.id)))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Resend Selected ({selectedIds.length})</span>
            </button>
          )}
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(filtered.slice(0, 50).map((l) => l.id))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer"
            >
              <span>Select 50</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadSentLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E8DFD3] rounded-2xl shadow-sm overflow-hidden">
        <div className="px-3 sm:px-4 py-3 bg-[#FAF6F0]/60 border-b border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 sm:flex-wrap">
            {[
              { id: 'all', label: `All (${logs.length})` },
              { id: 'sent', label: `Sent (${logs.filter((l) => String(l.status || 'sent').toLowerCase() === 'sent').length})` },
              { id: 'delivered', label: `Delivered (${logs.filter((l) => String(l.status || '').toLowerCase() === 'delivered').length})` },
              { id: 'read', label: `Read (${logs.filter((l) => String(l.status || '').toLowerCase() === 'read').length})` },
              { id: 'failed', label: `Failed (${logs.filter((l) => String(l.status || '').toLowerCase() === 'failed').length})` },
              { id: 'duplicate', label: `Duplicate (${duplicateIds.size})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-[#5B172E] text-white'
                    : 'bg-white border border-[#E8DFD3] text-stone-600 hover:bg-[#FAF6F0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, template..."
              className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs bg-white border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
            />
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-[#E8DFD3]">
          {loading ? (
            <div className="px-4 py-10 text-center text-xs text-stone-400">Loading sent logs...</div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-stone-400">No sent messages found.</div>
          ) : (
            filtered.map((l, idx) => {
              const st = String(l.status || 'sent').toLowerCase();
              const isSentOk = st === 'sent' || st === 'delivered' || st === 'read';
              const isFailed = st === 'failed';
              return (
                <div
                  key={l.id || `m_${idx}`}
                  className={`p-3.5 space-y-2 ${isSentOk ? 'bg-emerald-50/40' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(l.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(l.id) ? prev.filter((id) => id !== l.id) : [...prev, l.id]
                          )
                        }
                        className="accent-[#5B172E] w-4 h-4 mt-0.5 rounded cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#431021] truncate">
                          {l.recipient_name || 'Unknown'}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#5B172E]" />
                          <span>{l.phone_number || '—'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">{getStatusBadge(l.status)}</div>
                  </div>

                  <div className="text-xs text-stone-700 bg-[#FAF6F0]/70 border border-[#E8DFD3] rounded-xl px-3 py-2 line-clamp-3">
                    {String(l.message_content || '').startsWith('http')
                      ? <span className="inline-flex items-center gap-1"><Paperclip className="w-3 h-3 shrink-0" /><span>Media / Document</span></span>
                      : l.message_content || '—'}
                  </div>

                  {isFailed && l.error_message && (
                    <div className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 leading-snug">
                      {l.error_message}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2 text-[10px] text-stone-500">
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF6F0] border border-[#E8DFD3] font-bold text-[#5B172E]">
                        {l.message_type || 'text'}
                      </span>
                      <span>{l.created_at ? new Date(l.created_at).toLocaleString() : '—'}</span>
                    </div>
                    {isFailed && (
                      <button
                        type="button"
                        onClick={() => openResendModal(l)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>Resend</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-500">
                <th className="px-3 py-2.5 font-bold w-10">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every((l) => selectedIds.includes(l.id))}
                    onChange={() => {
                      const allSelected = filtered.length > 0 && filtered.every((l) => selectedIds.includes(l.id));
                      if (allSelected) {
                        const ids = new Set(filtered.map((l) => l.id));
                        setSelectedIds((prev) => prev.filter((id) => !ids.has(id)));
                      } else {
                        setSelectedIds((prev) => Array.from(new Set([...prev, ...filtered.map((l) => l.id)])));
                      }
                    }}
                    className="accent-[#5B172E] w-3.5 h-3.5 rounded cursor-pointer"
                  />
                </th>
                <th className="px-3 py-2.5 font-bold w-12">#</th>
                <th className="px-3 py-2.5 font-bold">Recipient</th>
                <th className="px-3 py-2.5 font-bold">Type</th>
                <th className="px-3 py-2.5 font-bold">Message / Template</th>
                <th className="px-3 py-2.5 font-bold">Status</th>
                <th className="px-3 py-2.5 font-bold">Sent At</th>
                <th className="px-3 py-2.5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-stone-400">
                    Loading sent logs...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-stone-400">
                    No sent messages found.
                  </td>
                </tr>
              ) : (
                filtered.map((l, idx) => {
                  const st = String(l.status || 'sent').toLowerCase();
                  const isSentOk = st === 'sent' || st === 'delivered' || st === 'read';
                  return (
                  <tr
                    key={l.id || idx}
                    className={`transition-colors ${
                      isSentOk
                        ? 'bg-emerald-50/60 hover:bg-emerald-50/90'
                        : 'hover:bg-[#FAF6F0]/60'
                    }`}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(l.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(l.id) ? prev.filter((id) => id !== l.id) : [...prev, l.id]
                          )
                        }
                        className="accent-[#5B172E] w-3.5 h-3.5 rounded cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2 font-mono text-stone-400">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-[#431021]">{l.recipient_name || 'Unknown'}</div>
                      <div className="text-[10px] text-stone-500 font-mono flex items-center gap-1">
                        <Phone className="w-2.5 h-2.5 text-[#5B172E]" />
                        <span>{l.phone_number || '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF6F0] border border-[#E8DFD3] text-[10px] font-bold text-[#5B172E]">
                        {l.message_type || 'text'}
                      </span>
                    </td>
                    <td className="px-3 py-2 max-w-xs">
                      <div className="text-stone-700 truncate" title={l.message_content}>
                        {String(l.message_content || '').startsWith('http')
                          ? <span className="inline-flex items-center gap-1"><Paperclip className="w-3 h-3 shrink-0" /><span>Media / Document</span></span>
                          : l.message_content || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{getStatusBadge(l.status)}</div>
                      {String(l.status || '').toLowerCase() === 'failed' && l.error_message && (
                        <div className="text-[10px] text-rose-600 mt-1 max-w-[220px] leading-snug" title={l.error_message}>
                          {l.error_message}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-stone-500 whitespace-nowrap">
                      {l.created_at ? new Date(l.created_at).toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {String(l.status || '').toLowerCase() === 'failed' && (
                        <button
                          type="button"
                          onClick={() => openResendModal(l)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[10px] font-bold cursor-pointer"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Resend</span>
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {resendTargets.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 border-b border-[#E8DFD3] flex items-center justify-between bg-[#FAF6F0]">
              <div>
                <h3 className="text-sm font-bold text-[#431021]">
                  Resend Template {resendTargets.length > 1 ? `(${resendTargets.length} selected)` : ''}
                </h3>
                <p className="text-[11px] text-stone-500">
                  {resendTargets.length === 1
                    ? `To: ${resendTargets[0].recipient_name || resendTargets[0].phone_number} (${resendTargets[0].phone_number})`
                    : `Sending to ${resendTargets.length} selected recipients`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResendTargets([])}
                className="p-1 rounded-lg hover:bg-[#E8DFD3]/60 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResendSubmit} className="p-5 space-y-3">
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                    Select Approved Template
                  </label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => {
                      const nextTpl = waTemplates.find((t) => t.name === e.target.value) || null;
                      selectResendTemplate(nextTpl);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                  >
                    {waTemplates.length === 0 ? (
                      <option value="">No approved templates found</option>
                    ) : (
                      waTemplates.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name} ({t.language || 'en'} • {t.category})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                {(() => {
                  const tpl = waTemplates.find((t) => t.name === selectedTemplate);
                  if (!tpl) return null;
                  const meta = getTemplateMeta(tpl);
                  const previewHeader = interpolateTemplateText(meta.headerText, resendHeaderParams);
                  const previewBody = interpolateTemplateText(meta.bodyText, resendBodyParams);
                  return (
                    <>
                      <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] space-y-1 max-h-40 overflow-y-auto">
                        <div className="text-[10px] font-bold uppercase text-[#5B172E]">Template Preview</div>
                        {previewHeader && <div className="text-xs font-bold text-[#431021]">{previewHeader}</div>}
                        <div className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                          {previewBody || 'No preview available'}
                        </div>
                        {meta.footerText && <div className="text-[10px] text-stone-400 pt-1">{meta.footerText}</div>}
                      </div>

                      {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(meta.headerFormat) && (
                        <div className="p-3 rounded-xl border border-dashed border-[#DECDB8] bg-[#FAF6F0]/50 space-y-2 text-xs">
                          <div className="text-[10px] font-bold uppercase text-[#431021]">
                            Required {meta.headerFormat} Header *
                          </div>
                          <label className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer ${uploadingResendHeader ? 'opacity-50 pointer-events-none' : ''}`}>
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingResendHeader ? 'Uploading...' : `Choose ${meta.headerFormat.toLowerCase()} file`}</span>
                            <input
                              type="file"
                              accept={
                                meta.headerFormat === 'IMAGE'
                                  ? 'image/*'
                                  : meta.headerFormat === 'VIDEO'
                                  ? 'video/*'
                                  : '.pdf,.doc,.docx,.xls,.xlsx'
                              }
                              onChange={(e) => handleResendHeaderUpload(e, meta.headerFormat)}
                              disabled={uploadingResendHeader}
                              className="hidden"
                            />
                          </label>
                          <input
                            type="url"
                            value={resendHeaderMediaUrl}
                            onChange={(e) => setResendHeaderMediaUrl(e.target.value)}
                            placeholder={`Or paste public https:// ${meta.headerFormat.toLowerCase()} URL`}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white text-[11px] focus:outline-none focus:border-[#5B172E]"
                          />
                        </div>
                      )}

                      {meta.headerVars.length > 0 && (
                        <div className="p-3 rounded-xl border border-[#E8DFD3] bg-white space-y-2">
                          <div className="text-[10px] font-bold uppercase text-[#431021]">Header Variables *</div>
                          {meta.headerVars.map((idx) => (
                            <div key={`rhv_${idx}`} className="flex items-center gap-2">
                              <span className="text-[11px] font-mono font-bold text-[#5B172E] w-10">{`{{${idx}}}`}</span>
                              <input
                                type="text"
                                value={resendHeaderParams[idx] || ''}
                                onChange={(e) => setResendHeaderParams((prev) => ({ ...prev, [idx]: e.target.value }))}
                                placeholder={`Header value for {{${idx}}}`}
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] text-xs focus:outline-none focus:border-[#5B172E]"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {meta.bodyVars.length > 0 && (
                        <div className="p-3 rounded-xl border border-[#E8DFD3] bg-white space-y-2">
                          <div className="text-[10px] font-bold uppercase text-[#431021]">Template Variables *</div>
                          {meta.bodyVars.map((idx) => (
                            <div key={`rbv_${idx}`} className="flex items-center gap-2">
                              <span className="text-[11px] font-mono font-bold text-[#5B172E] w-10">{`{{${idx}}}`}</span>
                              <input
                                type="text"
                                value={resendBodyParams[idx] || ''}
                                onChange={(e) => setResendBodyParams((prev) => ({ ...prev, [idx]: e.target.value }))}
                                placeholder={`Value for {{${idx}}}`}
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] text-xs focus:outline-none focus:border-[#5B172E]"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setResendTargets([])}
                  className="py-2 text-xs rounded-xl border border-[#DECDB8] font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedTemplate || resendingId === 'bulk' || uploadingResendHeader}
                  className="py-2 text-xs rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  {resendingId === 'bulk' ? 'Sending...' : `Send Template (${resendTargets.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
