import React, { useState } from 'react';

interface AccountSetupProps {
  onComplete: () => void;
}

interface FormData {
  name: string;
  email: string;
  protocol: 'IMAP' | 'POP3';
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  username: string;
  password: string;
}

const AccountSetup: React.FC<AccountSetupProps> = ({ onComplete }) => {
  const [form, setForm] = useState<FormData>({
    name: '',
    email: '',
    protocol: 'IMAP',
    imapHost: '',
    imapPort: 993,
    imapSecure: true,
    smtpHost: '',
    smtpPort: 465,
    smtpSecure: true,
    username: '',
    password: ''
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleChange = (key: keyof FormData, value: any) => {
    setForm({ ...form, [key]: value });
    setTestResult(null);
  };

  const handleAutoFill = () => {
    const email = form.email.trim();
    if (!email) return;

    const domain = email.split('@')[1]?.toLowerCase() || '';
    let imapHost = '';
    let smtpHost = '';

    if (domain === 'gmail.com') {
      imapHost = 'imap.gmail.com';
      smtpHost = 'smtp.gmail.com';
    } else if (domain === 'outlook.com' || domain === 'hotmail.com') {
      imapHost = 'outlook.office365.com';
      smtpHost = 'smtp-mail.outlook.com';
    } else if (domain === 'qq.com') {
      imapHost = 'imap.qq.com';
      smtpHost = 'smtp.qq.com';
    } else if (domain === '163.com') {
      imapHost = 'imap.163.com';
      smtpHost = 'smtp.163.com';
    } else if (domain === '126.com') {
      imapHost = 'imap.126.com';
      smtpHost = 'smtp.126.com';
    } else if (domain === 'foxmail.com') {
      imapHost = 'imap.foxmail.com';
      smtpHost = 'smtp.foxmail.com';
    } else if (domain === 'aliyun.com') {
      imapHost = 'imap.aliyun.com';
      smtpHost = 'smtp.aliyun.com';
    } else if (domain === 'icloud.com') {
      imapHost = 'imap.mail.me.com';
      smtpHost = 'smtp.mail.me.com';
    } else {
      imapHost = `imap.${domain}`;
      smtpHost = `smtp.${domain}`;
    }

    setForm({
      ...form,
      imapHost,
      smtpHost,
      username: form.username || email
    });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const results = await window.api.accounts.test(form);
      const allPass = Object.values(results).every(Boolean);
      setTestResult({
        success: allPass,
        message: allPass
          ? '连接成功！所有服务器配置正确。'
          : `部分连接失败：${Object.entries(results)
              .filter(([, v]) => !v)
              .map(([k]) => k)
              .join(', ')}`
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || '测试连接失败'
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await window.api.accounts.add({
        name: form.name || form.email.split('@')[0],
        email: form.email,
        protocol: form.protocol,
        imapHost: form.imapHost,
        imapPort: form.imapPort,
        imapSecure: form.imapSecure,
        smtpHost: form.smtpHost,
        smtpPort: form.smtpPort,
        smtpSecure: form.smtpSecure,
        username: form.username,
        password: form.password
      });
      onComplete();
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || '保存账户失败'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="account-setup">
      <div className="account-setup-card">
        <h2>📧 Open Mail</h2>
        <p>添加您的第一个邮件账户</p>

        <div className="form-group">
          <label>您的姓名</label>
          <input
            type="text"
            placeholder="例如：张三"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>邮箱地址</label>
          <input
            type="email"
            placeholder="example@example.com"
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            onBlur={handleAutoFill}
          />
        </div>

        <div className="form-group">
          <label>协议</label>
          <select
            value={form.protocol}
            onChange={(e) => handleChange('protocol', e.target.value)}
          >
            <option value="IMAP">IMAP（推荐，支持多设备同步）</option>
            <option value="POP3">POP3</option>
          </select>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>收件服务器 (IMAP)</label>
            <input
              type="text"
              placeholder="imap.example.com"
              value={form.imapHost}
              onChange={(e) => handleChange('imapHost', e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>端口</label>
            <input
              type="number"
              value={form.imapPort}
              onChange={(e) => handleChange('imapPort', Number(e.target.value))}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>发件服务器 (SMTP)</label>
            <input
              type="text"
              placeholder="smtp.example.com"
              value={form.smtpHost}
              onChange={(e) => handleChange('smtpHost', e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>端口</label>
            <input
              type="number"
              value={form.smtpPort}
              onChange={(e) => handleChange('smtpPort', Number(e.target.value))}
            />
          </div>
        </div>

        <div className="checkbox-group">
          <input
            type="checkbox"
            checked={form.imapSecure}
            onChange={(e) => handleChange('imapSecure', e.target.checked)}
          />
          <label>使用 SSL/TLS 安全连接 (IMAP/POP3)</label>
        </div>

        <div className="checkbox-group">
          <input
            type="checkbox"
            checked={form.smtpSecure}
            onChange={(e) => handleChange('smtpSecure', e.target.checked)}
          />
          <label>使用 SSL/TLS 安全连接 (SMTP)</label>
        </div>

        <div className="form-group">
          <label>用户名</label>
          <input
            type="text"
            placeholder="通常为邮箱地址"
            value={form.username}
            onChange={(e) => handleChange('username', e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>密码 / 授权码</label>
          <input
            type="password"
            placeholder="输入邮箱密码或授权码"
            value={form.password}
            onChange={(e) => handleChange('password', e.target.value)}
          />
        </div>

        {testResult && (
          <div className={`test-result ${testResult.success ? 'success' : 'error'}`}>
            {testResult.message}
          </div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          <button
            className="btn-secondary"
            onClick={handleTest}
            disabled={testing}
            style={{ flex: 1, padding: 10, borderRadius: 8, cursor: 'pointer' }}
          >
            {testing ? '测试中...' : '🔍 测试连接'}
          </button>
          <button
            className="btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ flex: 1, padding: 10, borderRadius: 8, cursor: 'pointer', border: 'none' }}
          >
            {saving ? '保存中...' : '✅ 添加账户'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AccountSetup;