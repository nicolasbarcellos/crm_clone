# Guia de Integracao da API CRM (NestJS)

Este guia descreve como integrar com a API do CRM.

> Observacao: todos os IDs, datas, chaves e payloads deste documento sao **valores ilustrativos**.

## 1. Autenticacao

- A API usa autenticacao por header: `x-api-key: <valor>`.
- Todas as rotas exigem `x-api-key`, **exceto** `GET /api/v1/unsubscribe/:token` (rota publica).
- Ausencia de chave, chave invalida, ou `API_KEY` nao configurada no backend retorna `HTTP 401 Unauthorized`.

### Exemplo com curl

```bash
curl -X GET "http://localhost:3000/api/v1/templates?page=1&limit=20" \
  -H "x-api-key: SUA_CHAVE_API"
```

### Exemplo com fetch

```js
const response = await fetch("http://localhost:3000/api/v1/templates?page=1&limit=20", {
  method: "GET",
  headers: {
    "x-api-key": "SUA_CHAVE_API",
    "Content-Type": "application/json"
  }
});

const data = await response.json();
```

## 2. Base URL

- Base padrao: `http://<host>/api/v1`
- Swagger: `http://<host>/docs`

Exemplo local:
- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/docs`

## 3. Endpoints

As tabelas abaixo usam path relativo a base `/api/v1`.

### Messages

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| POST | `/messages/send` | Envia mensagem EMAIL/SMS/PUSH para fila | Sim (`x-api-key`) |
| GET | `/messages/:id/status` | Consulta status de uma mensagem | Sim (`x-api-key`) |

### Templates

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| POST | `/templates` | Cria template | Sim (`x-api-key`) |
| GET | `/templates` | Lista templates com paginacao/filtros | Sim (`x-api-key`) |
| GET | `/templates/variables` | Lista variaveis disponiveis para templates | Sim (`x-api-key`) |
| GET | `/templates/:id` | Busca template por ID | Sim (`x-api-key`) |
| PATCH | `/templates/:id` | Atualiza template | Sim (`x-api-key`) |
| POST | `/templates/:id/archive` | Arquiva template | Sim (`x-api-key`) |
| DELETE | `/templates/:id` | Remove template | Sim (`x-api-key`) |
| POST | `/templates/:id/render` | Renderiza template com dados | Sim (`x-api-key`) |
| GET | `/templates/check-suppression` | Consulta supressao por email/phone/deviceId | Sim (`x-api-key`) |

### Audiences

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| POST | `/audiences` | Cria audiencia | Sim (`x-api-key`) |
| GET | `/audiences` | Lista audiencias com paginacao/filtros | Sim (`x-api-key`) |
| GET | `/audiences/metadata` | Retorna metadata para query builder | Sim (`x-api-key`) |
| GET | `/audiences/:id/leads` | Conta leads da audiencia (com cache) | Sim (`x-api-key`) |
| GET | `/audiences/:id` | Busca audiencia por ID | Sim (`x-api-key`) |
| PATCH | `/audiences/:id` | Atualiza audiencia | Sim (`x-api-key`) |
| DELETE | `/audiences/:id` | Remove audiencia | Sim (`x-api-key`) |

### Campaigns

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| GET | `/campaigns` | Lista campanhas com paginacao/filtros | Sim (`x-api-key`) |
| GET | `/campaigns/:id` | Busca campanha por ID | Sim (`x-api-key`) |
| POST | `/campaigns` | Cria campanha | Sim (`x-api-key`) |
| PATCH | `/campaigns/:id` | Atualiza campanha | Sim (`x-api-key`) |
| PATCH | `/campaigns/:id/start` | Inicia campanha | Sim (`x-api-key`) |
| PATCH | `/campaigns/:id/pause` | Pausa campanha | Sim (`x-api-key`) |
| DELETE | `/campaigns/:id` | Remove campanha (nao pode estar RUNNING) | Sim (`x-api-key`) |

### Flows

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| POST | `/flows` | Cria fluxo | Sim (`x-api-key`) |
| PATCH | `/flows/:id` | Atualiza fluxo (upsert de steps) | Sim (`x-api-key`) |
| PATCH | `/flows/:id/campaign` | Vincula fluxo a campanha FLOW | Sim (`x-api-key`) |
| GET | `/flows` | Lista fluxos com paginacao/filtros | Sim (`x-api-key`) |
| GET | `/flows/:id` | Busca fluxo por ID | Sim (`x-api-key`) |

### Rate Limits

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| GET | `/rate-limits` | Lista configuracoes de rate limit | Sim (`x-api-key`) |
| GET | `/rate-limits/:id` | Busca configuracao de rate limit por ID | Sim (`x-api-key`) |
| PATCH | `/rate-limits/:id` | Atualiza configuracao de rate limit | Sim (`x-api-key`) |

### Dashboard

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| GET | `/dashboard/stats` | Retorna estatisticas gerais | Sim (`x-api-key`) |

### Unsubscribe

| Metodo | Path | Descricao | Auth |
| --- | --- | --- | --- |
| GET | `/unsubscribe/:token` | Processa unsubscribe por token e redireciona | Nao (publica) |
| POST | `/unsubscribe/suppression` | Adiciona contato na suppression list | Sim (`x-api-key`) |
| POST | `/unsubscribe/suppression/:id/remove` | Remove item da suppression list | Sim (`x-api-key`) |

## 4. Campos de Request

### POST /messages/send

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `channel` | enum | Sim | `EMAIL`, `SMS`, `PUSH` | Define o canal da mensagem |
| `recipient` | string | Sim | nao vazio | Email, telefone ou device id (conforme canal) |
| `templateId` | UUID | Condicional | UUID valido | Obrigatorio para `EMAIL`; opcional para `SMS`/`PUSH` |
| `message` | string | Condicional | nao vazio | Obrigatorio quando `templateId` nao for enviado |
| `title` | string | Nao | sem validacao adicional | Usado principalmente em `PUSH` sem template |
| `variables` | objeto JSON | Nao | objeto | Variaveis para renderizacao do template |
| `campaignId` | string | Nao | sem validacao de UUID no DTO | Vinculo opcional com campanha |
| `metadata` | objeto JSON | Nao | objeto | Metadados livres |

Regras de negocio relevantes:
- Se `templateId` for informado, o template precisa existir.
- O template precisa estar `ACTIVE`.
- O tipo do template precisa ser compativel com o canal (`template.type === channel`).

### POST /templates

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Sim | minimo 3 caracteres | Nome do template |
| `type` | enum | Sim | `EMAIL` ou `SMS` | Tipo de template |
| `subject` | string | Nao | string | Recomendado para `EMAIL` |
| `htmlContent` | string | Nao | string | Usado em `EMAIL` |
| `textContent` | string | Nao | string | Usado em `SMS` |
| `variables` | string[] | Nao | array de strings | Variaveis esperadas no template |
| `metadata` | objeto JSON | Nao | objeto | Metadados livres |

### PATCH /templates/:id

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Nao | minimo 3 caracteres | Atualiza nome |
| `status` | enum | Nao | `DRAFT`, `ACTIVE`, `ARCHIVED` | Atualiza status do template |
| `subject` | string | Nao | string | Atualiza assunto |
| `htmlContent` | string | Nao | string | Atualiza HTML |
| `textContent` | string | Nao | string | Atualiza texto |
| `variables` | string[] | Nao | array de strings | Atualiza variaveis |
| `metadata` | objeto JSON | Nao | objeto | Atualiza metadados |

### POST /templates/:id/render

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `data` | objeto JSON | Sim | objeto | Dados usados na renderizacao |
| `format` | enum | Nao | `html` ou `text` | Se omitido, backend escolhe por tipo do template |

### POST /audiences

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Sim | minimo 1 caractere | Nome da audiencia |
| `description` | string | Nao | string | Descricao opcional |
| `isActive` | boolean | Nao | boolean | Default no banco: `true` |
| `rules` | objeto JSON | Sim | objeto | Regras do query builder |

### PATCH /audiences/:id

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Nao | minimo 1 caractere | Atualiza nome |
| `description` | string | Nao | string | Atualiza descricao |
| `isActive` | boolean | Nao | boolean | Ativa/desativa audiencia |
| `rules` | objeto JSON | Nao | objeto | Atualiza regras |

### POST /campaigns

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Sim | minimo 1 caractere | Nome da campanha |
| `type` | enum | Sim | `EMAIL`, `SMS`, `PUSH`, `FLOW` | Tipo da campanha |
| `templateId` | UUID | Condicional | UUID valido | Obrigatorio para `EMAIL`; opcional para `SMS`/`PUSH`; nao permitido para `FLOW` |
| `messageText` | string | Condicional | minimo 1 caractere | Permitido somente para `SMS`/`PUSH`; com `SMS`/`PUSH` e sem `templateId`, passa a ser obrigatorio |
| `audienceId` | UUID | Condicional | UUID valido | Obrigatorio para `FLOW` |
| `scheduledAt` | ISO datetime | Nao | data ISO valida | Agendamento opcional |
| `recurrenceRule` | string | Condicional | string nao vazia | Permitido apenas para `FLOW` |
| `maxOccurrences` | inteiro | Condicional | `>= 1` | Permitido apenas para `FLOW` |
| `externalId` | string | Nao | string | Deve ser unico (pode gerar 409) |
| `metadata` | objeto JSON | Nao | objeto | Metadados livres |

### PATCH /campaigns/:id

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Nao | minimo 1 caractere | Atualiza nome |
| `templateId` | UUID | Condicional | UUID valido | Nao permitido se a campanha for `FLOW` |
| `messageText` | string | Condicional | minimo 1 caractere | Permitido somente para campanha `SMS`/`PUSH` |
| `audienceId` | UUID | Condicional | UUID valido | Campanha `FLOW` precisa manter audience |
| `scheduledAt` | ISO datetime | Nao | data ISO valida | Atualiza agendamento |
| `recurrenceRule` | string | Condicional | string nao vazia | Apenas para campanha `FLOW` |
| `maxOccurrences` | inteiro | Condicional | `>= 1` | Apenas para campanha `FLOW` |
| `externalId` | string | Nao | string | Deve ser unico (pode gerar 409) |
| `metadata` | objeto JSON | Nao | objeto | Atualiza metadados |
| `status` | enum | Nao | `active`, `inactive` | Controle de ativacao/desativacao |

### POST /flows

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `campaignId` | UUID | Nao | UUID valido | Se enviado, campanha precisa existir e ser `FLOW` |
| `name` | string | Sim | minimo 1 caractere | Nome do fluxo |
| `status` | enum | Nao | `INACTIVE`, `ACTIVE`, `ARCHIVED` | Default: `INACTIVE` |
| `rules` | objeto JSON | Nao | objeto | Regras opcionais do fluxo |
| `steps` | array | Sim | minimo 1 item | Lista de steps com discriminador por `type` |
| `steps[].id` | UUID | Nao | UUID valido | Se omitido, backend gera automaticamente |
| `steps[].name` | string | Sim | minimo 1 caractere | Nome do step |
| `steps[].type` | enum | Sim | `DELAY`, `SEND_EMAIL`, `SEND_SMS`, `SEND_PUSH`, `WEBHOOK` | Tipo do step |
| `steps[].durationInMinutes` | inteiro | Condicional | `>= 0` | Obrigatorio quando `type=DELAY` |
| `steps[].templateId` | UUID | Condicional | UUID valido | Obrigatorio quando `type=SEND_EMAIL` |
| `steps[].url` | URL | Condicional | URL valida | Obrigatorio quando `type=SEND_SMS` ou `SEND_PUSH` |
| `steps[].message` | string | Condicional | minimo 1 caractere | Obrigatorio quando `type=SEND_SMS` ou `SEND_PUSH` |
| `steps[].title` | string | Condicional | minimo 1 caractere | Obrigatorio quando `type=SEND_PUSH` |
| `steps[].integrationUrl` | URL | Condicional | URL valida | Obrigatorio quando `type=WEBHOOK` |

### PATCH /flows/:id

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `name` | string | Nao | minimo 1 caractere | Atualiza nome |
| `status` | enum | Nao | `INACTIVE`, `ACTIVE`, `ARCHIVED` | Atualiza status |
| `rules` | objeto JSON | Nao | objeto | Atualiza regras |
| `steps` | array | Nao | minimo 1 item (quando enviado) | Enviar lista final desejada |
| `steps[].id` | UUID | Nao | UUID valido | Com `id`: atualiza step; sem `id`: cria step |
| `steps[].type` | enum | Sim (por item) | `DELAY`, `SEND_EMAIL`, `SEND_SMS`, `SEND_PUSH`, `WEBHOOK` | Define shape do item |
| `steps` por omissao | regra | N/A | N/A | Steps antigos omitidos do payload sao removidos |

### PATCH /flows/:id/campaign

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `campaignId` | UUID | Sim | UUID valido | Campanha precisa existir e ser do tipo `FLOW` |

### PATCH /rate-limits/:id

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `type` | enum | Nao | `EMAIL`, `SMS`, `PUSH`, `FLOW` | Tipo da configuracao |
| `channel` | string | Nao | string | Ex.: `EMAIL` |
| `maxPerSecond` | inteiro | Nao | `>= 1` | Limite por segundo |
| `maxPerMinute` | inteiro | Nao | `>= 1` | Limite por minuto |
| `maxPerDay` | inteiro | Nao | `>= 1` | Limite por dia |
| `awsRegion` | string | Nao | string | Ex.: `us-east-1` |
| `isSandbox` | boolean | Nao | boolean | Ambiente sandbox |
| `isActive` | boolean | Nao | boolean | Ativa/desativa configuracao |

### POST /unsubscribe/suppression

| Campo | Tipo | Obrigatorio | Restricoes | Observacoes |
| --- | --- | --- | --- | --- |
| `email` | string | Nao | string | Identificador opcional |
| `phone` | string | Nao | string | Identificador opcional |
| `deviceId` | string | Nao | string | Identificador opcional |
| `type` | enum | Sim | `EMAIL`, `SMS`, `PUSH` | Tipo de supressao |
| `reason` | enum | Sim | `BOUNCE`, `COMPLAINT`, `UNSUBSCRIBE`, `BLOCKED`, `MANUAL` | Motivo da supressao |
| `campaignId` | string | Nao | string | Origem da supressao |
| `metadata` | objeto JSON | Nao | objeto | Metadados livres |

## 5. Enums

### channel / type

| Contexto | Valores aceitos |
| --- | --- |
| `channel` (Messages) | `EMAIL`, `SMS`, `PUSH` |
| `type` (Campaigns / RateLimits) | `EMAIL`, `SMS`, `PUSH`, `FLOW` |
| `type` (Templates) | `EMAIL`, `SMS` |

### Status de template

- `DRAFT`
- `ACTIVE`
- `ARCHIVED`

### Status de campanha / flow

Campanha (persistencia interna):
- `DRAFT`, `SCHEDULED`, `RUNNING`, `SENDING`, `PAUSED`, `COMPLETED`, `FAILED`

Campanha (entrada no PATCH de ativacao):
- `active`, `inactive`

Campanha (status retornado em resposta de campanha):
- `ATIVA`, `INATIVA`

Flow (`CampaignFlow.status`):
- `INACTIVE`, `ACTIVE`, `ARCHIVED`

Flow execution (`FlowExecution.status`):
- `RUNNING`, `PAUSED`, `COMPLETED`, `FAILED`, `SKIPPED`

### Tipo de step de flow

- `DELAY`
- `SEND_EMAIL`
- `SEND_SMS`
- `SEND_PUSH`
- `WEBHOOK`

### Status de mensagem

Status principais usados na fila de mensagens:
- `PENDING`
- `QUEUED`
- `PROCESSING`
- `COMPLETED`
- `FAILED`
- `SUPPRESSED`

Outros status existentes no enum interno de fila:
- `RETRYING`
- `CANCELLED`

## 6. Erros

| HTTP Status | Codigo | Quando ocorre | Exemplo de body |
| --- | --- | --- | --- |
| 400 | N/A (validacao de DTO) | Payload invalido (tipos, obrigatoriedade, campos nao permitidos) | `{"message":["O campo channel possui um valor invalido"],"error":"Requisicao invalida","statusCode":400}` |
| 400 | N/A (regra de negocio) | Regras de dominio, ex.: template inativo, canal incompativel, campanha FLOW sem audience | `{"message":"Template 550e... nao esta ativo (status atual: DRAFT)","error":"Bad Request","statusCode":400}` |
| 401 | N/A | Header `x-api-key` ausente/invalido | `{"message":"Unauthorized","statusCode":401}` |
| 404 | N/A | Recurso nao encontrado | `{"message":"Template com ID 550e... nao encontrado","error":"Not Found","statusCode":404}` |
| 409 | N/A | Conflito de unicidade, ex.: `externalId` duplicado | `{"message":"Ja existe uma campanha com este externalId","error":"Conflict","statusCode":409}` |
| 429 | `QUEUE_LIMIT_EXCEEDED` | Limite de fila por minuto/dia excedido | `{"message":"Rate limit exceeded for SMS","code":"QUEUE_LIMIT_EXCEEDED","type":"SMS","reason":"Minute limit reached: 5400/5400 (trying to add 1)","dayUsage":32000,"dayLimit":50000,"minuteUsage":5400,"minuteLimit":5400}` |
| 500 | N/A | Erro interno, ex.: falha ao renderizar template | `{"statusCode":500,"message":"Falha ao renderizar o template","error":"Internal Server Error"}` |

Formato da validacao (400) em pt-BR:
- O campo `message` da resposta vem como **array de strings**.
- Exemplo: `"message": ["O campo recipient e obrigatorio", "O campo channel possui um valor invalido"]`.

## 7. Exemplos

Todos os exemplos abaixo usam valores ilustrativos.

### 1) Enviar mensagem SMS sem template - POST /messages/send

Request:

```http
POST /api/v1/messages/send
x-api-key: SUA_CHAVE_API
Content-Type: application/json

