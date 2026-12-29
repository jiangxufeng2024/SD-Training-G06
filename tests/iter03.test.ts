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
  dbPath = path.join(os.tmpdir(), `activity-iter03-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  app = await buildApp({ dbPath, now: () => new Date('2026-12-31T09:00:00+08:00') });
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dbPath, { force: true });
});

function payload(overrides: Record<string, unknown> = {}) {
  return { title: '迎新晚会', capacity: 30, deadline: DEADLINE, ...overrides };
}

function createActivity(body: Record<string, unknown> = payload(), headers: Record<string, string> = organizer) {
  return app.inject({ method: 'POST', url: '/api/activities', headers, payload: body });
}

async function createActivityOk(overrides: Record<string, unknown> = {}) {
  const res = await createActivity(payload(overrides));
  expect(res.statusCode).toBe(201);
  return (res.json() as { activity: { id: number } }).activity.id;
}

function listActivities(headers: Record<string, string> = organizer) {
  return app.inject({ method: 'GET', url: '/api/activities', headers });
}

function closeActivity(activityId: number, headers: Record<string, string> = organizer) {
  return app.inject({ method: 'POST', url: `/api/activities/${activityId}/close`, headers, payload: {} });
}

function register(activityId: number, headers: Record<string, string> = memberA) {
  return app.inject({ method: 'POST', url: `/api/activities/${activityId}/registrations`, headers, payload: {} });
}

function listRegistrations(activityId: number, headers: Record<string, string> = organizer) {
  return app.inject({ method: 'GET', url: `/api/activities/${activityId}/registrations`, headers });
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
  status: string;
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

describe('迭代 2 · 满员候补与名单权限闭环', () => {
  // @ac AC-1.3
  it('AC-1.3 同学发布或关闭活动被拒：403 无权限、活动列表与状态不变', async () => {
    const activityId = await createActivityOk();

    const publish = await createActivity(payload({ title: '同学偷发的活动', capacity: 10 }), memberA);
    expect(publish.statusCode).toBe(403);
    const publishBody = publish.json() as { reason: string; message: string };
    expect(publishBody.reason).toBe('forbidden');
    expect(publishBody.message).toContain('无权限');

    const close = await closeActivity(activityId, memberA);
    expect(close.statusCode).toBe(403);
    const closeBody = close.json() as { reason: string; message: string };
    expect(closeBody.reason).toBe('forbidden');
    expect(closeBody.message).toContain('无权限');

    const list = await listActivities();
    expect(list.statusCode).toBe(200);
    const items = (list.json() as { items: ActivityBody[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('迎新晚会');
    expect(items[0]?.status).toBe('open');
  });

  // @ac AC-1.4
  it('AC-1.4 组织者关闭报名成功：状态变已关闭，此后报名被拒且不产生记录', async () => {
    const activityId = await createActivityOk();

    const closed = await closeActivity(activityId);
    expect(closed.statusCode).toBe(200);
    expect((closed.json() as { activity: ActivityBody }).activity.status).toBe('closed');

    const list = await listActivities();
    expect((list.json() as { items: ActivityBody[] }).items[0]?.status).toBe('closed');

    const res = await register(activityId, memberA);
    expect(res.statusCode).toBe(409);
    const body = res.json() as { reason: string; message: string };
    expect(body.reason).toBe('registration_closed');
    expect(body.message).toContain('已关闭');

    const after = await listActivities();
    const afterItem = (after.json() as { items: ActivityBody[] }).items[0];
    expect(afterItem?.confirmedCount).toBe(0);
    expect(afterItem?.waitlistCount).toBe(0);
  });

  // @ac AC-2.5
  it('AC-2.5 满员时报名进入候补：状态候补中、候补序号 1、已报名仍为 30', async () => {
    const activityId = await createActivityOk();
    await seedConfirmed(activityId, 30);

    const res = await register(activityId, memberB);
    expect(res.statusCode).toBe(201);
    const { registration } = res.json() as { registration: RegistrationBody };
    expect(registration.status).toBe('waitlisted');
    expect(registration.waitlistSeq).toBe(1);
    expect(registration.memberId).toBe('member-b');

    const list = await listActivities();
    const item = (list.json() as { items: ActivityBody[] }).items[0];
    expect(item?.confirmedCount).toBe(30);
    expect(item?.waitlistCount).toBe(1);
  });

  // @ac AC-2.6
  it('AC-2.6 候补按报名先后编号：B 拿 1 号后 C 拿 2 号，B 序号不变、已报名仍为 30', async () => {
    const activityId = await createActivityOk();
    await seedConfirmed(activityId, 30);

    const first = await register(activityId, memberB);
    expect(first.statusCode).toBe(201);
    expect((first.json() as { registration: RegistrationBody }).registration.waitlistSeq).toBe(1);

    const second = await register(activityId, memberC);
    expect(second.statusCode).toBe(201);
    const regC = (second.json() as { registration: RegistrationBody }).registration;
    expect(regC.status).toBe('waitlisted');
    expect(regC.waitlistSeq).toBe(2);

    const list = await listActivities();
    const item = (list.json() as { items: ActivityBody[] }).items[0];
    expect(item?.confirmedCount).toBe(30);
    expect(item?.waitlistCount).toBe(2);

    const roster = await listRegistrations(activityId);
    expect(roster.statusCode).toBe(200);
    const items = (roster.json() as { items: RegistrationBody[] }).items;
    const b = items.find((r) => r.memberId === 'member-b');
    expect(b?.status).toBe('waitlisted');
    expect(b?.waitlistSeq).toBe(1);
  });

  // @ac AC-4.1
  it('AC-4.1 组织者查看完整名单：返回 32 条、区分已报名与候补、候补带序号且不含已取消', async () => {
    const activityId = await createActivityOk();
    await seedConfirmed(activityId, 30);
    expect((await register(activityId, memberB)).statusCode).toBe(201);
    expect((await register(activityId, memberC)).statusCode).toBe(201);

    const res = await listRegistrations(activityId);
    expect(res.statusCode).toBe(200);
    const items = (res.json() as { items: RegistrationBody[] }).items;
    expect(items).toHaveLength(32);

    const confirmed = items.filter((r) => r.status === 'confirmed');
    expect(confirmed).toHaveLength(30);
    expect(confirmed.every((r) => r.waitlistSeq === null)).toBe(true);

    const waitlisted = items.filter((r) => r.status === 'waitlisted');
    expect(waitlisted).toHaveLength(2);
    expect(waitlisted.map((r) => [r.memberId, r.waitlistSeq])).toEqual([
      ['member-b', 1],
      ['member-c', 2],
    ]);

    expect(items.every((r) => r.status === 'confirmed' || r.status === 'waitlisted')).toBe(true);
  });

  // @ac AC-4.2
  it('AC-4.2 同学查看完整名单被拒：403 无权限、不返回任何他人报名信息', async () => {
    const activityId = await createActivityOk();
    await seedConfirmed(activityId, 30);
    expect((await register(activityId, memberB)).statusCode).toBe(201);
    expect((await register(activityId, memberC)).statusCode).toBe(201);

    const res = await listRegistrations(activityId, memberA);
    expect(res.statusCode).toBe(403);
    const body = res.json() as { reason: string; message: string; items?: unknown };
    expect(body.reason).toBe('forbidden');
    expect(body.message).toContain('无权限');
    expect(body.items).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('member-b');
  });
});
