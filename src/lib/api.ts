import { auth } from './firebase';

export class ApiError extends Error {
  status: number;
  isBackendUnavailable: boolean;
  constructor(message: string, status: number, isBackendUnavailable = false) {
    super(message);
    this.status = status;
    this.isBackendUnavailable = isBackendUnavailable;
  }
}

async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken(forceRefresh);
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, requireAuth = false } = options;

  const execute = async (forceRefreshToken: boolean): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (requireAuth || auth.currentUser) {
      const authHeaders = await getAuthHeaders(forceRefreshToken);
      Object.assign(headers, authHeaders);
    }

    try {
      return await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError('Unable to reach the server. Please check your connection and try again.', 0, true);
    }
  };

  let res = await execute(false);

  // Automatically retry once with a freshly refreshed Firebase ID token on 401
  if (res.status === 401 && auth.currentUser) {
    res = await execute(true);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errorMessage = '';
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (data?.error) errorMessage = String(data.error);
    }
    const isHtmlOrMissingBackend =
      !contentType.includes('application/json') && (res.status === 404 || res.status === 502 || res.status === 503);

    if (!errorMessage) {
      errorMessage = isHtmlOrMissingBackend
        ? `Backend API endpoint is unavailable (${res.status}).`
        : `Request failed (${res.status})`;
    }
    throw new ApiError(errorMessage, res.status, isHtmlOrMissingBackend);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }

  if (url.startsWith('/api/') && contentType.includes('text/html')) {
    throw new ApiError('Backend API endpoint is unavailable.', 404, true);
  }

  return (await res.text()) as unknown as T;
}

export async function downloadAuthenticatedCsv(url: string, filename: string): Promise<void> {
  let authHeaders = await getAuthHeaders(false);
  let res = await fetch(url, { headers: authHeaders });
  if (res.status === 401 && auth.currentUser) {
    authHeaders = await getAuthHeaders(true);
    res = await fetch(url, { headers: authHeaders });
  }
  if (!res.ok) {
    throw new Error('Failed to export CSV report.');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function uploadLocalImage(file: File): Promise<string> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type.toLowerCase())) {
    throw new Error('Please choose a PNG, JPG, WEBP, or GIF image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image file must be 5 MB or smaller.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const res = await apiRequest<{ url: string }>('/api/uploads/image', {
    method: 'POST',
    requireAuth: true,
    body: { dataUrl },
  });
  return res.url;
}
