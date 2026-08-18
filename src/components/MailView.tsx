import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { MailMessage, Attachment } from '../types';

const MailView: React.FC = () => {
  const { selectedMessageId, setSelectedMessageId, setMessages, messages } = useStore();
  const [message, setMessage] = useState<MailMessage | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  useEffect(() => {
    if (selectedMessageId !== null) {
      loadMessage(selectedMessageId);
    } else {
      setMessage(null);
      setAttachments([]);
    }
  }, [selectedMessageId]);

  const loadMessage = async (id: number) => {
    const msg = await window.api.mail.get(id);
    setMessage(msg);
    const atts = await window.api.mail.getAttachment(id);
    setAttachments(atts || []);
  };

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleToggleFlag = async () => {
    if (!message) return;
    const newFlagged = !message.flagged;
    await window.api.mail.markFlagged(message.id, newFlagged);
    setMessage({ ...message, flagged: newFlagged });
    updateMessageInList(message.id, { flagged: newFlagged });
  };

  const handleDelete = async () => {
    if (!message) return;
    await window.api.mail.delete(message.id);
    const updated = messages.filter((m) => m.id !== message.id);
    setMessages(updated);
    setSelectedMessageId(null);
    setMessage(null);
  };

  const updateMessageInList = (id: number, changes: Partial<MailMessage>) => {
    const updated = messages.map((m) => (m.id === id ? { ...m, ...changes } : m));
    setMessages(updated);
  };

  const handleSaveAttachment = async (_attachment: Attachment) => {
    if (!message) return;
    try {
      const [savePath] = await window.api.app.selectAttachments();
      if (savePath) {
        await window.api.mail.saveAttachment(message.id, savePath);
      }
    } catch (error) {
      console.error('Failed to save attachment:', error);
    }
  };

  if (!message) {
    return <div className="mail-view-empty">选择一封邮件查看内容</div>;
  }

  return (
    <div className="mail-view">
      <div className="mail-view-header">
        <div className="mail-view-subject">{message.subject}</div>
        <div className="mail-view-meta">
          <div>
            <div>
              <strong>发件人:</strong> {message.from}
            </div>
            <div>
              <strong>收件人:</strong> {message.to}
            </div>
            {message.cc && (
              <div>
                <strong>抄送:</strong> {message.cc}
              </div>
            )}
            <div>
              <strong>时间:</strong> {formatDate(message.date)}
            </div>
          </div>
          <div className="mail-view-actions">
            <button onClick={handleToggleFlag}>
              {message.flagged ? '⭐ 取消星标' : '☆ 星标'}
            </button>
            <button onClick={handleDelete} className="danger">
              🗑️ 删除
            </button>
          </div>
        </div>
      </div>

      <div
        className="mail-view-body"
        dangerouslySetInnerHTML={{
          __html: message.bodyHtml || `<p>${message.bodyText?.replace(/\n/g, '<br/>') || ''}</p>`
        }}
      />

      {attachments.length > 0 && (
        <div className="mail-view-attachments">
          {attachments.map((att, index) => (
            <div
              key={index}
              className="attachment-item"
              onClick={() => handleSaveAttachment(att)}
              title="点击保存附件"
            >
              📎 {att.filename}
              {att.size ? ` (${(att.size / 1024).toFixed(1)} KB)` : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MailView;