{
  "channel": "SMS",
  "recipient": "+5511999990001",
  "message": "Seu codigo de confirmacao e 123456",
  "metadata": {
    "source": "crm-panel"
  }
}
```

Response (`202 Accepted`):

```json
{
  "messageId": "4af5b7d7-1f4b-4c4c-b8b5-f9adf7f57f42",
  "status": "PENDING",
  "channel": "SMS",
  "recipient": "+5511999990001",
  "createdAt": "2026-04-06T13:42:10.122Z"
}
```

### 2) Criar template EMAIL - POST /templates

Request:

```http
POST /api/v1/templates
x-api-key: SUA_CHAVE_API
Content-Type: application/json

{
  "name": "Boas-vindas Email",
  "type": "EMAIL",
  "subject": "Bem-vindo(a) ao CRM",
  "htmlContent": "<h1>Ola {{nameP}}</h1><p>Conta criada com sucesso.</p>",
  "variables": ["nameP"],
  "metadata": {
    "locale": "pt-BR"
  }
}
```

Response (`201 Created`):

```json
{
  "id": "5c5a2fb8-c4f5-47ab-bf6d-fb4ddcb51bf9",
  "externalId": null,
  "name": "Boas-vindas Email",
  "type": "EMAIL",
  "status": "ACTIVE",
  "subject": "Bem-vindo(a) ao CRM",
  "htmlContent": "<h1>Ola {{nameP}}</h1><p>Conta criada com sucesso.</p>",
  "textContent": null,
  "variables": ["nameP"],
  "metadata": {
    "locale": "pt-BR"
  },
  "version": 1,
  "createdAt": "2026-04-06T13:45:31.401Z",
  "updatedAt": "2026-04-06T13:45:31.401Z"
}
```

### 3) Criar campanha do tipo FLOW - POST /campaigns

Request:

```http
POST /api/v1/campaigns
x-api-key: SUA_CHAVE_API
Content-Type: application/json

