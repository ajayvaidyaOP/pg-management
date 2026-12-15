import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { auth, demoEnabled, propertyApi } from './api';
import type { Property, ToastMessage, User } from './types';
interface AppContextType {
  user: User | null;
  setUser: (u: User | null) => void;
  properties: Property[];
  refreshProperties: () => Promise<void>;
  property: string;
  setProperty: (id: string) => void;
  toast: (
    title: string,
    description?: string,
    type?: 'success' | 'error' | 'info',
  ) => void;
  toasts: ToastMessage[];
  dismiss: (id: number) => void;
  dark: boolean;
  toggleDark: () => void;
  loading: boolean;
}
const AppContext = createContext<AppContextType>(null!);
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [property, setProperty] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(
    localStorage.getItem('staywise-theme') === 'dark',
  );
  const refreshProperties = useCallback(async () => {
    try {
      setProperties(await propertyApi.list());
    } catch {
      /* shell stays usable while API recovers */
    }
  }, []);
  useEffect(() => {
    (async () => {
      try {
        let u;
        try {
          u = await auth.me();
        } catch (e: any) {
          if (e.response?.status === 401 && demoEnabled) u = await auth.demo();
          else throw e;
        }
        setUser(u);
        if (u?.role !== 'SUPER_ADMIN') await refreshProperties();
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshProperties]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('staywise-theme', dark ? 'dark' : 'light');
  }, [dark]);
  const toast = useCallback(
    (
      title: string,
      description?: string,
      type: 'success' | 'error' | 'info' = 'success',
    ) => {
      setToasts((t) => [...t, { id: Date.now(), title, description, type }]);
    },
    [],
  );
  const dismiss = useCallback(
    (id: number) => setToasts((t) => t.filter((x) => x.id !== id)),
    [],
  );
  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        properties,
        refreshProperties,
        property,
        setProperty,
        toast,
        toasts,
        dismiss,
        dark,
        toggleDark: () => setDark(!dark),
        loading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
export const useApp = () => useContext(AppContext);
