import { NestFactory } from '@nestjs/core';
import { AppWorkerModule } from './app-worker.module';

async function bootstrap() {
  const app = await NestFactory.create(AppWorkerModule);
  const port = process.env.WORKER_PORT || 3001;

  await app.listen(port);
  console.log(`Worker process running on port ${port}`);
}

bootstrap();