{
  "name": "Campanha de Onboarding FLOW",
  "type": "FLOW",
  "audienceId": "9b7e7ea4-1f10-4f72-8a12-f9657ac652c9",
  "recurrenceRule": "0 9 * * 1",
  "maxOccurrences": 8,
  "metadata": {
    "segment": "vip"
  }
}
```

Response (`201 Created`):

```json
{
  "id": "2aa5d027-43ff-4dd2-b0d2-ec85cecf1bc4",
  "externalId": null,
  "name": "Campanha de Onboarding FLOW",
  "type": "FLOW",
  "status": "INATIVA",
  "recurrenceRule": "0 9 * * 1",
  "maxOccurrences": 8,
  "currentOccurrences": 0,
  "scheduledAt": null,
  "startedAt": null,
  "completedAt": null,
  "templateId": null,
  "subject": null,
  "fromEmail": null,
  "fromName": null,
  "messageText": null,
  "metadata": {
    "segment": "vip"
  },
  "recipientCount": 0,
  "sentCount": 0,
  "deliveredCount": 0,
  "failedCount": 0,
  "createdAt": "2026-04-06T13:50:02.889Z",
  "updatedAt": "2026-04-06T13:50:02.889Z",
  "audienceId": "9b7e7ea4-1f10-4f72-8a12-f9657ac652c9"
}
```

### 4) Criar flow com 3 steps (DELAY + SEND_EMAIL + SEND_SMS) - POST /flows

Request:

```http
POST /api/v1/flows
x-api-key: SUA_CHAVE_API
Content-Type: application/json

