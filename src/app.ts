import Fastify, { type FastifyInstance } from 'fastify';

export interface AppOptions {
  dbPath?: string;
  now?: () => Date;
}

export type App = FastifyInstance;

/**
 * 迭代 2 开工前的入口桩：只有健康检查，所有业务路由都还没有。
 * 验收测试先跑一遍应当全红；实现完成后同一个入口返回真实响应。
 */
export async function buildApp(_opts: AppOptions = {}): Promise<App> {
  const app = Fastify({ logger: false });
  app.get('/api/health', async () => ({ ok: true }));
  return app;
}