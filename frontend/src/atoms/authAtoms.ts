import { atom } from 'jotai';
import { AuthUser } from '@/types/auth';

// Helper function to safely get from localStorage
const getFromLocalStorage = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(key);
};

// Helper function to safely parse JSON from localStorage
const getJSONFromLocalStorage = <T>(key: string): T | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    console.warn(`Failed to parse ${key} from localStorage:`, error);
    // Clear invalid data
    localStorage.removeItem(key);
    return null;
  }
};

// Auth token atom - writable
export const authTokenAtom = atom<string | null>(
  getFromLocalStorage('authToken')
);

// Authenticated user atom - writable  
export const authUserAtom = atom<AuthUser | null>(
  getJSONFromLocalStorage<AuthUser>('authUser')
);

// Authentication status atom
export const isAuthenticatedAtom = atom((get) => {
  const token = get(authTokenAtom);
  const user = get(authUserAtom);
  return !!(token && user);
});

// Login action atom
export const loginAtom = atom(
  null,
  (get, set, { user, token }: { user: AuthUser; token: string }) => {
    // Store in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('authToken', token);
      localStorage.setItem('authUser', JSON.stringify(user));
    }
    
    // Update atoms
    set(authTokenAtom, token);
    set(authUserAtom, user);
  }
);

// Logout action atom
export const logoutAtom = atom(
  null,
  (get, set) => {
    // Clear localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('authToken');
      localStorage.removeItem('authUser');
    }
    
    // Clear atoms
    set(authTokenAtom, null);
    set(authUserAtom, null);
  }
);