const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

let csrfToken: string | undefined;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

export function setCsrfToken(token: string | undefined): void {
  csrfToken = token;
}

function updateCsrfToken(payload: unknown): void {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
  const record = payload as Record<string, unknown>;
  const rootToken = record['csrfToken'];
  const meta = record['meta'];
  const metaToken =
    meta && typeof meta === 'object' && !Array.isArray(meta)
      ? (meta as Record<string, unknown>)['csrfToken']
      : undefined;
  const token = typeof rootToken === 'string' && rootToken.length > 0 ? rootToken : metaToken;
  if (typeof token === 'string' && token.length > 0) csrfToken = token;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');
  }

  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    ...init,
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const payload: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => undefined);

  updateCsrfToken(payload);

  if (!response.ok) {
    const error =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'REQUEST_FAILED';
    throw new ApiError(response.status, code);
  }

  return payload as T;
}

export function apiUploadRequest<T>(
  path: string,
  body: FormData,
  options: { headers?: HeadersInit; onProgress?: (percentage: number | null) => void } = {},
): Promise<T> {
  if (!API_BASE_URL) throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE_URL.replace(/\/$/, '')}${path}`);
    request.withCredentials = true;
    request.responseType = 'json';
    request.setRequestHeader('Accept', 'application/json');

    const headers = new Headers(options.headers);
    if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
    headers.forEach((value, name) => request.setRequestHeader(name, value));

    request.upload.addEventListener('progress', (event) => {
      options.onProgress?.(
        event.lengthComputable && event.total > 0
          ? Math.min(100, Math.round((event.loaded / event.total) * 100))
          : null,
      );
    });
    request.addEventListener('load', () => {
      const payload: unknown = request.response;
      updateCsrfToken(payload);
      if (request.status < 200 || request.status >= 300) {
        const error =
          payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;
        const code =
          error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
            ? error.code
            : 'REQUEST_FAILED';
        reject(new ApiError(request.status, code));
        return;
      }
      resolve(payload as T);
    });
    request.addEventListener('error', () => reject(new ApiError(0, 'NETWORK_ERROR')));
    request.addEventListener('abort', () => reject(new ApiError(0, 'REQUEST_ABORTED')));
    request.send(body);
  });
}

export async function apiBlobRequest(path: string): Promise<Blob> {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');
  }

  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method: 'GET',
    headers: { Accept: 'image/jpeg,image/png' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    const error =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'REQUEST_FAILED';
    throw new ApiError(response.status, code);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!['image/jpeg', 'image/png'].some((type) => contentType.toLowerCase().startsWith(type))) {
    throw new ApiError(415, 'UNSUPPORTED_PREVIEW_MEDIA_TYPE');
  }
  return response.blob();
}

export async function apiFileRequest(path: string, body: unknown): Promise<Blob> {
  if (!API_BASE_URL) throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');
  const headers = new Headers({
    Accept: 'application/octet-stream',
    'Content-Type': 'application/json',
  });
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    const error =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'REQUEST_FAILED';
    throw new ApiError(response.status, code);
  }
  if (
    !(response.headers.get('content-type') ?? '')
      .toLowerCase()
      .startsWith('application/octet-stream')
  ) {
    throw new ApiError(415, 'UNSUPPORTED_DOWNLOAD_MEDIA_TYPE');
  }
  return response.blob();
}

export async function apiCsvDownloadRequest(path: string): Promise<Blob> {
  if (!API_BASE_URL) throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method: 'GET',
    headers: { Accept: 'text/csv' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    const error =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'REQUEST_FAILED';
    throw new ApiError(response.status, code);
  }
  if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('text/csv')) {
    throw new ApiError(415, 'UNSUPPORTED_CSV_DOWNLOAD_MEDIA_TYPE');
  }
  return response.blob();
}
