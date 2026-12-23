import { useCallback, useEffect, useState } from 'react';
import { call } from './bridge';
import type { ProviderPreset, SettingsView as SettingsViewData } from './types';
import InboxView from './InboxView';
import ComposeView from './ComposeView';
import ContactsView from './ContactsView';
import SettingsView from './SettingsView';

export type ToastFn = (msg: string, type?: 'ok' | 'err') => void;
export type Tab = 'inbox' | 'compose' | 'contacts' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('inbox');
  const [settings, setSettings] = useState<SettingsViewData | null>(null);
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const notify: ToastFn = useCallback((msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const reload = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        call<SettingsViewData>('getSettings'),
        call<ProviderPreset[]>('getPresets')
      ]);
      setSettings(s);
      setPresets(p);
    } catch (e) {
      notify((e as Error).message, 'err');
    }
  }, [notify]);

  useEffect(() => { reload(); }, [reload]);

  if (!settings) {
    return <div className="flex h-full items-center justify-center text-sm text-slate-500">正在加载 MailLite…</div>;
  }

  const nav: { key: Tab; label: string; icon: string }[] = [
    { key: 'inbox', label: '邮件', icon: '✉' },
    { key: 'compose', label: '写邮件', icon: '✎' },
    { key: 'contacts', label: '联系人', icon: '☺' },
    { key: 'settings', label: '设置', icon: '⚙' }
  ];

  const main = settings.accounts.length === 0 ? (
    <SettingsView settings={settings} presets={presets} firstRun notify={notify} onSaved={reload} />
  ) : (
    <>
      {tab === 'inbox' && <InboxView settings={settings} notify={notify} />}
      {tab === 'compose' && <ComposeView settings={settings} notify={notify} onSent={() => setTab('inbox')} />}
      {tab === 'contacts' && <ContactsView settings={settings} notify={notify} onOpenSettings={() => setTab('settings')} />}
      {tab === 'settings' && <SettingsView settings={settings} presets={presets} notify={notify} onSaved={reload} />}
    </>
  );

  return (
    <div className="flex h-full bg-slate-50 text-slate-800">
      <aside className="w-52 shrink-0 flex flex-col bg-[#0d2748] text-slate-100">
        <div className="px-5 pt-5 pb-4 flex items-center gap-2.5 border-b border-white/10">
          <div className="w-8 h-8 rounded-lg bg-sky-500 flex items-center justify-center text-white font-bold">M</div>
          <div>
            <div className="font-semibold tracking-wide">MailLite</div>
            <div className="text-[10px] text-slate-300/70">轻量邮件客户端</div>
          </div>
        </div>
        <nav className="p-2.5 space-y-1">
          {nav.map(n => (
            <button key={n.key} onClick={() => setTab(n.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                tab === n.key ? 'bg-sky-500/25 text-white font-medium' : 'text-slate-300 hover:bg-white/10'}`}>
              <span className="text-base w-5 text-center">{n.icon}</span>{n.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto p-3 border-t border-white/10 space-y-2">
          <div className="text-[11px] text-slate-400 px-1">当前账号</div>
          <select value={settings.activeAccountId}
            onChange={async e => {
              await call('setActiveAccount', { id: e.target.value });
              await reload();
              notify('已切换账号');
            }}
            className="w-full bg-white/10 text-xs rounded-md px-2 py-2 outline-none border border-white/10">
            {settings.accounts.map(a => <option key={a.id} value={a.id} className="text-slate-800">{a.email}</option>)}
          </select>
          <div className="text-[10px] text-slate-400 px-1">{settings.githubSync.hasToken ? 'GitHub 同步已配置' : 'GitHub 同步未配置'}</div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">{main}</main>
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-lg shadow-lg text-sm text-white max-w-md ${
          toast.type === 'err' ? 'bg-rose-600' : 'bg-slate-800'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
