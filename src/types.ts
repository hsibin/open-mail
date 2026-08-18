export interface Account {
  id: number;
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
  signature?: string;
  createdAt: number;
}

export interface MailMessage {
  id: number;
  accountId: number;
  folder: string;
  uid: string;
  messageId: string;
  subject: string;
  from: string;
  to: string;
  cc?: string;
  date: number;
  bodyText?: string;
  bodyHtml?: string;
  read: boolean;
  flagged: boolean;
  attachments: string;
  size: number;
  syncedAt: number;
}

export interface Attachment {
  filename: string;
  contentType: string;
  size?: number;
}

export interface SendMailOptions {
  accountId: number;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  html?: string;
  text?: string;
  attachments?: Array<{
    filename: string;
    content?: Buffer;
    path?: string;
    contentType?: string;
  }>;
}

export interface SyncProgress {
  accountId: number;
  folder: string;
  total: number;
  processed: number;
}

declare global {
  interface Window {
    api: {
      accounts: {
        list: () => Promise<Account[]>;
        add: (account: Omit<Account, 'id' | 'createdAt'>) => Promise<number>;
        update: (account: Account) => Promise<boolean>;
        remove: (id: number) => Promise<boolean>;
        test: (config: any) => Promise<Record<string, boolean>>;
      };
      mail: {
        sync: (accountId: number) => Promise<number>;
        list: (accountId: number, folder: string, page: number, pageSize: number) => Promise<MailMessage[]>;
        get: (id: number) => Promise<MailMessage>;
        send: (options: SendMailOptions) => Promise<boolean>;
        markRead: (id: number, read: boolean) => Promise<boolean>;
        markFlagged: (id: number, flagged: boolean) => Promise<boolean>;
        move: (id: number, folder: string) => Promise<boolean>;
        delete: (id: number) => Promise<boolean>;
        search: (query: string, accountId?: number) => Promise<MailMessage[]>;
        getAttachment: (id: number) => Promise<Attachment[]>;
        saveAttachment: (id: number, path: string) => Promise<boolean>;
      };
      folders: {
        list: (accountId: number) => Promise<string[]>;
      };
      app: {
        getVersion: () => Promise<string>;
        quit: () => Promise<void>;
        restart: () => Promise<void>;
        selectAttachments: () => Promise<string[]>;
      };
      onUpdateAvailable: (callback: () => void) => void;
      onUpdateDownloaded: (callback: () => void) => void;
      onSyncProgress: (callback: (data: SyncProgress) => void) => void;
    };
  }
}