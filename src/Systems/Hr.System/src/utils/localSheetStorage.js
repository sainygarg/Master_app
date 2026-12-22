// LocalStorage-backed replacement for Google Apps Script sheet calls in Hr.System.
// Intercepts only `script.google.com` requests so all other APIs (Supabase, Meta, etc.) remain untouched.

const STORAGE_PREFIX = 'hr_sheet_';

const DEFAULT_HEADERS = {
  INDENT: [
    'Timestamp',
    'Indent Number',
    'Post',
    'Gender',
    'Prefer',
    'Number Of Post',
    'Completion Date',
    'Social Site',
    'Department',
    'Experience',
    'Status',
    'Social Site Types',
  ],
};

function emptySheetRows(sheetName) {
  const rows = Array.from({ length: 7 }, () => []);
  if (DEFAULT_HEADERS[sheetName]) {
    rows[5] = DEFAULT_HEADERS[sheetName];
  }
  return rows;
}

function readSheet(sheetName) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${sheetName}`);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length >= 7) {
      if (DEFAULT_HEADERS[sheetName] && (!Array.isArray(parsed[5]) || parsed[5].length === 0)) {
        parsed[5] = DEFAULT_HEADERS[sheetName];
        writeSheet(sheetName, parsed);
      }
      return parsed;
    }
    const initial = emptySheetRows(sheetName);
    writeSheet(sheetName, initial);
    return initial;
  } catch {
    return emptySheetRows(sheetName);
  }
}

function writeSheet(sheetName, rows) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${sheetName}`, JSON.stringify(rows));
  } catch {
    // ignore quota errors
  }
}

function jsonResponse(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

if (typeof window !== 'undefined' && !window.__hrLocalSheetPatched) {
  window.__hrLocalSheetPatched = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.startsWith('local-sheet://') && !url.includes('script.google.com/macros/')) {
      return originalFetch(input, init);
    }

    const parsedUrl = new URL(url, window.location.origin);
    const method = (init?.method || 'GET').toUpperCase();
    let sheetName = parsedUrl.searchParams.get('sheet') || 'DEFAULT';
    let action = parsedUrl.searchParams.get('action') || (method === 'GET' ? 'fetch' : 'insert');

    if (method === 'POST' && init?.body) {
      let bodyParams = null;
      if (init.body instanceof URLSearchParams) {
        bodyParams = init.body;
      } else if (typeof init.body === 'string') {
        try {
          const json = JSON.parse(init.body);
          sheetName = json.sheetName || json.sheet || sheetName;
          action = json.action || action;
        } catch {
          bodyParams = new URLSearchParams(init.body);
        }
      }

      if (bodyParams) {
        sheetName = bodyParams.get('sheetName') || bodyParams.get('sheet') || sheetName;
        action = bodyParams.get('action') || action;
        const rowDataRaw = bodyParams.get('rowData');
        const rows = readSheet(sheetName);

        if (action === 'insert' && rowDataRaw) {
          try {
            const row = JSON.parse(rowDataRaw);
            rows.push(row);
            writeSheet(sheetName, rows);
          } catch {
            // ignore malformed rowData
          }
        } else if (action === 'update' && rowDataRaw) {
          try {
            const row = JSON.parse(rowDataRaw);
            const rowIndex = Number(bodyParams.get('rowIndex'));
            if (!Number.isNaN(rowIndex) && rowIndex >= 2 && rows[rowIndex - 2] !== undefined) {
              rows[rowIndex - 2] = row;
              writeSheet(sheetName, rows);
            }
          } catch {
            // ignore
          }
        } else if (action === 'delete') {
          const rowIndex = Number(bodyParams.get('rowIndex'));
          if (!Number.isNaN(rowIndex) && rowIndex >= 2 && rows[rowIndex - 2] !== undefined) {
            rows.splice(rowIndex - 2, 1);
            writeSheet(sheetName, rows);
          }
        }
      }

      return jsonResponse({ success: true, data: readSheet(sheetName) });
    }

    // GET request
    const rows = readSheet(sheetName);
    return jsonResponse({ success: true, data: rows });
  };
}
