
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const DEFAULT_TIMEOUT = 30000;
const MAX_RETRIES = 3;

async function fetchWithRetry(url: string, options: RequestInit, retries = MAX_RETRIES): Promise<Response> {
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    
    if (response.status === 429 || (response.status >= 500 && response.status < 600)) {
       if (retries > 0) {
         await new Promise(resolve => setTimeout(resolve, 1000 * (MAX_RETRIES - retries + 1))); // Exponential-ish
         return fetchWithRetry(url, options, retries - 1);
       }
    }
    return response;
  } catch (error) {
    if (retries > 0) {
       await new Promise(resolve => setTimeout(resolve, 1000));
       return fetchWithRetry(url, options, retries - 1);
    }
    throw error;
  }
}

export async function apiPost<T>(url: string, body: any, headers: Record<string, string> = {}): Promise<Result<T>> {
  try {
    const response = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
        let errorMessage = `HTTP ${response.status}`;
        try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorData.error?.message || errorMessage;
        } catch {}
        return { ok: false, error: errorMessage };
    }

    const data = await response.json();
    return { ok: true, data: data as T };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Network error' };
  }
}

export async function apiGet<T>(url: string, headers: Record<string, string> = {}): Promise<Result<T>> {
    try {
        const response = await fetchWithRetry(url, {
            method: 'GET',
            headers: { ...headers }
        });
        if (!response.ok) {
             let errorMessage = `HTTP ${response.status}`;
             try { const e = await response.json(); errorMessage = e.message || e.error?.message || errorMessage; } catch {}
             return { ok: false, error: errorMessage };
        }
        const data = await response.json();
        return { ok: true, data: data as T };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Network error' };
    }
}
