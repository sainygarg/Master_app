import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { UserCheck, Plus, Search, Phone, RefreshCw, X, Trash2, Edit3, Upload, Download, MessageSquare } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

const LOCAL_CONTACTS_KEY = 'sainy_wa_contacts_v1';
const HIDDEN_CONTACTS_KEY = 'sainy_wa_contacts_hidden_v1';

export default function Contacts() {
  const navigate = useNavigate();
  const { showToast } = useToastAlert();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editingPhone, setEditingPhone] = useState(null);
  const [bulkPreview, setBulkPreview] = useState([]);
  const [form, setForm] = useState({ name: '', phone: '', tag: 'Client' });

  const loadContacts = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('whatsapp_contacts')
        .select('id, name, phone_number')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setContacts(
        (data || []).map((c) => ({
          id: `db_${c.id}`,
          name: c.name,
          phone: c.phone_number,
          tag: 'Client',
          source: 'Added'
        }))
      );
    } catch {
      setContacts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContacts();
  }, []);

  const openEditModal = (contact) => {
    setEditingPhone(contact.phone);
    setForm({ name: contact.name, phone: contact.phone, tag: contact.tag || 'Client' });
    setShowAdd(true);
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    const nameVal = form.name.trim();
    const phoneVal = form.phone.trim();

    if (editingPhone && editingPhone !== phoneVal) {
      await supabase.from('whatsapp_contacts').delete().eq('phone_number', editingPhone);
    }
    const { error } = await supabase
      .from('whatsapp_contacts')
      .upsert({ name: nameVal, phone_number: phoneVal }, { onConflict: 'phone_number' });

    if (error) {
      showToast(`Failed to save contact: ${error.message}`, 'error');
      return;
    }

    let savedLocal = [];
    try {
      savedLocal = JSON.parse(localStorage.getItem(LOCAL_CONTACTS_KEY) || '[]');
    } catch { savedLocal = []; }
    const filteredLocal = savedLocal.filter(
      (c) => c.phone !== (editingPhone || phoneVal)
    );
    const newEntry = {
      id: `wa_${Date.now()}`,
      name: nameVal,
      phone: phoneVal,
      tag: form.tag,
      source: 'Added'
    };
    localStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify([newEntry, ...filteredLocal]));
    showToast(editingPhone ? `Contact "${newEntry.name}" updated!` : `Contact "${newEntry.name}" added!`, 'success');
    setForm({ name: '', phone: '', tag: 'Client' });
    setEditingPhone(null);
    setShowAdd(false);
    loadContacts();
  };

  const handleBulkUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      const parsed = rows
        .map((r) => {
          const phone = String(
            r['Phone Number *'] || r['Phone Number'] || r['phone'] || r['Phone'] || r['mobile'] || ''
          ).trim();
          const name = String(
            r['Display Name (Optional)'] || r['Display Name'] || r['name'] || r['Name'] || ''
          ).trim();
          return {
            id: `wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: name || phone,
            phone,
            tag: 'Client',
            source: 'Added'
          };
        })
        .filter((c) => c.phone.length >= 6);

      if (parsed.length === 0) {
        showToast('No valid contacts found in file.', 'error');
        return;
      }

      setBulkPreview(parsed);
    } catch (err) {
      showToast('Failed to import file: ' + (err.message || 'Invalid file'), 'error');
    } finally {
      e.target.value = '';
    }
  };

  const downloadSampleCsv = () => {
    const csv = 'Phone Number *,Display Name (Optional)\n+919876543210,Sample Client\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'whatsapp_contacts_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmBulkImport = async () => {
    if (bulkPreview.length === 0) return;
    const rowsToUpsert = bulkPreview.map((c) => ({
      name: c.name,
      phone_number: c.phone
    }));
    const { error } = await supabase
      .from('whatsapp_contacts')
      .upsert(rowsToUpsert, { onConflict: 'phone_number' });
    if (error) {
      showToast(`Bulk import failed: ${error.message}`, 'error');
      return;
    }
    let savedLocal = [];
    try {
      savedLocal = JSON.parse(localStorage.getItem(LOCAL_CONTACTS_KEY) || '[]');
    } catch { savedLocal = []; }
    localStorage.setItem(LOCAL_CONTACTS_KEY, JSON.stringify([...bulkPreview, ...savedLocal]));
    showToast(`Imported ${bulkPreview.length} contacts!`, 'success');
    setBulkPreview([]);
    loadContacts();
  };

  const handleDeleteContact = async (contact) => {
    try {
      await supabase.from('whatsapp_contacts').delete().eq('phone_number', contact.phone);
      const savedLocal = JSON.parse(localStorage.getItem(LOCAL_CONTACTS_KEY) || '[]');
      localStorage.setItem(
        LOCAL_CONTACTS_KEY,
        JSON.stringify(savedLocal.filter((c) => c.phone !== contact.phone))
      );
      if (contact.source !== 'Added') {
        const hidden = JSON.parse(localStorage.getItem(HIDDEN_CONTACTS_KEY) || '[]');
        if (!hidden.includes(contact.phone)) {
          localStorage.setItem(HIDDEN_CONTACTS_KEY, JSON.stringify([...hidden, contact.phone]));
        }
      }
      showToast(`Contact "${contact.name}" removed.`, 'success');
      loadContacts();
    } catch { /* ignore */ }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        String(c.name).toLowerCase().includes(q) ||
        String(c.phone).toLowerCase().includes(q) ||
        String(c.tag).toLowerCase().includes(q)
    );
  }, [contacts, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Contacts</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            All WhatsApp contacts from team, chats, and manually added entries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Sample</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] text-xs font-bold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Upload</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={handleBulkUpload}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setEditingPhone(null);
              setForm({ name: '', phone: '', tag: 'Client' });
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Contact</span>
          </button>
          <button
            type="button"
            onClick={loadContacts}
            disabled={loading}
            className="p-2 rounded-xl bg-white border border-[#E8DFD3] text-stone-600 hover:text-[#5B172E] cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E8DFD3] rounded-2xl shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 bg-[#FAF6F0] border-b border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#431021] uppercase tracking-wider flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#5B172E]" />
            <span>Total Contacts ({filtered.length})</span>
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, tag..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
            />
          </div>
        </div>

        {/* Mobile WhatsApp Contact List */}
        <div className="md:hidden divide-y divide-[#E8DFD3]">
          {loading ? (
            <div className="px-4 py-10 text-center text-xs text-stone-400">Loading contacts...</div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-stone-400">No contacts found.</div>
          ) : (
            filtered.map((c, idx) => {
              const initials = String(c.name || '?')
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <div
                  key={c.id || `m_${c.phone}_${idx}`}
                  className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF6F0]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#431021] truncate">{c.name}</div>
                      <div className="text-xs font-mono text-stone-500 truncate flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-[#5B172E] shrink-0" />
                        <span className="truncate">{c.phone}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/whatsapp/chat-inbox', {
                          state: { prefillContact: { phone: c.phone, name: c.name } }
                        })
                      }
                      className="p-2 rounded-full bg-[#5B172E]/10 text-[#5B172E] hover:bg-[#5B172E]/20 cursor-pointer"
                      title="Send WhatsApp Template"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="p-2 rounded-full text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(c)}
                      className="p-2 rounded-full text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-500 bg-white">
                <th className="px-3 py-2 font-bold w-12">#</th>
                <th className="px-3 py-2 font-bold">Name</th>
                <th className="px-3 py-2 font-bold">Phone Number</th>
                <th className="px-3 py-2 font-bold text-right w-32">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-stone-400">Loading contacts...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-stone-400">No contacts found.</td>
                </tr>
              ) : (
                filtered.map((c, idx) => (
                  <tr key={c.id || `${c.name}-${c.phone}-${idx}`} className="hover:bg-[#FAF6F0]/60 transition-colors">
                    <td className="px-3 py-1.5 font-mono text-stone-400">{idx + 1}</td>
                    <td className="px-3 py-1.5 font-bold text-[#431021]">{c.name}</td>
                    <td className="px-3 py-1.5 font-mono text-stone-700 flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-[#5B172E]" />
                      <span>{c.phone}</span>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            navigate('/whatsapp/chat-inbox', {
                              state: { prefillContact: { phone: c.phone, name: c.name } }
                            })
                          }
                          className="p-1.5 rounded-lg text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer"
                          title="Send Template"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="p-1.5 rounded-lg text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(c)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {bulkPreview.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#5B172E] to-[#431021] text-white flex items-center justify-between">
              <div>
                <h3 className="font-serif text-base font-bold">Bulk Contacts Preview</h3>
                <p className="text-[11px] text-white/75">{bulkPreview.length} contacts ready to import</p>
              </div>
              <button
                type="button"
                onClick={() => setBulkPreview([])}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <div className="border border-[#E8DFD3] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[380px]">
                  <thead>
                    <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500">
                      <th className="py-2 px-3 font-bold w-12">#</th>
                      <th className="py-2 px-3 font-bold">Name</th>
                      <th className="py-2 px-3 font-bold">Phone Number</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DFD3] bg-white">
                    {bulkPreview.map((c, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-mono text-stone-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-[#431021]">{c.name}</td>
                        <td className="py-2 px-3 font-mono text-stone-700">{c.phone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-6 py-3.5 bg-[#FAF6F0] border-t border-[#E8DFD3] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkPreview([])}
                className="px-4 py-1.5 rounded-lg border border-[#DECDB8] bg-white text-xs font-bold text-stone-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmBulkImport}
                className="px-4 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
              >
                Confirm & Import
              </button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#5B172E] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">{editingPhone ? 'Edit Contact' : 'Add New Contact'}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-white/15 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddContact} className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contact name"
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] focus:outline-none focus:border-[#5B172E]"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 9876543210"
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] focus:outline-none focus:border-[#5B172E]"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Tag</label>
                <select
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E]"
                >
                  <option value="Client">Client</option>
                  <option value="Vendor">Vendor</option>
                  <option value="Team">Team</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-1.5 rounded-lg border border-[#DECDB8] text-stone-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#5B172E] text-white font-bold cursor-pointer"
                >
                  Save Contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
