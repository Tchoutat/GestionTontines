import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { MailerService } from './drivers/mailer.service';
import { SmsDriver } from './drivers/sms.driver';
import { TemplateService } from './template.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, MailerService, SmsDriver, TemplateService],
  exports: [NotificationsService, MailerService, TemplateService],
})
export class NotificationsModule {}
