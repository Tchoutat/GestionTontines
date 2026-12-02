import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SmsDriver {
  private readonly logger = new Logger(SmsDriver.name);

  async send(phone: string, text: string): Promise<void> {
    // Mock MVP : log le SMS sans envoi réel. Brancher Twilio/Africa's Talking plus tard.
    this.logger.log(`[SMS mock] → ${phone} : ${text}`);
  }
}
