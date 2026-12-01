"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("./env");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const node_path_1 = require("node:path");
const app_module_1 = require("./app.module");
async function bootstrap() {
    for (const key of ['DATABASE_URL', 'JWT_ACCESS_SECRET']) {
        if (!process.env[key])
            throw new Error(`Falta variable de entorno ${key}`);
    }
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { rawBody: true });
    app.setGlobalPrefix('v1');
    if (process.env.TRUST_PROXY !== 'false')
        app.set('trust proxy', 1);
    if (process.env.SERVE_APPS !== 'false') {
        app.useStaticAssets((0, node_path_1.join)(process.cwd(), 'public'), {
            extensions: ['html'],
            setHeaders: (res, path) => {
                if (/\.(html|js|mjs|css|webmanifest|json|xml|txt)$/i.test(path))
                    res.setHeader('Cache-Control', 'no-cache');
                else
                    res.setHeader('Cache-Control', 'public, max-age=86400');
            },
        });
    }
    app.useGlobalPipes(new common_1.ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.enableCors({ origin: process.env.WEB_ORIGIN?.split(',') ?? false });
    app.enableShutdownHooks();
    const port = Number(process.env.PORT ?? 3000);
    await app.listen(port);
    common_1.Logger.log(`MovePy API en http://localhost:${port}/v1 (pagos: ${process.env.WINSA_MODE ?? 'mock'})`, 'Bootstrap');
    if (process.env.SERVE_APPS !== 'false')
        common_1.Logger.log(`Landing y apps en http://localhost:${port}/`, 'Bootstrap');
}
bootstrap();
//# sourceMappingURL=main.js.map