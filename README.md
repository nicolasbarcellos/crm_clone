# CRM LeoZin - Plataforma de Mensageria Multicanal

Backend de alta volumetria para envio de mensagens via Email, SMS e Push Notifications.

## Stack Tecnológica

- **Node.js** 24.14 com TypeScript
- **NestJS** - Arquitetura Modular Monolith
- **BullMQ** com Redis - Filas assíncronas
- **PostgreSQL** com Prisma ORM
- **AWS SDK v3** - SES (Email) e SNS (SMS/Push)

## Estrutura de Pastas

```
src/
├── api/                      # API REST Endpoints
│   ├── campaigns/            # Gestão de campanhas
│   ├── messages/             # Envio de mensagens
│   ├── templates/            # Gestão de Templates
│   ├── unsubscribe/          # Sistema de descadastro público
│   └── webhooks/             # Webhooks events (em desenvolvimento)
│
├── workers/                  # BullMQ Workers
│   ├── delivery/             # Processadores de entrega (email/sms/push/retry)
│   └── services/             # Serviços auxiliares dos workers
│
├── queues/                   # BullMQ Queue Definitions
│   ├── email.queue.ts        # Fila de emails
│   ├── sms.queue.ts          # Fila de SMS
│   ├── push.queue.ts         # Fila de Push
│   └── retry.queue.ts        # Fila de retries
│
├── schedulers/               # Cron Jobs (em desenvolvimento)
│   ├── rate-limit.scheduler.ts
│   └── cleanup.scheduler.ts
│
├── integrations/             # External Integrations
│   └── aws/
│       ├── ses/              # AWS SES
│       └── sns/              # AWS SNS
│
├── database/                 # Database Layer
│   ├── prisma/               # Prisma Client & Schema
│   └── repositories/         # Data Access Layer (em desenvolvimento)
│
└── common/                   # Shared Utilities
    └── utils/
        └── token.utils.ts    # Utilitários de geração de tokens
```

## Modelagem do Banco de Dados

### Tabelas Principais

#### **templates**
Gerencia templates de mensagens (Email/SMS).
- **Campos principais**: name, type, status, subject, htmlContent/textContent, variables
- **Type**: EMAIL, SMS
- **Status**: DRAFT, ACTIVE, ARCHIVED
- **Variáveis**: Suporte a variáveis dinâmicas com padrão flexível `{{variavel}}`
- **Índices**: type, status
- **Versionamento**: Cada update incrementa versão automaticamente

#### **campaigns**
Gerencia campanhas de envio (email/SMS/push).
- **Campos principais**: name, type, status, scheduledAt, recipientCount
- **Status**: DRAFT, SCHEDULED, SENDING, PAUSED, COMPLETED, FAILED
- **Índices**: status, type, scheduledAt
- **Relacionamento**: Tem referência opcional a Template

#### **campaign_snapshots**
Snapshot do estado da campanha no momento do envio.
- Permite reprodução exata do contexto de envio
- **Campos principais**: campaignId, snapshotAt, metadata, recipientIds

#### **message_logs**
Logs individuais de cada mensagem enviada.
- Tracking detalhado do ciclo de vida de cada mensagem
- **Campos principais**: recipientEmail/Phone/DeviceId, status, retryCount, errorMessage
- **Status**: PENDING, QUEUED, SENT, DELIVERED, FAILED, BOUNCED, OPENED, CLICKED, UNDELIVERED
- **Índices**: campaignId, status, recipientEmail/Phone, createdAt

#### **unsubscribe_tokens**
Tokens para gerenciar opt-out (unsubscribes).
- **Campos principais**: email/phone/deviceId, token, expiresAt, used
- **Auditoria**: ipAddress e userAgent registrados ao usar o token
- **Índices**: token, email, phone
- **Expiração**: Tokens expiram após 30 dias

#### **suppression_list**
Lista de supressão global (emails/telefones bloqueados).
- **Campos principais**: email/phone/deviceId, type, reason
- **Reason**: BOUNCE, COMPLAINT, UNSUBSCRIBE, BLOCKED, MANUAL
- **Rastreamento**: campaignId, unsubscribedAt, unsubscribeToken
- **Índices**: type, reason, campaignId

#### **rate_limits**
Controle de rate limit por tipo de mensagem e janela de tempo.
- **Campos principais**: type, windowInSeconds, maxRequests, currentRequests
- Configuração dinâmica por tipo de mensagem

#### **audit_logs**
Log de auditoria para compliance e rastreamento.
- **Campos principais**: action, entityType, entityId, userId, ipAddress
- Índices compostos para queries eficientes

