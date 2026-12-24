import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { MessageSquare, Search, Send, Phone, CheckCheck, Check, Plus, X, User, Hash, Upload, Download, Edit3, Trash2, Paperclip, FileText, FileSpreadsheet, Reply, Copy, Forward, ArrowLeft, Clock, MapPin, AlertCircle, Camera } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import BusinessProfileModal from '../components/BusinessProfileModal';
import { fetchWhatsAppBusinessInfo } from '../utils/whatsappProfileService';
import {
  normalizeWhatsAppPhone,
  getTemplateMeta,
  interpolateTemplateText,
  buildTemplatePayload,
  extractMetaErrorMessage,
  fetchMetaTemplates
} from '../utils/whatsappTemplateUtils';

export default function ChatInbox() {
  const { showToast } = useToastAlert();
  const location = useLocation();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'awaiting'
  const [selectedPhone, setSelectedPhone] = useState(null);
  const [activeMsgId, setActiveMsgId] = useState(null);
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
  const [tplHeaderMediaUrl, setTplHeaderMediaUrl] = useState('');
  const [tplHeaderParams, setTplHeaderParams] = useState({});
  const [tplBodyParams, setTplBodyParams] = useState({});
  const [uploadingTplHeader, setUploadingTplHeader] = useState(false);
  const [sendingTemplate, setSendingTemplate] = useState(false);
  const [businessInfo, setBusinessInfo] = useState({ phoneInfo: null, profile: null });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [showBusinessProfile, setShowBusinessProfile] = useState(false);

  const loadBusinessInfo = async (notifyOnError = false) => {
    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
    if (!phoneId || !token) return;
    setLoadingProfile(true);
    try {
      const info = await fetchWhatsAppBusinessInfo({ apiUrl, phoneId, token });
      setBusinessInfo(info);
    } catch (err) {
      if (notifyOnError) {
        showToast(err.message || 'Failed to load WhatsApp Business profile', 'error');
      }
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    loadBusinessInfo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openBusinessProfile = () => {
    setShowBusinessProfile(true);
    loadBusinessInfo(true);
  };

  const selectTemplateAndSync = (tpl) => {
    setSelectedTemplate(tpl?.name || '');
    setTplHeaderMediaUrl('');
    setTplHeaderParams({});
    setTplBodyParams({});
  };

  const openNewChat = async (prefill = null) => {
    const hasPrefill = Boolean(
      prefill && typeof prefill === 'object' && typeof prefill.phone === 'string' && prefill.phone.trim()
    );
    setNewChatStep(hasPrefill ? 2 : 1);
    setContactMode(hasPrefill ? 'new' : 'existing');
    setUserSearch('');
    setSelectedUserIds([]);
    setNewPhone(hasPrefill ? prefill.phone : '');
    setNewName(hasPrefill ? prefill.name || '' : '');
    setBulkContacts([]);
    selectTemplateAndSync(null);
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
        const { all, approved } = await fetchMetaTemplates({ apiUrl, wabaId, token });
        setWaTemplates(approved);
        if (approved[0]) {
          selectTemplateAndSync(approved[0]);
        } else if (all.length > 0) {
          showToast('Templates exist in Meta, but none are APPROVED yet.', 'error');
        }
      }
    } catch (err) {
      setWaTemplates([]);
      showToast('Failed to load Meta templates: ' + (err.message || 'Unknown error'), 'error');
    }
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
    const rawTargets =
      contactMode === 'existing'
        ? usersList.filter((u) => selectedUserIds.includes(u.id)).map((u) => ({
            name: u.name || u.user_name,
            phone: u.phone || u.mobile || u.number || ''
          }))
        : bulkContacts.length > 0
          ? bulkContacts
          : [{ name: newName.trim() || newPhone.trim(), phone: newPhone.trim() }];

    const targets = rawTargets
      .map((t) => ({ ...t, normalizedPhone: normalizeWhatsAppPhone(t.phone) }))
      .filter((t) => t.normalizedPhone);

    if (targets.length === 0) {
      showToast('Please enter a valid 10–15 digit phone number (with country code, e.g. +91 9876543210).', 'error');
      return;
    }

    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    const tplObj = waTemplates.find((tpl) => tpl.name === selectedTemplate);
    let built;
    try {
      built = buildTemplatePayload({
        template: tplObj,
        headerMediaUrl: tplHeaderMediaUrl,
        headerParams: tplHeaderParams,
        bodyParams: tplBodyParams
      });
    } catch (validationErr) {
      showToast(validationErr.message, 'error');
      return;
    }

    setSendingTemplate(true);
    try {
      const results = await Promise.all(
        targets.map(async (t) => {
          const toPhone = t.normalizedPhone;
          try {
            const res = await fetch(`${apiUrl}/${phoneId}/messages`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: toPhone,
                type: 'template',
                template: built.payload,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(extractMetaErrorMessage(data, res.status));

            return {
              ok: true,
              entry: {
                recipient_name: t.name,
                phone_number: toPhone,
                message_type: 'Template',
                stage: 'Manual',
                message_content: built.previewText,
                status: 'sent',
                error_message: null,
                sender_name: 'Admin',
                message_id: data?.messages?.[0]?.id || null,
                direction: 'outbound',
              },
            };
          } catch (err) {
            return {
              ok: false,
              error: `${t.name}: ${err.message}`,
              entry: {
                recipient_name: t.name,
                phone_number: toPhone,
                message_type: 'Template',
                stage: 'Manual',
                message_content: built.previewText,
                status: 'failed',
                error_message: err.message,
                sender_name: 'Admin',
                message_id: null,
                direction: 'outbound',
              },
            };
          }
        })
      );

      const allEntries = results.map((r) => r.entry).filter(Boolean);
      const sentEntries = results.filter((r) => r.ok).map((r) => r.entry);
      const errors = results.filter((r) => !r.ok).map((r) => r.error);

      if (allEntries.length > 0) {
        await supabase.from('whatsapp_logs').insert(allEntries);
      }

      if (sentEntries.length === 0) {
        await loadLogs();
        showToast(errors[0] || 'Failed to send template', 'error');
        return;
      }

      if (errors.length > 0) {
        showToast(`Sent to ${sentEntries.length}, failed ${errors.length}: ${errors[0]}`, 'error');
      } else {
        showToast(`Template "${selectedTemplate}" sent to ${sentEntries.length} contact(s)!`, 'success');
      }
      setShowNewChat(false);
      setSelectedPhone(sentEntries[0].phone_number);
      await loadLogs();
    } catch (err) {
      showToast('Failed to send message: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setSendingTemplate(false);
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
    setActiveMsgId(null);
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

  useEffect(() => {
    if (!activeConv) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [activeConv?.phone, activeConv?.messages?.length]);

  useEffect(() => {
    const prefill = location.state?.prefillContact;
    if (prefill?.phone) {
      openNewChat(prefill);
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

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
          to: normalizeWhatsAppPhone(activeConv.phone) || activeConv.phone,
          type: 'text',
          text: { body: msg },
          ...(replyingTo?.message_id ? { context: { message_id: replyingTo.message_id } } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(extractMetaErrorMessage(data, res.status));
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
      const toPhone = normalizeWhatsAppPhone(activeConv.phone) || activeConv.phone;
      const payload =
        mediaType === 'image'
          ? { messaging_product: 'whatsapp', to: toPhone, type: 'image', image: { link: publicUrl } }
          : {
              messaging_product: 'whatsapp',
              to: toPhone,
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
        throw new Error(extractMetaErrorMessage(data, res.status));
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

    for (const rawTarget of targets) {
      const toPhone = normalizeWhatsAppPhone(rawTarget) || rawTarget;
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
        if (!res.ok) throw new Error(extractMetaErrorMessage(data, res.status));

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

  const formatChatDateLabel = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const sameDay = (a, b) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();
    if (sameDay(d, today)) return 'Today';
    if (sameDay(d, yesterday)) return 'Yesterday';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col">
      <div className="relative flex-1 min-h-0 h-full flex flex-col md:grid md:grid-cols-12 bg-white overflow-hidden">
        {/* Left Conversation List */}
        <div className={`relative md:col-span-5 lg:col-span-4 md:border-r md:border-[#E8DFD3] ${activeConv ? 'hidden md:flex' : 'flex'} flex-col bg-white min-h-0 h-full`}>
          <div className="px-4 py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={openBusinessProfile}
              className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer rounded-xl p-1.5 -ml-1.5 hover:bg-[#F3ECE2] transition-colors"
              title="View or edit WhatsApp Business Profile (Logo, Display Name, About)"
            >
              <div className="relative w-10 h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0 ring-2 ring-[#C5A059]/40 shadow-xs">
                {businessInfo?.profile?.profile_picture_url ? (
                  <img
                    src={businessInfo.profile.profile_picture_url}
                    alt="WhatsApp Business Logo"
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span>
                    {businessInfo?.phoneInfo?.verified_name
                      ? getInitials(businessInfo.phoneInfo.verified_name)
                      : 'WA'}
                  </span>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-[#DECDB8] text-[#5B172E] flex items-center justify-center shadow-2xs">
                  <Camera className="w-2.5 h-2.5" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm md:text-[13px] font-bold text-[#431021] truncate group-hover:text-[#5B172E] tracking-tight">
                  {businessInfo?.phoneInfo?.verified_name || 'WhatsApp Inbox'}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 truncate mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span className="truncate font-mono">
                    {businessInfo?.phoneInfo?.display_phone_number || 'Tap for Business Profile'}
                  </span>
                </div>
              </div>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={openNewChat}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
            </div>
          </div>

          <div className="px-3.5 py-2.5 bg-white border-b border-[#E8DFD3] space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search or start a new chat..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-[#FAF6F0] border border-[#DECDB8] rounded-xl text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#5B172E] focus:ring-2 focus:ring-[#5B172E]/10 transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-stone-400 hover:text-stone-600 hover:bg-stone-200/60 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'awaiting', label: 'Awaiting Reply' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                    filterTab === tab.id
                      ? 'bg-[#5B172E] text-white shadow-2xs'
                      : 'bg-[#FAF6F0] text-stone-600 border border-[#E8DFD3]/80 hover:bg-[#F3ECE2] hover:text-[#431021]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F3ECE2] pb-20 md:pb-0">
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
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer active:bg-[#F3ECE2] border-l-[3px] ${
                      isActive
                        ? 'bg-[#F3ECE2]/90 border-l-[#5B172E]'
                        : 'border-l-transparent hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <div className="w-11 h-11 md:w-10 md:h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0 ring-1 ring-[#C5A059]/30 shadow-2xs">
                      {getInitials(c.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[13px] text-[#431021] truncate">{c.name}</span>
                        <span className={`text-[10px] font-mono shrink-0 ${c.unreadCount > 0 ? 'text-[#5B172E] font-bold' : 'text-stone-400'}`}>
                          {c.lastTime ? new Date(c.lastTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className={`text-xs truncate ${c.unreadCount > 0 ? 'text-stone-700 font-medium' : 'text-stone-500'}`}>
                          {(() => {
                            const lm = String(c.lastMessage || '').trim();
                            if (!lm) return '—';
                            if (lm.startsWith('http://') || lm.startsWith('https://')) {
                              return /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(lm)
                                ? <span className="inline-flex items-center gap-1"><Camera className="w-3 h-3 shrink-0" /><span>Photo</span></span>
                                : <span className="inline-flex items-center gap-1"><FileText className="w-3 h-3 shrink-0" /><span>Document</span></span>;
                            }
                            return lm;
                          })()}
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 text-[10px] px-1.5 rounded-full bg-[#5B172E] text-white font-bold flex items-center justify-center shrink-0 shadow-2xs">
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

          {/* Mobile Floating New Chat Button (WhatsApp style) */}
          <button
            type="button"
            onClick={openNewChat}
            aria-label="Start new chat"
            className="md:hidden absolute bottom-4 right-4 w-14 h-14 rounded-2xl bg-[#5B172E] hover:bg-[#431021] text-white shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform z-20"
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>

        {/* Right Chat Thread (Full-screen phone view on mobile) */}
        <div
          className={`fixed inset-0 z-40 md:static md:inset-auto md:z-auto md:col-span-7 lg:col-span-8 ${
            activeConv ? 'flex' : 'hidden md:flex'
          } flex-col bg-[#EFEAE2] md:bg-[#FAF6F0] min-h-0 h-[100dvh] md:h-full overflow-hidden`}
        >
          {activeConv ? (
            <>
              <div className="px-3 sm:px-5 py-3 bg-[#5B172E] text-white md:bg-white md:text-[#431021] border-b border-[#431021]/20 md:border-[#E8DFD3] flex items-center justify-between shrink-0 shadow-2xs">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhone(null);
                      setActiveMsgId(null);
                    }}
                    className="md:hidden p-2 -ml-1 rounded-full hover:bg-white/15 text-white cursor-pointer shrink-0"
                    title="Back to chats"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="w-9 h-9 rounded-full bg-white/20 text-white md:bg-[#5B172E] md:text-white flex items-center justify-center font-bold text-xs shrink-0 ring-1 ring-[#C5A059]/35">
                    {getInitials(activeConv.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate tracking-tight">{activeConv.name}</div>
                    <div className="text-[11px] text-white/80 md:text-stone-500 flex items-center gap-1.5 truncate">
                      <Phone className="w-3 h-3 text-white/80 md:text-[#5B172E] shrink-0" />
                      <span className="truncate font-mono">{activeConv.phone}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleEditContactName}
                    className="p-2 rounded-xl border border-white/25 md:border-[#DECDB8] text-white md:text-[#5B172E] hover:bg-white/15 md:hover:bg-[#FAF6F0] cursor-pointer transition-colors"
                    title="Edit Contact Name"
                  >
                    <Edit3 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteConversation}
                    className="p-2 rounded-xl border border-white/25 md:border-rose-200 text-rose-100 md:text-rose-600 hover:bg-white/15 md:hover:bg-rose-50 cursor-pointer transition-colors"
                    title="Delete Conversation"
                  >
                    <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                  </button>
                </div>
              </div>

              <div
                onClick={() => setActiveMsgId(null)}
                className="flex-1 px-3 sm:px-4 py-3 overflow-y-auto space-y-2 flex flex-col"
                style={{
                  backgroundImage: 'radial-gradient(#DECDB8 0.9px, transparent 0.9px)',
                  backgroundSize: '18px 18px',
                }}
              >
                {(() => {
                  const ordered = activeConv.messages.slice().reverse();
                  let lastDateLabel = '';
                  return ordered.map((m, idx) => {
                    const isInbound = m.direction === 'inbound';
                    const msgKey = m.id || `msg_${idx}`;
                    const isSelectedMsg = activeMsgId === msgKey;
                    const dateLabel = formatChatDateLabel(m.created_at);
                    const showDateChip = dateLabel && dateLabel !== lastDateLabel;
                    if (dateLabel) lastDateLabel = dateLabel;

                    return (
                      <React.Fragment key={msgKey}>
                        {showDateChip && (
                          <div className="flex justify-center my-1.5">
                            <span className="px-3 py-0.5 rounded-full bg-white/90 border border-[#DECDB8]/70 text-[10px] font-semibold text-stone-600 shadow-2xs">
                              {dateLabel}
                            </span>
                          </div>
                        )}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMsgId((prev) => (prev === msgKey ? null : msgKey));
                          }}
                          className={`group relative w-fit max-w-[84%] sm:max-w-[72%] md:max-w-[62%] rounded-2xl px-3.5 py-2 text-[13px] md:text-xs shadow-2xs transition-all ${
                            isInbound
                              ? 'bg-white border border-[#E8DFD3] text-stone-800 mr-auto rounded-tl-xs'
                              : 'bg-[#5B172E] text-white ml-auto rounded-tr-xs'
                          } ${isSelectedMsg ? 'ring-2 ring-[#C5A059]/70 md:ring-0' : ''}`}
                        >
                          {/* Desktop hover quick actions */}
                          <div
                            className={`hidden md:flex opacity-0 group-hover:opacity-100 transition-opacity absolute top-1/2 -translate-y-1/2 ${
                              isInbound ? 'left-full ml-2' : 'right-full mr-2'
                            } items-center gap-0.5 bg-white border border-[#E8DFD3] rounded-lg px-1 py-0.5 shadow-sm z-10`}
                          >
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setReplyingTo(m); }}
                              title="Reply"
                              className="p-1 rounded hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                            >
                              <Reply className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleCopyMessage(m); }}
                              title="Copy"
                              className="p-1 rounded hover:bg-[#FAF6F0] text-[#5B172E] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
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
                              onClick={(e) => { e.stopPropagation(); handleDeleteMessage(m); }}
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
                                  onClick={(e) => e.stopPropagation()}
                                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors min-w-0 max-w-full sm:min-w-[200px] ${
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
                                  <a href={firstLine} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="block">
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
                                  onClick={(e) => e.stopPropagation()}
                                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors min-w-0 max-w-full sm:min-w-[200px] sm:max-w-[260px] ${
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
                            return <p className="whitespace-pre-wrap leading-relaxed break-words">{content || '—'}</p>;
                          })()}
                          <div className={`flex items-center justify-end gap-1 text-[10px] md:text-[9px] mt-1 ${isInbound ? 'text-stone-400' : 'text-white/75'}`}>
                            <span>
                              {m.created_at
                                ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : ''}
                            </span>
                            {!isInbound && (
                              m.status === 'failed' ? (
                                <span
                                  className="inline-flex items-center gap-0.5 text-rose-200 font-bold"
                                  title={m.error_message || 'Failed'}
                                >
                                  <AlertCircle className="w-3 h-3" />
                                  <span>Failed</span>
                                </span>
                              ) : (
                                <CheckCheck
                                  className={`w-3.5 h-3.5 ${m.status === 'read' ? 'text-sky-400' : 'text-white/60'}`}
                                  title={m.status === 'read' ? 'Read' : m.status === 'delivered' ? 'Delivered' : 'Sent'}
                                />
                              )
                            )}
                          </div>
                          {!isInbound && m.status === 'failed' && m.error_message && (
                            <div className="mt-1 pt-1 border-t border-white/15 text-[10px] text-rose-200 leading-snug">
                              {m.error_message}
                            </div>
                          )}

                          {/* Mobile tap quick action bar */}
                          {isSelectedMsg && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="md:hidden mt-2 pt-1.5 border-t border-black/10 flex items-center justify-end gap-2"
                            >
                              <button
                                type="button"
                                onClick={() => { setReplyingTo(m); setActiveMsgId(null); }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  isInbound ? 'bg-[#FAF6F0] text-[#5B172E]' : 'bg-white/15 text-white'
                                }`}
                              >
                                <Reply className="w-3 h-3" />
                                <span>Reply</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => { handleCopyMessage(m); setActiveMsgId(null); }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  isInbound ? 'bg-[#FAF6F0] text-[#5B172E]' : 'bg-white/15 text-white'
                                }`}
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setForwardMsg(m);
                                  setForwardPhone('');
                                  setForwardPhones([]);
                                  setForwardSearch('');
                                  setActiveMsgId(null);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  isInbound ? 'bg-[#FAF6F0] text-[#5B172E]' : 'bg-white/15 text-white'
                                }`}
                              >
                                <Forward className="w-3 h-3" />
                                <span>Fwd</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => { handleDeleteMessage(m); setActiveMsgId(null); }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  isInbound ? 'bg-rose-50 text-rose-600' : 'bg-rose-500/30 text-rose-100'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  });
                })()}
                <div ref={messagesEndRef} />
              </div>

              {replyingTo && (
                <div className="px-3 sm:px-4 py-2 bg-[#FAF6F0] border-t border-[#E8DFD3] flex items-center justify-between gap-2 shrink-0">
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
                const lastInbound = inboundMsgs[0] || null;
                const lastInboundMs = lastInbound ? new Date(lastInbound.created_at).getTime() : 0;
                const remainingMs = lastInboundMs ? lastInboundMs + 24 * 60 * 60 * 1000 - now : 0;
                const isOpen = remainingMs > 0;
                const hrs = Math.floor(remainingMs / 3600000);
                const mins = Math.floor((remainingMs % 3600000) / 60000);
                const secs = Math.floor((remainingMs % 60000) / 1000);
                const pad = (n) => String(n).padStart(2, '0');
                return (
                  <div
                    className={`px-3 sm:px-5 py-2 border-t border-[#E8DFD3] flex items-center justify-between gap-2 text-[11px] font-medium bg-[#FAF6F0] shrink-0 ${
                      isOpen ? 'text-[#5B172E]' : 'text-stone-600'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-[#C5A059]" />
                      <span className="truncate">
                        {isOpen
                          ? `Free Reply: ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`
                          : '24h Closed — Send Template'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewChat({ phone: activeConv.phone, name: activeConv.name })}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full md:rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-[11px] font-semibold cursor-pointer shrink-0 shadow-2xs transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>Send Template</span>
                    </button>
                  </div>
                );
              })()}

              <form
                onSubmit={handleSendReply}
                className="px-3 sm:px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#FAF6F0] border-t border-[#E8DFD3] flex items-center gap-2.5 shrink-0"
              >
                <div className="flex-1 flex items-center bg-white border border-[#DECDB8] rounded-full pl-4 pr-2 py-1.5 gap-2 shadow-2xs focus-within:border-[#5B172E] focus-within:ring-2 focus-within:ring-[#5B172E]/10 transition-all">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={uploadingMedia ? 'Uploading file...' : 'Type a message...'}
                    className="flex-1 min-w-0 text-[14px] md:text-xs bg-transparent text-stone-800 placeholder:text-stone-400 focus:outline-none py-1"
                  />
                  <label
                    className={`w-8 h-8 rounded-full hover:bg-[#FAF6F0] text-stone-500 hover:text-[#5B172E] flex items-center justify-center cursor-pointer transition-colors shrink-0 ${uploadingMedia ? 'opacity-50 pointer-events-none' : ''}`}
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
                </div>
                <button
                  type="submit"
                  className="w-10 h-10 md:w-9 md:h-9 rounded-full bg-[#5B172E] hover:bg-[#431021] text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs shrink-0 active:scale-95"
                  title="Send"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div
              className="flex-1 flex flex-col items-center justify-center text-stone-500 p-8 text-center bg-[#FAF6F0]"
              style={{
                backgroundImage: 'radial-gradient(#DECDB8 0.75px, transparent 0.75px)',
                backgroundSize: '20px 20px',
              }}
            >
              <div className="bg-white/90 backdrop-blur-xs border border-[#E8DFD3] rounded-3xl px-8 py-9 shadow-sm max-w-sm w-full flex flex-col items-center">
                <div className="w-16 h-16 rounded-2xl bg-[#FAF6F0] border-2 border-[#C5A059]/40 shadow-2xs flex items-center justify-center mb-4">
                  <MessageSquare className="w-7 h-7 text-[#5B172E]" />
                </div>
                <h3 className="text-base font-bold text-[#431021] tracking-tight">Sainy Couture WhatsApp Inbox</h3>
                <p className="text-xs text-stone-500 mt-1.5 leading-relaxed">
                  Select a conversation from the left to view messages, send photos &amp; documents, or start a new chat.
                </p>
                <button
                  type="button"
                  onClick={openNewChat}
                  className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start New Chat</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New Chat Modal (Bottom-sheet on mobile) */}
      {showNewChat && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[#E8DFD3] flex items-center justify-between shrink-0">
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

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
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
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DECDB8] text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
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
                          className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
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
                          className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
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
                <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                      Select Approved Template
                    </label>
                    <select
                      value={selectedTemplate}
                      onChange={(e) => {
                        const nextTpl = waTemplates.find((t) => t.name === e.target.value) || null;
                        selectTemplateAndSync(nextTpl);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/50 focus:outline-none focus:border-[#5B172E] font-medium"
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
                    const previewHeader = interpolateTemplateText(meta.headerText, tplHeaderParams);
                    const previewBody = interpolateTemplateText(meta.bodyText, tplBodyParams);
                    return (
                      <>
                        <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] space-y-1.5 max-h-48 overflow-y-auto">
                          <div className="text-[10px] font-bold uppercase text-[#5B172E]">Template Preview</div>
                          {meta.headerFormat === 'IMAGE' && tplHeaderMediaUrl && (
                            <img src={tplHeaderMediaUrl} alt="Header Preview" className="w-full max-h-36 object-cover rounded-lg border border-[#E8DFD3]" />
                          )}
                          {meta.headerFormat === 'VIDEO' && tplHeaderMediaUrl && (
                            <video src={tplHeaderMediaUrl} controls className="w-full max-h-36 rounded-lg border border-[#E8DFD3]" />
                          )}
                          {previewHeader && <div className="text-xs font-bold text-[#431021]">{previewHeader}</div>}
                          <div className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                            {previewBody || 'No preview available'}
                          </div>
                          {meta.footerText && <div className="text-[10px] text-stone-400 pt-1">{meta.footerText}</div>}
                        </div>

                        {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(meta.headerFormat) && (
                          <div className="p-3 rounded-xl border border-dashed border-[#DECDB8] bg-[#FAF6F0]/50 space-y-2">
                            <div className="text-[10px] font-bold uppercase text-[#431021]">
                              Required {meta.headerFormat} Header *
                            </div>
                            <label className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-xs font-bold text-[#5B172E] cursor-pointer ${uploadingTplHeader ? 'opacity-50 pointer-events-none' : ''}`}>
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingTplHeader ? 'Uploading...' : `Choose ${meta.headerFormat.toLowerCase()} file`}</span>
                              <input
                                type="file"
                                accept={
                                  meta.headerFormat === 'IMAGE'
                                    ? 'image/*'
                                    : meta.headerFormat === 'VIDEO'
                                    ? 'video/*'
                                    : '.pdf,.doc,.docx,.xls,.xlsx'
                                }
                                onChange={(e) => handleTplHeaderUpload(e, meta.headerFormat)}
                                disabled={uploadingTplHeader}
                                className="hidden"
                              />
                            </label>
                            <input
                              type="url"
                              value={tplHeaderMediaUrl}
                              onChange={(e) => setTplHeaderMediaUrl(e.target.value)}
                              placeholder={`Or paste public https:// ${meta.headerFormat.toLowerCase()} URL`}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white text-[11px] focus:outline-none focus:border-[#5B172E]"
                            />
                            {tplHeaderMediaUrl && (
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-800">
                                <span className="truncate font-medium inline-flex items-center gap-1"><Check className="w-3 h-3 shrink-0" /><span className="truncate">{tplHeaderMediaUrl.split('/').pop()}</span></span>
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

                        {meta.headerVars.length > 0 && (
                          <div className="p-3 rounded-xl border border-[#E8DFD3] bg-white space-y-2">
                            <div className="text-[10px] font-bold uppercase text-[#431021]">Header Variables *</div>
                            {meta.headerVars.map((idx) => (
                              <div key={`hv_${idx}`} className="flex items-center gap-2">
                                <span className="text-[11px] font-mono font-bold text-[#5B172E] w-10">{`{{${idx}}}`}</span>
                                <input
                                  type="text"
                                  value={tplHeaderParams[idx] || ''}
                                  onChange={(e) => setTplHeaderParams((prev) => ({ ...prev, [idx]: e.target.value }))}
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
                              <div key={`bv_${idx}`} className="flex items-center gap-2">
                                <span className="text-[11px] font-mono font-bold text-[#5B172E] w-10">{`{{${idx}}}`}</span>
                                <input
                                  type="text"
                                  value={tplBodyParams[idx] || ''}
                                  onChange={(e) => setTplBodyParams((prev) => ({ ...prev, [idx]: e.target.value }))}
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
                    disabled={sendingTemplate || uploadingTplHeader || !selectedTemplate}
                    className="py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {sendingTemplate ? 'Sending...' : 'Send Template'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Contacts Preview Modal */}
      {showBulkPreview && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <div className="border border-[#E8DFD3] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[400px]">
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
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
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
            <form onSubmit={handleForwardSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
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
                  className="w-full px-3 py-2 text-sm sm:text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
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

      <BusinessProfileModal
        isOpen={showBusinessProfile}
        onClose={() => setShowBusinessProfile(false)}
        businessInfo={businessInfo}
        loading={loadingProfile}
        onRefresh={() => loadBusinessInfo(true)}
        onSaved={() => loadBusinessInfo(false)}
        showToast={showToast}
        onOpenWebhooks={() => navigate('/whatsapp/webhooks')}
      />
    </div>
  );
}
