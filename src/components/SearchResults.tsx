import React from 'react';
import { useStore } from '../store/useStore';
import { MailMessage } from '../types';

const SearchResults: React.FC = () => {
  const { searchResults, searchQuery, setSelectedMessageId } = useStore();

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleOpenMessage = (message: MailMessage) => {
    setSelectedMessageId(message.id);
  };

  return (
    <div className="search-results">
      <h2>🔍 搜索结果{searchQuery ? `: "${searchQuery}"` : ''}</h2>
      {searchResults.length === 0 ? (
        <div style={{ color: '#64748b', textAlign: 'center', padding: 40 }}>
          {searchQuery ? '未找到匹配的邮件' : '输入关键词搜索邮件'}
        </div>
      ) : (
        searchResults.map((message) => (
          <div
            key={message.id}
            className="search-result-item"
            onClick={() => handleOpenMessage(message)}
          >
            <div className="search-result-subject">{message.subject}</div>
            <div className="search-result-meta">
              {message.from} · {formatDate(message.date)}
            </div>
            <div
              style={{
                marginTop: 4,
                fontSize: 13,
                color: '#64748b',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {message.bodyText?.substring(0, 120) ||
                message.bodyHtml?.replace(/<[^>]+>/g, '').substring(0, 120) ||
                ''}
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export default SearchResults;