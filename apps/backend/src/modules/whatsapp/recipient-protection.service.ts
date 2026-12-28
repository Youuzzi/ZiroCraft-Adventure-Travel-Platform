import { Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';

export type ProtectedWhatsAppRecipient = { ciphertext: string; lookupHash: string; masked: string };

@Injectable()
export class WhatsAppRecipientProtectionService {
  constructor(private readonly pii: ParticipantPiiEncryptionService) {}

  protect(recipient: string): ProtectedWhatsAppRecipient {
    if (typeof recipient !== 'string' || !/^\+[1-9]\d{7,14}$/.test(recipient)) {
      throw new Error('WhatsApp recipient must be a valid E.164 number');
    }
    const key = this.lookupKey();
    return {
      ciphertext: this.pii.encrypt(recipient, 'WHATSAPP_RECIPIENT'),
      lookupHash: createHmac('sha256', key).update(recipient, 'utf8').digest('hex'),
      masked:
        recipient.slice(0, 3) + '*'.repeat(Math.max(4, recipient.length - 5)) + recipient.slice(-2),
    };
  }

  reveal(ciphertext: string): string {
    const recipient = this.pii.decrypt(ciphertext, 'WHATSAPP_RECIPIENT');
    if (!/^\+[1-9]\d{7,14}$/.test(recipient))
      throw new Error('Stored WhatsApp recipient is invalid');
    return recipient;
  }

  private lookupKey(): Buffer {
    const encoded = process.env.WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY;
    if (!encoded) throw new Error('WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY is required');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32)
      throw new Error('WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY must decode to exactly 32 bytes');
    return key;
  }
}
