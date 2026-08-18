import { ipcMain, BrowserWindow } from 'electron';
import { Database, Account } from '../db/database';
import { ImapService } from '../mail/imap';
import { SmtpService, SendMailOptions } from '../mail/smtp';
import { Pop3Service } from '../mail/pop3';

interface IpcContext {
  db: Database;
  imapService: ImapService;
  smtpService: SmtpService;
  pop3Service: Pop3Service;
  getMainWindow: () => BrowserWindow | null;
}

export function registerIpcHandlers(ctx: IpcContext) {
  const { db, imapService, smtpService, pop3Service, getMainWindow } = ctx;

  // ===== Accounts =====
  ipcMain.handle('accounts:list', () => {
    return db.getAccounts();
  });

  ipcMain.handle('accounts:add', (_event, account: Omit<Account, 'id' | 'createdAt'>) => {
    return db.addAccount(account);
  });

  ipcMain.handle('accounts:update', (_event, account: Account) => {
    db.updateAccount(account);
    return true;
  });

  ipcMain.handle('accounts:remove', (_event, id: number) => {
    db.removeAccount(id);
    return true;
  });

  ipcMain.handle('accounts:test', async (_event, config: any) => {
    const results: Record<string, boolean> = {};

    if (config.protocol === 'IMAP') {
      results.imap = await imapService.testConnection({
        host: config.imapHost,
        port: config.imapPort,
        secure: config.imapSecure,
        username: config.username,
        password: config.password
      });
    } else {
      results.pop3 = await pop3Service.testConnection({
        host: config.imapHost,
        port: config.imapPort,
        secure: config.imapSecure,
        username: config.username,
        password: config.password
      });
    }

    results.smtp = await smtpService.testConnection({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      username: config.username,
      password: config.password
    });

    return results;
  });

  // ===== Mail =====
  ipcMain.handle('mail:sync', async (_event, accountId: number) => {
    const account = db.getAccount(accountId);
    if (!account) throw new Error('Account not found');

    if (account.protocol === 'IMAP') {
      const folders = await imapService.listFolders(account);
      let totalSynced = 0;
      for (const folder of folders) {
        const count = await imapService.syncFolder(account, folder);
        totalSynced += count;
      }
      return totalSynced;
    } else {
      return await pop3Service.sync(account);
    }
  });

  ipcMain.handle(
    'mail:list',
    (_event, accountId: number, folder: string, page: number, pageSize: number) => {
      return db.getMessages(accountId, folder, page, pageSize);
    }
  );

  ipcMain.handle('mail:get', (_event, id: number) => {
    const message = db.getMessage(id);
    if (message && !message.read) {
      db.markRead(id, true);
      message.read = true;
    }
    return message;
  });

  ipcMain.handle('mail:send', async (_event, options: SendMailOptions) => {
    const account = db.getAccount(options.accountId);
    if (!account) throw new Error('Account not found');
    return await smtpService.send(account, options);
  });

  ipcMain.handle('mail:mark-read', async (_event, id: number, read: boolean) => {
    const message = db.getMessage(id);
    if (message) {
      db.markRead(id, read);
      const account = db.getAccount(message.accountId);
      if (account && account.protocol === 'IMAP') {
        await imapService.markRead(account, message.uid, message.folder, read);
      }
    }
    return true;
  });

  ipcMain.handle('mail:mark-flagged', async (_event, id: number, flagged: boolean) => {
    const message = db.getMessage(id);
    if (message) {
      db.markFlagged(id, flagged);
      const account = db.getAccount(message.accountId);
      if (account && account.protocol === 'IMAP') {
        await imapService.markFlagged(account, message.uid, message.folder, flagged);
      }
    }
    return true;
  });

  ipcMain.handle('mail:move', async (_event, id: number, folder: string) => {
    const message = db.getMessage(id);
    if (message) {
      const account = db.getAccount(message.accountId);
      if (account && account.protocol === 'IMAP') {
        await imapService.moveMessage(account, message.uid, message.folder, folder);
      }
      db.moveMessage(id, folder);
    }
    return true;
  });

  ipcMain.handle('mail:delete', async (_event, id: number) => {
    const message = db.getMessage(id);
    if (message) {
      const account = db.getAccount(message.accountId);
      if (account && account.protocol === 'IMAP') {
        await imapService.deleteMessage(account, message.uid, message.folder);
      }
      db.deleteMessage(id);
    }
    return true;
  });

  ipcMain.handle('mail:search', (_event, query: string, accountId?: number) => {
    return db.searchMessages(query, accountId);
  });

  ipcMain.handle('mail:get-attachment', (_event, id: number) => {
    const message = db.getMessage(id);
    if (!message) return null;
    return JSON.parse(message.attachments || '[]');
  });

  ipcMain.handle('mail:save-attachment', async (_event, id: number, savePath: string) => {
    const message = db.getMessage(id);
    if (!message) return false;
    const account = db.getAccount(message.accountId);
    if (account && account.protocol === 'IMAP') {
      const attachments = JSON.parse(message.attachments || '[]');
      if (attachments.length > 0) {
        await imapService.downloadAttachment(
          account,
          message.uid,
          message.folder,
          attachments[0].filename,
          savePath
        );
        return true;
      }
    }
    return false;
  });

  // ===== Folders =====
  ipcMain.handle('folders:list', (_event, accountId: number) => {
    return db.getFolders(accountId);
  });

  // ===== Sync progress =====
  imapService.setProgressCallback((progress) => {
    getMainWindow()?.webContents.send('sync:progress', progress);
  });
}