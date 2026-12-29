import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { limits } from './domain/config.js';
import { AppError } from './domain/errors.js';
import { ActivityService } from './domain/activity-service.js';
import { createActivitySchema } from './domain/schemas.js';
import type { Actor, Role } from './domain/types.js';
import { openDatabase } from './infra/db.js';

export interface AppOptions {
  dbPath?: string;
  now?: () => Date;
}

export type App = FastifyInstance;

function actorOf(request: FastifyRequest): Actor {
  const idRaw = request.headers['x-user-id'];
  const roleRaw = request.headers['x-user-role'];
  const id = Array.isArray(idRaw) ? idRaw[0] : idRaw;
  const role = Array.isArray(roleRaw) ? roleRaw[0] : roleRaw;
  if (!id || (role !== 'member' && role !== 'organizer')) {
    throw new AppError(401, 'unauthorized', '未登录或身份无效');
  }
  return { id, role: role as Role };
}

/** 把领域错误、参数校验错误统一翻译成 {reason,message}；不让 500 泄露堆栈。 */
function registerErrorHandler(app: App): void {
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({ reason: err.reason, message: err.message });
    }
    if (err instanceof ZodError) {
      return reply.code(400).send({ reason: 'validation_error', message: err.issues[0]?.message ?? '参数不合法' });
    }
    const message = err instanceof Error ? err.message : String(err);
    if (/Unexpected token|Unexpected end of JSON|JSON/i.test(message)) {
      return reply.code(400).send({ reason: 'validation_error', message: '请求体不是合法 JSON' });
    }
    return reply.code(500).send({ reason: 'internal_error', message: '服务器内部错误' });
  });
}

function parseActivityId(params: unknown): number {
  const id = Number((params as { id?: string }).id);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'validation_error', '活动编号不合法');
  return id;
}

export async function buildApp(opts: AppOptions = {}): Promise<App> {
  const app = Fastify({ logger: false });
  const db = openDatabase(opts.dbPath ?? ':memory:');
  const service = new ActivityService(db, opts.now ?? (() => new Date()), limits);

  app.addHook('onClose', async () => {
    db.close();
  });

  registerErrorHandler(app);

  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/activities', async (request, reply) => {
    const actor = actorOf(request);
    if (actor.role !== 'organizer') throw new AppError(403, 'forbidden', '无权限：只有组织者可以发布活动');
    const input = createActivitySchema.parse(request.body);
    return reply.code(201).send({ activity: service.createActivity(input) });
  });

  app.get('/api/activities', async (request) => {
    actorOf(request);
    return { items: service.listActivities() };
  });

  app.post('/api/activities/:id/close', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'organizer') throw new AppError(403, 'forbidden', '无权限：只有组织者可以关闭报名');
    return { activity: service.closeActivity(parseActivityId(request.params)) };
  });

  app.post('/api/activities/:id/registrations', async (request, reply) => {
    const actor = actorOf(request);
    if (actor.role !== 'member') throw new AppError(403, 'forbidden', '无权限：只有同学可以报名');
    const registration = service.register(parseActivityId(request.params), actor.id);
    return reply.code(201).send({ registration });
  });

  app.get('/api/activities/:id/registrations', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'organizer') throw new AppError(403, 'forbidden', '无权限：只有组织者可以查看完整名单');
    return { items: service.listRegistrations(parseActivityId(request.params)) };
  });

  app.post('/api/activities/:id/cancel', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'member') throw new AppError(403, 'forbidden', '无权限：只有同学可以取消自己的报名');
    return { registration: service.cancel(parseActivityId(request.params), actor.id) };
  });

  app.get('/api/me/registrations', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'member') throw new AppError(403, 'forbidden', '无权限：只有同学可以查看自己的报名记录');
    return { items: service.listMyRegistrations(actor.id) };
  });

  return app;
}
