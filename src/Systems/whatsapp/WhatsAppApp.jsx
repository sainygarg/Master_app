import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import supabase from '../../core/config/supabaseClient';
import ChatInbox from './pages/ChatInbox';
import Broadcast from './pages/Broadcast';
import Contacts from './pages/Contacts';
import SentLogs from './pages/SentLogs';
import Templates from './pages/Templates';
import Webhooks from './pages/Webhooks';
import WhatsAppMobileNav from './components/WhatsAppMobileNav';

export default function WhatsAppApp() {
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const isChatInbox =
    location.pathname === '/whatsapp' || location.pathname.startsWith('/whatsapp/chat-inbox');

  useEffect(() => {
    let active = true;
    const loadUnread = async () => {
      try {
        const { count } = await supabase
          .from('whatsapp_logs')
          .select('id', { count: 'exact', head: true })
          .eq('direction', 'inbound')
          .or('is_read.is.null,is_read.eq.false');
        if (active && typeof count === 'number') setUnreadCount(count);
      } catch {
        // ignore unread count fetch failure
      }
    };
    loadUnread();
    const timer = setInterval(loadUnread, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          isChatInbox
            ? 'overflow-hidden p-0'
            : 'overflow-y-auto p-3 sm:p-5 md:p-6'
        }`}
      >
        <Routes>
          <Route path="/" element={<Navigate to="/whatsapp/chat-inbox" replace />} />
          <Route path="/chat-inbox" element={<ChatInbox />} />
          <Route path="/broadcast" element={<Broadcast />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/sent" element={<SentLogs />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/webhooks" element={<Webhooks />} />
          <Route path="*" element={<Navigate to="/whatsapp/chat-inbox" replace />} />
        </Routes>
      </div>
      <WhatsAppMobileNav unreadCount={unreadCount} />
    </div>
  );
}
