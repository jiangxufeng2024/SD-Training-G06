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
  dbPath = path.join(os.tmpdir(), `lib-iter03-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  nowMs = Date.parse('2026-12-01T10:00:00Z');
  app = await buildApp({ dbPath, now: () => new Date(nowMs) });
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dbPath, { force: true });
});

function addBook(totalCopies = 1, isbn = '9787111000001') {
  return app.inject({
    method: 'POST',
    url: '/api/books',
    headers: adminM,
    payload: { title: '软件工程导论', isbn, totalCopies },
  });
}

function borrow(bookId: number) {
  return app.inject({ method: 'POST', url: '/api/borrows', headers: readerA, payload: { bookId } });
}

function approve(recordId: number, headers: Record<string, string> = adminM, payload: Record<string, unknown> = {}) {
  return app.inject({ method: 'POST', url: `/api/borrows/${recordId}/approve`, headers, payload });
}

function reject(recordId: number, headers: Record<string, string> = adminM, payload: Record<string, unknown> = { reason: '馆藏维修' }) {
  return app.inject({ method: 'POST', url: `/api/borrows/${recordId}/reject`, headers, payload });
}

function listBorrows(headers: Record<string, string> = readerA) {
  return app.inject({ method: 'GET', url: '/api/borrows', headers });
}

describe('迭代 3 · 管理员审批借阅申请与越权拒绝', () => {
  // @ac AC-3.1
  it('AC-3.1 管理员审批通过：状态变借出中、审批人为 M、应还日期为审批日往后 30 天', async () => {
    await addBook(1);
    const created = await borrow(1);
    expect(created.statusCode).toBe(201);
    const recordId = (created.json() as { record: { id: number } }).record.id;

    const res = await approve(recordId);
    expect(res.statusCode).toBe(200);
    const record = (res.json() as { record: Record<string, unknown> }).record;
    expect(record.status).toBe('borrowed');
    expect(record.approvedBy).toBe('admin-m');
    expect(record.dueDate).toBe('2026-12-31');

    const mine = await listBorrows();
    const listed = (mine.json() as { items: Array<Record<string, unknown>> }).items[0] as Record<string, unknown>;
    expect(listed.status).toBe('borrowed');
    expect(listed.dueDate).toBe('2026-12-31');
  });

  // @ac AC-3.2
  it('AC-3.2 管理员驳回申请：状态变已驳回、保存原因、可借数 0→1、审批人为 M', async () => {
    await addBook(1);
    const created = await borrow(1);
    expect(created.statusCode).toBe(201);
    const recordId = (created.json() as { record: { id: number } }).record.id;
    const before = await app.inject({ method: 'GET', url: '/api/books?isbn=9787111000001', headers: adminM });
    expect((before.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(0);

    const res = await reject(recordId, adminM, { reason: '馆藏维修' });
    expect(res.statusCode).toBe(200);
    const record = (res.json() as { record: Record<string, unknown> }).record;
    expect(record.status).toBe('rejected');
    expect(record.rejectReason).toBe('馆藏维修');
    expect(record.approvedBy).toBe('admin-m');

    const after = await app.inject({ method: 'GET', url: '/api/books?isbn=9787111000001', headers: adminM });
    expect((after.json() as { items: Array<{ availableCopies: number }> }).items[0].availableCopies).toBe(1);
  });

  // @ac AC-3.3
  it('AC-3.3 非管理员审批被拒：返回 403、提示「无权限」、记录状态仍为待审批', async () => {
    await addBook(1);
    const created = await borrow(1);
    const recordId = (created.json() as { record: { id: number } }).record.id;

    const res = await approve(recordId, readerA);
    expect(res.statusCode).toBe(403);
    const body = res.json() as { reason: string; message: string };
    expect(body.reason).toBe('forbidden');
    expect(body.message).toContain('无权限');

    const mine = await listBorrows();
    expect((mine.json() as { items: Array<{ status: string }> }).items[0].status).toBe('pending');
  });
});
