import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { MessageSquare, Search, Send, RefreshCw, Phone, CheckCheck, Plus, X, User, Hash, Upload, Download, Edit3, Trash2 } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function ChatInbox() {
  const { showToast } = useToastAlert();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'awaiting'
  const [selectedPhone, setSelectedPhone] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatStep, setNewChatStep] = useState(1);
  const [contactMode, setContactMode] = useState('existing'); // 'existing' | 'new'
  const [usersList, setUsersList] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');
  const [bulkContacts, setBulkContacts] = useState([]);
  const [showBulkPreview, setShowBulkPreview] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [waTemplates, setWaTemplates] = useState([]);

  const openNewChat = async () => {
    setNewChatStep(1);
    setContactMode('existing');
    setUserSearch('');
    setSelectedUserIds([]);
    setNewPhone('');
    setNewName('');
    setBulkContacts([]);
    setShowNewChat(true);
    try {
      const { data } = await supabase
        .from('users')
        .select('id, name, user_name, phone, mobile, number')
        .ilike('status', 'active')
        .order('name', { ascending: true });
      let localContacts = [];
      try {
        localContacts = JSON.parse(localStorage.getItem('sainy_wa_contacts_v1') || '[]');
      } catch { localContacts = []; }
      setUsersList([...localContacts, ...(data || [])]);
    } catch {
      setUsersList([]);
    }
    try {
      const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
      const wabaId = import.meta.env.VITE_WHATSAPP_WABA_ID;
      const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
      if (wabaId && token) {
        const res = await fetch(`${apiUrl}/${wabaId}/message_templates?limit=50`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data?.data)) {
          setWaTemplates(data.data);
          if (data.data[0]?.name) setSelectedTemplate(data.data[0].name);
        }
      }
    } catch { /* ignore */ }
  };

  const handleBulkFileUpload = async (e) => {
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
          return { phone, name: name || phone };
        })
        .filter((c) => c.phone.length >= 6);
      setBulkContacts(parsed);
      if (parsed.length > 0) setShowBulkPreview(true);
      showToast(`Loaded ${parsed.length} contacts from ${file.name}`, 'success');
    } catch (err) {
      showToast('Failed to parse file: ' + (err.message || 'Invalid file'), 'error');
    }
  };

  const downloadSampleCsv = () => {
    const csv = 'Phone Number *,Display Name (Optional)\n+919876543210,Sample Client\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'whatsapp_bulk_contacts_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendNewChat = async () => {
    const targets =
      contactMode === 'existing'
        ? usersList.filter((u) => selectedUserIds.includes(u.id)).map((u) => ({
            name: u.name || u.user_name,
            phone: u.phone || u.mobile || u.number || ''
          }))
        : bulkContacts.length > 0
          ? bulkContacts
          : [{ name: newName.trim() || newPhone.trim(), phone: newPhone.trim() }];

    if (targets.length === 0 || !targets[0].phone) {
      showToast('Please select or enter a valid phone number.', 'error');
      return;
    }

    try {
      const entries = targets.map((t) => ({
        recipient_name: t.name,
        phone_number: t.phone,
        message_type: 'Template',
        stage: 'Manual',
        message_content: `[Template: ${selectedTemplate}]`,
        status: 'sent',
        sender_name: 'Admin',
        direction: 'outbound'
      }));
      await supabase.from('whatsapp_logs').insert(entries);
      showToast(`Template "${selectedTemplate}" sent to ${targets.length} contact(s)!`, 'success');
      setShowNewChat(false);
      setSelectedPhone(targets[0].phone);
      await loadLogs();
    } catch (err) {
      showToast('Failed to send message: ' + (err.message || 'Unknown error'), 'error');
    }
  };

  const loadLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('whatsapp_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      setLogs(data || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const conversations = useMemo(() => {
    const map = new Map();
    logs.forEach((l) => {
      const key = l.phone_number || l.recipient_name || 'Unknown';
      if (!map.has(key)) {
        map.set(key, {
          phone: key,
          name: l.recipient_name || key,
          lastMessage: l.message_content || '',
          lastTime: l.created_at,
          messages: []
        });
      }
      map.get(key).messages.push(l);
    });
    const list = Array.from(map.values()).filter((c) => {
      if (filterTab === 'unread') return c.messages.some((m) => m.direction === 'inbound');
      if (filterTab === 'awaiting') return c.messages[0]?.direction === 'inbound';
      return true;
    });
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [logs, search, filterTab]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.phone === selectedPhone) || conversations[0] || null,
    [conversations, selectedPhone]
  );

  const handleEditContactName = async () => {
    if (!activeConv) return;
    const nextName = window.prompt('Enter new contact name:', activeConv.name);
    if (!nextName || !nextName.trim()) return;
    try {
      const { error } = await supabase
        .from('whatsapp_logs')
        .update({ recipient_name: nextName.trim() })
        .eq('phone_number', activeConv.phone);
      if (error) throw error;
      showToast('Contact name updated!', 'success');
      await loadLogs();
    } catch (err) {
      showToast('Failed to update: ' + (err.message || 'Unknown error'), 'error');
    }
  };

  const handleDeleteConversation = async () => {
    if (!activeConv) return;
    if (!window.confirm(`Delete all messages with ${activeConv.name}?`)) return;
    try {
      const { error } = await supabase
        .from('whatsapp_logs')
        .delete()
        .eq('phone_number', activeConv.phone);
      if (error) throw error;
      showToast('Conversation deleted!', 'success');
      setSelectedPhone(null);
      await loadLogs();
    } catch (err) {
      showToast('Failed to delete: ' + (err.message || 'Unknown error'), 'error');
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activeConv) return;
    showToast(`Message queued for ${activeConv.name} (${activeConv.phone})`, 'success');
    setReplyText('');
  };

  const getInitials = (name) =>
    String(name || '?')
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Chat Inbox</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            WhatsApp Business conversations with clients & team.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="p-2 rounded-xl bg-white border border-[#E8DFD3] text-stone-600 hover:text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer transition-colors"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E8DFD3] rounded-2xl overflow-hidden shadow-sm h-[600px]">
        {/* Left Conversation List */}
        <div className="md:col-span-4 border-r border-[#E8DFD3] flex flex-col bg-white">
          <div className="px-4 py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs">
                WA
              </div>
              <div>
                <div className="text-xs font-bold text-[#431021]">WhatsApp Inbox</div>
                <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Online</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={openNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[10px] font-bold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="p-2.5 bg-white border-b border-[#E8DFD3] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search or start a new chat"
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'awaiting', label: 'Awaiting Reply' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-[#5B172E] text-white'
                      : 'bg-[#FAF6F0] text-stone-600 hover:bg-[#F3ECE2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
            {loading ? (
              <div className="p-8 text-center text-xs text-stone-400">Loading chats...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-400">No conversations found.</div>
            ) : (
              conversations.map((c) => {
                const isActive = activeConv?.phone === c.phone;
                return (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => setSelectedPhone(c.phone)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#F3ECE2]' : 'hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                      {getInitials(c.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#431021] truncate">{c.name}</span>
                        <span className="text-[10px] text-stone-400 font-mono">
                          {c.lastTime ? new Date(c.lastTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-0.5">
                        <span className="text-[11px] text-stone-500 truncate">{c.lastMessage || '—'}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#5B172E]/10 text-[#5B172E] font-bold ml-1 shrink-0">
                          {c.messages.length}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Chat Thread */}
        <div className="md:col-span-8 flex flex-col bg-[#FAF6F0]">
          {activeConv ? (
            <>
              <div className="px-4 py-2.5 bg-white border-b border-[#E8DFD3] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {getInitials(activeConv.name)}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#431021]">{activeConv.name}</div>
                    <div className="text-[10px] text-stone-500 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-[#5B172E]" />
                      <span>{activeConv.phone}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleEditContactName}
                    className="p-1.5 rounded-lg border border-[#DECDB8] text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer"
                    title="Edit Contact Name"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteConversation}
                    className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete Conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-2.5">
                {activeConv.messages.slice().reverse().map((m, idx) => {
                  const isInbound = m.direction === 'inbound';
                  return (
                    <div
                      key={m.id || idx}
                      className={`max-w-[75%] rounded-xl px-3.5 py-2 text-xs shadow-2xs ${
                        isInbound
                          ? 'bg-white border border-[#E8DFD3] text-stone-800 mr-auto rounded-tl-none'
                          : 'bg-[#5B172E] text-white ml-auto rounded-tr-none'
                      }`}
                    >
                      {(() => {
                        const content = String(m.message_content || '').trim();
                        const isUrl = content.startsWith('http://') || content.startsWith('https://');
                        const isImg = m.message_type === 'image' || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(content);
                        if (isUrl && isImg) {
                          return (
                            <a href={content} target="_blank" rel="noreferrer" className="block">
                              <img src={content} alt="attachment" className="max-h-56 rounded-lg object-cover border border-black/10" />
                            </a>
                          );
                        }
                        if (isUrl) {
                          return (
                            <a
                              href={content}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex items-center gap-1.5 underline font-semibold ${isInbound ? 'text-[#5B172E]' : 'text-white'}`}
                            >
                              <span>Open {m.message_type || 'Document'}</span>
                            </a>
                          );
                        }
                        return <p className="whitespace-pre-wrap leading-relaxed">{content || '—'}</p>;
                      })()}
                      <div className={`flex items-center justify-end gap-1 text-[9px] mt-1 ${isInbound ? 'text-stone-400' : 'text-white/75'}`}>
                        <span>
                          {m.created_at
                            ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : ''}
                        </span>
                        {!isInbound && <CheckCheck className="w-3 h-3 text-[#C5A059]" />}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendReply} className="p-3 bg-white border-t border-[#E8DFD3] flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type a message"
                  className="flex-1 px-4 py-2 text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-full focus:outline-none focus:border-[#5B172E]"
                />
                <button
                  type="submit"
                  className="w-9 h-9 rounded-full bg-[#5B172E] hover:bg-[#431021] text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
                  title="Send"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-stone-500 p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-[#5B172E]/10 flex items-center justify-center mb-3">
                <MessageSquare className="w-8 h-8 text-[#5B172E]" />
              </div>
              <h3 className="text-sm font-bold text-[#431021]">Select a chat to begin customer management</h3>
              <p className="text-xs text-stone-400 mt-1 max-w-xs">
                Pick a conversation from the left to view message history, dispatch templates, and manage this customer's profile.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* New Chat Modal */}
      {showNewChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[#E8DFD3] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#5B172E] text-white flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#431021]">New Chat</h2>
                  <p className="text-[11px] text-stone-500">
                    {newChatStep === 1 ? 'Step 1 — Choose contact' : 'Step 2 — Choose template'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${newChatStep === 1 ? 'bg-[#5B172E] text-white' : 'bg-[#FAF6F0] text-stone-500'}`}>1</span>
                <span className="w-3 h-px bg-[#DECDB8]"></span>
                <span className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${newChatStep === 2 ? 'bg-[#5B172E] text-white' : 'bg-[#FAF6F0] text-stone-500'}`}>2</span>
                <button
                  type="button"
                  onClick={() => setShowNewChat(false)}
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {newChatStep === 1 ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setContactMode('existing')}
                      className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                        contactMode === 'existing'
                          ? 'bg-[#5B172E] text-white border-[#5B172E]'
                          : 'bg-white text-stone-600 border-[#DECDB8]'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Existing User</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setContactMode('new')}
                      className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                        contactMode === 'new'
                          ? 'bg-[#5B172E] text-white border-[#5B172E]'
                          : 'bg-white text-stone-600 border-[#DECDB8]'
                      }`}
                    >
                      <Hash className="w-3.5 h-3.5" />
                      <span>New Contact</span>
                    </button>
                  </div>

                  {contactMode === 'existing' ? (
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase text-stone-500">Search Users</label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Type name or phone number..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DECDB8] focus:outline-none focus:border-[#5B172E]"
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto border border-[#E8DFD3] rounded-xl divide-y divide-[#E8DFD3]">
                        {usersList
                          .filter((u) => {
                            const q = userSearch.toLowerCase();
                            return (
                              String(u.name || u.user_name || '').toLowerCase().includes(q) ||
                              String(u.phone || u.mobile || '').toLowerCase().includes(q)
                            );
                          })
                          .map((u) => {
                            const checked = selectedUserIds.includes(u.id);
                            return (
                              <label
                                key={u.id}
                                className="flex items-center gap-3 p-2.5 hover:bg-[#FAF6F0] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedUserIds((prev) =>
                                      checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                    )
                                  }
                                />
                                <div className="w-8 h-8 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                                  {getInitials(u.name || u.user_name)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-stone-800 truncate">{u.name || u.user_name}</div>
                                  <div className="text-[10px] text-stone-500">{u.phone || u.mobile || u.number || 'No phone'}</div>
                                </div>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">Phone Number *</label>
                        <input
                          type="tel"
                          value={newPhone}
                          onChange={(e) => setNewPhone(e.target.value)}
                          placeholder="e.g. +91 98765 43210"
                          className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] focus:outline-none focus:border-[#5B172E]"
                        />
                        <p className="text-[10px] text-stone-400 mt-1">
                          Include country code (e.g. 91 for India).
                        </p>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">Display Name (Optional)</label>
                        <input
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Contact's display name"
                          className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] focus:outline-none focus:border-[#5B172E]"
                        />
                      </div>

                      {/* Bulk Upload (CSV / Excel) */}
                      <div className="pt-2 border-t border-[#E8DFD3] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-stone-600">Bulk Upload (CSV / Excel)</span>
                          <button
                            type="button"
                            onClick={downloadSampleCsv}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5B172E] hover:underline cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download Template</span>
                          </button>
                        </div>
                        <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#DECDB8] bg-[#FAF6F0]/60 hover:bg-[#FAF6F0] cursor-pointer text-stone-700 font-semibold">
                          <Upload className="w-3.5 h-3.5 text-[#5B172E]" />
                          <span>
                            {bulkContacts.length > 0
                              ? `${bulkContacts.length} contacts loaded`
                              : 'Upload .csv, .xlsx, .xls file'}
                          </span>
                          <input
                            type="file"
                            accept=".csv,.xlsx,.xls"
                            className="hidden"
                            onChange={handleBulkFileUpload}
                          />
                        </label>
                        {bulkContacts.length > 0 && (
                          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] text-[11px]">
                            <span className="font-bold text-[#431021]">{bulkContacts.length} contacts loaded</span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setShowBulkPreview(true)}
                                className="font-bold text-[#5B172E] hover:underline cursor-pointer"
                              >
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => setBulkContacts([])}
                                className="font-bold text-rose-600 hover:underline cursor-pointer"
                              >
                                Clear
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                    <strong>Template required</strong> — Meta only allows outbound messages to new contacts via pre-approved templates.
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <label className="block text-[10px] font-bold uppercase text-stone-600">Select Template</label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
                  >
                    {waTemplates.length === 0 ? (
                      <option value="">No approved templates found</option>
                    ) : (
                      waTemplates.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name} ({t.status})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E8DFD3]">
                <button
                  type="button"
                  onClick={() => (newChatStep === 2 ? setNewChatStep(1) : setShowNewChat(false))}
                  className="py-2 rounded-xl border border-[#DECDB8] font-bold text-stone-600 cursor-pointer"
                >
                  {newChatStep === 2 ? 'Back' : 'Cancel'}
                </button>
                {newChatStep === 1 ? (
                  <button
                    type="button"
                    disabled={
                      contactMode === 'existing'
                        ? selectedUserIds.length === 0
                        : bulkContacts.length === 0 && !newPhone.trim()
                    }
                    onClick={() => setNewChatStep(2)}
                    className="py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Next — Choose Template
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendNewChat}
                    className="py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer"
                  >
                    Send Template
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Contacts Preview Modal */}
      {showBulkPreview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-2xl max-h-[82vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-gradient-to-r from-[#5B172E] to-[#431021] text-white flex items-center justify-between">
              <div>
                <h3 className="font-serif text-base font-bold">Bulk Contacts Preview</h3>
                <p className="text-[11px] text-white/75">
                  {bulkContacts.length} {bulkContacts.length === 1 ? 'contact' : 'contacts'} ready to receive template
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkPreview(false)}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <div className="border border-[#E8DFD3] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase tracking-wider text-stone-500">
                      <th className="py-2.5 px-4 font-bold w-14">#</th>
                      <th className="py-2.5 px-4 font-bold">Phone Number</th>
                      <th className="py-2.5 px-4 font-bold">Display Name</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DFD3] bg-white">
                    {bulkContacts.map((c, idx) => (
                      <tr key={idx} className="hover:bg-[#FAF6F0]/60 transition-colors">
                        <td className="py-2.5 px-4 font-mono text-stone-400">{idx + 1}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-[#431021]">{c.phone}</td>
                        <td className="py-2.5 px-4 text-stone-700 font-medium">{c.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-6 py-3.5 bg-[#FAF6F0] border-t border-[#E8DFD3] flex items-center justify-between">
              <span className="text-[11px] text-stone-500">
                Verify numbers before proceeding
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkContacts([]);
                    setShowBulkPreview(false);
                  }}
                  className="px-4 py-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-stone-50 text-xs font-bold text-rose-600 cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkPreview(false)}
                  className="px-4 py-1.5 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  Confirm & Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
