import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const admin = { 'x-user-id': 'admin-1', 'x-user-role': 'admin' };
const readerA = { 'x-user-id': 'reader-a', 'x-user-role': 'reader' };
const readerB = { 'x-user-id': 'reader-b', 'x-user-role': 'reader' };

let app: App;
let dbPath: string;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `lib-iter02-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  app = await buildApp({ dbPath });
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dbPath, { force: true });
});

function addBook(payload: Record<string, unknown>, headers: Record<string, string> = admin) {
  return app.inject({ method: 'POST', url: '/api/books', headers, payload });
}

function borrow(bookId: number, headers: Record<string, string> = readerA) {
  return app.inject({ method: 'POST', url: '/api/borrows', headers, payload: { bookId } });
}

function listBorrows(headers: Record<string, string> = readerA) {
  return app.inject({ method: 'GET', url: '/api/borrows', headers });
}

function getBooks(query = '', headers: Record<string, string> = readerA) {
  return app.inject({ method: 'GET', url: `/api/books${query}`, headers });
}

describe('迭代 2 · 图书录入与读者借阅申请', () => {
  // @ac AC-1.1
  it('AC-1.1 管理员录入图书成功：新增 1 条记录、可借数为 2、按 ISBN 可查', async () => {
    const res = await addBook({ title: '软件工程导论', isbn: '9787111000001', totalCopies: 2 });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { book: { id: number; title: string; availableCopies: number; totalCopies: number } };
    expect(body.book.id).toBeGreaterThan(0);
    expect(body.book.totalCopies).toBe(2);
    expect(body.book.availableCopies).toBe(2);

    const q = await getBooks('?isbn=9787111000001');
    expect(q.statusCode).toBe(200);
    const found = q.json() as { items: Array<{ title: string; availableCopies: number }> };
    expect(found.items).toHaveLength(1);
    expect(found.items[0].title).toBe('软件工程导论');
    expect(found.items[0].availableCopies).toBe(2);
  });

  // @ac AC-1.2
  it('AC-1.2 馆藏数为 0 被拒：提示「馆藏数必须为正整数」、库中图书数仍为 0', async () => {
    const res = await addBook({ title: '空库存书', isbn: '9787111000002', totalCopies: 0 });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { reason: string; message: string };
    expect(body.message).toContain('馆藏数必须为正整数');

    const q = await getBooks();
    expect(q.statusCode).toBe(200);
    expect((q.json() as { items: unknown[] }).items).toHaveLength(0);
  });

  // @ac AC-2.1
  it('AC-2.1 借阅有库存的图书成功：生成待审批记录且可借数由 2 变 1', async () => {
    await addBook({ title: '软件工程导论', isbn: '9787111000001', totalCopies: 2 });
    const res = await borrow(1);
    expect(res.statusCode).toBe(201);
    const record = (res.json() as { record: { id: number; status: string; readerId: string; bookId: number } }).record;
    expect(record.status).toBe('pending');
    expect(record.readerId).toBe('reader-a');
    expect(record.bookId).toBe(1);

    const mine = await listBorrows();
    expect(mine.statusCode).toBe(200);
    expect((mine.json() as { items: unknown[] }).items).toHaveLength(1);

    const books = await getBooks('?isbn=9787111000001');
    expect((books.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(1);
  });

  // @ac AC-2.2
  it('AC-2.2 无库存时借阅被拒：提示「无可借库存」、记录仍为 0、可借数仍为 0', async () => {
    await addBook({ title: '仅一本', isbn: '9787111000003', totalCopies: 1 });
    expect((await borrow(1, readerA)).statusCode).toBe(201);

    const res = await borrow(1, readerB);
    expect(res.statusCode).toBe(409);
    const body = res.json() as { reason: string; message: string };
    expect(body.reason).toBe('no_stock');
    expect(body.message).toContain('无可借库存');

    const mine = await listBorrows(readerB);
    expect((mine.json() as { items: unknown[] }).items).toHaveLength(0);
    const books = await getBooks('?isbn=9787111000003');
    expect((books.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(0);
  });

  // @ac AC-2.3
  it('AC-2.3 达到同时在借上限 3 本后被拒：第 4 条被拒、已有 3 条不变、书可借数不变', async () => {
    await addBook({ title: '书一', isbn: '9787111000011', totalCopies: 1 });
    await addBook({ title: '书二', isbn: '9787111000012', totalCopies: 1 });
    await addBook({ title: '书三', isbn: '9787111000013', totalCopies: 1 });
    await addBook({ title: '书四', isbn: '9787111000014', totalCopies: 1 });
    expect((await borrow(1)).statusCode).toBe(201);
    expect((await borrow(2)).statusCode).toBe(201);
    expect((await borrow(3)).statusCode).toBe(201);

    const res = await borrow(4);
    expect(res.statusCode).toBe(409);
    const body = res.json() as { reason: string; message: string };
    expect(body.reason).toBe('borrow_limit');
    expect(body.message).toContain('最多同时借 3 本');

    const mine = await listBorrows();
    expect((mine.json() as { items: unknown[] }).items).toHaveLength(3);
    const books = await getBooks('?isbn=9787111000014');
    expect((books.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(1);
  });
});