#### **webhook_events**
Eventos de webhooks enviados/recebidos de sistemas externos.
- **Campos principais**: campaignId, eventType, payload, processed
- **EventType**: DELIVERY, BOUNCE, COMPLAINT, OPEN, CLICK, UNSUBSCRIBE

### Decisões de Modelagem

1. **Separação de Campaign e MessageLog**: Permite escala independente entre gestão de campanhas e logs individuais.

2. **CampaignSnapshot**: Garante imutabilidade do contexto de envio, essencial para auditoria e debugging.

3. **SuppressionList global**: Centraliza bloqueios, evita envios indesejados e reduz custos com bounces.

4. **Rate Limits dinâmicos**: Flexibilidade para ajustar limites por tipo de mensagem sem mudar código.

5. **Índices estratégicos**: Otimizados para queries comuns (status, tipo, recipientes, datas).

6. **JSON fields flexíveis**: metadata e errorDetails permitem extensibilidade sem alterações de schema.

7. **Templates com variáveis dinâmicas**: Padrão flexível `{{variavel}}` sem validação estrita de sintaxe.

8. **Tokens de descadastro criptografados**: Base64 com timestamp e nonce para segurança.

9. **Auditoria completa de unsubscribes**: IP, User-Agent e timestamp registrados para compliance.

## Módulos Implementados

### Templates Module
Gerenciamento completo de templates para Email e SMS.

**Endpoints:**
- `POST /api/v1/templates` - Criar novo template
- `GET /api/v1/templates` - Listar templates (filtros: type, status, name, paginação)
- `GET /api/v1/templates/:id` - Buscar template por ID
- `PATCH /api/v1/templates/:id` - Atualizar template (incrementa versão)
- `POST /api/v1/templates/:id/archive` - Arquivar template
- `DELETE /api/v1/templates/:id` - Deletar template
- `POST /api/v1/templates/:id/render` - Renderizar preview com dados de teste

**Features:**
- Suporte a variáveis dinâmicas com padrão `{{variavel}}`
- Validação de conteúdo (subject obrigatório para EMAIL)
- Versionamento automático de templates
- Renderização server-side de variáveis
- Verificação de lista de supressão

### Unsubscribe Module
Sistema público de descadastro via token seguro.

**Endpoints Públicos:**
- `POST /api/v1/unsubscribe/:token` - Processar descadastro via token
- `GET /api/v1/unsubscribe/validate/:token` - Validar token

**Endpoints Administrativos:**
- `POST /api/v1/unsubscribe` - Gerar novo token de descadastro
- `GET /api/v1/unsubscribe/tokens` - Listar tokens gerados (filtros: email, phone, campaignId, used)
- `POST /api/v1/unsubscribe/suppression` - Adicionar manualmente à lista de supressão
- `POST /api/v1/unsubscribe/suppression/:id/remove` - Remover da lista de supressão

**Features:**
- Tokens seguros com expiry (30 dias)
- Auditoria completa (IP, User-Agent, timestamp)
- Adição automática à SuppressionList
- Registro de AuditLog para compliance
- Suporte para Email, SMS e Push

### List-Unsubscribe Header
Todos os emails enviados incluem automaticamente:
- Header `List-Unsubscribe` com URL de descadastro
- Footer HTML com link visual de descadastro
- Padrão RFC 8058 para compatibilidade com clientes de email

## Setup do Projeto

```bash
# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env

# Gerar Prisma Client
npm run prisma:generate

# Executar migrations (após configurar o PostgreSQL)
npm run prisma:migrate

# Iniciar em desenvolvimento
npm run start:dev
```

## Scripts Disponíveis

- `npm run build` - Compila o projeto
- `npm run start:dev` - Inicia em modo watch
- `npm run start:prod` - Inicia em produção
- `npm run prisma:generate` - Gera Prisma Client
- `npm run prisma:migrate` - Executa migrations
- `npm run prisma:studio` - Abre Prisma Studio

## Architecture Notes

- Worker and processor module boundaries: `docs/worker-module-boundaries.md`

## Próximos Passos

- [ ] Evoluir regras de negócio de Campaigns e Messages
- [ ] Implementar Schedulers (Rate Limit & Cleanup)
- [ ] Implementar Repositories personalizados
- [ ] Adicionar Guards e Interceptors de autenticação
- [ ] Implementar Webhooks
- [ ] Adicionar testes unitários e e2e
- [ ] Integração com sistema de monitoramento (Sentry, DataDog)
