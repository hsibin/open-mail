import React, { useEffect } from 'react';
import { useStore } from './store/useStore';
import Sidebar from './components/Sidebar';
import MailList from './components/MailList';
import MailView from './components/MailView';
import ComposeView from './components/ComposeView';
import SettingsView from './components/SettingsView';
import AccountSetup from './components/AccountSetup';
import SearchResults from './components/SearchResults';

const App: React.FC = () => {
  const {
    accounts,
    view,
    currentAccountId,
    setAccounts,
    setCurrentAccountId,
    setView,
    setFolders,
    setMessages,
    setSyncing,
    setSyncProgress
  } = useStore();

  useEffect(() => {
    loadAccounts();
    // Listen for sync progress
    window.api.onSyncProgress((progress) => {
      setSyncProgress(progress);
    });
  }, []);

  const loadAccounts = async () => {
    const accs = await window.api.accounts.list();
    setAccounts(accs);
    if (accs.length > 0) {
      setCurrentAccountId(accs[0].id);
      await loadFolders(accs[0].id);
      await loadMessages(accs[0].id, 'INBOX');
    }
  };

  const loadFolders = async (accountId: number) => {
    const folders = await window.api.folders.list(accountId);
    setFolders(folders);
  };

  const loadMessages = async (accountId: number, folder: string) => {
    const messages = await window.api.mail.list(accountId, folder, 1, 50);
    setMessages(messages);
  };

  const handleSync = async () => {
    if (!currentAccountId) return;
    setSyncing(true);
    try {
      await window.api.mail.sync(currentAccountId);
      await loadFolders(currentAccountId);
      await loadMessages(currentAccountId, useStore.getState().currentFolder);
    } finally {
      setSyncing(false);
    }
  };

  const handleAccountChange = async (accountId: number) => {
    setCurrentAccountId(accountId);
    await loadFolders(accountId);
    await loadMessages(accountId, 'INBOX');
  };

  if (accounts.length === 0) {
    return <AccountSetup onComplete={loadAccounts} />;
  }

  return (
    <div className="app">
      <Sidebar
        onAccountChange={handleAccountChange}
        onSync={handleSync}
        onCompose={() => setView('compose')}
        onSettings={() => setView('settings')}
      />
      <main className="main-content">
        {view === 'compose' && <ComposeView />}
        {view === 'settings' && <SettingsView onAccountsChanged={loadAccounts} />}
        {view === 'search' && <SearchResults />}
        {(view === 'inbox') && (
          <div className="mail-layout">
            <MailList />
            <MailView />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;