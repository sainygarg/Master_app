import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ChatInbox from './pages/ChatInbox';
import Broadcast from './pages/Broadcast';
import Contacts from './pages/Contacts';
import SentLogs from './pages/SentLogs';
import Templates from './pages/Templates';
import Webhooks from './pages/Webhooks';

export default function WhatsAppApp() {
  return (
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
  );
}
