import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const dbPath = process.env.DB_PATH ?? 'data/library.sqlite';

const app = await buildApp({ dbPath });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}

try {
  await app.listen({ port, host });
  console.log(`校园图书借阅管理系统已启动：http://${host}:${port}（数据库：${dbPath}）`);
} catch (err) {
  console.error('启动失败：', err);
  process.exit(1);
}