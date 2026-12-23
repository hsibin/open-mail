import { useEffect, useState } from 'react';
import { call } from './bridge';
import type { MailDetail, MailSummary, SettingsView } from './types';
import type { ToastFn } from './App';

export default function InboxView({ settings, notify }: { settings: SettingsView; notify: ToastFn }) {
  const [folders, setFolders] = useState<string[]>(['INBOX']);
  const [folder, setFolder] = useState('INBOX');
  const [mails, setMails] = useState<MailSummary[]>([]);
  const [selected, setSelected] = useState<MailSummary | null>(null);
  const [detail, setDetail] = useState<MailDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(50);

  const load = async (f = folder, n = limit) => {
    setBusy(true);
    try {
      const res = await call<{ mails: MailSummary[] }>('fetchMails', { folder: f, limit: n });
      setMails(res.mails || []);
      setSelected(null);
      setDetail(null);
    } catch (e) { notify((e as Error).message, 'err'); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await call<{ folders: string[] }>('getFolders');
        setFolders(res.folders || ['INBOX']);
      } catch (e) { notify((e as Error).message, 'err'); }
      await load('INBOX');
    })();
  }, [settings.activeAccountId]);

  const open = async (m: MailSummary) => {
    setSelected(m);
    setDetail(null);
    try {
      const res = await call<{ mail: MailDetail }>('readMail', { folder, uid: m.uid });
      setDetail(res.mail);
      setMails(prev => prev.map(x => x.uid === m.uid ? { ...x, isRead: true } : x));
    } catch (e) { notify((e as Error).message, 'err'); }
  };

  const fmt = (s: string) => {
    const d = new Date(s);
    return isNaN(d.getTime()) ? s : d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex h-full">
      <div className="w-40 shrink-0 border-r border-slate-200 bg-white p-3 space-y-1">
        <div className="text-[11px] font-semibold text-slate-400 px-2 pb-2">文件夹</div>
        {folders.map(f => (
          <button key={f} onClick={() => { setFolder(f); load(f); }}
            className={`w-full text-left px-2.5 py-2 rounded-md text-xs truncate ${folder === f ? 'bg-sky-50 text-sky-700 font-medium' : 'text-slate-600 hover:bg-slate-100'}`}>
            {f === 'INBOX' ? '收件箱' : f}
          </button>
        ))}
      </div>

      <div className="w-80 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-3 border-b border-slate-100 flex items-center justify-between">
          <div className="font-semibold text-sm">{folder === 'INBOX' ? '收件箱' : folder}</div>
          <div className="flex items-center gap-2">
            <select value={limit} onChange={e => { const n = Number(e.target.value); setLimit(n); load(folder, n); }}
              className="text-xs border border-slate-200 rounded px-1.5 py-1 bg-white">
              <option value={25}>25 封</option><option value={50}>50 封</option><option value={100}>100 封</option>
            </select>
            <button onClick={() => load()} disabled={busy}
              className="text-xs px-2.5 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50">
              {busy ? '…' : '刷新'}
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {mails.length === 0 && <div className="p-8 text-center text-xs text-slate-400">{busy ? '正在收取…' : '暂无邮件'}</div>}
          {mails.map(m => (
            <button key={m.uid} onClick={() => open(m)}
              className={`w-full text-left px-3.5 py-3 hover:bg-slate-50 transition ${selected?.uid === m.uid ? 'bg-sky-50' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className={`text-xs truncate ${m.isRead ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
                  {m.isRead ? '' : <span className="inline-block w-1.5 h-1.5 rounded-full bg-sky-500 mr-1.5 align-middle" />}
                  {m.from || '(无发件人)'}
                </div>
                <div className="text-[10px] text-slate-400 shrink-0">{fmt(m.date)}</div>
              </div>
              <div className={`text-xs mt-1 truncate ${m.isRead ? 'text-slate-600' : 'font-medium text-slate-800'}`}>{m.subject || '(无主题)'}</div>
              {m.hasAttachment && <div className="text-[10px] text-slate-400 mt-1">📎 含附件</div>}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-w-0 bg-[#fbfcfd] flex flex-col">
        {!selected ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-300">
            <div className="text-5xl mb-3">✉</div>
            <div className="text-sm">选择一封邮件查看内容</div>
          </div>
        ) : (
          <>
            <div className="p-5 border-b border-slate-200 bg-white">
              <div className="text-lg font-semibold leading-snug">{detail?.subject || selected.subject || '(无主题)'}</div>
              <div className="mt-2 text-xs text-slate-500 space-y-0.5">
                <div>发件人：{detail?.from || selected.from}</div>
                <div>收件人：{detail?.to || selected.to}</div>
                <div>时间：{fmt(detail?.date || selected.date)}</div>
              </div>
              {detail?.attachments && detail.attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.attachments.map((a, i) => (
                    <span key={i} className="text-[11px] px-2 py-1 rounded bg-slate-100 text-slate-600">
                      📎 {a.fileName} ({Math.max(1, Math.round(a.size / 1024))} KB)
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex-1 overflow-hidden">
              {!detail ? (
                <div className="p-6 text-xs text-slate-400">正在读取邮件…</div>
              ) : detail.html ? (
                <iframe title="邮件正文" sandbox="" srcDoc={detail.html}
                  className="w-full h-full border-0 bg-white" />
              ) : (
                <pre className="p-6 whitespace-pre-wrap font-sans text-sm text-slate-700 overflow-y-auto h-full">{detail.plainText}</pre>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
