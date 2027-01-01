// Browser persistence is only for a buyer's own non-authoritative shopping cart.
export function getStoredData<T>(key: string, defaultVal: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultVal;
  } catch {
    return defaultVal;
  }
}

export function setStoredData<T>(key: string, data: T): void {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* Storage may be unavailable; the current in-memory cart remains usable. */ }
}

export function buyerCartKey(userId: string): string {
  return 'agrilink_cart_v2:' + encodeURIComponent(userId);
}
