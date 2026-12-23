import { useState } from 'react';
import { call } from './bridge';
import type { MailAccount, ProviderPreset, SettingsView } from './types';
import type { ToastFn } from './App';
import { Field, Modal } from './ContactsView';

const blankAccount = (): MailAccount & { password?: string } => ({
  id: '', email: '', displayName: '', providerId: 'qq', usePop3: false,
  imapHost: 'imap.qq.com', imapPort: 993, imapUseSsl: true,
  pop3Host: 'pop.qq.com', pop3Port: 995, pop3UseSsl: true,
  smtpHost: 'smtp.qq.com', smtpPort: 465, smtpUseSsl: true,
  hasPassword: false, password: ''
});

export default function SettingsView({ settings, presets, firstRun, notify, onSaved }: {
  settings: SettingsView; presets: ProviderPreset[]; firstRun?: boolean;
  notify: ToastFn; onSaved: () => void;
}) {
  const [editing, setEditing] = useState<(MailAccount & { password?: string }) | null>(
    firstRun ? blankAccount() : null
  );
  const [syncForm, setSyncForm] = useState({
    token: '', owner: settings.githubSync.owner, repository: settings.githubSync.repository,
    branch: settings.githubSync.branch, filePath: settings.githubSync.filePath,
    autoSync: settings.githubSync.autoSync
  });
  const [verifying, setVerifying] = useState(false);

  const applyPreset = (id: string, form: MailAccount & { password?: string }) => {
    const p = presets.find(x => x.id === id);
    if (!p) return setEditing(form);
    setEditing({
      ...form, providerId: p.id,
      imapHost: p.imapHost, imapPort: p.imapPort, imapUseSsl: p.imapUseSsl,
      pop3Host: p.pop3Host, pop3Port: p.pop3Port, pop3UseSsl: p.pop3UseSsl,
      smtpHost: p.smtpHost, smtpPort: p.smtpPort, smtpUseSsl: p.smtpUseSsl
    });
  };

  const guessProvider = (email: string) => {
    const d = email.split('@')[1]?.toLowerCase() || '';
    const map: Record<string, string> = {
      'qq.com': 'qq', 'foxmail.com': 'qq', '163.com': '163', '126.com': '126',
      '139.com': '139', 'gmail.com': 'gmail', 'outlook.com': 'outlook', 'hotmail.com': 'outlook'
    };
    return map[d] || 'custom';
  };

  const saveAccount = async () => {
    if (!editing) return;
    try {
      await call('saveAccount', editing);
      setEditing(null);
      onSaved();
      notify('邮箱账号已保存');
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const verify = async () => {
    if (!editing) return;
    setVerifying(true);
    try {
      const r = await call<{ status: string }>('verifyAccount', editing);
      notify(`连接测试通过：${r.status}`);
    } catch (e) { notify((e as Error).message, 'err'); }
    finally { setVerifying(false); }
  };

  const removeAccount = async (id: string, email: string) => {
    if (!confirm(`确定移除账号「${email}」吗？`)) return;
    try {
      await call('deleteAccount', { id });
      onSaved();
      notify('账号已移除');
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const saveSync = async () => {
    try {
      await call('saveSyncSettings', syncForm);
      onSaved();
      notify('GitHub 同步设置已保存');
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const selectedPreset = presets.find(p => p.id === editing?.providerId);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <div className="text-base font-semibold">邮箱账号</div>
        <div className="text-xs text-slate-400 mt-0.5">
          使用 IMAP 可同步文件夹与已读状态；POP3 仅从服务器收取邮件。发信统一走 SMTP。密码/授权码经加密存储。
        </div>
        <div className="mt-3 space-y-2">
          {settings.accounts.map(a => (
            <div key={a.id} className="bg-white rounded-lg border border-slate-200 px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{a.displayName || a.email}</div>
                <div className="text-xs text-slate-500">
                  {a.email} · {a.usePop3 ? 'POP3' : 'IMAP'} · SMTP {a.smtpHost}:{a.smtpPort}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {settings.activeAccountId === a.id && <span className="text-[11px] px-2 py-0.5 rounded bg-sky-50 text-sky-700">当前账号</span>}
                <button onClick={() => setEditing({ ...a, password: '' })} className="text-xs text-sky-600">编辑</button>
                <button onClick={() => removeAccount(a.id, a.email)} className="text-xs text-rose-500">移除</button>
              </div>
            </div>
          ))}
          {!firstRun && (
            <button onClick={() => setEditing(blankAccount())}
              className="text-xs px-3 py-2 rounded border border-dashed border-slate-300 text-slate-600 hover:bg-white">
              ＋ 添加邮箱账号
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="text-sm font-semibold">GitHub 联系人同步</div>
        <div className="text-xs text-slate-400 mt-0.5">
          在 GitHub 创建私有仓库并生成拥有 Contents 读写权限的细粒度 PAT，联系人将以 contacts.json 同步。
        </div>
        <div className="grid grid-cols-2 gap-3 mt-3 max-w-2xl">
          <Field label="用户名 / 组织" value={syncForm.owner} onChange={v => setSyncForm({ ...syncForm, owner: v })} />
          <Field label="私有仓库名" value={syncForm.repository} onChange={v => setSyncForm({ ...syncForm, repository: v })} />
          <Field label="分支" value={syncForm.branch} onChange={v => setSyncForm({ ...syncForm, branch: v })} />
          <Field label="文件路径" value={syncForm.filePath} onChange={v => setSyncForm({ ...syncForm, filePath: v })} />
          <Field label={settings.githubSync.hasToken ? 'PAT（留空沿用已保存）' : 'Personal Access Token'}
            type="password" value={syncForm.token} onChange={v => setSyncForm({ ...syncForm, token: v })} />
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={syncForm.autoSync} onChange={e => setSyncForm({ ...syncForm, autoSync: e.target.checked })} />
              启动时自动同步
            </label>
          </div>
        </div>
        <button onClick={saveSync} className="mt-3 text-xs px-4 py-2 rounded bg-sky-600 text-white hover:bg-sky-700">保存 GitHub 设置</button>
      </div>

      {editing && (
        <Modal title={editing.id ? '编辑邮箱账号' : '添加邮箱账号'} onClose={() => setEditing(null)}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">邮箱服务商预设</label>
              <select value={editing.providerId}
                onChange={e => applyPreset(e.target.value, editing)}
                className="w-full text-sm px-3 py-2 rounded border border-slate-200 bg-white">
                {presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {selectedPreset?.hint && <div className="text-[11px] text-slate-400 mt-1">{selectedPreset.hint}</div>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="邮箱地址" value={editing.email} onChange={v => {
                const id = guessProvider(v);
                applyPreset(id, { ...editing, email: v });
              }} />
              <Field label="显示名称（选填）" value={editing.displayName} onChange={v => setEditing({ ...editing, displayName: v })} />
            </div>
            <Field label={editing.hasPassword ? '密码 / 授权码（留空表示不修改）' : '密码 / 授权码'}
              type="password" value={editing.password || ''} onChange={v => setEditing({ ...editing, password: v })} />
            <div className="flex items-center gap-4 text-xs text-slate-600 pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={!editing.usePop3} onChange={() => setEditing({ ...editing, usePop3: false })} /> IMAP（推荐）
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={editing.usePop3} onChange={() => setEditing({ ...editing, usePop3: true })} /> POP3
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="IMAP 主机" value={editing.imapHost} onChange={v => setEditing({ ...editing, imapHost: v })} />
              <Field label="端口" value={String(editing.imapPort)} onChange={v => setEditing({ ...editing, imapPort: Number(v) || 993 })} />
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={editing.imapUseSsl} onChange={e => setEditing({ ...editing, imapUseSsl: e.target.checked })} /> SSL
                </label>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="POP3 主机" value={editing.pop3Host} onChange={v => setEditing({ ...editing, pop3Host: v })} />
              <Field label="端口" value={String(editing.pop3Port)} onChange={v => setEditing({ ...editing, pop3Port: Number(v) || 995 })} />
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={editing.pop3UseSsl} onChange={e => setEditing({ ...editing, pop3UseSsl: e.target.checked })} /> SSL
                </label>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="SMTP 主机" value={editing.smtpHost} onChange={v => setEditing({ ...editing, smtpHost: v })} />
              <Field label="端口" value={String(editing.smtpPort)} onChange={v => setEditing({ ...editing, smtpPort: Number(v) || 465 })} />
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={editing.smtpUseSsl} onChange={e => setEditing({ ...editing, smtpUseSsl: e.target.checked })} /> SSL
                </label>
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-between">
            <button onClick={verify} disabled={verifying}
              className="text-xs px-4 py-2 rounded border border-sky-500 text-sky-600 hover:bg-sky-50 disabled:opacity-50">
              {verifying ? '测试中…' : '测试连接'}
            </button>
            <div className="flex gap-2">
              {!firstRun && <button onClick={() => setEditing(null)} className="text-xs px-4 py-2 rounded border border-slate-300">取消</button>}
              <button onClick={saveAccount} className="text-xs px-4 py-2 rounded bg-sky-600 text-white">保存账号</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
