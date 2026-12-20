import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { MessageSquare, Search, Send, RefreshCw, Phone, CheckCheck, Plus, X, User, Hash, Upload, Download, Edit3, Trash2, Paperclip, FileText, FileSpreadsheet, Reply, Copy, Forward, ArrowLeft, Clock, MapPin } from 'lucide-react';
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
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [forwardPhone, setForwardPhone] = useState('');
  const [forwardPhones, setForwardPhones] = useState([]);
  const [forwardSearch, setForwardSearch] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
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
  const [tplHeaderType, setTplHeaderType] = useState('NONE');
  const [tplHeaderMediaUrl, setTplHeaderMediaUrl] = useState('');
  const [uploadingTplHeader, setUploadingTplHeader] = useState(false);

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
      const { data, error } = await supabase
        .from('whatsapp_contacts')
        .select('id, name, phone_number')
        .order('name', { ascending: true });
      if (error) throw error;
      setUsersList(
        (data || [])
          .filter((c) => c.name && c.phone_number)
          .map((c) => ({
            id: `db_${c.id}`,
            name: c.name,
            phone: c.phone_number,
          }))
      );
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

  const handleTplHeaderUpload = async (e, format) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTplHeader(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `whatsapp-media/tpl_${Date.now()}_${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('order-images')
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
      if (!urlData?.publicUrl) throw new Error('Failed to get public URL');
      setTplHeaderMediaUrl(urlData.publicUrl);
      showToast(`${format} uploaded!`, 'success');
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error');
    } finally {
      setUploadingTplHeader(false);
    }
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

    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    try {
      const tplObj = waTemplates.find((tpl) => tpl.name === selectedTemplate);
      const tplBody = tplObj?.components?.find((c) => c.type === 'BODY')?.text || tplObj?.body;
      const baseContent = tplBody || `[Template: ${selectedTemplate}]`;
      const tplContent = tplHeaderMediaUrl ? `${tplHeaderMediaUrl}\n${baseContent}` : baseContent;
      const tplLang = tplObj?.language || 'en';
      const headerMediaType = tplHeaderType ? tplHeaderType.toLowerCase() : '';
      const templatePayload = {
        name: selectedTemplate,
        language: { code: tplLang },
        ...(tplHeaderMediaUrl && ['image', 'video', 'document'].includes(headerMediaType)
          ? {
              components: [
                {
                  type: 'header',
                  parameters: [{ type: headerMediaType, [headerMediaType]: { link: tplHeaderMediaUrl } }]
                }
              ]
            }
          : {})
      };

      const cleanPhone = (p) => {
        const d = String(p || '').replace(/\D/g, '');
        return d.length === 10 ? `91${d}` : d;
      };

      const results = await Promise.all(
        targets.map(async (t) => {
          const toPhone = cleanPhone(t.phone);
          try {
            const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: toPhone,
                type: 'template',
                template: templatePayload,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error?.message || `Meta API Error (${res.status})`);

            return {
              ok: true,
              entry: {
                recipient_name: t.name,
                phone_number: toPhone,
                message_type: 'Template',
                stage: 'Manual',
                message_content: tplContent,
                status: 'sent',
                sender_name: 'Admin',
                message_id: data?.messages?.[0]?.id || null,
                direction: 'outbound',
              },
            };
          } catch (err) {
            return { ok: false, error: `${t.name}: ${err.message}` };
          }
        })
      );

      const entries = results.filter((r) => r.ok).map((r) => r.entry);
      const errors = results.filter((r) => !r.ok).map((r) => r.error);

      if (entries.length === 0) {
        throw new Error(errors[0] || 'Failed to send template');
      }

      await supabase.from('whatsapp_logs').insert(entries);
      if (errors.length > 0) {
        showToast(`Sent to ${entries.length}, failed ${errors.length}: ${errors[0]}`, 'error');
      } else {
        showToast(`Template "${selectedTemplate}" sent to ${entries.length} contact(s)!`, 'success');
      }
      setShowNewChat(false);
      setSelectedPhone(entries[0].phone_number);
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
        .limit(5000);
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
          unreadCount: 0,
          messages: []
        });
      }
      const conv = map.get(key);
      conv.messages.push(l);
      if (l.direction === 'inbound' && !l.is_read) {
        conv.unreadCount += 1;
      }
    });
    const list = Array.from(map.values()).filter((c) => {
      if (filterTab === 'unread') return c.unreadCount > 0;
      if (filterTab === 'awaiting') return c.messages[0]?.direction === 'inbound';
      return true;
    });
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [logs, search, filterTab]);

  const handleSelectConversation = async (phone) => {
    setSelectedPhone(phone);
    setLogs((prev) =>
      prev.map((l) =>
        (l.phone_number || l.recipient_name || 'Unknown') === phone && l.direction === 'inbound' && !l.is_read
          ? { ...l, is_read: true }
          : l
      )
    );
    await supabase
      .from('whatsapp_logs')
      .update({ is_read: true })
      .eq('phone_number', phone)
      .eq('direction', 'inbound')
      .eq('is_read', false);
  };

  const activeConv = useMemo(
    () => (selectedPhone ? conversations.find((c) => c.phone === selectedPhone) || null : null),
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
    const msg = replyText.trim();
    if (!msg || !activeConv) return;

    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: activeConv.phone,
          type: 'text',
          text: { body: msg },
          ...(replyingTo?.message_id ? { context: { message_id: replyingTo.message_id } } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || `Meta API Error (${res.status})`);
      }

      await supabase.from('whatsapp_logs').insert([
        {
          recipient_name: activeConv.name,
          phone_number: activeConv.phone,
          message_type: 'text',
          stage: 'Reply',
          message_content: msg,
          status: 'sent',
          sender_name: 'You',
          message_id: data?.messages?.[0]?.id || null,
          direction: 'outbound',
        },
      ]);

      setReplyText('');
      setReplyingTo(null);
      showToast(`Message sent to ${activeConv.name}`, 'success');
      await loadLogs();
    } catch (err) {
      showToast(`Failed to send: ${err.message}`, 'error');
    }
  };

  const handleSendMedia = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConv) return;

    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    setUploadingMedia(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `whatsapp-media/${Date.now()}_${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('order-images')
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw new Error(upErr.message);

      const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl;
      if (!publicUrl) throw new Error('Failed to get public URL');

      const mediaType = file.type.startsWith('image/') ? 'image' : 'document';
      const payload =
        mediaType === 'image'
          ? { messaging_product: 'whatsapp', to: activeConv.phone, type: 'image', image: { link: publicUrl } }
          : {
              messaging_product: 'whatsapp',
              to: activeConv.phone,
              type: 'document',
              document: { link: publicUrl, filename: file.name },
            };

      const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || `Meta API Error (${res.status})`);
      }

      await supabase.from('whatsapp_logs').insert([
        {
          recipient_name: activeConv.name,
          phone_number: activeConv.phone,
          message_type: mediaType,
          stage: 'Reply',
          message_content: publicUrl,
          status: 'sent',
          sender_name: 'You',
          message_id: data?.messages?.[0]?.id || null,
          direction: 'outbound',
        },
      ]);

      showToast(`${mediaType === 'image' ? 'Image' : 'Document'} sent to ${activeConv.name}`, 'success');
      await loadLogs();
    } catch (err) {
      showToast(`Failed to send file: ${err.message}`, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCopyMessage = async (m) => {
    try {
      await navigator.clipboard.writeText(String(m.message_content || ''));
      showToast('Message copied to clipboard', 'success');
    } catch {
      showToast('Failed to copy message', 'error');
    }
  };

  const handleDeleteMessage = async (m) => {
    if (!m?.id) return;
    try {
      const { error } = await supabase.from('whatsapp_logs').delete().eq('id', m.id);
      if (error) throw error;
      showToast('Message deleted', 'success');
      await loadLogs();
    } catch (err) {
      showToast(`Failed to delete: ${err.message}`, 'error');
    }
  };

  const handleForwardSubmit = async (e) => {
    e.preventDefault();
    const targets = Array.from(new Set([...forwardPhones, ...(forwardPhone.trim() ? [forwardPhone.trim()] : [])]));
    if (targets.length === 0 || !forwardMsg) return;

    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    const content = String(forwardMsg.message_content || '').trim();
    const isUrl = content.startsWith('http://') || content.startsWith('https://');
    const isImg = forwardMsg.message_type === 'image' || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(content);
    const msgType = isUrl ? (isImg ? 'image' : 'document') : 'text';

    let sentCount = 0;
    let lastErr = '';
    const logsToInsert = [];

    for (const toPhone of targets) {
      const payload =
        msgType === 'image'
          ? { messaging_product: 'whatsapp', to: toPhone, type: 'image', image: { link: content } }
          : msgType === 'document'
          ? {
              messaging_product: 'whatsapp',
              to: toPhone,
              type: 'document',
              document: { link: content, filename: decodeURIComponent(content.split('/').pop()?.split('?')[0] || 'Document').replace(/^\d+_/, '') },
            }
          : { messaging_product: 'whatsapp', to: toPhone, type: 'text', text: { body: content } };

      try {
        const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || `Meta API Error (${res.status})`);

        const targetConv = conversations.find((c) => c.phone === toPhone);
        logsToInsert.push({
          recipient_name: targetConv?.name || toPhone,
          phone_number: toPhone,
          message_type: msgType,
          stage: 'Forward',
          message_content: content,
          status: 'sent',
          sender_name: 'You',
          message_id: data?.messages?.[0]?.id || null,
          direction: 'outbound',
        });
        sentCount += 1;
      } catch (err) {
        lastErr = err.message;
      }
    }

    if (logsToInsert.length > 0) {
      await supabase.from('whatsapp_logs').insert(logsToInsert);
      await loadLogs();
    }

    if (sentCount > 0) {
      showToast(`Forwarded to ${sentCount} contact${sentCount > 1 ? 's' : ''}`, 'success');
      setForwardMsg(null);
      setForwardPhone('');
      setForwardPhones([]);
    } else {
      showToast(`Forward failed: ${lastErr}`, 'error');
    }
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

      <div className="grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E8DFD3] rounded-2xl overflow-hidden shadow-md h-[calc(100vh-175px)] min-h-[560px]">
        {/* Left Conversation List */}
        <div className={`md:col-span-4 border-r border-[#E8DFD3] ${activeConv ? 'hidden md:flex' : 'flex'} flex-col bg-white min-h-0 h-full`}>
          <div className="px-4 py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs">
                WA
              </div>
              <div>
                <div className="text-xs font-bold text-[#431021]">
                  WhatsApp Inbox ({conversations.length})
                </div>
                <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Online</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadLogs}
                title="Refresh Chats"
                className="p-1.5 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={openNewChat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-[10px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>New Chat</span>
              </button>
            </div>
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
                  <div
                    key={c.phone}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectConversation(c.phone)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleSelectConversation(c.phone); }}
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
                        <span className="text-[11px] text-stone-500 truncate">
                          {(() => {
                            const lm = String(c.lastMessage || '').trim();
                            if (!lm) return '—';
                            if (lm.startsWith('http://') || lm.startsWith('https://')) {
                              return /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(lm) ? '📷 Photo' : '📄 Document';
                            }
                            return lm;
                          })()}
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#5B172E] text-white font-bold ml-1 shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Chat Thread */}
        <div className={`md:col-span-8 ${activeConv ? 'flex' : 'hidden md:flex'} flex-col bg-[#FAF6F0] min-h-0 h-full overflow-hidden`}>
          {activeConv ? (
            <>
              <div className="px-4 py-2.5 bg-white border-b border-[#E8DFD3] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPhone(null)}
                    className="md:hidden p-1.5 -ml-1 rounded-lg hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                    title="Back to chats"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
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

              <div
                className="flex-1 p-4 overflow-y-auto space-y-2.5 flex flex-col"
                style={{
                  backgroundImage: 'radial-gradient(#DECDB8 0.8px, transparent 0.8px)',
                  backgroundSize: '18px 18px',
                }}
              >
                {activeConv.messages.slice().reverse().map((m, idx) => {
                  const isInbound = m.direction === 'inbound';
                  return (
                    <div
                      key={m.id || idx}
                      className={`group relative w-fit max-w-[60%] rounded-xl px-3.5 py-2 text-xs shadow-2xs ${
                        isInbound
                          ? 'bg-white border border-[#E8DFD3] text-stone-800 mr-auto rounded-tl-none'
                          : 'bg-[#5B172E] text-white ml-auto rounded-tr-none'
                      }`}
                    >
                      <div
                        className={`opacity-0 group-hover:opacity-100 transition-opacity absolute top-1/2 -translate-y-1/2 ${
                          isInbound ? 'left-full ml-2' : 'right-full mr-2'
                        } flex items-center gap-0.5 bg-white border border-[#E8DFD3] rounded-lg px-1 py-0.5 shadow-sm z-10`}
                      >
                        <button
                          type="button"
                          onClick={() => setReplyingTo(m)}
                          title="Reply"
                          className="p-1 rounded hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                        >
                          <Reply className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m)}
                          title="Copy"
                          className="p-1 rounded hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setForwardMsg(m);
                            setForwardPhone('');
                            setForwardPhones([]);
                            setForwardSearch('');
                          }}
                          title="Forward"
                          className="p-1 rounded hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                        >
                          <Forward className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(m)}
                          title="Delete"
                          className="p-1 rounded hover:bg-rose-50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      {(() => {
                        const content = String(m.message_content || '').trim();
                        const lines = content.split('\n');
                        const firstLine = lines[0]?.trim() || '';
                        const restText = lines.slice(1).join('\n').trim();
                        const isUrl = firstLine.startsWith('http://') || firstLine.startsWith('https://');
                        const isLocation = m.message_type === 'location' || content.includes('maps.google.com');
                        if (isLocation && isUrl) {
                          return (
                            <a
                              href={firstLine}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors min-w-[210px] ${
                                isInbound
                                  ? 'bg-[#FAF6F0] border-[#E8DFD3] hover:bg-[#F3ECE2] text-[#431021]'
                                  : 'bg-white/10 border-white/20 hover:bg-white/15 text-white'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-lg bg-[#5B172E] text-white flex items-center justify-center shrink-0">
                                <MapPin className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold">Shared Location</div>
                                <div className={`text-[10px] truncate ${isInbound ? 'text-stone-500' : 'text-white/75'}`}>
                                  Open in Google Maps
                                </div>
                              </div>
                            </a>
                          );
                        }
                        const isImg = m.message_type === 'image' || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(firstLine);
                        if (isUrl && isImg) {
                          return (
                            <div className="space-y-1.5">
                              <a href={firstLine} target="_blank" rel="noreferrer" className="block">
                                <img src={firstLine} alt="attachment" className="max-h-56 rounded-lg object-cover border border-black/10" />
                              </a>
                              {restText && <p className="whitespace-pre-wrap leading-relaxed">{restText}</p>}
                            </div>
                          );
                        }
                        const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(firstLine);
                        if (isUrl && isVid) {
                          return (
                            <div className="space-y-1.5">
                              <video src={firstLine} controls className="max-h-56 rounded-lg border border-black/10 w-full" />
                              {restText && <p className="whitespace-pre-wrap leading-relaxed">{restText}</p>}
                            </div>
                          );
                        }
                        if (isUrl) {
                          const rawName = decodeURIComponent(content.split('/').pop()?.split('?')[0] || 'Document');
                          const cleanName = rawName.replace(/^\d+_/, '');
                          const ext = cleanName.split('.').pop()?.toUpperCase() || 'FILE';
                          const isExcel = /^(XLS|XLSX|CSV)$/i.test(ext) || /spreadsheet|excel/i.test(content);
                          const isPdf = ext === 'PDF';
                          const typeLabel = isExcel ? 'Excel Spreadsheet' : isPdf ? 'PDF Document' : `${ext} Document`;
                          return (
                            <a
                              href={content}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors min-w-[220px] max-w-[280px] ${
                                isInbound
                                  ? 'bg-[#FAF6F0] border-[#E8DFD3] hover:bg-[#F3ECE2] text-[#431021]'
                                  : 'bg-white/10 border-white/20 hover:bg-white/15 text-white'
                              }`}
                            >
                              <div
                                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                                  isExcel
                                    ? 'bg-emerald-600 text-white'
                                    : isPdf
                                    ? 'bg-rose-600 text-white'
                                    : isInbound
                                    ? 'bg-[#5B172E] text-white'
                                    : 'bg-white/20 text-white'
                                }`}
                              >
                                {isExcel ? <FileSpreadsheet className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold truncate">{cleanName}</div>
                                <div className={`text-[10px] mt-0.5 ${isInbound ? 'text-stone-500' : 'text-white/75'}`}>
                                  {typeLabel}
                                </div>
                              </div>
                              <Download className={`w-4 h-4 shrink-0 ${isInbound ? 'text-[#5B172E]' : 'text-white/85'}`} />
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
                        {!isInbound && (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${m.status === 'read' ? 'text-sky-400' : 'text-white/60'}`}
                            title={m.status === 'read' ? 'Read' : m.status === 'delivered' ? 'Delivered' : 'Sent'}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {replyingTo && (
                <div className="px-4 py-2 bg-[#FAF6F0] border-t border-[#E8DFD3] flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 border-l-2 border-[#5B172E] pl-2.5">
                    <div className="text-[10px] font-bold text-[#5B172E]">
                      Replying to {replyingTo.direction === 'inbound' ? activeConv.name : 'You'}
                    </div>
                    <div className="text-xs text-stone-600 truncate">{replyingTo.message_content}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="p-1 rounded-full hover:bg-[#E8DFD3]/60 text-stone-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {(() => {
                const inboundMsgs = activeConv.messages.filter((m) => m.direction === 'inbound' && m.created_at);
                const lastInbound = inboundMsgs.length > 0 ? inboundMsgs[0] : activeConv.messages.find((m) => m.created_at) || null;
                const lastInboundMs = lastInbound ? new Date(lastInbound.created_at).getTime() : 0;
                const remainingMs = lastInboundMs ? lastInboundMs + 24 * 60 * 60 * 1000 - now : 0;
                const isOpen = remainingMs > 0;
                const hrs = Math.floor(remainingMs / 3600000);
                const mins = Math.floor((remainingMs % 3600000) / 60000);
                const secs = Math.floor((remainingMs % 60000) / 1000);
                const pad = (n) => String(n).padStart(2, '0');
                return (
                  <div
                    className={`px-4 py-1.5 border-t border-[#E8DFD3] flex items-center justify-between text-[11px] font-semibold bg-[#FAF6F0] ${
                      isOpen ? 'text-[#5B172E]' : 'text-stone-600'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {isOpen
                        ? `Free Reply Window: ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s left`
                        : 'Free Reply Window: 00h 00m 00s (Expired — send a Template to re-open)'}
                    </span>
                  </div>
                );
              })()}

              <form onSubmit={handleSendReply} className="p-3 bg-[#F7F2EA] border-t border-[#E8DFD3] flex items-center gap-2">
                <label
                  className={`w-9 h-9 rounded-full border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-[#5B172E] flex items-center justify-center cursor-pointer transition-colors shadow-2xs ${uploadingMedia ? 'opacity-50 pointer-events-none' : ''}`}
                  title="Attach Image, PDF, Doc, or Excel"
                >
                  <Paperclip className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                    onChange={handleSendMedia}
                    disabled={uploadingMedia}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={uploadingMedia ? 'Uploading file...' : 'Type a message'}
                  className="flex-1 px-4 py-2 text-xs bg-white border border-[#DECDB8] rounded-full focus:outline-none focus:border-[#5B172E] shadow-2xs"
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
            <div
              className="flex-1 flex flex-col items-center justify-center text-stone-500 p-8 text-center"
              style={{
                backgroundImage: 'radial-gradient(#DECDB8 0.8px, transparent 0.8px)',
                backgroundSize: '18px 18px',
              }}
            >
              <div className="w-20 h-20 rounded-full bg-white border-4 border-[#E8DFD3] shadow-sm flex items-center justify-center mb-4">
                <MessageSquare className="w-9 h-9 text-[#5B172E]" />
              </div>
              <h3 className="text-base font-bold text-[#431021]">Sainy Couture WhatsApp Inbox</h3>
              <p className="text-xs text-stone-500 mt-1.5 max-w-sm leading-relaxed">
                Select a conversation from the left to view messages, send photos &amp; documents, or start a new chat.
              </p>
              <button
                type="button"
                onClick={openNewChat}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Start New Chat</span>
              </button>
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
                      {(() => {
                        const q = userSearch.trim().toLowerCase();
                        const filteredUsers = usersList.filter((u) => {
                          if (!q) return true;
                          return (
                            String(u.name || u.user_name || '').toLowerCase().includes(q) ||
                            String(u.phone || u.mobile || u.number || '').toLowerCase().includes(q)
                          );
                        });
                        const allSelected =
                          filteredUsers.length > 0 && filteredUsers.every((u) => selectedUserIds.includes(u.id));
                        return (
                          <div className="max-h-48 overflow-y-auto border border-[#E8DFD3] rounded-xl divide-y divide-[#E8DFD3]">
                            {filteredUsers.length > 0 && (
                              <label className="flex items-center justify-between px-2.5 py-2 bg-[#FAF6F0] cursor-pointer sticky top-0 z-10">
                                <span className="flex items-center gap-2.5 text-[11px] font-bold text-[#431021]">
                                  <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={() => {
                                      if (allSelected) {
                                        const ids = new Set(filteredUsers.map((u) => u.id));
                                        setSelectedUserIds((prev) => prev.filter((id) => !ids.has(id)));
                                      } else {
                                        setSelectedUserIds((prev) =>
                                          Array.from(new Set([...prev, ...filteredUsers.map((u) => u.id)]))
                                        );
                                      }
                                    }}
                                    className="accent-[#5B172E] w-3.5 h-3.5 rounded cursor-pointer"
                                  />
                                  <span>Select All ({filteredUsers.length})</span>
                                </span>
                                {selectedUserIds.length > 0 && (
                                  <span className="text-[10px] font-bold text-[#5B172E]">
                                    {selectedUserIds.length} selected
                                  </span>
                                )}
                              </label>
                            )}
                            {filteredUsers.map((u) => {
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
                        );
                      })()}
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
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setSelectedTemplate(nextName);
                      setTplHeaderMediaUrl('');
                      const nextTpl = waTemplates.find((t) => t.name === nextName);
                      const fmt = nextTpl?.components?.find((c) => c.type === 'HEADER')?.format;
                      setTplHeaderType(fmt || 'NONE');
                    }}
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
                  {(() => {
                    const tpl = waTemplates.find((t) => t.name === selectedTemplate);
                    if (!tpl) return null;
                    const headerComp = tpl.components?.find((c) => c.type === 'HEADER');
                    const header = headerComp?.text;
                    const headerFormat = headerComp?.format;
                    const body = tpl.components?.find((c) => c.type === 'BODY')?.text || tpl.body;
                    const footer = tpl.components?.find((c) => c.type === 'FOOTER')?.text;
                    return (
                      <>
                        <div className="mt-2 p-3 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] space-y-1.5 max-h-48 overflow-y-auto">
                          <div className="text-[10px] font-bold uppercase text-[#5B172E]">Template Preview</div>
                          {tplHeaderType === 'IMAGE' && tplHeaderMediaUrl && (
                            <img src={tplHeaderMediaUrl} alt="Header Preview" className="w-full max-h-36 object-cover rounded-lg border border-[#E8DFD3]" />
                          )}
                          {tplHeaderType === 'VIDEO' && tplHeaderMediaUrl && (
                            <video src={tplHeaderMediaUrl} controls className="w-full max-h-36 rounded-lg border border-[#E8DFD3]" />
                          )}
                          {header && <div className="text-xs font-bold text-[#431021]">{header}</div>}
                          <div className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                            {body || 'No preview available'}
                          </div>
                          {footer && <div className="text-[10px] text-stone-400 pt-1">{footer}</div>}
                        </div>
                        <div className="mt-2.5 space-y-2">
                          <div className="text-[10px] font-bold uppercase text-[#431021]">Header (Optional)</div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { id: 'NONE', label: 'None' },
                              { id: 'TEXT', label: 'Text Title' },
                              { id: 'IMAGE', label: 'IMAGE' },
                              { id: 'VIDEO', label: 'VIDEO' },
                              { id: 'DOCUMENT', label: 'DOCUMENT' }
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setTplHeaderType(opt.id);
                                  setTplHeaderMediaUrl('');
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                  tplHeaderType === opt.id
                                    ? 'bg-[#5B172E] text-white border-[#5B172E]'
                                    : 'bg-[#FAF6F0] text-[#431021] border-[#DECDB8] hover:bg-[#F3ECE2]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(tplHeaderType) && (
                          <div className="mt-2 p-3 rounded-xl border border-dashed border-[#DECDB8] bg-[#FAF6F0]/50 space-y-2">
                            <div className="text-[10px] font-bold uppercase text-[#431021]">
                              Upload {tplHeaderType} Header
                            </div>
                            <label className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer ${uploadingTplHeader ? 'opacity-50 pointer-events-none' : ''}`}>
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingTplHeader ? 'Uploading...' : `Choose ${tplHeaderType.toLowerCase()} file`}</span>
                              <input
                                type="file"
                                accept={
                                  tplHeaderType === 'IMAGE'
                                    ? 'image/*'
                                    : tplHeaderType === 'VIDEO'
                                    ? 'video/*'
                                    : '.pdf,.doc,.docx,.xls,.xlsx'
                                }
                                onChange={(e) => handleTplHeaderUpload(e, tplHeaderType)}
                                disabled={uploadingTplHeader}
                                className="hidden"
                              />
                            </label>
                            {tplHeaderMediaUrl && (
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-800">
                                <span className="truncate font-medium">✓ {tplHeaderMediaUrl.split('/').pop()}</span>
                                <button
                                  type="button"
                                  onClick={() => setTplHeaderMediaUrl('')}
                                  className="text-rose-600 font-bold hover:underline shrink-0 cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    );
                  })()}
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
                    Next — Choose Template{contactMode === 'existing' && selectedUserIds.length > 0 ? ` (${selectedUserIds.length})` : ''}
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

      {forwardMsg && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#DECDB8] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8DFD3] flex items-center justify-between bg-[#FAF6F0]">
              <h3 className="text-sm font-bold text-[#431021]">Forward Message</h3>
              <button
                type="button"
                onClick={() => setForwardMsg(null)}
                className="p-1 rounded-lg hover:bg-[#E8DFD3]/60 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleForwardSubmit} className="p-5 space-y-4">
              <div>
                <div className="relative mb-3">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={forwardSearch}
                    onChange={(e) => setForwardSearch(e.target.value)}
                    placeholder="Search contact by name or phone..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <label className="block text-[11px] font-bold text-[#431021] mb-1.5">
                  Select Contacts ({forwardPhones.length} selected)
                </label>
                <div className="max-h-44 overflow-y-auto border border-[#E8DFD3] rounded-xl divide-y divide-[#E8DFD3] mb-2.5">
                  {conversations
                    .filter((c) => {
                      const q = forwardSearch.trim().toLowerCase();
                      if (!q) return true;
                      return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
                    })
                    .map((c) => {
                    const checked = forwardPhones.includes(c.phone);
                    return (
                      <label
                        key={c.phone}
                        className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                          checked ? 'bg-[#5B172E]/5' : 'hover:bg-[#FAF6F0]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForwardPhones((prev) =>
                              prev.includes(c.phone) ? prev.filter((p) => p !== c.phone) : [...prev, c.phone]
                            )
                          }
                          className="accent-[#5B172E] w-3.5 h-3.5 rounded cursor-pointer"
                        />
                        <div className="w-8 h-8 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                          {getInitials(c.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#431021] truncate">{c.name}</div>
                          <div className="text-[10px] text-stone-500">{c.phone}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={forwardPhone}
                  onChange={(e) => setForwardPhone(e.target.value)}
                  placeholder="Or add another phone (e.g. 919876543210)"
                  className="w-full px-3 py-2 text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForwardMsg(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#DECDB8] text-stone-600 hover:bg-[#FAF6F0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={forwardPhones.length === 0 && !forwardPhone.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white disabled:opacity-50 cursor-pointer"
                >
                  Forward {forwardPhones.length + (forwardPhone.trim() ? 1 : 0) > 0 ? `(${forwardPhones.length + (forwardPhone.trim() ? 1 : 0)})` : ''}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
