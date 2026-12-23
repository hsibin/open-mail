export interface ProviderPreset {
  id: string;
  name: string;
  imapHost: string;
  imapPort: number;
  imapUseSsl: boolean;
  pop3Host: string;
  pop3Port: number;
  pop3UseSsl: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUseSsl: boolean;
  hint: string;
}

export interface MailAccount {
  id: string;
  email: string;
  displayName: string;
  providerId: string;
  usePop3: boolean;
  imapHost: string;
  imapPort: number;
  imapUseSsl: boolean;
  pop3Host: string;
  pop3Port: number;
  pop3UseSsl: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUseSsl: boolean;
  hasPassword: boolean;
}

export interface SettingsView {
  activeAccountId: string;
  autoSync: boolean;
  accounts: MailAccount[];
  githubSync: SyncSettings;
}

export interface SyncSettings {
  owner: string;
  repository: string;
  branch: string;
  filePath: string;
  autoSync: boolean;
  hasToken: boolean;
  deviceId: string;
}

export interface MailSummary {
  uid: string;
  subject: string;
  from: string;
  fromAddress: string;
  to: string;
  date: string;
  isRead: boolean;
  hasAttachment: boolean;
  preview: string;
  folder: string;
}

export interface MailDetail extends MailSummary {
  plainText: string;
  html: string;
  attachments: { fileName: string; contentType: string; size: number; contentId: string }[];
}

export interface Contact {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  note: string;
  group: string;
  updatedAt: string;
  deleted: boolean;
}

export interface AttachmentPayload {
  fileName: string;
  base64: string;
  contentType: string;
}

export interface ComposeMail {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  markdown: string;
  attachments: AttachmentPayload[];
}

export interface SyncReport {
  direction: string;
  pulled: number;
  pushed: number;
  conflictsResolved: number;
  sha: string;
  syncedAt: string;
}

export interface RenderedMail {
  html: string;
  plainText: string;
}