{
  "campaignId": "2aa5d027-43ff-4dd2-b0d2-ec85cecf1bc4",
  "name": "Fluxo onboarding 3 passos",
  "status": "INACTIVE",
  "rules": {
    "channel": "FLOW"
  },
  "steps": [
    {
      "name": "Aguardar 30 min",
      "type": "DELAY",
      "durationInMinutes": 30
    },
    {
      "name": "Enviar email inicial",
      "type": "SEND_EMAIL",
      "templateId": "5c5a2fb8-c4f5-47ab-bf6d-fb4ddcb51bf9"
    },
    {
      "name": "Enviar SMS de lembrete",
      "type": "SEND_SMS",
      "url": "https://api-mensageria.exemplo.com/sms/send",
      "message": "Oi {{nameP}}, ja enviamos seu email de boas-vindas."
    }
  ]
}
```

Response (`201 Created`):

```json
{
  "id": "8c4f1d24-6d71-4be1-8e0f-015c0f7016dd",
  "campaignId": "2aa5d027-43ff-4dd2-b0d2-ec85cecf1bc4",
  "name": "Fluxo onboarding 3 passos",
  "status": "INACTIVE",
  "rules": {
    "channel": "FLOW"
  },
  "steps": [
    {
      "id": "38a29dc6-9dd0-4ab6-a85a-a5ab74c5a4bc",
      "name": "Aguardar 30 min",
      "type": "DELAY",
      "durationInMinutes": 30
    },
    {
      "id": "50018ee7-0f7d-42cd-8e34-bf091f36d6bd",
      "name": "Enviar email inicial",
      "type": "SEND_EMAIL",
      "templateId": "5c5a2fb8-c4f5-47ab-bf6d-fb4ddcb51bf9"
    },
    {
      "id": "4ec9a4ca-18b4-48fb-90dc-3d5ef7e7c9f1",
      "name": "Enviar SMS de lembrete",
      "type": "SEND_SMS",
      "url": "https://api-mensageria.exemplo.com/sms/send",
      "message": "Oi {{nameP}}, ja enviamos seu email de boas-vindas."
    }
  ],
  "createdAt": "2026-04-06T13:55:48.117Z",
  "updatedAt": "2026-04-06T13:55:48.117Z"
}
```

### 5) Erro 400 de validacao

Request invalido (exemplo):

```http
POST /api/v1/messages/send
x-api-key: SUA_CHAVE_API
Content-Type: application/json

