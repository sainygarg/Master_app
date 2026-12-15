import React, { useState } from 'react';
import { Webhook, Copy, CheckCircle2, Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useToastAlert } from '../../../core/context/ToastAlertContext';

export default function Webhooks() {
  const { showToast } = useToastAlert();
  const [verifyToken, setVerifyToken] = useState('sainy_couture_wa_verify_2026');
  const [phoneId, setPhoneId] = useState(
    import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID || '1574047845783223'
  );
  const [wabaId, setWabaId] = useState(
    import.meta.env.VITE_WHATSAPP_WABA_ID || '1656444425402611'
  );
  const [accessToken, setAccessToken] = useState(
    import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN ||
      'EAAqwayMIEn4BTKaAgJyMqGddZB1SuBCgMKKbpZAcfWbKUleQLjASJX4ZClKW9cGxdoeU1jntfJh0ZB3NaOtYwnuwxji4EoYiTVSXEeXvTsAL65ZA6k2oIhkM6EPG0TJ4s8MXOmibE1aE1p1PjqSIGhuwHjJbbqF60AHC8tQTX1jgLv9M6bHHmqzZA2ga5I6AZDZD'
  );
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connectionInfo, setConnectionInfo] = useState(null);

  const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/whatsapp/webhook`
      : 'https://your-domain.com/api/whatsapp/webhook';

  const copyText = (text, label) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} copied!`, 'success');
  };

  const handleTestConnection = async () => {
    if (!phoneId.trim() || !accessToken.trim()) {
      showToast('Phone ID and Permanent Token are required.', 'error');
      return;
    }
    setTesting(true);
    try {
      const res = await fetch(`${apiUrl}/${phoneId.trim()}`, {
        headers: { Authorization: `Bearer ${accessToken.trim()}` }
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
            Meta WhatsApp Cloud API credentials, Phone ID, WABA ID, and webhook endpoint.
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
            <span>Meta Cloud API & Webhook Configuration</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3" />
            <span>{connectionInfo ? `Connected (${connectionInfo.display_phone_number || 'Verified'})` : 'Configured'}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-stone-700 mb-1">Phone Number ID</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={phoneId}
                onChange={(e) => setPhoneId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 font-mono text-stone-700 focus:outline-none focus:border-[#5B172E]"
              />
              <button
                type="button"
                onClick={() => copyText(phoneId, 'Phone ID')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-stone-700 mb-1">WABA ID</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 font-mono text-stone-700 focus:outline-none focus:border-[#5B172E]"
              />
              <button
                type="button"
                onClick={() => copyText(wabaId, 'WABA ID')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block font-bold text-stone-700 mb-1">Permanent Access Token</label>
          <div className="flex items-center gap-2">
            <input
              type={showToken ? 'text' : 'password'}
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 font-mono text-stone-700 focus:outline-none focus:border-[#5B172E]"
            />
            <button
              type="button"
              onClick={() => setShowToken(!showToken)}
              className="p-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] text-stone-600 cursor-pointer"
              title={showToken ? 'Hide Token' : 'Show Token'}
            >
              {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => copyText(accessToken, 'Permanent Token')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DECDB8] bg-white hover:bg-[#FAF6F0] font-bold text-[#5B172E] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E8DFD3]">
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
