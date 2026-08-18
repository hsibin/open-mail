import { Database, Account } from '../db/database';
import { ImapService } from '../mail/imap';
import { Pop3Service } from '../mail/pop3';

export class SyncScheduler {
  private db: Database;
  private imapService: ImapService;
  private pop3Service: Pop3Service;
  private timers: Map<number, NodeJS.Timeout> = new Map();
  private syncing: Set<number> = new Set();

  constructor(db: Database, imapService: ImapService, pop3Service: Pop3Service) {
    this.db = db;
    this.imapService = imapService;
    this.pop3Service = pop3Service;
  }

  startAll(intervalMs = 5 * 60 * 1000) {
    const accounts = this.db.getAccounts();
    for (const account of accounts) {
      this.scheduleAccount(account.id, intervalMs);
    }
  }

  scheduleAccount(accountId: number, intervalMs: number) {
    this.stopAccount(accountId);
    const timer = setInterval(() => {
      this.syncAccount(accountId);
    }, intervalMs);
    this.timers.set(accountId, timer);
  }

  stopAccount(accountId: number) {
    const timer = this.timers.get(accountId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(accountId);
    }
  }

  stopAll() {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
  }

  async syncAccount(accountId: number): Promise<void> {
    if (this.syncing.has(accountId)) return;
    this.syncing.add(accountId);

    try {
      const account = this.db.getAccount(accountId);
      if (!account) return;

      if (account.protocol === 'IMAP') {
        const folders = await this.imapService.listFolders(account);
        for (const folder of folders) {
          await this.imapService.syncFolder(account, folder);
        }
      } else {
        await this.pop3Service.sync(account);
      }
    } catch (error) {
      console.error(`Scheduled sync failed for account ${accountId}:`, error);
    } finally {
      this.syncing.delete(accountId);
    }
  }
}