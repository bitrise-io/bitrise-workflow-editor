import { toMerged } from 'es-toolkit';

import { getCookie } from '../utils/CommonUtils';
import GlobalProps from '../utils/GlobalProps';
import LocalApiToken from './localApiToken';

const DEFAULT_TIMEOUT = 60_000;
const DEFAULT_HEADERS = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
};

type ExtraOpts = {
  timeout?: number;
  excludeCSRF?: boolean;
};

type ClientOpts = RequestInit & ExtraOpts;

// The website passes its CSRF cookie's name in globalProps.env of the page around the editor's iframe. On RDE sessions
// the name has the session's id, because a CSRF-TOKEN cookie there can be the one that staging and review envs set on
// .bitrise.dev, which the browser lists before the session's own.
const DEFAULT_CSRF_COOKIE_NAME = 'CSRF-TOKEN';

function getCsrfToken(): string {
  return getCookie(GlobalProps.env()?.CSRF_COOKIE_NAME || DEFAULT_CSRF_COOKIE_NAME);
}

class ClientError extends Error {
  public error: Error;

  public response?: Response;

  public status?: number;

  public statusText?: string;

  public data?: Record<string, any>;

  constructor(error: Error, response?: Response, data?: Record<string, any>) {
    super(error.message);
    this.name = 'ClientError';
    this.error = error;
    this.response = response;
    this.status = response?.status;
    this.statusText = response?.statusText;
    this.data = data;
  }

  toString(): string {
    return this.getResponseErrorMessage() || super.toString();
  }

  getResponseErrorMessage(): string {
    return this.data?.error_msg || this.data?.error;
  }
}

function isUnauthorized(error: unknown): error is ClientError {
  return error instanceof ClientError && error.status === 401;
}

function mapToErrorMessage(status: number): string {
  let errorMessage = '';
  switch (status) {
    case 400:
      errorMessage = 'The request was malformed or invalid';
      break;
    case 401:
      errorMessage = 'You are not authorized to access this resource';
      break;
    case 403:
      errorMessage = 'You do not have permission to access this resource';
      break;
    case 404:
      errorMessage = 'The resource you are looking for was not found';
      break;
    case 408:
      errorMessage = 'The request took too long to process';
      break;
    case 429:
      errorMessage = 'The server rate-limited your request';
      break;
    case 500:
      errorMessage = 'The server encountered an internal error';
      break;
    default:
      errorMessage = `The server couldn't process your request.`;
      break;
  }

  return errorMessage;
}

async function raw(url: string, options?: ClientOpts) {
  const localApiToken = url.startsWith('/api/') ? LocalApiToken.get() : null;
  const headers = toMerged(DEFAULT_HEADERS, {
    ...options?.headers,
    ...(options?.excludeCSRF ? {} : { 'X-CSRF-TOKEN': getCsrfToken() }),
    ...(localApiToken ? { Authorization: `Bearer ${localApiToken}` } : {}),
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(`Request timeout after ${options?.timeout ?? DEFAULT_TIMEOUT}ms`),
    options?.timeout ?? DEFAULT_TIMEOUT,
  );

  options?.signal?.addEventListener(
    'abort',
    (e) => {
      controller.abort(`Request aborted: ${e.type}`);
      clearTimeout(timeoutId);
    },
    { once: true },
  );

  let response: Response | undefined;

  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorData;

      try {
        errorData = await response.clone().json();
      } catch {
        errorData = undefined;
      }

      if (!errorData) {
        try {
          errorData = await response.clone().text();
        } catch {
          errorData = 'Could not parse error response';
        }
      }

      throw new ClientError(new Error(mapToErrorMessage(response.status)), response, errorData);
    }

    return response;
  } catch (error) {
    if (error instanceof ClientError) {
      throw error;
    }

    const clientError = new ClientError(error as Error, response);
    if ((error as Error).name === 'AbortError') {
      clientError.message = `Request was aborted: ${(error as Error).message}`;
    } else if ((error as Error).name === 'TypeError' && (error as Error).message.includes('Failed to fetch')) {
      clientError.message = `Network error: Could not connect to server (${(error as Error).message})`;
    }
    throw clientError;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parseResponse<T>(response: Response): Promise<T | undefined> {
  if (response.status === 204 || response.headers.get('Content-Length') === '0') {
    return undefined;
  }
  return (await response.json()) as T;
}

async function get<T>(url: string, options?: ClientOpts) {
  const response = await raw(url, { ...options, method: 'GET' });
  return (await response.json()) as T;
}

async function post<T>(url: string, options?: ClientOpts) {
  const response = await raw(url, { ...options, method: 'POST' });
  return parseResponse<T>(response);
}

async function put<T>(url: string, options?: ClientOpts) {
  const response = await raw(url, { ...options, method: 'PUT' });
  return parseResponse<T>(response);
}

async function patch<T>(url: string, options?: ClientOpts) {
  const response = await raw(url, { ...options, method: 'PATCH' });
  return parseResponse<T>(response);
}

async function del<T>(url: string, options?: ClientOpts) {
  const response = await raw(url, { ...options, method: 'DELETE' });
  return parseResponse<T>(response);
}

async function text(url: string, options?: ClientOpts) {
  const response = await raw(url, {
    method: 'GET',
    ...options,
    headers: {
      Accept: 'text/plain,*/*',
      'Content-Type': 'text/plain', // Override the default JSON content type
      ...options?.headers,
    },
  });
  return response.text();
}

export { ClientError, getCsrfToken, isUnauthorized };
export default {
  get,
  post,
  put,
  patch,
  del,
  text,
  raw,
};
