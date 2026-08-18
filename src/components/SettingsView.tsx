import React from 'react';
import { useStore } from '../store/useStore';

interface SettingsViewProps {
  onAccountsChanged: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ onAccountsChanged }) => {
  const { accounts, setView, setAccounts, setCurrentAccountId } = useStore();

  const handleRemoveAccount = async (id: number) => {
    if (!confirm('确定要删除此账户吗？所有相关邮件数据将被清除。')) return;
    await window.api.accounts.remove(id);
    const remaining = accounts.filter((a) => a.id !== id);
    setAccounts(remaining);
    onAccountsChanged();
    if (remaining.length === 0) {
      setView('inbox');
    } else {
      setCurrentAccountId(remaining[0].id);
    }
  };

  return (
    <div className="settings-view">
      <h2>⚙️ 设置</h2>

      <div className="settings-section">
        <h3>账户管理</h3>
        {accounts.map((account) => (
          <div key={account.id} className="account-card">
            <div className="account-card-info">
              <div className="account-card-name">{account.name}</div>
              <div className="account-card-email">{account.email}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                协议: {account.protocol} | IMAP: {account.imapHost}:{account.imapPort} | SMTP:{' '}
                {account.smtpHost}:{account.smtpPort}
              </div>
            </div>
            <div className="account-card-actions">
              <button className="danger" onClick={() => handleRemoveAccount(account.id)}>
                删除
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="settings-section">
        <h3>关于</h3>
        <div className="account-card">
          <div className="account-card-info">
            <div className="account-card-name">Open Mail</div>
            <div className="account-card-email">Windows 邮件客户端</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsView;