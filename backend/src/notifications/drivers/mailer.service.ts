import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export interface MailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly transporter: nodemailer.Transporter;
  private readonly from: string;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST ?? 'localhost',
      port: Number(process.env.MAIL_PORT ?? 1025),
      secure: process.env.MAIL_SECURE === 'true',
      auth:
        process.env.MAIL_USER && process.env.MAIL_PASSWORD
          ? { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD }
          : undefined,
    });
    this.from = process.env.MAIL_FROM ?? 'GCT <no-reply@gct.local>';
  }

  async send(payload: MailPayload): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text ?? payload.html.replace(/<[^>]+>/g, ''),
      });
    } catch (err) {
      this.logger.error(`Erreur envoi e-mail à ${payload.to}`, err instanceof Error ? err.stack : err);
      throw err;
    }
  }
}
