const SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycby_yuUz6-TzIz7B8ABSFyHx_7DMxzgtHLCoRMKn-z7jF1R_-L8a1kzZld7kspP6TgtF7Q/exec';

const CACHE_TTL_MS = 60 * 1000; // 1 minute fresh cache
const memoryCache = new Map();
const inFlightRequests = new Map();

/**
 * Fetch a Google Sheet via Apps Script with in-memory caching and in-flight deduplication.
 * @param {string} sheetName
 * @param {{ forceRefresh?: boolean, ttlMs?: number }} [options]
 * @returns {Promise<any>}
 */
export async function fetchSheet(sheetName, options = {}) {
  const { forceRefresh = false, ttlMs = CACHE_TTL_MS } = options;
  const now = Date.now();

  if (!forceRefresh) {
    const cached = memoryCache.get(sheetName);
    if (cached && now - cached.timestamp < ttlMs) {
      return cached.data;
    }
  }

  if (inFlightRequests.has(sheetName)) {
    return inFlightRequests.get(sheetName);
  }

  const requestPromise = (async () => {
    try {
      const response = await fetch(
        `${SCRIPT_URL}?sheet=${encodeURIComponent(sheetName)}&action=fetch`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch ${sheetName}: ${response.status}`);
      }
      const data = await response.json();
      memoryCache.set(sheetName, { data, timestamp: Date.now() });
      return data;
    } finally {
      inFlightRequests.delete(sheetName);
    }
  })();

  inFlightRequests.set(sheetName, requestPromise);
  return requestPromise;
}

/**
 * Invalidate cached data for one or more sheet names after a mutation.
 * @param {...string} sheetNames
 */
export function invalidateSheet(...sheetNames) {
  for (const name of sheetNames) {
    memoryCache.delete(name);
  }
}

/**
 * Clear the entire sheet cache.
 */
export function invalidateAllSheets() {
  memoryCache.clear();
}

export { SCRIPT_URL };
