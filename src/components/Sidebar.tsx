import React from 'react';
import { useStore } from '../store/useStore';

interface SidebarProps {
  onAccountChange: (accountId: number) => void;
  onSync: () => void;
  onCompose: () => void;
  onSettings: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  onAccountChange,
  onSync,
  onCompose,
  onSettings
}) => {
  const {
    accounts,
    currentAccountId,
    folders,
    currentFolder,
    syncing,
    view,
    setCurrentFolder,
    setView,
    setMessages
  } = useStore();

  const handleFolderClick = async (folder: string) => {
    setCurrentFolder(folder);
    setView('inbox');
    if (currentAccountId) {
      const messages = await window.api.mail.list(currentAccountId, folder, 1, 50);
      setMessages(messages);
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h1>📧 Open Mail</h1>
      </div>

      <div className="sidebar-accounts">
        {accounts.map((account) => (
          <div
            key={account.id}
            className={`sidebar-account ${account.id === currentAccountId ? 'active' : ''}`}
            onClick={() => onAccountChange(account.id)}
          >
            <div className="sidebar-account-name">{account.name}</div>
            <div className="sidebar-account-email">{account.email}</div>
          </div>
        ))}
      </div>

      <div className="sidebar-nav">
        <div
          className={`nav-item ${view === 'inbox' && currentFolder === 'INBOX' ? 'active' : ''}`}
          onClick={() => handleFolderClick('INBOX')}
        >
          <span className="nav-item-icon">📥</span>
          <span className="nav-item-label">收件箱</span>
        </div>

        {folders
          .filter((f) => f !== 'INBOX')
          .map((folder) => (
            <div
              key={folder}
              className={`nav-item ${currentFolder === folder ? 'active' : ''}`}
              onClick={() => handleFolderClick(folder)}
            >
              <span className="nav-item-icon">📁</span>
              <span className="nav-item-label">{folder}</span>
            </div>
          ))}

        <div
          className={`nav-item ${view === 'settings' ? 'active' : ''}`}
          onClick={onSettings}
        >
          <span className="nav-item-icon">⚙️</span>
          <span className="nav-item-label">设置</span>
        </div>
      </div>

      <div className="sidebar-footer">
        <button onClick={onCompose}>✏️ 写邮件</button>
        <button onClick={onSync} disabled={syncing} style={{ marginTop: 8 }}>
          {syncing ? '⏳ 同步中...' : '🔄 同步'}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;