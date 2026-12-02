import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from './drivers/mailer.service';
import { SmsDriver } from './drivers/sms.driver';
import { TemplateContext, TemplateService } from './template.service';

export interface DispatchParams {
  userId: string;
  channels?: NotificationChannel[];
  template: string;
  context: TemplateContext;
  email?: string;
  phone?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
    private readonly sms: SmsDriver,
    private readonly templates: TemplateService,
  ) {}

  async dispatch(params: DispatchParams): Promise<void> {
    const rendered = this.templates.render(params.template as any, params.context);
    const channels = params.channels ?? [NotificationChannel.EMAIL, NotificationChannel.IN_APP];

    for (const channel of channels) {
      const notification = await this.prisma.notification.create({
        data: {
          userId: params.userId,
          channel,
          type: params.template,
          subject: rendered.subject,
          payload: { context: params.context as any },
        },
      });

      try {
        if (channel === NotificationChannel.EMAIL && params.email) {
          await this.mailer.send({
            to: params.email,
            subject: rendered.subject,
            html: rendered.html,
          });
        } else if (channel === NotificationChannel.SMS && params.phone) {
          await this.sms.send(params.phone, rendered.subject);
        }
        // IN_APP et PUSH : la création en base suffit.
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: { status: NotificationStatus.SENT, sentAt: new Date() },
        });
      } catch (err) {
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: NotificationStatus.FAILED,
            error: err instanceof Error ? err.message : String(err),
          },
        });
        this.logger.error(`Échec notification ${params.template}`, err as any);
      }
    }
  }

  listForUser(userId: string, limit = 50) {
    return this.prisma.notification.findMany({
      where: { userId, channel: 'IN_APP' },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, readAt: null, channel: 'IN_APP' },
      data: { readAt: new Date() },
    });
  }
}
