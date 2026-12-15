import React, { useState } from 'react';
import { Layers, Webhook } from 'lucide-react';
import Templates from './Templates';
import Webhooks from './Webhooks';

export default function Broadcast() {
  const [activeTab, setActiveTab] = useState('templates'); // 'templates' | 'webhooks'

  return (
    <div className="space-y-4">
      <div className="inline-flex bg-[#FAF6F0] p-1 rounded-xl border border-[#E8DFD3]">
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'templates'
              ? 'bg-[#5B172E] text-white shadow-xs'
              : 'text-stone-600 hover:text-[#431021]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Templates</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('webhooks')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'webhooks'
              ? 'bg-[#5B172E] text-white shadow-xs'
              : 'text-stone-600 hover:text-[#431021]'
          }`}
        >
          <Webhook className="w-3.5 h-3.5" />
          <span>Webhooks</span>
        </button>
      </div>

      {activeTab === 'templates' ? <Templates /> : <Webhooks />}
    </div>
  );
}
