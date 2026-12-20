/**
 * Shared helpers for Meta WhatsApp Cloud API templates and phone formatting.
 */

/**
 * Normalize a phone number to international digits-only format expected by Meta Cloud API.
 * Defaults 10-digit (or 0-prefixed 11-digit) local numbers to India (+91).
 */
export function normalizeWhatsAppPhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.replace(/^0+/, '');
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (digits.length < 10 || digits.length > 15) {
    return '';
  }
  return digits;
}

/**
 * Extract sorted unique numeric placeholder indices (e.g. {{1}}, {{2}}) from template text.
 */
export function getPlaceholderIndices(text) {
  const matches = String(text || '').match(/\{\{(\d+)\}\}/g) || [];
  const nums = new Set(
    matches
      .map((m) => Number(m.replace(/\D/g, '')))
      .filter((n) => Number.isInteger(n) && n > 0)
  );
  return Array.from(nums).sort((a, b) => a - b);
}

/**
 * Replace {{n}} placeholders in text with provided parameter values for preview/logging.
 */
export function interpolateTemplateText(text, params = {}) {
  return String(text || '').replace(/\{\{(\d+)\}\}/g, (match, num) => {
    const val = params[Number(num)] ?? params[num];
    return val !== undefined && String(val).trim() !== '' ? String(val).trim() : match;
  });
}

/**
 * Extract header, body, footer, language and placeholder metadata from a Meta template object.
 */
export function getTemplateMeta(tpl) {
  const components = Array.isArray(tpl?.components) ? tpl.components : [];
  const headerComp = components.find((c) => c.type === 'HEADER');
  const bodyComp = components.find((c) => c.type === 'BODY');
  const footerComp = components.find((c) => c.type === 'FOOTER');
  const buttonsComp = components.find((c) => c.type === 'BUTTONS');

  const headerFormat = headerComp?.format || 'NONE';
  const headerText = headerComp?.text || '';
  const headerVars = headerFormat === 'TEXT' ? getPlaceholderIndices(headerText) : [];
  const bodyText = bodyComp?.text || tpl?.body || '';
  const bodyVars = getPlaceholderIndices(bodyText);
  const footerText = footerComp?.text || '';

  return {
    headerFormat,
    headerText,
    headerVars,
    bodyText,
    bodyVars,
    footerText,
    languageCode: tpl?.language || 'en',
    buttons: Array.isArray(buttonsComp?.buttons) ? buttonsComp.buttons : []
  };
}

/**
 * Validate inputs and construct the Meta Cloud API `template` payload.
 * Works identically inside and outside the 24-hour customer service window.
 */
export function buildTemplatePayload({
  template,
  headerMediaUrl = '',
  headerParams = {},
  bodyParams = {}
}) {
  if (!template?.name) {
    throw new Error('Please select an approved template.');
  }
  if (template.status && template.status !== 'APPROVED') {
    throw new Error(`Template "${template.name}" is ${template.status}. Only APPROVED templates can be sent.`);
  }

  const meta = getTemplateMeta(template);
  const components = [];

  if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(meta.headerFormat)) {
    const mediaUrl = String(headerMediaUrl || '').trim();
    if (!mediaUrl) {
      throw new Error(`This template requires a ${meta.headerFormat} header file/URL before sending.`);
    }
    const mediaKey = meta.headerFormat.toLowerCase();
    components.push({
      type: 'header',
      parameters: [{ type: mediaKey, [mediaKey]: { link: mediaUrl } }]
    });
  } else if (meta.headerFormat === 'TEXT' && meta.headerVars.length > 0) {
    const missingHeader = meta.headerVars.find((idx) => !String(headerParams[idx] ?? '').trim());
    if (missingHeader) {
      throw new Error(`Please enter a value for header variable {{${missingHeader}}}.`);
    }
    components.push({
      type: 'header',
      parameters: meta.headerVars.map((idx) => ({
        type: 'text',
        text: String(headerParams[idx]).trim()
      }))
    });
  }

  if (meta.bodyVars.length > 0) {
    const missingBody = meta.bodyVars.find((idx) => !String(bodyParams[idx] ?? '').trim());
    if (missingBody) {
      throw new Error(`Please enter a value for template variable {{${missingBody}}}.`);
    }
    components.push({
      type: 'body',
      parameters: meta.bodyVars.map((idx) => ({
        type: 'text',
        text: String(bodyParams[idx]).trim()
      }))
    });
  }

  const renderedHeader = meta.headerText ? interpolateTemplateText(meta.headerText, headerParams) : '';
  const renderedBody = meta.bodyText
    ? interpolateTemplateText(meta.bodyText, bodyParams)
    : `[Template: ${template.name}]`;

  const lines = [];
  if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(meta.headerFormat) && headerMediaUrl.trim()) {
    lines.push(headerMediaUrl.trim());
  } else if (renderedHeader) {
    lines.push(renderedHeader);
  }
  lines.push(renderedBody);

  return {
    payload: {
      name: template.name,
      language: { code: meta.languageCode },
      ...(components.length > 0 ? { components } : {})
    },
    previewText: lines.join('\n')
  };
}

const META_ERROR_HINTS = {
  131030: 'Recipient number is not in your Meta Test Allowed List (add it in Meta Dashboard or use a Live Business number).',
  131042: 'Meta Business payment method / billing is missing or ineligible.',
  131049: 'Meta per-user marketing/engagement cap blocked delivery.',
  132000: 'Template variable count does not match the approved template.',
  132001: 'Template does not exist in this language or is not approved.',
  132012: 'Template header/parameter format does not match the approved template.'
};

/**
 * Format Meta Graph API error responses with error code and actionable hint.
 */
export function extractMetaErrorMessage(data, status) {
  const err = data?.error || {};
  const code = err.code;
  const base = err.error_user_msg || err.message || `Meta API Error (${status})`;
  const hint = code && META_ERROR_HINTS[code] ? ` — ${META_ERROR_HINTS[code]}` : '';
  return code ? `[#${code}] ${base}${hint}` : base;
}

/**
 * Fetch Meta message templates for the configured WABA and return both all and approved lists.
 */
export async function fetchMetaTemplates({ apiUrl, wabaId, token }) {
  if (!wabaId || !token) {
    return { all: [], approved: [] };
  }
  const res = await fetch(`${apiUrl}/${wabaId}/message_templates?limit=100`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(extractMetaErrorMessage(data, res.status));
  }
  const all = Array.isArray(data?.data) ? data.data : [];
  const approved = all.filter((t) => t.status === 'APPROVED');
  return { all, approved };
}
