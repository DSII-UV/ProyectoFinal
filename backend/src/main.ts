import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { JsonLogger } from './observabilidad/json-logger';
import { readVersion } from './version/version.controller';

async function bootstrap() {
  const port = Number(process.env.PORT ?? 3000);
  // Logs JSON (una línea por evento) salvo LOG_FORMAT=pretty en desarrollo.
  const logger =
    process.env.LOG_FORMAT === 'pretty'
      ? undefined
      : new JsonLogger({ service: 'hotel-bahia-api', ...readVersion() });
  const app = await NestFactory.create(AppModule, { logger });
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
  });
  app.enableShutdownHooks();
  await app.listen(port);
}
void bootstrap();
