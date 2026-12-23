import { useEffect, useState } from 'react';
import { call } from './bridge';
import type { AttachmentPayload, Contact, RenderedMail, SettingsView } from './types';
import type { ToastFn } from './App';

const splitAddrs = (s: string) => s.split(/[,;，；\s]+/).map(x => x.trim()).filter(Boolean);

export default function ComposeView({ settings, notify, onSent }: {
  settings: SettingsView; notify: ToastFn; onSent: () => void;
}) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [markdown, setMarkdown] = useState('# 邮件标题\n\n在这里用 **Markdown** 编写正文。\n\n- 支持列表\n- 支持表格\n- 支持代码块\n');
  const [preview, setPreview] = useState<RenderedMail | null>(null);
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [sending, setSending] = useState(false);
  const [showCc, setShowCc] = useState(false);

  useEffect(() => {
    call<Contact[]>('getContacts').then(setContacts).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      call<RenderedMail>('renderMarkdown', { markdown }).then(setPreview).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [markdown]);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error('读取附件失败'));
        reader.readAsDataURL(f);
      });
      setAttachments(prev => [...prev, { fileName: f.name, base64, contentType: f.type || 'application/octet-stream' }]);
    }
  };

  const send = async () => {
    if (!splitAddrs(to).length) { notify('请填写收件人', 'err'); return; }
    setSending(true);
    try {
      await call('sendMail', {
        to: splitAddrs(to), cc: splitAddrs(cc), bcc: [],
        subject, markdown, attachments
      });
      notify('邮件已发送');
      setTo(''); setCc(''); setSubject(''); setAttachments([]);
      onSent();
    } catch (e) { notify((e as Error).message, 'err'); }
    finally { setSending(false); }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between">
        <div className="font-semibold text-sm">写邮件 · Markdown 自动转为通用邮件格式</div>
        <div className="flex items-center gap-2">
          <label className="text-xs px-3 py-1.5 rounded border border-slate-300 text-slate-600 cursor-pointer hover:bg-slate-50">
            📎 附件{attachments.length ? ` (${attachments.length})` : ''}
            <input type="file" multiple className="hidden" onChange={e => addFiles(e.target.files)} />
          </label>
          <button onClick={send} disabled={sending}
            className="text-xs px-4 py-1.5 rounded bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50">
            {sending ? '发送中…' : '发送'}
          </button>
        </div>
      </div>

      <div className="px-5 py-2 border-b border-slate-100 bg-white space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 w-12">收件人</span>
          <input list="contact-addrs" value={to} onChange={e => setTo(e.target.value)}
            placeholder="多个地址用逗号分隔，可从联系人选择"
            className="flex-1 text-sm outline-none py-1" />
          <button onClick={() => setShowCc(v => !v)} className="text-xs text-sky-600">{showCc ? '隐藏抄送' : '抄送'}</button>
        </div>
        {showCc && <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 w-12">抄送</span>
          <input list="contact-addrs" value={cc} onChange={e => setCc(e.target.value)}
            className="flex-1 text-sm outline-none py-1" />
        </div>}
        <datalist id="contact-addrs">
          {contacts.map(c => <option key={c.id} value={`${c.name} <${c.email}>`} />)}
        </datalist>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 w-12">主题</span>
          <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="邮件主题"
            className="flex-1 text-sm outline-none py-1" />
        </div>
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {attachments.map((a, i) => (
              <span key={i} className="text-[11px] bg-slate-100 rounded px-2 py-1 flex items-center gap-1.5">
                📎 {a.fileName}
                <button onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-500">×</button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 grid grid-cols-2 divide-x divide-slate-200 min-h-0">
        <div className="flex flex-col min-h-0">
          <div className="px-4 py-1.5 text-[11px] text-slate-400 bg-slate-50 border-b border-slate-100">Markdown 源码</div>
          <textarea value={markdown} onChange={e => setMarkdown(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full p-4 resize-none outline-none font-mono text-[13px] leading-6 bg-white" />
        </div>
        <div className="flex flex-col min-h-0">
          <div className="px-4 py-1.5 text-[11px] text-slate-400 bg-slate-50 border-b border-slate-100">
            邮件渲染预览（与收件人看到的一致）
          </div>
          <iframe title="邮件预览" sandbox="" srcDoc={preview?.html || ''}
            className="flex-1 w-full border-0 bg-white" />
        </div>
      </div>
    </div>
  );
}
