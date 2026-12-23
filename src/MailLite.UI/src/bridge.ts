export interface BridgeResponse<T = unknown> {
  id: string;
  ok: boolean;
  data?: T;
  error?: string;
}

declare global {
  interface Window {
    chrome?: { webview?: { postMessage: (msg: unknown) => void; addEventListener: (type: string, cb: (e: MessageEvent) => void) => void } };
  }
}

const isWebView = () => Boolean(window.chrome?.webview);
let seq = 0;
const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

if (isWebView()) {
  window.chrome!.webview!.addEventListener('message', (e: MessageEvent) => {
    const resp = e.data as BridgeResponse;
    const p = pending.get(resp.id);
    if (!p) return;
    pending.delete(resp.id);
    if (resp.ok) p.resolve(resp.data);
    else p.reject(new Error(resp.error || '未知错误'));
  });
}

export async function call<T = unknown>(action: string, payload?: unknown): Promise<T> {
  if (!isWebView()) return mockCall<T>(action, payload);
  const id = String(++seq);
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    window.chrome!.webview!.postMessage({ id, action, payload });
    setTimeout(() => {
      if (pending.delete(id)) reject(new Error('请求超时，请检查网络或服务端状态'));
    }, 90000);
  });
}

// 仅在普通浏览器预览时启用，便于无 Windows 环境验证 UI；WebView2 内不会走这里
async function mockCall<T>(action: string, payload?: unknown): Promise<T> {
  const p = (payload ?? {}) as Record<string, unknown>;
  const key = 'maillite-mock';
  const store = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, unknown>;
  const save = () => localStorage.setItem(key, JSON.stringify(store));
  store.settings ??= { activeAccountId: 'demo', autoSync: true, accounts: [], githubSync: { owner: '', repository: '', branch: 'main', filePath: 'contacts.json', autoSync: true, hasToken: false, deviceId: 'demo-device' } };
  store.contacts ??= [];

  switch (action) {
    case 'getPresets':
      return [
        { id: 'qq', name: 'QQ 邮箱', imapHost: 'imap.qq.com', imapPort: 993, imapUseSsl: true, pop3Host: 'pop.qq.com', pop3Port: 995, pop3UseSsl: true, smtpHost: 'smtp.qq.com', smtpPort: 465, smtpUseSsl: true, hint: '需使用授权码' },
        { id: '163', name: '网易 163', imapHost: 'imap.163.com', imapPort: 993, imapUseSsl: true, pop3Host: 'pop.163.com', pop3Port: 995, pop3UseSsl: true, smtpHost: 'smtp.163.com', smtpPort: 465, smtpUseSsl: true, hint: '需使用授权码' },
        { id: '139', name: '中国移动 139', imapHost: 'imap.139.com', imapPort: 993, imapUseSsl: true, pop3Host: 'pop.139.com', pop3Port: 995, pop3UseSsl: true, smtpHost: 'smtp.139.com', smtpPort: 465, smtpUseSsl: true, hint: '需使用授权码' },
        { id: 'custom', name: '自定义服务器', imapHost: '', imapPort: 993, imapUseSsl: true, pop3Host: '', pop3Port: 995, pop3UseSsl: true, smtpHost: '', smtpPort: 465, smtpUseSsl: true, hint: '手动填写服务器' }
      ] as T;
    case 'getSettings': return store.settings as T;
    case 'saveAccount': {
      const s = store.settings as { accounts: Record<string, unknown>[]; activeAccountId: string };
      const id = String(p.id || 'demo');
      const item: Record<string, unknown> = { ...p, id, hasPassword: true };
      delete item.password;
      s.accounts = [...s.accounts.filter(a => a.id !== id), item];
      s.activeAccountId = id;
      save();
      return item as T;
    }
    case 'deleteAccount': {
      const s = store.settings as { accounts: { id: string }[] };
      s.accounts = s.accounts.filter(a => a.id !== p.id);
      save();
      return { deleted: true } as T;
    }
    case 'setActiveAccount': {
      (store.settings as { activeAccountId: string }).activeAccountId = String(p.id);
      save();
      return { activeAccountId: p.id } as T;
    }
    case 'verifyAccount': return { status: 'OK（预览模式）' } as T;
    case 'getFolders': return { folders: ['INBOX', 'Sent'] } as T;
    case 'getSyncSettings': return (store.settings as { githubSync: unknown }).githubSync as T;
    case 'saveSyncSettings': {
      const s = store.settings as { githubSync: Record<string, unknown> };
      s.githubSync = { ...s.githubSync, ...p, hasToken: Boolean(p.token) || s.githubSync.hasToken };
      save();
      return s.githubSync as T;
    }
    case 'getContacts': return store.contacts as T;
    case 'searchContacts': {
      const kw = String(p.keyword || '').toLowerCase();
      return ((store.contacts as { name: string; email: string }[]) || [])
        .filter(c => c.name.toLowerCase().includes(kw) || c.email.toLowerCase().includes(kw)) as T;
    }
    case 'saveContact': {
      const list = store.contacts as Record<string, unknown>[];
      const id = String(p.id || 'c-' + Date.now());
      const item = { ...p, id, updatedAt: new Date().toISOString(), deleted: false };
      store.contacts = [...list.filter(c => c.id !== id), item];
      save();
      return item as T;
    }
    case 'deleteContact': {
      store.contacts = (store.contacts as { id: string }[]).filter(c => c.id !== p.id);
      save();
      return { deleted: true } as T;
    }
    case 'syncContacts': return { direction: 'noop', pulled: 0, pushed: 0, conflictsResolved: 0, sha: '', syncedAt: new Date().toISOString() } as T;
    case 'renderMarkdown': {
      const md = String(p.markdown || '');
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const html = '<div style="font-family:Segoe UI,Microsoft YaHei,sans-serif;font-size:14px;line-height:1.7">' +
        esc(md).split(/\n\n/).map(b => {
          if (b.startsWith('# ')) return `<h1 style="font-size:24px;border-bottom:1px solid #d0d7de;padding-bottom:8px">${b.slice(2)}</h1>`;
          return `<p style="margin:0 0 12px">${b.replace(/\n/g, '<br/>').replace(/\*\*(.+?)\*\*/g, '<strong style="font-weight:700">$1</strong>')}</p>`;
        }).join('') + '</div>';
      return { html, plainText: md } as T;
    }
    case 'openExternal': return { opened: true } as T;
    case 'fetchMails':
      return { mails: [
        { uid: '1001', subject: '2026年8月宽带政策解读与落地要求', from: '业务支撑中心 <biz@jx.chinamobile.com>', fromAddress: 'biz@jx.chinamobile.com', to: 'huangsibin1@jx.chinamobile.com', date: new Date().toISOString(), isRead: false, hasAttachment: true, preview: '请查收本月宽带政策文件…', folder: 'INBOX' },
        { uid: '1002', subject: '周报：系统运行情况汇总', from: '张三 <zhangsan@example.com>', fromAddress: 'zhangsan@example.com', to: 'huangsibin1@jx.chinamobile.com', date: new Date(Date.now() - 86400000).toISOString(), isRead: true, hasAttachment: false, preview: '本周系统运行平稳…', folder: 'INBOX' }
      ] } as T;
    case 'readMail':
      return { mail: {
        uid: '1001', subject: '2026年8月宽带政策解读与落地要求', from: '业务支撑中心 <biz@jx.chinamobile.com>', fromAddress: 'biz@jx.chinamobile.com', to: 'huangsibin1@jx.chinamobile.com', date: new Date().toISOString(), isRead: true, hasAttachment: true, preview: '', folder: 'INBOX',
        plainText: '请查收本月宽带政策文件，重点关注资费与受理流程调整。',
        html: '<div style="font-family:Microsoft YaHei;font-size:14px;line-height:1.8"><h2 style="border-bottom:1px solid #d0d7de;padding-bottom:6px">2026年8月宽带政策解读</h2><p>请查收本月宽带政策文件，重点关注资费与受理流程调整。</p></div>',
        attachments: [{ fileName: '政策说明.pdf', contentType: 'application/pdf', size: 128000, contentId: '' }]
      } } as T;
    case 'sendMail': return { sent: true } as T;
    default: throw new Error('预览模式不支持命令：' + action);
  }
}
