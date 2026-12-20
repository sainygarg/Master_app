import { extractMetaErrorMessage } from './whatsappTemplateUtils.js';

export const BUSINESS_VERTICAL_OPTIONS = [
  { value: 'APPAREL', label: 'Apparel & Clothing' },
  { value: 'RETAIL', label: 'Retail' },
  { value: 'BEAUTY', label: 'Beauty & Spa' },
  { value: 'SHOPPING', label: 'Shopping & E-commerce' },
  { value: 'PROF_SERVICES', label: 'Professional Services' },
  { value: 'ENTERTAIN', label: 'Entertainment' },
  { value: 'EDU', label: 'Education' },
  { value: 'HEALTH', label: 'Health & Wellness' },
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'GROCERY', label: 'Grocery' },
  { value: 'TRAVEL', label: 'Travel & Lodging' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'AUTO', label: 'Automotive' },
  { value: 'NONPROFIT', label: 'Non-profit' },
  { value: 'OTHER', label: 'Other' }
];

/**
 * Fetch registered WhatsApp Business phone metadata and business profile fields.
 */
export async function fetchWhatsAppBusinessInfo({ apiUrl, phoneId, token }) {
  if (!phoneId || !token) {
    return { phoneInfo: null, profile: null };
  }

  const headers = { Authorization: `Bearer ${token}` };
  const [phoneRes, profileRes] = await Promise.all([
    fetch(
      `${apiUrl}/${phoneId}?fields=display_phone_number,verified_name,name_status,new_display_name,new_name_status,quality_rating`,
      { headers }
    ),
    fetch(
      `${apiUrl}/${phoneId}/whatsapp_business_profile?fields=about,address,description,email,profile_picture_url,websites,vertical`,
      { headers }
    )
  ]);

  const phoneJson = await phoneRes.json();
  const profileJson = await profileRes.json();

  if (!phoneRes.ok && !profileRes.ok) {
    throw new Error(extractMetaErrorMessage(phoneJson, phoneRes.status));
  }

  const phoneInfo = phoneRes.ok ? phoneJson : null;
  const profile =
    profileRes.ok && Array.isArray(profileJson?.data) ? profileJson.data[0] || null : null;

  return { phoneInfo, profile };
}

/**
 * Resolve the Meta App ID needed for Resumable Upload API from override, env, or debug_token.
 */
export async function resolveMetaAppId({ apiUrl, token, appIdOverride = '' }) {
  const manual = String(appIdOverride || import.meta.env.VITE_META_APP_ID || '').trim();
  if (manual) return manual;

  const res = await fetch(
    `${apiUrl}/debug_token?input_token=${encodeURIComponent(token)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  const appId = data?.data?.app_id ? String(data.data.app_id) : '';
  if (!res.ok || !appId) {
    throw new Error(
      'Meta App ID could not be auto-detected from token. Enter your Meta App ID below to upload the logo.'
    );
  }
  return appId;
}

/**
 * Upload an image file via Meta Resumable Upload API and return its profile_picture_handle.
 */
export async function uploadWhatsAppProfilePicture({
  apiUrl,
  token,
  file,
  appIdOverride = ''
}) {
  if (!file) {
    throw new Error('Please choose a JPG or PNG image file.');
  }
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
  const fileType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  if (file.type && !allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('WhatsApp profile photo must be a JPG or PNG image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile photo size must be 5 MB or less.');
  }

  const appId = await resolveMetaAppId({ apiUrl, token, appIdOverride });

  const sessionRes = await fetch(
    `${apiUrl}/${appId}/uploads?file_length=${file.size}&file_type=${encodeURIComponent(fileType)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    }
  );
  const sessionData = await sessionRes.json();
  if (!sessionRes.ok || !sessionData?.id) {
    throw new Error(extractMetaErrorMessage(sessionData, sessionRes.status));
  }

  const uploadRes = await fetch(`${apiUrl}/${sessionData.id}`, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${token}`,
      file_offset: '0',
      'Content-Type': 'application/octet-stream'
    },
    body: file
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData?.h) {
    throw new Error(extractMetaErrorMessage(uploadData, uploadRes.status));
  }
  return uploadData.h;
}

/**
 * Update WhatsApp Business profile fields (about, description, address, email, vertical, websites, logo handle).
 */
export async function updateWhatsAppBusinessProfile({ apiUrl, phoneId, token, payload }) {
  const res = await fetch(`${apiUrl}/${phoneId}/whatsapp_business_profile`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      ...payload
    })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(extractMetaErrorMessage(data, res.status));
  }
  return data;
}

/**
 * Request a WhatsApp Business Display Name change for Meta verification.
 */
export async function updateWhatsAppDisplayName({ apiUrl, phoneId, token, newDisplayName }) {
  const cleanName = String(newDisplayName || '').trim();
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const res = await fetch(`${apiUrl}/${phoneId}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ new_display_name: cleanName })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(extractMetaErrorMessage(data, res.status));
  }
  return data;
}
