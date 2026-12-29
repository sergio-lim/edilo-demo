import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const configService = app.get(ConfigService);
  const corsOrigins = configService.get<string>('CORS_ORIGINS') ?? 'http://localhost:3001';
  app.enableCors({
    origin: corsOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    credentials: true,
  });

  const port = Number(configService.get<string>('PORT') ?? 3000);
  await app.listen(port);
  Logger.log(`EDILO API disponible en http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
