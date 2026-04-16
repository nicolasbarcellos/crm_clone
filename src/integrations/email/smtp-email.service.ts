import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transporter, createTransport } from 'nodemailer';

@Injectable()
export class SmtpEmailService {
  private readonly logger = new Logger(SmtpEmailService.name);
  private readonly transporter: Transporter;

  constructor(private readonly configService: ConfigService) {
    this.transporter = createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<number>('SMTP_PORT'),
      secure: this.configService.get<number>('SMTP_PORT') === 465,
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: this.configService.get<string>('SMTP_PASS'),
      },
    });
  }

  async sendEmail(params: {
    to: string;
    subject: string;
    html?: string;
    text?: string;
    unsubscribeUrl?: string;
  }): Promise<{ messageId: string; unsubscribeUrl?: string }> {
    try {
      const fromEmail = this.configService.get<string>('SMTP_FROM_EMAIL');
      const fromName = this.configService.get<string>('SMTP_FROM_NAME');
      const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail;

      const htmlContent =
        params.unsubscribeUrl && params.html ? this.addUnsubscribeLink(params.html, params.unsubscribeUrl) : params.html;
      const textContent =
        params.unsubscribeUrl && params.text ? this.addUnsubscribeLink(params.text, params.unsubscribeUrl) : params.text;

      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        html: htmlContent,
        text: textContent,
      });

      this.logger.log(`Email sent successfully. MessageId: ${info.messageId}`);

      return {
        messageId: info.messageId,
        ...(params.unsubscribeUrl ? { unsubscribeUrl: params.unsubscribeUrl } : {}),
      };
    } catch (error) {
      this.logger.error('Failed to send email', error);
      throw error;
    }
  }

  private addUnsubscribeLink(content: string, url: string): string {
    const htmlFooter = `
      <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0; text-align: center;">
        <p style="color: #666; font-size: 12px; margin: 0;">
          Você está recebendo este email porque se cadastrou em nossos serviços.
          <br>
          <a href="${url}" style="color: #666; text-decoration: underline;">Clique aqui para se descadastrar</a>
        </p>
      </div>
    `;

    if (content.includes('</body>')) {
      return content.replace('</body>', `${htmlFooter}</body>`);
    }

    return `${content}${htmlFooter}`;
  }
}
