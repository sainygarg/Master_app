import React, { useState } from 'react';
import { Webhook, Copy, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function Webhooks() {
  const { showToast } = useToastAlert();
  const [testing, setTesting] = useState(false);
  const [connectionInfo, setConnectionInfo] = useState(null);

  const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
  const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID || '';
  const wabaId = import.meta.env.VITE_WHATSAPP_WABA_ID || '';
  const accessToken = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN || '';
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://cagibmportrxcvoerutv.supabase.co';
  const webhookUrl = `${supabaseUrl}/functions/v1/Callback-URL`;

  const copyText = (text, label) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} copied!`, 'success');
  };

  const handleTestConnection = async () => {
    if (!phoneId || !accessToken) {
      showToast('WhatsApp credentials are not configured in .env.', 'error');
      return;
    }
    setTesting(true);
    try {
      const res = await fetch(`${apiUrl}/${phoneId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'Connection failed');
      }
      setConnectionInfo(data);
      showToast(`Connected: ${data.display_phone_number || data.verified_name || phoneId}`, 'success');
    } catch (err) {
      setConnectionInfo(null);
      showToast('WhatsApp API check failed: ' + err.message, 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8DFD3]">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#431021]">Webhooks & API</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Meta WhatsApp Cloud API connection status and webhook endpoint.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testing}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
          <span>{testing ? 'Testing...' : 'Test Connection'}</span>
        </button>
      </div>

      <div className="bg-white border border-[#E8DFD3] rounded-2xl p-5 shadow-xs space-y-4 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-[#E8DFD3]">
          <div className="flex items-center gap-2 font-bold text-sm text-[#431021]">
            <Webhook className="w-4 h-4 text-[#5B172E]" />
            <span>Webhook & Connection Status</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3" />
            <span>{connectionInfo ? `Connected (${connectionInfo.display_phone_number || 'Verified'})` : accessToken ? 'Configured' : 'Not Configured'}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3 rounded-xl bg-[#FAF6F0]/60 border border-[#E8DFD3]">
            <span className="text-[10px] uppercase font-bold text-stone-400 block">Phone Number ID</span>
            <span className="font-mono font-bold text-stone-700 mt-0.5 block">{phoneId || '—'}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF6F0]/60 border border-[#E8DFD3]">
            <span className="text-[10px] uppercase font-bold text-stone-400 block">WABA ID</span>
            <span className="font-mono font-bold text-stone-700 mt-0.5 block">{wabaId || '—'}</span>
          </div>
        </div>

        <div>
          <label className="block font-bold text-stone-700 mb-1">Webhook Callback URL</label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="w-full sm:flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0] font-mono text-sm sm:text-xs text-stone-700"
            />
            <button
              type="button"
              onClick={() => copyText(webhookUrl, 'Callback URL')}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
          </div>
        </div>

        {connectionInfo && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Verified Business Name: <strong>{connectionInfo.verified_name || 'N/A'}</strong> • Phone:{' '}
              <strong>{connectionInfo.display_phone_number || phoneId}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
