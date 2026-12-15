import React, { useState } from 'react';
import { Webhook, Copy, CheckCircle2 } from 'lucide-react';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function Webhooks() {
  const { showToast } = useToastAlert();
  const [verifyToken, setVerifyToken] = useState('sainy_couture_wa_verify_2026');
  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/whatsapp/webhook`
      : 'https://your-domain.com/api/whatsapp/webhook';

  const copyText = (text, label) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} copied!`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="pb-3 border-b border-[#E8DFD3]">
        <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Webhooks</h1>
        <p className="text-xs text-stone-500 mt-0.5">
          Configure Meta WhatsApp Cloud API webhook endpoint and verify token.
        </p>
      </div>

      <div className="bg-white border border-[#E8DFD3] rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-[#E8DFD3]">
          <div className="flex items-center gap-2 font-bold text-sm text-[#431021]">
            <Webhook className="w-4 h-4 text-[#5B172E]" />
            <span>Webhook Configuration</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3" />
            <span>Active</span>
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block font-bold text-stone-700 mb-1">Callback URL</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="flex-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-mono text-stone-700"
              />
              <button
                type="button"
                onClick={() => copyText(webhookUrl, 'Callback URL')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-stone-700 mb-1">Verify Token</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 font-mono text-stone-700 focus:outline-none focus:border-[#5B172E]"
              />
              <button
                type="button"
                onClick={() => copyText(verifyToken, 'Verify Token')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
