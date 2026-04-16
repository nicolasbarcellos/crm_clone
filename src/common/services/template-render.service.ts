import { Injectable, Logger } from '@nestjs/common';
import * as Handlebars from 'handlebars';

export interface TemplateRenderInput {
  type?: string;
  htmlContent?: string | null;
  textContent?: string | null;
}

export interface TemplateRenderOptions {
  fallbackToTextFromHtml?: boolean;
}

@Injectable()
export class TemplateRenderService {
  private readonly logger = new Logger(TemplateRenderService.name);

  renderTemplate(
    template: TemplateRenderInput,
    variables: Record<string, unknown>,
  ): { html: string; text: string } {
    const shouldFallback = template.type === 'EMAIL';

    return this.renderContent(template.htmlContent ?? '', template.textContent ?? '', variables, {
      fallbackToTextFromHtml: shouldFallback,
    });
  }

  renderContent(
    htmlTemplate: string,
    textTemplate: string,
    variables: Record<string, unknown>,
    options?: TemplateRenderOptions,
  ): { html: string; text: string } {
    let html = htmlTemplate;
    let text = textTemplate;

    try {
      const compileHtml = Handlebars.compile(html);
      html = compileHtml(variables);

      const compileText = Handlebars.compile(text);
      text = compileText(variables);
    } catch (error) {
      this.logger.error('Erro ao compilar template com Handlebars:', error);
    }

    if (options?.fallbackToTextFromHtml && !text && html) {
      text = this.convertHtmlToText(html);
    }

    return { html, text };
  }

  private convertHtmlToText(html: string): string {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}
