import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

/** Secret de développement présent dans le dépôt : interdit en production. */
const DEV_JWT_SECRET = 'duka-dev-secret-change-me';

function assertProductionConfig(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16 || secret === DEV_JWT_SECRET) {
    // eslint-disable-next-line no-console
    console.error(
      'JWT_SECRET manquant ou trop faible : définissez un secret aléatoire d’au moins 16 caractères en production.',
    );
    process.exit(1);
  }
}

/** `https://app.exemple.mg` ou motif `*.vercel.app` (suffixe de domaine). */
function isOriginAllowed(origin: string, allowed: string[], suffixes: string[]): boolean {
  if (allowed.includes(origin)) return true;
  if (suffixes.length === 0) return false;
  try {
    const hostname = new URL(origin).hostname;
    return suffixes.some((suffix) => hostname.endsWith(suffix));
  } catch {
    return false;
  }
}

async function bootstrap(): Promise<void> {
  assertProductionConfig();
  // Analyse JSON gérée manuellement ci-dessous : limite large seulement pour les gros envois.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

  app.set('trust proxy', 1);
  app.use(
    helmet({
      // L'API sert des ressources (PDF) à une autre origine (le front).
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Limite par défaut : 1 Mo. Seules la restauration de sauvegarde et l'import CSV
  // acceptent un corps plus gros (fichiers de 10 à 25 Mo).
  app.use('/api/backup', express.json({ limit: '25mb' }));
  app.use('/api/products/import', express.json({ limit: '12mb' }));
  app.use(express.json({ limit: '1mb' }));

  const entries = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowAll = entries.includes('*');
  const exact = entries.filter((entry) => entry !== '*' && !entry.startsWith('*.'));
  const suffixes = entries.filter((entry) => entry.startsWith('*.')).map((entry) => entry.slice(1));
  app.enableCors({
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      if (!origin || allowAll || isOriginAllowed(origin, exact, suffixes)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    // Nécessaire pour le cookie de session (httpOnly) envoyé d'un domaine à l'autre.
    credentials: true,
  });

  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(port, host);
  // eslint-disable-next-line no-console
  console.log(`API Duka démarrée sur http://${host}:${port}/api`);
}

void bootstrap();
