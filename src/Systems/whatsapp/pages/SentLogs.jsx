import React, { useState, useEffect, useMemo } from 'react';
import { Send, Search, RefreshCw, CheckCheck, Clock, AlertCircle, Phone, RotateCw, X } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
   













export default function SentLogs() {
  const { showToast } = useToastAlert();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resendingId, setResendingId] = useState(null);
  const [resendTargets, setResendTargets] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [waTemplates, setWaTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadSentLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('whatsapp_logs')
        .select('id, recipient_name, phone_number, message_type, message_content, status, created_at')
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
        const res = await fetch(`${apiUrl}/${wabaId}/message_templates?limit=50`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (Array.isArray(data?.data)) {
          setWaTemplates(data.data);
          if (data.data[0]?.name) setSelectedTemplate(data.data[0].name);
        }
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
    if (matched?.name) {
      setSelectedTemplate(matched.name);
    } else if (waTemplates[0]?.name && !selectedTemplate) {
      setSelectedTemplate(waTemplates[0].name);
    }
    setResendTargets(list);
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
    const tplBody = tplObj?.components?.find((c) => c.type === 'BODY')?.text || tplObj?.body || `[Template: ${selectedTemplate}]`;
    const tplLang = tplObj?.language || 'en';

    setResendingId('bulk');
    try {
      const results = await Promise.all(
        resendTargets.map(async (item) => {
          const digits = String(item.phone_number || '').replace(/\D/g, '');
          const toPhone = digits.length === 10 ? `91${digits}` : digits;
          if (!toPhone) return { ok: false, error: 'Invalid phone' };
          try {
            const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: toPhone,
                type: 'template',
                template: { name: selectedTemplate, language: { code: tplLang } }
              })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error?.message || `Meta API Error (${res.status})`);

            await supabase
              .from('whatsapp_logs')
              .update({
                status: 'sent',
                message_type: 'Template',
                message_content: tplBody,
                message_id: data?.messages?.[0]?.id || null,
                created_at: new Date().toISOString()
              })
              .eq('id', item.id);
            return { ok: true };
          } catch (err) {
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
        <div className="px-4 py-3 bg-[#FAF6F0]/60 border-b border-[#E8DFD3] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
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
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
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
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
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
                          ? '📎 Media / Document'
                          : l.message_content || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2">{getStatusBadge(l.status)}</td>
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
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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
              <div>
                <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                  Select Template
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                >
                  {waTemplates.length === 0 ? (
                    <option value="">No templates found</option>
                  ) : (
                    waTemplates.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name} ({t.status})
                      </option>
                    ))
                  )}
                </select>
                {(() => {
                  const tpl = waTemplates.find((t) => t.name === selectedTemplate);
                  if (!tpl) return null;
                  const header = tpl.components?.find((c) => c.type === 'HEADER')?.text;
                  const body = tpl.components?.find((c) => c.type === 'BODY')?.text || tpl.body;
                  const footer = tpl.components?.find((c) => c.type === 'FOOTER')?.text;
                  return (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] space-y-1 max-h-40 overflow-y-auto">
                      <div className="text-[10px] font-bold uppercase text-[#5B172E]">Template Preview</div>
                      {header && <div className="text-xs font-bold text-[#431021]">{header}</div>}
                      <div className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                        {body || 'No preview available'}
                      </div>
                      {footer && <div className="text-[10px] text-stone-400 pt-1">{footer}</div>}
                    </div>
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
                  disabled={!selectedTemplate || resendingId === 'bulk'}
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
