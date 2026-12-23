import { useEffect, useId, useState } from 'react';
import { call } from './bridge';
import type { Contact, SettingsView, SyncReport, SyncSettings } from './types';
import type { ToastFn } from './App';

const empty: Contact = {
  id: '', name: '', email: '', phone: '', company: '', note: '', group: '',
  updatedAt: '', deleted: false
};

export default function ContactsView({ settings, notify, onOpenSettings }: {
  settings: SettingsView; notify: ToastFn; onOpenSettings: () => void;
}) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [showSync, setShowSync] = useState(false);
  const [syncForm, setSyncForm] = useState({ token: '', owner: '', repository: '', branch: 'main', filePath: 'contacts.json', autoSync: true });

  const load = async (kw = keyword) => {
    try {
      const list = await call<Contact[]>(kw ? 'searchContacts' : 'getContacts', { keyword: kw });
      setContacts(list || []);
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  useEffect(() => { load(''); }, []);
  useEffect(() => { const t = setTimeout(() => load(keyword), 250); return () => clearTimeout(t); }, [keyword]);
  useEffect(() => { setSyncForm(f => ({ ...f, ...settings.githubSync, token: '' })); }, [settings.githubSync]);

  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim() && !editing.email.trim()) { notify('姓名与邮箱至少填一项', 'err'); return; }
    try {
      await call('saveContact', editing);
      setEditing(null);
      await load();
      notify('联系人已保存');
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const remove = async (c: Contact) => {
    if (!confirm(`确定删除联系人「${c.name || c.email}」吗？删除会同步到 GitHub。`)) return;
    try {
      await call('deleteContact', { id: c.id });
      await load();
      notify('联系人已删除');
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await call<SyncReport>('syncContacts');
      notify(`同步完成：拉取 ${r.pulled}，推送 ${r.pushed}${r.conflictsResolved ? `，冲突合并 ${r.conflictsResolved}` : ''}`);
      await load();
    } catch (e) { notify((e as Error).message, 'err'); }
    finally { setSyncing(false); }
  };

  const saveSync = async () => {
    try {
      await call('saveSyncSettings', syncForm);
      setShowSync(false);
      notify('GitHub 同步设置已保存');
      onOpenSettings();
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  return (
    <div className="flex flex-col h-full p-5 gap-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-base font-semibold">联系人</div>
          <div className="text-xs text-slate-400 mt-0.5">本地 SQLite 保存，可通过私有仓库 contacts.json 跨设备同步</div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowSync(true)}
            className="text-xs px-3 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50">GitHub 设置</button>
          <button onClick={sync} disabled={syncing}
            className="text-xs px-3 py-2 rounded bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50">
            {syncing ? '同步中…' : '⇅ 同步到 GitHub'}
          </button>
          <button onClick={() => setEditing({ ...empty })}
            className="text-xs px-3 py-2 rounded bg-sky-600 text-white hover:bg-sky-700">＋ 新建联系人</button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="搜索姓名、邮箱、公司或分组…"
          className="w-80 text-sm px-3 py-2 rounded border border-slate-200 bg-white outline-none focus:border-sky-400" />
        <span className="text-xs text-slate-400">共 {contacts.length} 位</span>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 sticky top-0">
            <tr>
              <th className="text-left px-4 py-2.5 font-medium">姓名</th>
              <th className="text-left px-4 py-2.5 font-medium">邮箱</th>
              <th className="text-left px-4 py-2.5 font-medium">手机</th>
              <th className="text-left px-4 py-2.5 font-medium">公司</th>
              <th className="text-left px-4 py-2.5 font-medium">分组</th>
              <th className="text-right px-4 py-2.5 font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {contacts.length === 0 && <tr><td colSpan={6} className="text-center py-12 text-xs text-slate-400">暂无联系人</td></tr>}
            {contacts.map(c => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-medium">{c.name}</td>
                <td className="px-4 py-2.5 text-slate-600">{c.email}</td>
                <td className="px-4 py-2.5 text-slate-600">{c.phone}</td>
                <td className="px-4 py-2.5 text-slate-600">{c.company}</td>
                <td className="px-4 py-2.5 text-slate-600">{c.group}</td>
                <td className="px-4 py-2.5 text-right space-x-3">
                  <button onClick={() => setEditing({ ...c })} className="text-xs text-sky-600 hover:underline">编辑</button>
                  <button onClick={() => remove(c)} className="text-xs text-rose-500 hover:underline">删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal title={editing.id ? '编辑联系人' : '新建联系人'} onClose={() => setEditing(null)}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="姓名" value={editing.name} onChange={v => setEditing({ ...editing, name: v })} />
            <Field label="邮箱" value={editing.email} onChange={v => setEditing({ ...editing, email: v })} />
            <Field label="手机" value={editing.phone} onChange={v => setEditing({ ...editing, phone: v })} />
            <Field label="公司" value={editing.company} onChange={v => setEditing({ ...editing, company: v })} />
            <Field label="分组" value={editing.group} onChange={v => setEditing({ ...editing, group: v })} />
          </div>
          <div className="mt-3">
            <label className="block text-xs text-slate-500 mb-1">备注</label>
            <textarea rows={3} value={editing.note} onChange={e => setEditing({ ...editing, note: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded border border-slate-200 outline-none focus:border-sky-400" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setEditing(null)} className="text-xs px-4 py-2 rounded border border-slate-300">取消</button>
            <button onClick={save} className="text-xs px-4 py-2 rounded bg-sky-600 text-white">保存</button>
          </div>
        </Modal>
      )}

      {showSync && (
        <Modal title="GitHub 联系人同步" onClose={() => setShowSync(false)}>
          <div className="text-xs text-slate-500 mb-3 leading-relaxed">
            创建一个<strong>私有仓库</strong>，生成带 <code>Contents</code> 读写权限的细粒度 Personal Access Token（PAT）。
            Token 会经 Windows DPAPI 加密保存在本机，联系人以 contacts.json 提交到该仓库。
          </div>
          <div className="space-y-2.5">
            <Field label="GitHub 用户名 / 组织" value={syncForm.owner} onChange={v => setSyncForm({ ...syncForm, owner: v })} />
            <Field label="私有仓库名" value={syncForm.repository} onChange={v => setSyncForm({ ...syncForm, repository: v })} />
            <Field label="分支" value={syncForm.branch} onChange={v => setSyncForm({ ...syncForm, branch: v })} />
            <Field label="文件路径" value={syncForm.filePath} onChange={v => setSyncForm({ ...syncForm, filePath: v })} />
            <Field label={settings.githubSync.hasToken ? 'PAT（留空则沿用已保存的 Token）' : 'Personal Access Token'}
              type="password" value={syncForm.token} onChange={v => setSyncForm({ ...syncForm, token: v })} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setShowSync(false)} className="text-xs px-4 py-2 rounded border border-slate-300">取消</button>
            <button onClick={saveSync} className="text-xs px-4 py-2 rounded bg-sky-600 text-white">保存设置</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-[440px] max-h-[90vh] overflow-y-auto p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="font-semibold text-sm">{title}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, value, onChange, type = 'text', placeholder = '' }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-slate-500 mb-1">{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)}
        className="w-full text-sm px-3 py-2 rounded border border-slate-200 outline-none focus:border-sky-400" />
    </div>
  );
}
