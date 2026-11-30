import { dispatchApiRequest } from './firestore-service';

// In-memory auth token store (never stored in localStorage/sessionStorage for security)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return dispatchApiRequest<T>(path, options);
}

// Safe non-sensitive preference helpers (theme, font size, guest reader ID)
export function getGuestReaderKey(): string {
  try {
    let key = localStorage.getItem('mh_guest_reader_id');
    if (!key) {
      key = `guest-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('mh_guest_reader_id', key);
    }
    return key;
  } catch {
    return 'guest-ephemeral';
  }
}
