import { Database, Account, MailMessage } from '../db/database';
import net from 'node:net';
import tls from 'node:tls';

export class Pop3Service {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async testConnection(config: {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string;
  }): Promise<boolean> {
    try {
      const client = this.createClient(config);
      await this.connect(client, config);
      await this.sendCommand(client, 'QUIT');
      client.end();
      return true;
    } catch (error) {
      console.error('POP3 connection test failed:', error);
      return false;
    }
  }

  async sync(account: Account): Promise<number> {
    const config = {
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapSecure,
      username: account.username,
      password: account.password
    };
    const client = this.createClient(config);

    try {
      await this.connect(client, config);
      const statResponse = await this.sendCommand(client, 'STAT');
      const match = statResponse.match(/^\+OK\s+(\d+)/);
      const count = match ? parseInt(match[1]) : 0;
      let synced = 0;

      for (let i = 1; i <= count; i++) {
        const response = await this.sendCommand(client, `RETR ${i}`);
        if (response) {
          const parsed = this.parseMessage(account.id, response);
          this.db.saveMessage(parsed);
          synced++;
        }
      }

      await this.sendCommand(client, 'QUIT');
      client.end();
      return synced;
    } catch (error) {
      console.error('POP3 sync failed:', error);
      throw error;
    }
  }

  private createClient(config: {
    host: string;
    port: number;
    secure: boolean;
  }): net.Socket {
    if (config.secure) {
      return tls.connect({
        host: config.host,
        port: config.port,
        rejectUnauthorized: false
      });
    }
    return net.connect({
      host: config.host,
      port: config.port
    });
  }

  private async connect(
    client: net.Socket,
    config: { username: string; password: string }
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      let buffer = '';
      const timeout = setTimeout(() => {
        reject(new Error('POP3 connection timeout'));
      }, 10000);

      client.on('data', (data) => {
        buffer += data.toString();
        if (buffer.includes('\r\n')) {
          clearTimeout(timeout);
          if (buffer.startsWith('+OK')) {
            this.authenticate(client, config).then(resolve).catch(reject);
          } else {
            reject(new Error('POP3 connection failed: ' + buffer));
          }
        }
      });

      client.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }

  private async authenticate(
    client: net.Socket,
    config: { username: string; password: string }
  ): Promise<void> {
    await this.sendCommand(client, `USER ${config.username}`);
    await this.sendCommand(client, `PASS ${config.password}`);
  }

  private sendCommand(client: net.Socket, command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let buffer = '';
      const timeout = setTimeout(() => {
        reject(new Error('POP3 command timeout: ' + command));
      }, 10000);

      const onData = (data: Buffer) => {
        buffer += data.toString();
        // Check if we have a complete response
        if (buffer.includes('\r\n') && !buffer.includes('.')) {
          clearTimeout(timeout);
          client.removeListener('data', onData);
          resolve(buffer.trim());
        }
      };

      client.on('data', onData);
      client.write(command + '\r\n');
    });
  }

  private parseMessage(accountId: number, raw: string): Omit<MailMessage, 'id' | 'syncedAt'> {
    const headerEnd = raw.indexOf('\r\n\r\n');
    const headers = headerEnd !== -1 ? raw.substring(0, headerEnd) : raw;
    const body = headerEnd !== -1 ? raw.substring(headerEnd + 4) : '';

    const getHeader = (name: string): string => {
      const match = headers.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi'));
      return match ? match[1].trim() : '';
    };

    const subject = getHeader('Subject') || '(无主题)';
    const from = getHeader('From');
    const to = getHeader('To');
    const cc = getHeader('Cc');
    const messageId = getHeader('Message-ID');
    const dateStr = getHeader('Date');

    return {
      accountId,
      folder: 'INBOX',
      uid: `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      messageId,
      subject,
      from,
      to,
      cc,
      date: dateStr ? new Date(dateStr).getTime() : Date.now(),
      bodyText: body,
      bodyHtml: '',
      read: false,
      flagged: false,
      attachments: '[]',
      size: raw.length
    };
  }
}