{
  "channel": "WHATSAPP",
  "recipient": "",
  "message": "Teste"
}
```

Response (`400 Bad Request`):

```json
{
  "message": [
    "O campo channel possui um valor invalido",
    "O campo recipient e obrigatorio"
  ],
  "error": "Requisicao invalida",
  "statusCode": 400
}
```

## 8. Paginacao e Filtros

### Query params comuns

| Parametro | Tipo | Default | Regras |
| --- | --- | --- | --- |
| `page` | inteiro | `1` | Minimo `1` |
| `limit` | inteiro | `20` | Minimo `1`, maximo `100` |
| `sortBy` | string | `createdAt` | Campos permitidos por recurso |
| `sortOrder` | enum | `desc` | `asc` ou `desc` |

### Filtros especificos por recurso

| Recurso | Endpoint | Filtros especificos |
| --- | --- | --- |
| Templates | `GET /templates` | `name`, `type`, `status` |
| Audiences | `GET /audiences` | `name`, `isActive` |
| Campaigns | `GET /campaigns` | `name` |
| Flows | `GET /flows` | `name`, `campaignId` |
| Suppression check | `GET /templates/check-suppression` | `email`, `phone`, `deviceId` |

### Campos de ordenacao por recurso

| Recurso | `sortBy` aceito |
| --- | --- |
| Templates | `createdAt`, `updatedAt`, `name` |
| Audiences | `createdAt`, `updatedAt`, `name` |
| Campaigns | `createdAt`, `updatedAt`, `name` |
| Flows | `createdAt`, `updatedAt`, `name` |
