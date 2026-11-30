import { existsSync } from 'node:fs';
// Carga .env (Node ≥ 20.12) antes de que cualquier módulo lea process.env.
if (existsSync('.env')) process.loadEnvFile('.env');
