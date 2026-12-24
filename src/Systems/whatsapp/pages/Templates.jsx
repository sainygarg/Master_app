import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  RefreshCw,
  Clock,
  Send,
  Trash2,
  Sparkles,
  Edit3,
  Upload,
  Eye,
  X,
  Check,
  Circle
} from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function Templates() {
  const { showToast } = useToastAlert();
  const [viewMode, setViewMode] = useState('create'); // 'manage' | 'create'
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'APPROVED' | 'PENDING'
  const [previewTemplate, setPreviewTemplate] = useState(null);

  // Create Template Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState('MARKETING');
  const [headerType, setHeaderType] = useState('NONE'); // NONE | TEXT | IMAGE | VIDEO | DOCUMENT
  const [headerText, setHeaderText] = useState('');
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [uploadingHeader, setUploadingHeader] = useState(false);
  const [body, setBody] = useState('');
  const [footer, setFooter] = useState('');
  const [buttons, setButtons] = useState([]);

  const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
  const wabaId = import.meta.env.VITE_WHATSAPP_WABA_ID;
  const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

  const loadTemplates = async () => {
    setLoading(true);
    try {
      if (!wabaId || !token) {
        setTemplates([]);
        return;
      }
      const res = await fetch(`${apiUrl}/${wabaId}/message_templates?limit=50`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.data)) {
        setTemplates(
          data.data.map((t) => ({
            id: t.id,
            name: t.name,
            category: t.category,
            language: t.language || 'en',
            status: t.status,
            body: t.components?.find((c) => c.type === 'BODY')?.text || '',
            components: t.components || []
          }))
        );
      } else {
        setTemplates([]);
      }
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const addVariable = () => {
    const matches = body.match(/\{\{\d+\}\}/g) || [];
    const nextNum = matches.length + 1;
    setBody((prev) => `${prev}{{${nextNum}}}`);
  };

  const addButton = (type) => {
    if (buttons.length >= 3) {
      showToast('Maximum 3 interactive buttons allowed.', 'error');
      return;
    }
    setButtons((prev) => [...prev, { id: Date.now(), type, text: '', value: '' }]);
  };

  const handleSubmitToMeta = async (e) => {
    e.preventDefault();
    const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!cleanName || !body.trim()) {
      showToast('Template Name and Message Body are required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const components = [];
      if (headerType === 'TEXT' && headerText.trim()) {
        components.push({ type: 'HEADER', format: 'TEXT', text: headerText.trim() });
      } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType)) {
        components.push({ type: 'HEADER', format: headerType });
      }
      components.push({ type: 'BODY', text: body.trim() });
      if (footer.trim()) {
        components.push({ type: 'FOOTER', text: footer.trim() });
      }
      if (buttons.length > 0) {
        components.push({
          type: 'BUTTONS',
          buttons: buttons.map((b) =>
            b.type === 'QUICK_REPLY'
              ? { type: 'QUICK_REPLY', text: b.text || 'Reply' }
              : b.type === 'URL'
                ? { type: 'URL', text: b.text || 'Visit', url: b.value || 'https://sainycouture.com' }
                : { type: 'PHONE_NUMBER', text: b.text || 'Call', phone_number: b.value || '+919876543210' }
          )
        });
      }

      const res = await fetch(`${apiUrl}/${wabaId}/message_templates`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: cleanName,
          language: 'en',
          category,
          components
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'Meta submission failed');

      showToast(`Template "${cleanName}" submitted to Meta!`, 'success');
      setName('');
      setHeaderType('NONE');
      setHeaderText('');
      setBody('');
      setFooter('');
      setButtons([]);
      setViewMode('manage');
      await loadTemplates();
    } catch (err) {
      showToast('Meta submission error: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const approvedCount = templates.filter((t) => t.status === 'APPROVED').length;
  const pendingCount = templates.filter((t) => t.status !== 'APPROVED').length;

  const filtered = templates.filter((t) => {
    if (statusFilter === 'APPROVED' && t.status !== 'APPROVED') return false;
    if (statusFilter === 'PENDING' && t.status === 'APPROVED') return false;
    const q = search.toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      t.body.toLowerCase().includes(q)
    );
  });

  const isValidName = /^[a-z0-9_]+$/.test(name.trim());

  const handleEditTemplate = (t) => {
    setName(t.name || '');
    setCategory(t.category || 'UTILITY');
    setBody(t.body || '');
    setViewMode('create');
    showToast(`Loaded "${t.name}" into editor`, 'info');
  };

  const handleDeleteTemplate = async (t) => {
    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const wabaId = import.meta.env.VITE_WHATSAPP_WABA_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!wabaId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/${wabaId}/message_templates?name=${encodeURIComponent(t.name)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Meta API Error (${res.status})`);
      showToast(`Template "${t.name}" deleted`, 'success');
      await loadTemplates();
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleTestConnection = async () => {
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }
    setTestingConn(true);
    try {
      const res = await fetch(`${apiUrl}/${phoneId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
      showToast(`Connected! Number: ${data.display_phone_number || phoneId}`, 'success');
    } catch (err) {
      showToast(`Connection failed: ${err.message}`, 'error');
    } finally {
      setTestingConn(false);
    }
  };

  const handleHeaderFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingHeader(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `whatsapp-media/tpl_${Date.now()}_${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('order-images')
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
      if (!urlData?.publicUrl) throw new Error('Failed to get public URL');
      setHeaderMediaUrl(urlData.publicUrl);
      showToast(`${headerType} uploaded successfully!`, 'success');
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error');
    } finally {
      setUploadingHeader(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Studio Header */}
      <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-[#5B172E]/10 text-[#5B172E]">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">
                WhatsApp Template Studio
              </h1>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                Meta Cloud API
              </span>
            </div>
            <p className="text-xs text-stone-500">
              Create, preview & submit official WhatsApp templates for broadcasts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConn}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingConn ? 'animate-spin' : ''}`} />
            <span>{testingConn ? 'Testing...' : 'Test Connection'}</span>
          </button>
          <button
            type="button"
            onClick={loadTemplates}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-stone-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync with Meta</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('create')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'create'
                ? 'bg-[#5B172E] text-white shadow-xs'
                : 'bg-[#FAF6F0] text-[#431021] border border-[#DECDB8]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Template</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('manage')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'manage'
                ? 'bg-[#5B172E] text-white shadow-xs'
                : 'bg-[#FAF6F0] text-[#431021] border border-[#DECDB8]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Manage Templates ({templates.length})</span>
          </button>
        </div>
      </div>

      {viewMode === 'manage' ? (
        <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  statusFilter === 'all' ? 'bg-[#5B172E] text-white' : 'bg-[#FAF6F0] text-stone-600'
                }`}
              >
                All ({templates.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('APPROVED')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  statusFilter === 'APPROVED' ? 'bg-[#5B172E] text-white' : 'bg-[#FAF6F0] text-stone-600'
                }`}
              >
                Approved ({approvedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('PENDING')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  statusFilter === 'PENDING' ? 'bg-[#5B172E] text-white' : 'bg-[#FAF6F0] text-stone-600'
                }`}
              >
                Pending Approval ({pendingCount})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF6F0]/50 border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {loading ? (
              <div className="col-span-3 py-10 text-center text-xs text-stone-400">Loading templates...</div>
            ) : filtered.length === 0 ? (
              <div className="col-span-3 py-10 text-center text-xs text-stone-400">No templates found.</div>
            ) : (
              filtered.map((t) => (
                <div key={t.id} className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#431021] truncate">{t.name}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          t.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {t.status === 'APPROVED' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>{t.status}</span>
                      </span>
                    </div>
                    <div className="text-[10px] uppercase font-bold text-stone-400">
                      {t.language} • {t.category}
                    </div>
                    <p className="text-xs text-stone-700 bg-white border border-[#E8DFD3] rounded-lg p-2.5 line-clamp-3">
                      {t.body || '—'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={loadTemplates}
                      className="px-3 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Check Status
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(t)}
                        title="Preview Template"
                        className="p-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditTemplate(t)}
                        title="Edit Template"
                        className="p-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(t)}
                        title="Delete Template"
                        className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmitToMeta} className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Left Builder */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. Template Details */}
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="font-bold text-sm text-[#431021]">1. TEMPLATE DETAILS</div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Template Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, '_'))}
                  placeholder="e.g. order_delivery_update"
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                />
                <span className="text-[10px] text-stone-400">Only lowercase letters, numbers, and underscores</span>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Category *</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'UTILITY', label: 'Utility', desc: 'Order updates & alerts' },
                    { id: 'MARKETING', label: 'Marketing', desc: 'Offers & announcements' },
                    { id: 'AUTHENTICATION', label: 'Authentication', desc: 'OTPs & verification' }
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`p-3 rounded-xl border text-left cursor-pointer ${
                        category === c.id
                          ? 'border-[#5B172E] bg-[#5B172E]/5'
                          : 'border-[#E8DFD3] bg-white'
                      }`}
                    >
                      <div className="font-bold text-[#431021]">{c.label}</div>
                      <div className="text-[10px] text-stone-500 mt-0.5">{c.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. Header (Optional) */}
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="font-bold text-sm text-[#431021]">2. HEADER (OPTIONAL)</div>
              <div className="flex flex-wrap gap-2">
                {['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'].map((ht) => (
                  <button
                    key={ht}
                    type="button"
                    onClick={() => setHeaderType(ht)}
                    className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                      headerType === ht
                        ? 'bg-[#5B172E] text-white border-[#5B172E]'
                        : 'bg-[#FAF6F0] text-stone-700 border-[#DECDB8]'
                    }`}
                  >
                    {ht === 'NONE' ? 'None' : ht === 'TEXT' ? 'Text Title' : ht}
                  </button>
                ))}
              </div>
              {headerType === 'TEXT' && (
                <input
                  type="text"
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder="Enter header title..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                />
              )}
              {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType) && (
                <div className="p-3.5 rounded-xl border border-dashed border-[#DECDB8] bg-[#FAF6F0]/50 space-y-2.5">
                  <div className="text-[11px] font-bold text-[#431021]">
                    Upload Sample {headerType} for Meta Review
                  </div>
                  <label className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer transition-colors ${uploadingHeader ? 'opacity-50 pointer-events-none' : ''}`}>
                    <Upload className="w-4 h-4" />
                    <span>{uploadingHeader ? 'Uploading...' : `Choose ${headerType.toLowerCase()} file`}</span>
                    <input
                      type="file"
                      accept={
                        headerType === 'IMAGE'
                          ? 'image/*'
                          : headerType === 'VIDEO'
                          ? 'video/*'
                          : '.pdf,.doc,.docx,.xls,.xlsx'
                      }
                      onChange={handleHeaderFileUpload}
                      disabled={uploadingHeader}
                      className="hidden"
                    />
                  </label>
                  {headerMediaUrl && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                      <span className="truncate font-medium inline-flex items-center gap-1"><Check className="w-3 h-3 shrink-0" /><span className="truncate">Uploaded: {headerMediaUrl.split('/').pop()}</span></span>
                      <button
                        type="button"
                        onClick={() => setHeaderMediaUrl('')}
                        className="text-rose-600 font-bold hover:underline shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Message Body & Variables */}
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-[#431021]">3. MESSAGE BODY & VARIABLES *</div>
                <button
                  type="button"
                  onClick={addVariable}
                  className="px-2.5 py-1 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
                >
                  + Add Variable
                </button>
              </div>
              <textarea
                rows={4}
                required
                maxLength={1024}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Hello {{1}}, your order {{2}} has been confirmed!"
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
              />
              <div className="text-[10px] text-stone-400 text-right">{body.length}/1024</div>
            </div>

            {/* 4. Footer Text (Optional) */}
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-[#431021]">4. FOOTER TEXT (OPTIONAL)</div>
                <span className="text-[10px] text-stone-400">{footer.length}/60</span>
              </div>
              <input
                type="text"
                maxLength={60}
                value={footer}
                onChange={(e) => setFooter(e.target.value)}
                placeholder="e.g. Sainy Couture • Reply STOP to opt out"
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
              />
            </div>

            {/* 5. Interactive Buttons */}
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm text-[#431021]">5. INTERACTIVE BUTTONS (OPTIONAL)</div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => addButton('QUICK_REPLY')} className="px-2.5 py-1 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-bold text-[#431021] cursor-pointer">+ Quick Reply</button>
                  <button type="button" onClick={() => addButton('URL')} className="px-2.5 py-1 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-bold text-[#431021] cursor-pointer">+ URL Link</button>
                  <button type="button" onClick={() => addButton('PHONE_NUMBER')} className="px-2.5 py-1 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-bold text-[#431021] cursor-pointer">+ Phone</button>
                </div>
              </div>
              {buttons.map((b, i) => (
                <div key={b.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Button label"
                    value={b.text}
                    onChange={(e) =>
                      setButtons((prev) => prev.map((x, idx) => (idx === i ? { ...x, text: e.target.value } : x)))
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#DECDB8]"
                  />
                  {b.type !== 'QUICK_REPLY' && (
                    <input
                      type="text"
                      placeholder={b.type === 'URL' ? 'https://...' : '+91...'}
                      value={b.value}
                      onChange={(e) =>
                        setButtons((prev) => prev.map((x, idx) => (idx === i ? { ...x, value: e.target.value } : x)))
                      }
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#DECDB8]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setButtons((prev) => prev.filter((_, idx) => idx !== i))}
                    className="p-1.5 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Submit Template to Meta'}</span>
              </button>
            </div>
          </div>

          {/* Right Live Preview & Checklist */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#431021]">WHATSAPP LIVE PREVIEW</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FAF6F0] border border-[#DECDB8] font-bold text-[#5B172E]">
                  {category}
                </span>
              </div>
              <div className="bg-[#FAF6F0] border border-[#E8DFD3] rounded-xl p-4 min-h-[180px]">
                <div className="bg-white border border-[#E8DFD3] rounded-xl p-3 max-w-[90%] shadow-2xs space-y-1.5">
                  {headerType === 'TEXT' && headerText && (
                    <div className="font-bold text-[#431021]">{headerText}</div>
                  )}
                  {headerType === 'IMAGE' && headerMediaUrl ? (
                    <img src={headerMediaUrl} alt="Header Preview" className="w-full max-h-48 object-cover rounded-lg border border-[#E8DFD3]" />
                  ) : headerType === 'VIDEO' && headerMediaUrl ? (
                    <video src={headerMediaUrl} controls className="w-full max-h-48 rounded-lg border border-[#E8DFD3]" />
                  ) : ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType) && (
                    <div className="p-3 rounded-lg bg-[#FAF6F0] border border-[#E8DFD3] text-center text-[11px] font-bold text-[#5B172E]">
                      {headerType === 'DOCUMENT'
                        ? headerMediaUrl
                          ? headerMediaUrl.split('/').pop()
                          : 'Document.pdf'
                        : `${headerType} Header Sample`}
                    </div>
                  )}
                  <p className="text-stone-800 whitespace-pre-wrap">
                    {body || 'Your message body text will appear here.'}
                  </p>
                  {footer && <div className="text-[10px] text-stone-400">{footer}</div>}
                  {buttons.length > 0 && (
                    <div className="pt-2 border-t border-[#E8DFD3] space-y-1">
                      {buttons.map((b) => (
                        <div key={b.id} className="text-center py-1 rounded bg-[#FAF6F0] text-[#5B172E] font-bold">
                          {b.text || b.type}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 shadow-xs space-y-2">
              <div className="font-bold text-sm text-[#431021]">META APPROVAL CHECKLIST</div>
              <div className={`text-xs flex items-center gap-1.5 ${isValidName ? 'text-emerald-700' : 'text-stone-400'}`}>
                {isValidName ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 shrink-0" />}
                <span>Valid name: lowercase, numbers and underscores only</span>
              </div>
              <div className={`text-xs flex items-center gap-1.5 ${body.trim() ? 'text-emerald-700' : 'text-stone-400'}`}>
                {body.trim() ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 shrink-0" />}
                <span>Message body text is provided</span>
              </div>
              <div className="text-xs text-emerald-700 flex items-center gap-1.5"><Check className="w-3.5 h-3.5 shrink-0" /><span>Category: {category}</span></div>
            </div>
          </div>
        </form>
      )}

      {/* Template Preview Modal */}
      {previewTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-md max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-mono text-sm font-bold text-[#431021] truncate">
                  {previewTemplate.name}
                </h3>
                <div className="text-[11px] uppercase font-bold text-stone-500 mt-0.5">
                  {previewTemplate.language} • {previewTemplate.category}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    previewTemplate.status === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {previewTemplate.status === 'APPROVED' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  <span>{previewTemplate.status}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-[#431021] hover:bg-[#E8DFD3]/60 cursor-pointer transition-colors"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-[#FAF6F0] overflow-y-auto flex-1 min-h-0" style={{ backgroundImage: 'radial-gradient(#DECDB8 0.75px, transparent 0.75px)', backgroundSize: '18px 18px' }}>
              <div className="bg-white border border-[#E8DFD3] rounded-2xl rounded-tl-sm p-4 shadow-xs space-y-2.5">
                {(() => {
                  const headerComp = previewTemplate.components?.find((c) => c.type === 'HEADER');
                  const footerComp = previewTemplate.components?.find((c) => c.type === 'FOOTER');
                  const buttonsComp = previewTemplate.components?.find((c) => c.type === 'BUTTONS');
                  return (
                    <>
                      {headerComp?.format === 'TEXT' && headerComp?.text && (
                        <div className="font-bold text-sm text-[#431021]">{headerComp.text}</div>
                      )}
                      {headerComp && headerComp.format && headerComp.format !== 'TEXT' && (
                        <div className="px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] text-center text-[11px] font-bold text-[#5B172E]">
                          {headerComp.format} Header
                        </div>
                      )}
                      <p className="text-xs sm:text-[13px] text-stone-800 whitespace-pre-wrap leading-relaxed">
                        {previewTemplate.body || '—'}
                      </p>
                      {footerComp?.text && (
                        <div className="text-[11px] text-stone-400 pt-1">{footerComp.text}</div>
                      )}
                      {Array.isArray(buttonsComp?.buttons) && buttonsComp.buttons.length > 0 && (
                        <div className="pt-2.5 border-t border-[#E8DFD3] space-y-1.5">
                          {buttonsComp.buttons.map((b, idx) => (
                            <div
                              key={idx}
                              className="text-center py-1.5 px-3 rounded-xl bg-[#FAF6F0] border border-[#DECDB8]/60 text-xs font-bold text-[#5B172E]"
                            >
                              {b.text || b.type}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="px-5 py-3 bg-white border-t border-[#E8DFD3] flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="px-4 py-1.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
