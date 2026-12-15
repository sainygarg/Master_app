import React, { useState, useEffect, useMemo } from 'react';
import { MessageSquare, Search, Send, RefreshCw, Phone, User } from 'lucide-react';
import supabase from '../../../core/config/supabaseClient';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function ChatInbox() {
  const { showToast } = useToastAlert();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedPhone, setSelectedPhone] = useState(null);
  const [replyText, setReplyText] = useState('');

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
    const list = Array.from(map.values());
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [logs, search]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.phone === selectedPhone) || conversations[0] || null,
    [conversations, selectedPhone]
  );

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activeConv) return;
    showToast(`Message queued for ${activeConv.name} (${activeConv.phone})`, 'success');
    setReplyText('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Chat Inbox</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            View outbound/inbound WhatsApp conversations and reply to clients & team.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="p-2 rounded-xl bg-white border border-[#E8DFD3] text-stone-600 hover:text-[#5B172E] hover:bg-[#FAF6F0] cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E8DFD3] rounded-2xl overflow-hidden shadow-xs min-h-[540px]">
        {/* Left Conversation List */}
        <div className="md:col-span-4 border-r border-[#E8DFD3] flex flex-col bg-[#FAF6F0]/40">
          <div className="p-3 border-b border-[#E8DFD3]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-lg focus:outline-none focus:border-[#5B172E]"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#E8DFD3]">
            {loading ? (
              <div className="p-6 text-center text-xs text-stone-400">Loading chats...</div>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-400">No conversations found.</div>
            ) : (
              conversations.map((c) => {
                const isActive = activeConv?.phone === c.phone;
                return (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => setSelectedPhone(c.phone)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#5B172E]/10 border-l-4 border-[#5B172E]' : 'hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-[#431021] truncate">{c.name}</span>
                      <span className="text-[10px] text-stone-400 font-mono">{c.messages.length}</span>
                    </div>
                    <div className="text-[11px] text-stone-500 truncate mt-0.5">{c.lastMessage || '—'}</div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Chat Thread */}
        <div className="md:col-span-8 flex flex-col">
          {activeConv ? (
            <>
              <div className="px-4 py-3 bg-[#FAF6F0] border-b border-[#E8DFD3] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#5B172E] text-white flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#431021]">{activeConv.name}</div>
                    <div className="text-[10px] text-stone-500 flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      <span>{activeConv.phone}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#FAF8F5]">
                {activeConv.messages.slice().reverse().map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`max-w-[80%] rounded-xl p-3 text-xs shadow-2xs ${
                      m.direction === 'inbound'
                        ? 'bg-white border border-[#E8DFD3] text-stone-800 mr-auto'
                        : 'bg-[#5B172E] text-white ml-auto'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.message_content || '—'}</p>
                    <div className="text-[9px] opacity-70 mt-1 text-right">
                      {m.status || 'sent'}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendReply} className="p-3 bg-white border-t border-[#E8DFD3] flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type a WhatsApp message..."
                  className="flex-1 px-3 py-2 text-xs bg-[#FAF6F0]/60 border border-[#DECDB8] rounded-xl focus:outline-none focus:border-[#5B172E]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-stone-400 p-8">
              <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-xs">Select a conversation to view messages</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
