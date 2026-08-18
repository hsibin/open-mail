import nodemailer from 'nodemailer';
import { Account } from '../db/database';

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

export class SmtpService {
  async send(account: Account, options: SendMailOptions): Promise<boolean> {
    const transporter = nodemailer.createTransport({
      host: account.smtpHost,
      port: account.smtpPort,
      secure: account.smtpSecure,
      auth: {
        user: account.username,
        pass: account.password
      }
    });

    try {
      await transporter.sendMail({
        from: `"${account.name}" <${account.email}>`,
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        html: options.html,
        text: options.text,
        attachments: options.attachments
      });
      return true;
    } catch (error) {
      console.error('Failed to send email:', error);
      throw error;
    } finally {
      transporter.close();
    }
  }

  async testConnection(config: {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string;
  }): Promise<boolean> {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.username,
        pass: config.password
      }
    });

    try {
      await transporter.verify();
      return true;
    } catch (error) {
      console.error('SMTP connection test failed:', error);
      return false;
    } finally {
      transporter.close();
    }
  }
}