import { create } from 'zustand';
import { Account, MailMessage, SyncProgress } from '../types';

interface AppState {
  accounts: Account[];
  currentAccountId: number | null;
  currentFolder: string;
  messages: MailMessage[];
  selectedMessageId: number | null;
  folders: string[];
  loading: boolean;
  syncing: boolean;
  searchQuery: string;
  searchResults: MailMessage[];
  syncProgress: SyncProgress | null;
  view: 'inbox' | 'compose' | 'search' | 'settings';

  setAccounts: (accounts: Account[]) => void;
  setCurrentAccountId: (id: number | null) => void;
  setCurrentFolder: (folder: string) => void;
  setMessages: (messages: MailMessage[]) => void;
  setSelectedMessageId: (id: number | null) => void;
  setFolders: (folders: string[]) => void;
  setLoading: (loading: boolean) => void;
  setSyncing: (syncing: boolean) => void;
  setSearchQuery: (query: string) => void;
  setSearchResults: (results: MailMessage[]) => void;
  setSyncProgress: (progress: SyncProgress | null) => void;
  setView: (view: 'inbox' | 'compose' | 'search' | 'settings') => void;
}

export const useStore = create<AppState>((set) => ({
  accounts: [],
  currentAccountId: null,
  currentFolder: 'INBOX',
  messages: [],
  selectedMessageId: null,
  folders: [],
  loading: false,
  syncing: false,
  searchQuery: '',
  searchResults: [],
  syncProgress: null,
  view: 'inbox',

  setAccounts: (accounts) => set({ accounts }),
  setCurrentAccountId: (currentAccountId) => set({ currentAccountId }),
  setCurrentFolder: (currentFolder) => set({ currentFolder }),
  setMessages: (messages) => set({ messages }),
  setSelectedMessageId: (selectedMessageId) => set({ selectedMessageId }),
  setFolders: (folders) => set({ folders }),
  setLoading: (loading) => set({ loading }),
  setSyncing: (syncing) => set({ syncing }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSearchResults: (searchResults) => set({ searchResults }),
  setSyncProgress: (syncProgress) => set({ syncProgress }),
  setView: (view) => set({ view })
}));