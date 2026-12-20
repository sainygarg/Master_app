import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Sparkles, CheckCheck, Users } from 'lucide-react';

/**
 * WhatsApp-style bottom navigation bar shown on mobile viewports (< md).
 */
export default function WhatsAppMobileNav({ unreadCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;

  const tabs = [
    {
      id: 'chats',
      label: 'Chats',
      href: '/whatsapp/chat-inbox',
      icon: MessageSquare,
      active: path === '/whatsapp' || path.startsWith('/whatsapp/chat-inbox'),
      badge: unreadCount > 0 ? unreadCount : null
    },
    {
      id: 'templates',
      label: 'Templates',
      href: '/whatsapp/broadcast',
      icon: Sparkles,
      active: path.startsWith('/whatsapp/broadcast') || path.startsWith('/whatsapp/templates')
    },
    {
      id: 'sent',
      label: 'Sent',
      href: '/whatsapp/sent',
      icon: CheckCheck,
      active: path.startsWith('/whatsapp/sent')
    },
    {
      id: 'contacts',
      label: 'Contacts',
      href: '/whatsapp/contacts',
      icon: Users,
      active: path.startsWith('/whatsapp/contacts')
    }
  ];

  return (
    <nav
      aria-label="WhatsApp navigation"
      className="md:hidden shrink-0 bg-white border-t border-[#E8DFD3] px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1 z-30 shadow-[0_-4px_16px_rgba(67,16,33,0.06)]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate(tab.href)}
            className={`relative flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer ${
              tab.active ? 'text-[#5B172E]' : 'text-stone-500 hover:text-[#431021]'
            }`}
          >
            <div
              className={`relative px-4 py-1 rounded-full transition-colors ${
                tab.active ? 'bg-[#5B172E]/12' : 'bg-transparent'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={tab.active ? 2.4 : 1.9} />
              {tab.badge && (
                <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#5B172E] text-white text-[9px] font-bold flex items-center justify-center leading-none shadow-2xs">
                  {tab.badge > 99 ? '99+' : tab.badge}
                </span>
              )}
            </div>
            <span className={`text-[11px] mt-0.5 leading-tight ${tab.active ? 'font-bold' : 'font-medium'}`}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
