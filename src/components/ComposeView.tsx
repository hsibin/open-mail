import React, { useState } from 'react';
import { useStore } from '../store/useStore';

interface AttachmentFile {
  name: string;
  size: number;
  path: string;
}

const ComposeView: React.FC = () => {
  const { accounts, currentAccountId, setView, setMessages, currentFolder, setSelectedMessageId } =
    useStore();
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [accountId, setAccountId] = useState<number>(currentAccountId || accounts[0]?.id || 0);
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleAddAttachments = async () => {
    const paths = await window.api.app.selectAttachments();
    const newAttachments = paths.map((p) => {
      const parts = p.split(/[\\/]/);
      return {
        name: parts[parts.length - 1],
        size: 0,
        path: p
      };
    });
    setAttachments([...attachments, ...newAttachments]);
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if (!to.trim()) {
      setError('请输入收件人地址');
      return;
    }
    if (!subject.trim()) {
      setError('请输入邮件主题');
      return;
    }

    setSending(true);
    setError('');
    try {
      const result = await window.api.mail.send({
        accountId,
        to: to,
        cc: cc || undefined,
        bcc: bcc || undefined,
        subject,
        html: body.replace(/\n/g, '<br/>'),
        text: body,
        attachments: attachments.map((a) => ({
          filename: a.name,
          path: a.path
        }))
      });

      if (result) {
        // Refresh messages
        if (currentAccountId) {
          const messages = await window.api.mail.list(currentAccountId, currentFolder, 1, 50);
          setMessages(messages);
        }
        setView('inbox');
        setSelectedMessageId(null);
      }
    } catch (err: any) {
      setError(err.message || '发送失败');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="compose-view">
      <div className="compose-header">
        <h2>写邮件</h2>
        <button className="btn-secondary" onClick={() => setView('inbox')}>
          取消
        </button>
      </div>

      <div className="compose-form">
        <div className="compose-field">
          <label>发件人</label>
          <select value={accountId} onChange={(e) => setAccountId(Number(e.target.value))}>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {`${acc.name} <${acc.email}>`}
              </option>
            ))}
          </select>
        </div>

        <div className="compose-field">
          <label>收件人</label>
          <input
            type="text"
            placeholder="请输入收件人邮箱地址，多个地址用逗号分隔"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>

        <div className="compose-field">
          <label>抄送</label>
          <input
            type="text"
            placeholder="抄送（可选）"
            value={cc}
            onChange={(e) => setCc(e.target.value)}
          />
        </div>

        <div className="compose-field">
          <label>密送</label>
          <input
            type="text"
            placeholder="密送（可选）"
            value={bcc}
            onChange={(e) => setBcc(e.target.value)}
          />
        </div>

        <div className="compose-field">
          <label>主题</label>
          <input
            type="text"
            placeholder="请输入邮件主题"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>

        <div className="compose-editor">
          <div className="compose-editor-content">
            <textarea
              placeholder="邮件内容..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontSize: 14,
                fontFamily: 'inherit',
                padding: 16
              }}
            />
          </div>
        </div>

        {attachments.length > 0 && (
          <div className="compose-attachments">
            {attachments.map((att, index) => (
              <div key={index} className="attachment-item">
                📎 {att.name}
                <button
                  onClick={() => handleRemoveAttachment(index)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: '#ef4444',
                    fontSize: 14
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <div className="test-result error">{error}</div>}

        <div className="compose-actions">
          <button className="btn-primary" onClick={handleSend} disabled={sending}>
            {sending ? '发送中...' : '发送'}
          </button>
          <button className="btn-secondary" onClick={handleAddAttachments}>
            📎 添加附件
          </button>
        </div>
      </div>
    </div>
  );
};

export default ComposeView;