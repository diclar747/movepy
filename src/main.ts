import './env';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  for (const key of ['DATABASE_URL', 'JWT_ACCESS_SECRET']) {
    if (!process.env[key]) throw new Error(`Falta variable de entorno ${key}`);
  }
  // rawBody: necesario para verificar la firma HMAC de webhooks de pago.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.setGlobalPrefix('v1');
  // Detrás del proxy HTTPS del servidor: req.ip toma la IP real del cliente (límites por IP, auditoría).
  if (process.env.TRUST_PROXY !== 'false') app.set('trust proxy', 1);
  // Landing y PWAs (pasajero, conductor, admin) servidas desde el mismo origen que la API: sin CORS.
  // SERVE_APPS=false si se publican aparte (CDN).
  if (process.env.SERVE_APPS !== 'false') {
    app.useStaticAssets(join(process.cwd(), 'public'), {
      extensions: ['html'],
      // Código de las apps (HTML, JS, CSS, manifiestos, service worker): revalidar siempre para que cada
      // actualización llegue al instante. Íconos e imágenes: un día.
      setHeaders: (res, path) => {
        if (/\.(html|js|mjs|css|webmanifest|json|xml|txt)$/i.test(path)) res.setHeader('Cache-Control', 'no-cache');
        else res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    });
  }
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableCors({ origin: process.env.WEB_ORIGIN?.split(',') ?? false });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`MovePy API en http://localhost:${port}/v1 (pagos: ${process.env.WINSA_MODE ?? 'mock'})`, 'Bootstrap');
  if (process.env.SERVE_APPS !== 'false') Logger.log(`Landing y apps en http://localhost:${port}/`, 'Bootstrap');
}
bootstrap();
