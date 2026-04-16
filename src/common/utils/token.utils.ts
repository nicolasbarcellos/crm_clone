import { randomBytes } from 'crypto';

export class TokenUtils {
  static generateUnsubscribeToken(payload: {
    email?: string;
    phone?: string;
    deviceId?: string;
    campaignId?: string;
  }): string {
    const data = {
      ...payload,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      nonce: randomBytes(16).toString('hex'),
    };

    const jsonString = JSON.stringify(data);
    const base64 = Buffer.from(jsonString).toString('base64');

    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  static validateUnsubscribeToken(token: string): {
    valid: boolean;
    payload?: {
      email?: string;
      phone?: string;
      deviceId?: string;
      campaignId?: string;
      expiresAt: string;
      nonce: string;
    };
  } {
    try {
      const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
      const jsonString = Buffer.from(base64, 'base64').toString();
      const decoded = JSON.parse(jsonString);

      if (!decoded.expiresAt) {
        return { valid: false };
      }

      const expiresAt = new Date(decoded.expiresAt);
      if (isNaN(expiresAt.getTime())) {
        return { valid: false };
      }

      if (expiresAt < new Date()) {
        return { valid: false };
      }

      return { valid: true, payload: decoded };
    } catch {
      return { valid: false };
    }
  }

  static generateExternalId(): string {
    return randomBytes(8).toString('hex');
  }
}