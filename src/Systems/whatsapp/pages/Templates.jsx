import React, { useState } from 'react';
import { FileText, Plus, Search, CheckCircle2 } from 'lucide-react';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

const INITIAL_TEMPLATES = [
  {
    id: 'tpl_1',
    name: 'order_confirmation',
    category: 'UTILITY',
    language: 'en',
    status: 'APPROVED',
    body: 'Hello {{1}}, your bespoke order {{2}} at Sainy Couture has been confirmed. Expected delivery: {{3}}.'
  },
  {
    id: 'tpl_2',
    name: 'task_assigned_alert',
    category: 'UTILITY',
    language: 'en',
    status: 'APPROVED',
    body: 'Hi {{1}}, a new task "{{2}}" has been assigned to you. Due date: {{3}}.'
  },
  {
    id: 'tpl_3',
    name: 'trial_ready_reminder',
    category: 'MARKETING',
    language: 'en',
    status: 'APPROVED',
    body: 'Dear {{1}}, your garment for order {{2}} is ready for trial at Sainy Couture Atelier.'
  }
];

export default function Templates() {
  const { showToast } = useToastAlert();
  const [templates, setTemplates] = useState(INITIAL_TEMPLATES);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'UTILITY', body: '' });

  const filtered = templates.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.body.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.body.trim()) return;
    setTemplates((prev) => [
      {
        id: `tpl_${Date.now()}`,
        name: form.name.trim().toLowerCase().replace(/\s+/g, '_'),
        category: form.category,
        language: 'en',
        status: 'PENDING',
        body: form.body.trim()
      },
      ...prev
    ]);
    setForm({ name: '', category: 'UTILITY', body: '' });
    setShowAdd(false);
    showToast('Template added!', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Templates</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage Meta-approved WhatsApp message templates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Template</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white border border-[#E8DFD3] rounded-2xl p-4 space-y-3 text-xs shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-stone-700 mb-1">Template Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. po_vendor_dispatch"
                className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
              >
                <option value="UTILITY">UTILITY</option>
                <option value="MARKETING">MARKETING</option>
                <option value="AUTHENTICATION">AUTHENTICATION</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold text-stone-700 mb-1">Message Body *</label>
            <textarea
              rows={3}
              required
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Use {{1}}, {{2}} for dynamic variables..."
              className="w-full px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 rounded-lg border border-[#DECDB8] text-stone-600 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#5B172E] text-white font-bold cursor-pointer"
            >
              Save Template
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#E8DFD3] rounded-2xl p-4 shadow-xs space-y-4">
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF6F0]/50 border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {filtered.map((t) => (
            <div key={t.id} className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#431021]">
                  <FileText className="w-3.5 h-3.5 text-[#5B172E]" />
                  <span>{t.name}</span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{t.status}</span>
                </span>
              </div>
              <div className="text-[10px] uppercase font-bold text-stone-400">{t.category}</div>
              <p className="text-xs text-stone-700 bg-white border border-[#E8DFD3] rounded-lg p-2.5">
                {t.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
