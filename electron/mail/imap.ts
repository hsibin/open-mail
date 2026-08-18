import { ImapFlow } from 'imapflow';
import { Database, Account, MailMessage } from '../db/database';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

interface SyncProgress {
  accountId: number;
  folder: string;
  total: number;
  processed: number;
}

export class ImapService {
  private db: Database;
  private clients: Map<number, ImapFlow> = new Map();
  private onProgress?: (progress: SyncProgress) => void;

  constructor(db: Database) {
    this.db = db;
  }

  setProgressCallback(callback: (progress: SyncProgress) => void) {
    this.onProgress = callback;
  }

  private getClient(account: Account): ImapFlow {
    const existing = this.clients.get(account.id);
    if (existing) return existing;

    const client = new ImapFlow({
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapSecure,
      auth: {
        user: account.username,
        pass: account.password
      },
      logger: false
    });

    this.clients.set(account.id, client);
    return client;
  }

  async testConnection(config: {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string;
  }): Promise<boolean> {
    const client = new ImapFlow({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.username,
        pass: config.password
      },
      logger: false
    });

    try {
      await client.connect();
      await client.logout();
      return true;
    } catch (error) {
      console.error('IMAP connection test failed:', error);
      return false;
    }
  }

  async listFolders(account: Account): Promise<string[]> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const list = await client.list();
      const folders = list
        .filter((f: any) => f.flags?.includes('\\Noselect') !== true)
        .map((f: any) => f.path);
      this.db.saveFolders(account.id, folders);
      return folders;
    } finally {
      // Keep connection open for reuse
    }
  }

  async syncFolder(account: Account, folder: string): Promise<number> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        const status = await client.status(folder, { messages: true });
        const total = status.messages || 0;
        let processed = 0;

        // Get existing UIDs to avoid re-downloading
        const existingUids = new Set(
          this.db
            .getMessages(account.id, folder, 1, 100000)
            .map((m) => m.uid)
        );

        // Fetch messages in batches
        const batchSize = 50;
        for await (const message of client.fetch('1:*', {
          uid: true,
          envelope: true,
          flags: true,
          bodyStructure: true,
          source: true
        })) {
          const uid = String(message.uid);
          if (existingUids.has(uid)) {
            processed++;
            continue;
          }

          const parsed = await this.parseMessage(account.id, folder, message);
          this.db.saveMessage(parsed);
          processed++;

          if (this.onProgress) {
            this.onProgress({ accountId: account.id, folder, total, processed });
          }
        }

        return processed;
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error(`Failed to sync folder ${folder}:`, error);
      throw error;
    }
  }

  private async parseMessage(
    accountId: number,
    folder: string,
    message: any
  ): Promise<Omit<MailMessage, 'id' | 'syncedAt'>> {
    const envelope = message.envelope || {};
    const flags = message.flags || [];
    const bodyStructure = message.bodyStructure;

    let bodyText = '';
    let bodyHtml = '';
    const attachments: any[] = [];

    // Parse source to extract body and attachments
    if (message.source) {
      const source = message.source.toString();
      const parsed = this.parseMime(source);
      bodyText = parsed.text;
      bodyHtml = parsed.html;
      attachments.push(...parsed.attachments);
    }

    const from = envelope.from?.[0]
      ? `${envelope.from[0].name || ''} <${envelope.from[0].address || ''}>`.trim()
      : '';
    const to = envelope.to
      ? envelope.to.map((t: any) => `${t.name || ''} <${t.address || ''}>`).join(', ')
      : '';
    const cc = envelope.cc
      ? envelope.cc.map((c: any) => `${c.name || ''} <${c.address || ''}>`).join(', ')
      : '';

    return {
      accountId,
      folder,
      uid: String(message.uid),
      messageId: envelope.messageId || '',
      subject: envelope.subject || '(无主题)',
      from,
      to,
      cc,
      date: envelope.date ? new Date(envelope.date).getTime() : Date.now(),
      bodyText,
      bodyHtml,
      read: flags.includes('\\Seen'),
      flagged: flags.includes('\\Flagged'),
      attachments: JSON.stringify(attachments),
      size: message.size || 0
    };
  }

  private parseMime(source: string): {
    text: string;
    html: string;
    attachments: any[];
  } {
    // Simple MIME parser for common cases
    const result = { text: '', html: '', attachments: [] as any[] };
    const boundaryMatch = source.match(/boundary="?([^";\s]+)"?/i);

    if (boundaryMatch) {
      const boundary = boundaryMatch[1];
      const parts = source.split(`--${boundary}`);
      for (const part of parts) {
        const headerEnd = part.indexOf('\r\n\r\n');
        if (headerEnd === -1) continue;
        const headers = part.substring(0, headerEnd);
        const body = part.substring(headerEnd + 4);

        if (headers.includes('text/plain')) {
          result.text = this.decodeBody(body);
        } else if (headers.includes('text/html')) {
          result.html = this.decodeBody(body);
        } else if (headers.includes('application/') || headers.includes('image/')) {
          const filenameMatch = headers.match(/filename="?([^";]+)"?/i);
          if (filenameMatch) {
            result.attachments.push({
              filename: filenameMatch[1],
              contentType: headers.match(/content-type:\s*([^;]+)/i)?.[1]?.trim() || 'application/octet-stream'
            });
          }
        }
      }
    } else {
      // Simple single-part message
      const headerEnd = source.indexOf('\r\n\r\n');
      if (headerEnd !== -1) {
        const headers = source.substring(0, headerEnd);
        const body = source.substring(headerEnd + 4);
        if (headers.includes('text/html')) {
          result.html = this.decodeBody(body);
        } else {
          result.text = this.decodeBody(body);
        }
      }
    }

    return result;
  }

  private decodeBody(body: string): string {
    // Handle base64 and quoted-printable encoding
    if (body.includes('Content-Transfer-Encoding: base64') || this.isBase64(body)) {
      try {
        return Buffer.from(body.replace(/\s/g, ''), 'base64').toString('utf-8');
      } catch {
        return body;
      }
    }
    return body;
  }

  private isBase64(str: string): boolean {
    const cleaned = str.replace(/\s/g, '');
    return /^[A-Za-z0-9+/=\r\n]+$/.test(cleaned) && cleaned.length > 100;
  }

  async markRead(account: Account, uid: string, folder: string, read: boolean): Promise<void> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        if (read) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
        } else {
          await client.messageFlagsRemove(uid, ['\\Seen'], { uid: true });
        }
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error('Failed to mark read:', error);
    }
  }

  async markFlagged(account: Account, uid: string, folder: string, flagged: boolean): Promise<void> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        if (flagged) {
          await client.messageFlagsAdd(uid, ['\\Flagged'], { uid: true });
        } else {
          await client.messageFlagsRemove(uid, ['\\Flagged'], { uid: true });
        }
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error('Failed to mark flagged:', error);
    }
  }

  async moveMessage(account: Account, uid: string, fromFolder: string, toFolder: string): Promise<void> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(fromFolder);
      try {
        await client.messageMove(uid, toFolder, { uid: true });
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error('Failed to move message:', error);
    }
  }

  async deleteMessage(account: Account, uid: string, folder: string): Promise<void> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        await client.messageDelete(uid, { uid: true });
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error('Failed to delete message:', error);
    }
  }

  async downloadAttachment(
    account: Account,
    uid: string,
    folder: string,
    filename: string,
    savePath: string
  ): Promise<void> {
    const client = this.getClient(account);
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder);
      try {
        const message = await client.fetchOne(
          uid,
          { source: true },
          { uid: true }
        );
        if (message && message.source) {
          const source = message.source.toString();
          const parsed = this.parseMime(source);
          const attachment = parsed.attachments.find((a) => a.filename === filename);
          if (attachment) {
            // For simplicity, save the raw source. In production, extract the actual attachment.
            fs.writeFileSync(savePath, message.source);
          }
        }
      } finally {
        lock.release();
      }
    } catch (error) {
      console.error('Failed to download attachment:', error);
      throw error;
    }
  }

  async disconnectAll(): Promise<void> {
    for (const client of this.clients.values()) {
      try {
        await client.logout();
      } catch {
        // ignore
      }
    }
    this.clients.clear();
  }
}