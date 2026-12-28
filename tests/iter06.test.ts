import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const adminM = { 'x-user-id': 'admin-m', 'x-user-role': 'admin' };
const readerA = { 'x-user-id': 'reader-a', 'x-user-role': 'reader' };
const readerB = { 'x-user-id': 'reader-b', 'x-user-role': 'reader' };
const readerC = { 'x-user-id': 'reader-c', 'x-user-role': 'reader' };

let app: App;
let dbPath: string;
let nowMs: number;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `lib-iter06-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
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

async function borrow(headers: Record<string, string>, bookId = 1) {
  const res = await app.inject({ method: 'POST', url: '/api/borrows', headers, payload: { bookId } });
  expect(res.statusCode).toBe(201);
  return (res.json() as { record: { id: number } }).record.id;
}

function list(headers: Record<string, string>, query = '') {
  return app.inject({ method: 'GET', url: `/api/borrows${query}`, headers });
}

describe('迭代 6 · 借阅记录查询、状态筛选与逾期边界', () => {
  // @ac AC-5.1
  it('AC-5.1 新读者查看借阅列表返回空列表（0 条）且带分页元信息', async () => {
    const res = await list(readerA, '?page=1&pageSize=10');
    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: unknown[]; total: number; page: number; pageSize: number };
    expect(body.items).toHaveLength(0);
    expect(body.total).toBe(0);
    expect(body.page).toBe(1);
    expect(body.pageSize).toBe(10);
  });

  // @ac AC-5.2
  it('AC-5.2 按状态筛选：status=borrowed 只返回 1 条借出中记录', async () => {
    await addBook(3);
    await borrow(readerA);
    const borrowedId = await borrow(readerB);
    const approveRes = await app.inject({ method: 'POST', url: `/api/borrows/${borrowedId}/approve`, headers: adminM, payload: {} });
    expect(approveRes.statusCode).toBe(200);
    const returnedId = await borrow(readerC);
    expect((await app.inject({ method: 'POST', url: `/api/borrows/${returnedId}/approve`, headers: adminM, payload: {} })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/borrows/${returnedId}/return`, headers: readerC, payload: {} })).statusCode).toBe(200);

    const res = await list(adminM, '?status=borrowed');
    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: Array<{ status: string }>; total: number };
    expect(body.items).toHaveLength(1);
    expect(body.total).toBe(1);
    expect(body.items.every((r) => r.status === 'borrowed')).toBe(true);
  });

  // @ac AC-5.3
  it('AC-5.3 到期日当天不逾期、次日逾期：2026-12-31 overdue=false，2027-01-01 overdue=true', async () => {
    await addBook(1);
    const id = await borrow(readerA);
    expect((await app.inject({ method: 'POST', url: `/api/borrows/${id}/approve`, headers: adminM, payload: {} })).statusCode).toBe(200);

    nowMs = Date.parse('2026-12-31T10:00:00Z');
    const sameDay = await list(readerA);
    expect(sameDay.statusCode).toBe(200);
    const sameDayRecord = (sameDay.json() as { items: Array<{ overdue: boolean }> }).items[0];
    expect(sameDayRecord.overdue).toBe(false);

    nowMs = Date.parse('2027-01-01T01:00:00Z');
    const nextDay = await list(readerA);
    const nextDayRecord = (nextDay.json() as { items: Array<{ overdue: boolean }> }).items[0];
    expect(nextDayRecord.overdue).toBe(true);
  });

  it('非功能回归：重启进程（重新打开同一 SQLite 文件）后借阅记录仍在', async () => {
    await addBook(1);
    await borrow(readerA);
    await app.close();
    const reopened = await buildApp({ dbPath, now: () => new Date(nowMs) });
    try {
      const res = await reopened.inject({ method: 'GET', url: '/api/borrows', headers: readerA });
      expect(res.statusCode).toBe(200);
      expect((res.json() as { items: unknown[] }).items).toHaveLength(1);
    } finally {
      await reopened.close();
    }
  });

  it('边界回归：逾期记录续借被拒（409 overdue）', async () => {
    await addBook(1);
    const id = await borrow(readerA);
    expect((await app.inject({ method: 'POST', url: `/api/borrows/${id}/approve`, headers: adminM, payload: {} })).statusCode).toBe(200);
    nowMs = Date.parse('2027-01-02T10:00:00Z');
    const res = await app.inject({ method: 'POST', url: `/api/borrows/${id}/renew`, headers: readerA, payload: {} });
    expect(res.statusCode).toBe(409);
    expect((res.json() as { reason: string }).reason).toBe('overdue');
  });
});