import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const organizer = { 'x-user-id': 'org-1', 'x-user-role': 'organizer' };
const memberA = { 'x-user-id': 'member-a', 'x-user-role': 'member' };
const memberB = { 'x-user-id': 'member-b', 'x-user-role': 'member' };
const memberC = { 'x-user-id': 'member-c', 'x-user-role': 'member' };
const member = (id: string) => ({ 'x-user-id': id, 'x-user-role': 'member' });

const DEADLINE = '2026-12-31T18:00:00+08:00';

let app: App;
let dbPath: string;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `activity-iter06-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  app = await buildApp({ dbPath, now: () => new Date('2026-12-31T09:00:00+08:00') });
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dbPath, { force: true });
});

function payload(overrides: Record<string, unknown> = {}) {
  return { title: '迎新晚会', capacity: 30, deadline: DEADLINE, ...overrides };
}

function createActivity(body: Record<string, unknown> = payload()) {
  return app.inject({ method: 'POST', url: '/api/activities', headers: organizer, payload: body });
}

async function createActivityOk(overrides: Record<string, unknown> = {}) {
  const res = await createActivity(payload(overrides));
  expect(res.statusCode).toBe(201);
  return (res.json() as { activity: { id: number } }).activity.id;
}

function listActivities() {
  return app.inject({ method: 'GET', url: '/api/activities', headers: organizer });
}

function register(activityId: number, headers: Record<string, string> = memberA) {
  return app.inject({ method: 'POST', url: `/api/activities/${activityId}/registrations`, headers, payload: {} });
}

function cancel(activityId: number, headers: Record<string, string> = memberA) {
  return app.inject({ method: 'POST', url: `/api/activities/${activityId}/cancel`, headers, payload: {} });
}

function listRegistrations(activityId: number) {
  return app.inject({ method: 'GET', url: `/api/activities/${activityId}/registrations`, headers: organizer });
}

function myRegistrations(headers: Record<string, string> = memberA) {
  return app.inject({ method: 'GET', url: '/api/me/registrations', headers });
}

async function seedConfirmed(activityId: number, count: number) {
  for (let i = 1; i <= count; i++) {
    const res = await register(activityId, member(`seed-${i}`));
    expect(res.statusCode).toBe(201);
  }
}

interface ActivityBody {
  id: number;
  title: string;
  capacity: number;
  confirmedCount: number;
  waitlistCount: number;
}

interface RegistrationBody {
  id: number;
  activityId: number;
  memberId: string;
  status: string;
  waitlistSeq: number | null;
}

interface MyRegistrationBody extends RegistrationBody {
  activityTitle: string;
}

describe('迭代 4 · 取消自动递补与每人限报 2 场边界收口', () => {
  // @ac AC-2.4
  it('AC-2.4 有效报名达 2 场后报第 3 场被拒：409 最多同时报 2 场、第 3 场不产生记录、已有 2 条不变', async () => {
    const first = await createActivityOk({ title: '活动一', capacity: 5 });
    const second = await createActivityOk({ title: '活动二', capacity: 1 });
    const third = await createActivityOk({ title: '活动三', capacity: 5 });

    expect((await register(first, memberA)).statusCode).toBe(201); // A 已报名 活动一
    expect((await register(second, memberB)).statusCode).toBe(201); // 活动二满员（容量 1，B 占掉）
    const waitlisted = await register(second, memberA); // A 候补 活动二（序号 1）
    expect(waitlisted.statusCode).toBe(201);
    expect((waitlisted.json() as { registration: RegistrationBody }).registration.status).toBe('waitlisted');

    const blocked = await register(third, memberA);
    expect(blocked.statusCode).toBe(409);
    const body = blocked.json() as { reason: string; message: string };
    expect(body.reason).toBe('registration_limit');
    expect(body.message).toContain('最多同时报 2 场');

    const thirdItem = ((await listActivities()).json() as { items: ActivityBody[] }).items.find((a) => a.id === third);
    expect(thirdItem?.confirmedCount).toBe(0);
    expect(thirdItem?.waitlistCount).toBe(0);

    const mine = await myRegistrations();
    expect(mine.statusCode).toBe(200);
    const mineItems = (mine.json() as { items: MyRegistrationBody[] }).items;
    expect(mineItems).toHaveLength(2);
    expect(mineItems.map((r) => r.status).sort()).toEqual(['confirmed', 'waitlisted']);

    // 已取消的不算限额：取消候补中的活动二后，再报活动三成功
    const cancelled = await cancel(second);
    expect(cancelled.statusCode).toBe(200);
    expect((cancelled.json() as { registration: RegistrationBody }).registration.status).toBe('cancelled');

    const retry = await register(third, memberA);
    expect(retry.statusCode).toBe(201);
    expect((retry.json() as { registration: RegistrationBody }).registration.status).toBe('confirmed');
  });

  // @ac AC-3.1
  it('AC-3.1 已报名者取消后候补第 1 名自动递补：A 已取消、B 变已报名、C 序号变 1、已报名仍 30', async () => {
    const activityId = await createActivityOk({ capacity: 30 });
    await seedConfirmed(activityId, 29);
    expect((await register(activityId, memberA)).statusCode).toBe(201); // A 是第 30 个已报名
    const b = await register(activityId, memberB);
    expect(b.statusCode).toBe(201);
    expect((b.json() as { registration: RegistrationBody }).registration.waitlistSeq).toBe(1);
    const c = await register(activityId, memberC);
    expect(c.statusCode).toBe(201);
    expect((c.json() as { registration: RegistrationBody }).registration.waitlistSeq).toBe(2);

    const res = await cancel(activityId, memberA);
    expect(res.statusCode).toBe(200);
    const cancelled = (res.json() as { registration: RegistrationBody }).registration;
    expect(cancelled.memberId).toBe('member-a');
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.waitlistSeq).toBeNull();

    const item = ((await listActivities()).json() as { items: ActivityBody[] }).items[0];
    expect(item?.confirmedCount).toBe(30);
    expect(item?.waitlistCount).toBe(1);

    const roster = (await listRegistrations(activityId)).json() as { items: RegistrationBody[] };
    expect(roster.items).toHaveLength(31);
    expect(roster.items.some((r) => r.memberId === 'member-a')).toBe(false);
    const rb = roster.items.find((r) => r.memberId === 'member-b');
    expect(rb?.status).toBe('confirmed');
    expect(rb?.waitlistSeq).toBeNull();
    const rc = roster.items.find((r) => r.memberId === 'member-c');
    expect(rc?.status).toBe('waitlisted');
    expect(rc?.waitlistSeq).toBe(1);
    expect(roster.items.filter((r) => r.status === 'confirmed')).toHaveLength(30);
    expect(roster.items.filter((r) => r.status === 'waitlisted')).toHaveLength(1);
  });

  // @ac AC-4.3
  it('AC-4.3 同学查看自己的报名记录：只返回自己的 2 条（含活动名、状态、候补序号），不含他人记录', async () => {
    const first = await createActivityOk({ title: '活动一', capacity: 5 });
    const second = await createActivityOk({ title: '活动二', capacity: 1 });
    const third = await createActivityOk({ title: '活动三', capacity: 5 });

    expect((await register(first, memberA)).statusCode).toBe(201); // A 已报名 活动一
    expect((await register(second, memberB)).statusCode).toBe(201); // B 已报名 活动二
    const waitlisted = await register(second, memberA); // A 候补 活动二（序号 1）
    expect(waitlisted.statusCode).toBe(201);
    expect((waitlisted.json() as { registration: RegistrationBody }).registration.waitlistSeq).toBe(1);
    expect((await register(third, memberB)).statusCode).toBe(201); // B 还有 活动三

    const res = await myRegistrations(memberA);
    expect(res.statusCode).toBe(200);
    const items = (res.json() as { items: MyRegistrationBody[] }).items;
    expect(items).toHaveLength(2);
    expect(items.every((r) => r.memberId === 'member-a')).toBe(true);

    const one = items.find((r) => r.activityId === first);
    expect(one?.activityTitle).toBe('活动一');
    expect(one?.status).toBe('confirmed');
    expect(one?.waitlistSeq).toBeNull();

    const two = items.find((r) => r.activityId === second);
    expect(two?.activityTitle).toBe('活动二');
    expect(two?.status).toBe('waitlisted');
    expect(two?.waitlistSeq).toBe(1);

    expect(JSON.stringify(items)).not.toContain('member-b');
  });
});
