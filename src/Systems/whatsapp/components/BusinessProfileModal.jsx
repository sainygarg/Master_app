import React, { useEffect, useState } from 'react';
import {
  X,
  Camera,
  Copy,
  RefreshCw,
  ShieldCheck,
  Building2,
  Globe,
  Mail,
  MapPin,
  Save,
  Webhook,
  Info
} from 'lucide-react';
import {
  BUSINESS_VERTICAL_OPTIONS,
  uploadWhatsAppProfilePicture,
  updateWhatsAppBusinessProfile,
  updateWhatsAppDisplayName
} from '../utils/whatsappProfileService';

/**
 * Modal / mobile bottom sheet to view the registered WhatsApp Business number
 * and update Logo, Display Name, About, Description, Address, Email, Category & Websites.
 */
export default function BusinessProfileModal({
  isOpen,
  onClose,
  businessInfo,
  loading,
  onRefresh,
  onSaved,
  showToast,
  onOpenWebhooks
}) {
  const phoneInfo = businessInfo?.phoneInfo || null;
  const profile = businessInfo?.profile || null;

  const [displayName, setDisplayName] = useState('');
  const [about, setAbout] = useState('');
  const [description, setDescription] = useState('');
  const [vertical, setVertical] = useState('APPAREL');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [website1, setWebsite1] = useState('');
  const [website2, setWebsite2] = useState('');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [metaAppId, setMetaAppId] = useState(() => {
    try {
      return localStorage.getItem('sainy_meta_app_id') || '';
    } catch {
      return '';
    }
  });
  const [showAppIdInput, setShowAppIdInput] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(phoneInfo?.new_display_name || phoneInfo?.verified_name || '');
    setAbout(profile?.about || '');
    setDescription(profile?.description || '');
    setVertical(profile?.vertical || 'APPAREL');
    setAddress(profile?.address || '');
    setEmail(profile?.email || '');
    setWebsite1(profile?.websites?.[0] || '');
    setWebsite2(profile?.websites?.[1] || '');
    setLogoFile(null);
    setLogoPreview(profile?.profile_picture_url || '');
  }, [isOpen, phoneInfo, profile]);

  useEffect(() => {
    return () => {
      if (logoPreview && logoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  if (!isOpen) return null;

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (logoPreview && logoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleCopyPhone = async () => {
    const num = phoneInfo?.display_phone_number;
    if (!num) return;
    try {
      await navigator.clipboard.writeText(num);
      showToast('Registered number copied!', 'success');
    } catch {
      showToast('Failed to copy number', 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0';
    const phoneId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
    const token = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !token) {
      showToast('WhatsApp API credentials missing in .env', 'error');
      return;
    }

    setSaving(true);
    try {
      if (metaAppId.trim()) {
        try {
          localStorage.setItem('sainy_meta_app_id', metaAppId.trim());
        } catch {
          // ignore storage failure
        }
      }

      let profilePictureHandle = '';
      if (logoFile) {
        try {
          profilePictureHandle = await uploadWhatsAppProfilePicture({
            apiUrl,
            token,
            file: logoFile,
            appIdOverride: metaAppId
          });
        } catch (uploadErr) {
          if (String(uploadErr.message || '').includes('Meta App ID')) {
            setShowAppIdInput(true);
          }
          throw uploadErr;
        }
      }

      const websites = [website1.trim(), website2.trim()].filter(Boolean);
      const profilePayload = {
        ...(about.trim() ? { about: about.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(vertical ? { vertical } : {}),
        ...(websites.length > 0 ? { websites } : {}),
        ...(profilePictureHandle ? { profile_picture_handle: profilePictureHandle } : {})
      };

      let updatedAny = false;
      if (Object.keys(profilePayload).length > 0) {
        await updateWhatsAppBusinessProfile({
          apiUrl,
          phoneId,
          token,
          payload: profilePayload
        });
        updatedAny = true;
      }

      const currentDisplay = String(
        phoneInfo?.new_display_name || phoneInfo?.verified_name || ''
      ).trim();
      const nextDisplay = displayName.trim();
      let displayNameSubmitted = false;
      if (nextDisplay && nextDisplay !== currentDisplay) {
        await updateWhatsAppDisplayName({
          apiUrl,
          phoneId,
          token,
          newDisplayName: nextDisplay
        });
        displayNameSubmitted = true;
        updatedAny = true;
      }

      if (!updatedAny) {
        showToast('No changes to save.', 'info');
        return;
      }

      showToast(
        displayNameSubmitted
          ? 'Profile updated & Display Name change submitted to Meta for review!'
          : 'WhatsApp Business profile updated!',
        'success'
      );
      setLogoFile(null);
      await onSaved?.();
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to update WhatsApp profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const qualityColor =
    phoneInfo?.quality_rating === 'GREEN'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : phoneInfo?.quality_rating === 'YELLOW'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : phoneInfo?.quality_rating === 'RED'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-stone-100 text-stone-600 border-stone-200';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs">
      <div className="bg-white border border-[#DECDB8] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#5B172E] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 shrink-0 text-[#C5A059]" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">WhatsApp Business Profile</h2>
              <p className="text-[11px] text-white/75 truncate">
                {phoneInfo?.display_phone_number || 'Registered Business Number'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh from Meta"
              className="p-2 rounded-full hover:bg-white/15 text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white/15 text-white cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
            {/* Business Logo & Registered Number Card */}
            <div className="p-3.5 rounded-2xl bg-[#FAF6F0] border border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-3.5">
                <label className="relative w-16 h-16 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-lg overflow-hidden border-2 border-[#C5A059]/60 shadow-sm cursor-pointer shrink-0 group">
                  {logoPreview ? (
                    <img src={logoPreview} alt="Business Logo" className="w-full h-full object-cover" />
                  ) : (
                    <span>
                      {String(phoneInfo?.verified_name || 'WA')
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Camera className="w-5 h-5 text-white" />
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handleLogoChange}
                    className="hidden"
                  />
                </label>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-[#431021] truncate">
                      {phoneInfo?.display_phone_number || 'Not configured'}
                    </span>
                    {phoneInfo?.display_phone_number && (
                      <button
                        type="button"
                        onClick={handleCopyPhone}
                        className="p-1 rounded-md hover:bg-white text-[#5B172E] cursor-pointer"
                        title="Copy Number"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {phoneInfo?.quality_rating && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${qualityColor}`}>
                        Quality: {phoneInfo.quality_rating}
                      </span>
                    )}
                    {phoneInfo?.name_status && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-[#DECDB8] text-[#5B172E]">
                        Name: {phoneInfo.name_status}
                      </span>
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B172E] hover:underline cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{logoFile ? `Selected: ${logoFile.name}` : 'Change Logo (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {(logoFile || showAppIdInput) && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                <label className="block text-[10px] font-bold uppercase text-amber-900">
                  Meta App ID (Optional — needed if token cannot auto-detect)
                </label>
                <input
                  type="text"
                  value={metaAppId}
                  onChange={(e) => setMetaAppId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm sm:text-xs font-mono focus:outline-none focus:border-[#5B172E]"
                />
              </div>
            )}

            {/* Display Name */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#431021]">Display Name</label>
                {phoneInfo?.new_name_status && (
                  <span className="text-[10px] font-bold text-amber-700">
                    Pending: {phoneInfo.new_name_status}
                  </span>
                )}
              </div>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your WhatsApp Business Display Name"
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
              />
              <p className="text-[10px] text-stone-500 mt-1 flex items-start gap-1">
                <Info className="w-3 h-3 shrink-0 mt-0.5 text-[#5B172E]" />
                <span>Changing Display Name submits a review request to Meta (10 changes / 30 days).</span>
              </p>
            </div>

            {/* About Us */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#431021]">About (Status Line)</label>
                <span className="text-[10px] text-stone-400">{about.length}/139</span>
              </div>
              <input
                type="text"
                maxLength={139}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="e.g. Sainy Couture — Bespoke Bridal & Couture"
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
              />
            </div>

            {/* Business Description */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#431021]">About Us / Business Description</label>
                <span className="text-[10px] text-stone-400">{description.length}/512</span>
              </div>
              <textarea
                rows={3}
                maxLength={512}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your business, services, hours..."
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
              />
            </div>

            {/* Category & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#431021] mb-1">Business Category</label>
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
                >
                  {BUSINESS_VERTICAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-[#431021] mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#5B172E]" />
                  <span>Business Email</span>
                </label>
                <input
                  type="email"
                  maxLength={128}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@yourbusiness.com"
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
                />
              </div>
            </div>

            {/* Address */}
            <div>
              <label className="font-bold text-[#431021] mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#5B172E]" />
                <span>Business Address</span>
              </label>
              <input
                type="text"
                maxLength={256}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop / Studio address"
                className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
              />
            </div>

            {/* Websites */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#431021] mb-1 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-[#5B172E]" />
                  <span>Website 1</span>
                </label>
                <input
                  type="url"
                  maxLength={256}
                  value={website1}
                  onChange={(e) => setWebsite1(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
                />
              </div>
              <div>
                <label className="font-bold text-[#431021] mb-1 flex items-center gap-1">
                  <Globe className="w-3 h-3 text-[#5B172E]" />
                  <span>Website 2</span>
                </label>
                <input
                  type="url"
                  maxLength={256}
                  value={website2}
                  onChange={(e) => setWebsite2(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#FAF6F0]/40 text-sm sm:text-xs focus:outline-none focus:border-[#5B172E]"
                />
              </div>
            </div>

            {onOpenWebhooks && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWebhooks();
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#E8DFD3] bg-[#FAF6F0]/60 hover:bg-[#FAF6F0] text-[#431021] font-bold cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-[#5B172E]" />
                  <span>View Webhook &amp; API Connection Status</span>
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </button>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#FAF6F0] border-t border-[#E8DFD3] grid grid-cols-2 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 rounded-xl border border-[#DECDB8] bg-white font-bold text-stone-600 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="py-2.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
