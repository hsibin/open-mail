import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { MailMessage } from '../types';

const MailList: React.FC = () => {
  const {
    messages,
    selectedMessageId,
    currentFolder,
    setSelectedMessageId,
    setView,
    setSearchQuery,
    setSearchResults
  } = useStore();
  const [searchInput, setSearchInput] = useState('');

  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
      return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  const handleSearch = async (query: string) => {
    setSearchInput(query);
    if (query.trim()) {
      setSearchQuery(query);
      const results = await window.api.mail.search(query);
      setSearchResults(results);
      setView('search');
    }
  };

  const handleSelect = async (message: MailMessage) => {
    setSelectedMessageId(message.id);
    if (!message.read) {
      await window.api.mail.markRead(message.id, true);
      const updated = messages.map((m) =>
        m.id === message.id ? { ...m, read: true } : m
      );
      useStore.setState({ messages: updated });
    }
  };

  return (
    <div className="mail-list">
      <div className="mail-list-header">
        <h2>{currentFolder === 'INBOX' ? '收件箱' : currentFolder}</h2>
      </div>

      <div className="search-box">
        <span>🔍</span>
        <input
          type="text"
          placeholder="搜索邮件..."
          value={searchInput}
          onChange={(e) => handleSearch(e.target.value)}
        />
      </div>

      <div className="mail-items">
        {messages.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>
            暂无邮件
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`mail-item ${message.id === selectedMessageId ? 'selected' : ''} ${
                !message.read ? 'unread' : ''
              }`}
              onClick={() => handleSelect(message)}
            >
              <div className="mail-item-header">
                <span className="mail-item-from">
                  {message.from.split('<')[0].trim() || message.from}
                </span>
                <span className="mail-item-date">{formatDate(message.date)}</span>
                {message.flagged && <span className="mail-item-flag">⭐</span>}
              </div>
              <div className="mail-item-subject">{message.subject}</div>
              <div className="mail-item-preview">
                {message.bodyText?.substring(0, 80) ||
                  message.bodyHtml?.replace(/<[^>]+>/g, '').substring(0, 80) ||
                  ''}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default MailList;