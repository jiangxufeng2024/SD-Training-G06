import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const adminM = { 'x-user-id': 'admin-m', 'x-user-role': 'admin' };
const readerA = { 'x-user-id': 'reader-a', 'x-user-role': 'reader' };

let app: App;
let dbPath: string;
let nowMs: number;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `lib-iter05-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  nowMs = Date.parse('2026-12-01T10:00:00Z');
  app = await buildApp({ dbPath, now: () => new Date(nowMs) });
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dbPath, { force: true });
});

async function addBook(totalCopies: number) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/books',
    headers: adminM,
    payload: { title: '软件工程导论', isbn: '9787111000001', totalCopies },
  });
  expect(res.statusCode).toBe(201);
}

async function borrow(bookId = 1) {
  const res = await app.inject({ method: 'POST', url: '/api/borrows', headers: readerA, payload: { bookId } });
  expect(res.statusCode).toBe(201);
  return (res.json() as { record: { id: number } }).record.id;
}

async function approve(recordId: number) {
  const res = await app.inject({ method: 'POST', url: `/api/borrows/${recordId}/approve`, headers: adminM, payload: {} });
  expect(res.statusCode).toBe(200);
}

function returnBook(recordId: number, headers: Record<string, string> = readerA) {
  return app.inject({ method: 'POST', url: `/api/borrows/${recordId}/return`, headers, payload: {} });
}

function renew(recordId: number, headers: Record<string, string> = readerA) {
  return app.inject({ method: 'POST', url: `/api/borrows/${recordId}/renew`, headers, payload: {} });
}

function getBooks() {
  return app.inject({ method: 'GET', url: '/api/books?isbn=9787111000001', headers: readerA });
}

function listBorrows() {
  return app.inject({ method: 'GET', url: '/api/borrows', headers: readerA });
}

describe('迭代 5 · 归还与续借', () => {
  // @ac AC-4.1
  it('AC-4.1 归还借出中的图书成功：状态变已归还、记录归还时间、可借数由 1 变 2', async () => {
    await addBook(2);
    const recordId = await borrow();
    await approve(recordId);

    const res = await returnBook(recordId);
    expect(res.statusCode).toBe(200);
    const record = (res.json() as { record: Record<string, unknown> }).record;
    expect(record.status).toBe('returned');
    expect(record.returnedAt).toBeTruthy();

    const books = await getBooks();
    expect((books.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(2);
  });

  // @ac AC-4.2
  it('AC-4.2 重复归还已归还的记录被拒：提示「该记录不是借出中」、状态仍已归还、可借数仍为 2', async () => {
    await addBook(2);
    const recordId = await borrow();
    await approve(recordId);
    expect((await returnBook(recordId)).statusCode).toBe(200);

    const again = await returnBook(recordId);
    expect(again.statusCode).toBe(409);
    const body = again.json() as { reason: string; message: string };
    expect(body.reason).toBe('invalid_state');
    expect(body.message).toContain('该记录不是借出中');

    const mine = await listBorrows();
    expect((mine.json() as { items: Array<{ status: string }> }).items[0].status).toBe('returned');
    const books = await getBooks();
    expect((books.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(2);
  });

  // @ac AC-4.3
  it('AC-4.3 首次续借成功：应还日期 2026-12-31 变为 2027-01-30、续借次数变为 1', async () => {
    await addBook(1);
    const recordId = await borrow();
    await approve(recordId);
    const before = await listBorrows();
    expect((before.json() as { items: Array<{ dueDate: string }> }).items[0].dueDate).toBe('2026-12-31');

    nowMs = Date.parse('2026-12-15T10:00:00Z');
    const res = await renew(recordId);
    expect(res.statusCode).toBe(200);
    const record = (res.json() as { record: { dueDate: string; renewCount: number } }).record;
    expect(record.dueDate).toBe('2027-01-30');
    expect(record.renewCount).toBe(1);
  });

  // @ac AC-4.4
  it('AC-4.4 第二次续借被拒：提示「每本只能续借 1 次」、续借次数仍为 1、应还日期不变', async () => {
    await addBook(1);
    const recordId = await borrow();
    await approve(recordId);
    nowMs = Date.parse('2026-12-15T10:00:00Z');
    expect((await renew(recordId)).statusCode).toBe(200);

    nowMs = Date.parse('2026-12-20T10:00:00Z');
    const res = await renew(recordId);
    expect(res.statusCode).toBe(409);
    const body = res.json() as { reason: string; message: string };
    expect(body.reason).toBe('renew_limit');
    expect(body.message).toContain('每本只能续借 1 次');

    const mine = await listBorrows();
    const listed = (mine.json() as { items: Array<{ dueDate: string; renewCount: number }> }).items[0];
    expect(listed.renewCount).toBe(1);
    expect(listed.dueDate).toBe('2027-01-30');
  });
});