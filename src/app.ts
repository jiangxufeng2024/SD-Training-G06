import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { limits } from './domain/config.js';
import { AppError } from './domain/errors.js';
import { Library } from './domain/library.js';
import { createBookSchema, createBorrowSchema, listBorrowsQuerySchema, rejectBorrowSchema } from './domain/schemas.js';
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
  if (!id || (role !== 'reader' && role !== 'admin')) {
    throw new AppError(401, 'unauthorized', '未登录或身份无效');
  }
  return { id, role: role as Role };
}

/** 把领域错误、参数校验错误统一翻译成 JSON；不让 500 泄露堆栈。 */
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

function parseRecordId(params: unknown): number {
  const id = Number((params as { id?: string }).id);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'validation_error', '记录编号不合法');
  return id;
}

export async function buildApp(opts: AppOptions = {}): Promise<App> {
  const app = Fastify({ logger: false });
  const db = openDatabase(opts.dbPath ?? ':memory:');
  const library = new Library(db, opts.now ?? (() => new Date()), limits);

  app.addHook('onClose', async () => {
    db.close();
  });

  registerErrorHandler(app);

  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/books', async (request, reply) => {
    const actor = actorOf(request);
    if (actor.role !== 'admin') throw new AppError(403, 'forbidden', '无权限：只有管理员可以录入图书');
    const input = createBookSchema.parse(request.body);
    const book = library.addBook(input);
    return reply.code(201).send({ book });
  });

  app.get('/api/books', async (request) => {
    actorOf(request);
    const query = request.query as { isbn?: string };
    return { items: library.listBooks(query.isbn) };
  });

  app.post('/api/borrows', async (request, reply) => {
    const actor = actorOf(request);
    if (actor.role !== 'reader') throw new AppError(403, 'forbidden', '无权限：只有读者可以提交借阅申请');
    const input = createBorrowSchema.parse(request.body);
    const record = library.submitBorrow(input.bookId, actor.id);
    return reply.code(201).send({ record });
  });

  app.get('/api/borrows', async (request) => {
    const actor = actorOf(request);
    const query = listBorrowsQuerySchema.parse(request.query);
    return library.listBorrows({
      ...query,
      readerId: actor.role === 'reader' ? actor.id : undefined,
    });
  });

  app.post('/api/borrows/:id/approve', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'admin') throw new AppError(403, 'forbidden', '无权限：只有管理员可以审批');
    const record = library.approveBorrow(parseRecordId(request.params), actor.id);
    return { record };
  });

  app.post('/api/borrows/:id/reject', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'admin') throw new AppError(403, 'forbidden', '无权限：只有管理员可以审批');
    const { reason } = rejectBorrowSchema.parse(request.body);
    const record = library.rejectBorrow(parseRecordId(request.params), actor.id, reason);
    return { record };
  });

  app.post('/api/borrows/:id/return', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'reader') throw new AppError(403, 'forbidden', '无权限：只有读者可以归还图书');
    const record = library.returnBorrow(parseRecordId(request.params), actor.id);
    return { record };
  });

  app.post('/api/borrows/:id/renew', async (request) => {
    const actor = actorOf(request);
    if (actor.role !== 'reader') throw new AppError(403, 'forbidden', '无权限：只有读者可以续借图书');
    const record = library.renewBorrow(parseRecordId(request.params), actor.id);
    return { record };
  });

  return app;
}