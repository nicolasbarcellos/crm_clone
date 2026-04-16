# Delivery Pipeline

## Overview

The message delivery flow is centralized in shared services to reduce duplication and keep channel behavior consistent.

## Core Components

- `MessageDispatchService` (`src/api/messages/services/message-dispatch.service.ts`)
  - Validates template/channel compatibility.
  - Renders content.
  - Creates `messageQueue` records.
  - Dispatches to channel queue (`email` / `sms`).

- `BaseMessageQueue` (`src/queues/base-message.queue.ts`)
  - Shared queue setup and default job options.
  - Shared pre-queue rate-limit validation.
  - Shared status transitions (`QUEUED` / `FAILED`) for enqueue flow.

- `BaseDeliveryWorker` (`src/workers/delivery/base-delivery.worker.ts`)
  - Shared worker lifecycle and limiter updates.
  - Shared processing pipeline (`PROCESSING` -> `COMPLETED|FAILED`).
  - Shared structured logs and error handling.

## Channel Specializations

- `EmailWorker`: SMTP send + flow-specific hooks (`messageLog` and flow step advance).
- `SmsWorker`: SNS SMS send.
- `PushWorker`: SNS push send.

## Typed Payloads

Shared payload types are defined in:

- `src/common/types/message-queue-payload.types.ts`

These types are used by dispatch and workers to avoid ad-hoc `any` casts in the delivery path.
