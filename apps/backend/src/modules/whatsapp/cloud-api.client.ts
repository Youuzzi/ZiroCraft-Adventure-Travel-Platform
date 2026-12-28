import { Injectable, ServiceUnavailableException } from '@nestjs/common';

type WhatsAppTemplateParameter = {
  type: 'text';
  text: string;
};

type WhatsAppTemplateComponent = {
  type: 'body';
  parameters: WhatsAppTemplateParameter[];
};

type WhatsAppGraphError = {
  error?: {
    code?: number;
    error_subcode?: number;
  };
};

type WhatsAppMessageResponse = {
  messages?: Array<{ id?: string }>;
} & WhatsAppGraphError;

type WhatsAppPhoneProfileResponse = {
  id?: string;
  display_phone_number?: string;
  verified_name?: string;
} & WhatsAppGraphError;

export type WhatsAppPhoneProfile = {
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string | null;
};

export type SendWhatsAppTemplateInput = {
  recipient: string;
  templateName: string;
  languageCode: string;
  bodyParameters?: string[];
};

@Injectable()
export class WhatsAppCloudApiClient {
  async getPhoneProfile(): Promise<WhatsAppPhoneProfile> {
    const config = this.configuration();
    const response = await this.request<WhatsAppPhoneProfileResponse>(
      `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${config.accessToken}` },
      },
    );

    if (!response.id || !response.display_phone_number) {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_PHONE_PROFILE_UNAVAILABLE' });
    }

    return {
      phoneNumberId: response.id,
      displayPhoneNumber: response.display_phone_number,
      verifiedName: response.verified_name ?? null,
    };
  }

  async sendTemplate(input: SendWhatsAppTemplateInput): Promise<{ providerMessageId: string }> {
    const config = this.configuration();
    this.validateTemplateInput(input);
    const components: WhatsAppTemplateComponent[] = input.bodyParameters?.length
      ? [
          {
            type: 'body',
            parameters: input.bodyParameters.map((text) => ({ type: 'text', text })),
          },
        ]
      : [];

    const response = await this.request<WhatsAppMessageResponse>(
      `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.recipient.slice(1),
          type: 'template',
          template: {
            name: input.templateName,
            language: { code: input.languageCode },
            ...(components.length > 0 ? { components } : {}),
          },
        }),
      },
    );

    const providerMessageId = response.messages?.[0]?.id;
    if (!providerMessageId) {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_PROVIDER_RESPONSE_INVALID' });
    }
    return { providerMessageId };
  }

  private configuration(): {
    apiVersion: string;
    accessToken: string;
    phoneNumberId: string;
  } {
    const apiVersion = process.env.WHATSAPP_API_VERSION?.trim();
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    if (
      !apiVersion ||
      !/^v\d+\.\d+$/.test(apiVersion) ||
      !accessToken ||
      accessToken.length > 8_192 ||
      !phoneNumberId ||
      !/^\d{5,32}$/.test(phoneNumberId)
    ) {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_PROVIDER_NOT_CONFIGURED' });
    }
    return { apiVersion, accessToken, phoneNumberId };
  }

  private validateTemplateInput(input: SendWhatsAppTemplateInput): void {
    if (
      !/^\+[1-9]\d{7,14}$/.test(input.recipient) ||
      !/^[a-z][a-z0-9_]{0,511}$/.test(input.templateName) ||
      !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(input.languageCode) ||
      (input.bodyParameters?.length ?? 0) > 20 ||
      input.bodyParameters?.some((value) => typeof value !== 'string' || value.length > 1_024)
    ) {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_TEMPLATE_REQUEST_INVALID' });
    }
  }

  private async request<T extends WhatsAppGraphError>(url: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_PROVIDER_UNREACHABLE' });
    }

    let payload: T;
    try {
      payload = (await response.json()) as T;
    } catch {
      throw new ServiceUnavailableException({ code: 'WHATSAPP_PROVIDER_RESPONSE_INVALID' });
    }

    if (!response.ok || payload.error) {
      // Never expose provider descriptions, request headers, access tokens, or recipient data.
      throw new ServiceUnavailableException({
        code: 'WHATSAPP_PROVIDER_REJECTED',
        providerStatus: response.status,
        providerErrorCode: payload.error?.code ?? null,
        providerErrorSubcode: payload.error?.error_subcode ?? null,
      });
    }
    return payload;
  }
}
