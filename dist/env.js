"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = require("node:fs");
if ((0, node_fs_1.existsSync)('.env'))
    process.loadEnvFile('.env');
//# sourceMappingURL=env.js.map