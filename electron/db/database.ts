import SqliteDatabase from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

type SqliteDatabaseType = SqliteDatabase.Database;
const SqliteDatabaseConstructor = SqliteDatabase;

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

export class Database {
  private db: SqliteDatabaseType;

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new SqliteDatabaseConstructor(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        protocol TEXT NOT NULL DEFAULT 'IMAP',
        imap_host TEXT NOT NULL,
        imap_port INTEGER NOT NULL DEFAULT 993,
        imap_secure INTEGER NOT NULL DEFAULT 1,
        smtp_host TEXT NOT NULL,
        smtp_port INTEGER NOT NULL DEFAULT 465,
        smtp_secure INTEGER NOT NULL DEFAULT 1,
        username TEXT NOT NULL,
        password TEXT NOT NULL,
        signature TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        UNIQUE(account_id, path),
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        folder TEXT NOT NULL,
        uid TEXT NOT NULL,
        message_id TEXT,
        subject TEXT,
        from_addr TEXT,
        to_addr TEXT,
        cc TEXT,
        date INTEGER,
        body_text TEXT,
        body_html TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        flagged INTEGER NOT NULL DEFAULT 0,
        attachments TEXT DEFAULT '[]',
        size INTEGER DEFAULT 0,
        synced_at INTEGER NOT NULL,
        UNIQUE(account_id, folder, uid),
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        content_type TEXT,
        size INTEGER,
        path TEXT,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
        subject,
        body_text,
        from_addr,
        to_addr,
        content='messages',
        content_rowid='id'
      );

      CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
        INSERT INTO messages_fts(rowid, subject, body_text, from_addr, to_addr)
        VALUES (new.id, new.subject, new.body_text, new.from_addr, new.to_addr);
      END;

      CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, subject, body_text, from_addr, to_addr)
        VALUES ('delete', old.id, old.subject, old.body_text, old.from_addr, old.to_addr);
      END;

      CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE ON messages BEGIN
        INSERT INTO messages_fts(messages_fts, rowid, subject, body_text, from_addr, to_addr)
        VALUES ('delete', old.id, old.subject, old.body_text, old.from_addr, old.to_addr);
        INSERT INTO messages_fts(rowid, subject, body_text, from_addr, to_addr)
        VALUES (new.id, new.subject, new.body_text, new.from_addr, new.to_addr);
      END;
    `);
  }

  // ===== Accounts =====
  getAccounts(): Account[] {
    return this.db.prepare('SELECT * FROM accounts ORDER BY created_at').all() as Account[];
  }

  getAccount(id: number): Account | undefined {
    return this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Account | undefined;
  }

  addAccount(account: Omit<Account, 'id' | 'createdAt'>): number {
    const result = this.db
      .prepare(
        `INSERT INTO accounts (name, email, protocol, imap_host, imap_port, imap_secure,
          smtp_host, smtp_port, smtp_secure, username, password, signature, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        account.name,
        account.email,
        account.protocol,
        account.imapHost,
        account.imapPort,
        account.imapSecure ? 1 : 0,
        account.smtpHost,
        account.smtpPort,
        account.smtpSecure ? 1 : 0,
        account.username,
        account.password,
        account.signature || null,
        Date.now()
      );
    return Number(result.lastInsertRowid);
  }

  updateAccount(account: Account): void {
    this.db
      .prepare(
        `UPDATE accounts SET name = ?, email = ?, protocol = ?, imap_host = ?, imap_port = ?,
          imap_secure = ?, smtp_host = ?, smtp_port = ?, smtp_secure = ?, username = ?,
          password = ?, signature = ? WHERE id = ?`
      )
      .run(
        account.name,
        account.email,
        account.protocol,
        account.imapHost,
        account.imapPort,
        account.imapSecure ? 1 : 0,
        account.smtpHost,
        account.smtpPort,
        account.smtpSecure ? 1 : 0,
        account.username,
        account.password,
        account.signature || null,
        account.id
      );
  }

  removeAccount(id: number): void {
    this.db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  }

  // ===== Folders =====
  getFolders(accountId: number): string[] {
    const rows = this.db
      .prepare('SELECT path FROM folders WHERE account_id = ? ORDER BY name')
      .all(accountId) as { path: string }[];
    return rows.map((r) => r.path);
  }

  saveFolders(accountId: number, folders: string[]): void {
    const stmt = this.db.prepare(
      'INSERT OR IGNORE INTO folders (account_id, name, path) VALUES (?, ?, ?)'
    );
    const tx = this.db.transaction((folders: string[]) => {
      for (const folder of folders) {
        stmt.run(accountId, folder, folder);
      }
    });
    tx(folders);
  }

  // ===== Messages =====
  saveMessage(msg: Omit<MailMessage, 'id' | 'syncedAt'>): number {
    const existing = this.db
      .prepare('SELECT id FROM messages WHERE account_id = ? AND folder = ? AND uid = ?')
      .get(msg.accountId, msg.folder, msg.uid) as { id: number } | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE messages SET subject = ?, from_addr = ?, to_addr = ?, cc = ?, date = ?,
            body_text = ?, body_html = ?, read = ?, flagged = ?, attachments = ?, size = ?,
            synced_at = ? WHERE id = ?`
        )
        .run(
          msg.subject,
          msg.from,
          msg.to,
          msg.cc,
          msg.date,
          msg.bodyText,
          msg.bodyHtml,
          msg.read ? 1 : 0,
          msg.flagged ? 1 : 0,
          msg.attachments,
          msg.size,
          Date.now(),
          existing.id
        );
      return existing.id;
    }

    const result = this.db
      .prepare(
        `INSERT INTO messages (account_id, folder, uid, message_id, subject, from_addr, to_addr,
          cc, date, body_text, body_html, read, flagged, attachments, size, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        msg.accountId,
        msg.folder,
        msg.uid,
        msg.messageId,
        msg.subject,
        msg.from,
        msg.to,
        msg.cc,
        msg.date,
        msg.bodyText,
        msg.bodyHtml,
        msg.read ? 1 : 0,
        msg.flagged ? 1 : 0,
        msg.attachments,
        msg.size,
        Date.now()
      );
    return Number(result.lastInsertRowid);
  }

  getMessages(accountId: number, folder: string, page: number, pageSize: number): MailMessage[] {
    const offset = (page - 1) * pageSize;
    return this.db
      .prepare(
        `SELECT id, account_id as accountId, folder, uid, message_id as messageId, subject,
          from_addr as "from", to_addr as "to", cc, date, body_text as bodyText,
          body_html as bodyHtml, read, flagged, attachments, size, synced_at as syncedAt
         FROM messages WHERE account_id = ? AND folder = ?
         ORDER BY date DESC LIMIT ? OFFSET ?`
      )
      .all(accountId, folder, pageSize, offset) as MailMessage[];
  }

  getMessage(id: number): MailMessage | undefined {
    return this.db
      .prepare(
        `SELECT id, account_id as accountId, folder, uid, message_id as messageId, subject,
          from_addr as "from", to_addr as "to", cc, date, body_text as bodyText,
          body_html as bodyHtml, read, flagged, attachments, size, synced_at as syncedAt
         FROM messages WHERE id = ?`
      )
      .get(id) as MailMessage | undefined;
  }

  markRead(id: number, read: boolean): void {
    this.db.prepare('UPDATE messages SET read = ? WHERE id = ?').run(read ? 1 : 0, id);
  }

  markFlagged(id: number, flagged: boolean): void {
    this.db.prepare('UPDATE messages SET flagged = ? WHERE id = ?').run(flagged ? 1 : 0, id);
  }

  moveMessage(id: number, folder: string): void {
    this.db.prepare('UPDATE messages SET folder = ? WHERE id = ?').run(folder, id);
  }

  deleteMessage(id: number): void {
    this.db.prepare('DELETE FROM messages WHERE id = ?').run(id);
  }

  searchMessages(query: string, accountId?: number): MailMessage[] {
    const params: any[] = [query];
    let sql = `
      SELECT m.id, m.account_id as accountId, m.folder, m.uid, m.message_id as messageId,
        m.subject, m.from_addr as "from", m.to_addr as "to", m.cc, m.date,
        m.body_text as bodyText, m.body_html as bodyHtml, m.read, m.flagged,
        m.attachments, m.size, m.synced_at as syncedAt
      FROM messages_fts fts
      JOIN messages m ON m.id = fts.rowid
      WHERE messages_fts MATCH ?
    `;
    if (accountId) {
      sql += ' AND m.account_id = ?';
      params.push(accountId);
    }
    sql += ' ORDER BY m.date DESC LIMIT 100';
    return this.db.prepare(sql).all(...params) as MailMessage[];
  }

  getAttachmentPath(messageId: number, filename: string): string | undefined {
    const row = this.db
      .prepare('SELECT path FROM attachments WHERE message_id = ? AND filename = ?')
      .get(messageId, filename) as { path: string } | undefined;
    return row?.path;
  }

  saveAttachmentPath(messageId: number, filename: string, contentType: string, size: number, filePath: string): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO attachments (message_id, filename, content_type, size, path) VALUES (?, ?, ?, ?, ?)'
      )
      .run(messageId, filename, contentType, size, filePath);
  }

  close(): void {
    this.db.close();
  }
}