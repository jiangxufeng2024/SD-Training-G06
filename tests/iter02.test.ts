import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const organizer = { 'x-user-id': 'org-1', 'x-user-role': 'organizer' };
const memberA = { 'x-user-id': 'member-a', 'x-user-role': 'member' };
const member = (id: string) => ({ 'x-user-id': id, 'x-user-role': 'member' });

const DEADLINE = '2026-12-31T18:00:00+08:00';

let app: App;
let dbPath: string;
let nowMs: number;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `activity-iter02-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  nowMs = Date.parse('2026-12-31T09:00:00+08:00');
  app = await buildApp({ dbPath, now: () => new Date(nowMs) });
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

function listActivities(headers: Record<string, string> = organizer) {
  return app.inject({ method: 'GET', url: '/api/activities', headers });
}

function register(activityId: number, headers: Record<string, string> = memberA) {
  return app.inject({ method: 'POST', url: `/api/activities/${activityId}/registrations`, headers, payload: {} });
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
  deadline: string;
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

describe('迭代 1 · 发布活动与报名垂直切片', () => {
  // @ac AC-1.1
  it('AC-1.1 组织者发布活动成功：新增 1 个报名中的活动，已报名 0、候补 0', async () => {
    const res = await createActivity();
    expect(res.statusCode).toBe(201);
    const { activity } = res.json() as { activity: ActivityBody };
    expect(activity.id).toBeGreaterThan(0);
    expect(activity.title).toBe('迎新晚会');
    expect(activity.capacity).toBe(30);
    expect(activity.status).toBe('open');
    expect(activity.confirmedCount).toBe(0);
    expect(activity.waitlistCount).toBe(0);
    expect(Date.parse(activity.deadline)).toBe(Date.parse(DEADLINE));

    const list = await listActivities();
    expect(list.statusCode).toBe(200);
    const items = (list.json() as { items: ActivityBody[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('迎新晚会');
    expect(items[0]?.status).toBe('open');
  });

  // @ac AC-1.2
  it('AC-1.2 容量为 0 或 -1 被拒：提示「容量必须为正整数」、活动总数仍为 0', async () => {
    const zero = await createActivity(payload({ capacity: 0 }));
    expect(zero.statusCode).toBe(400);
    expect((zero.json() as { message: string }).message).toContain('容量必须为正整数');

    const negative = await createActivity(payload({ capacity: -1 }));
    expect(negative.statusCode).toBe(400);
    expect((negative.json() as { message: string }).message).toContain('容量必须为正整数');

    const list = await listActivities();
    expect(list.statusCode).toBe(200);
    expect((list.json() as { items: ActivityBody[] }).items).toHaveLength(0);
  });

  // @ac AC-2.1
  it('AC-2.1 有名额时报名成功：状态为已报名、已报名数 29→30、候补数不变', async () => {
    const created = await createActivity();
    const activityId = (created.json() as { activity: ActivityBody }).activity.id;
    await seedConfirmed(activityId, 29);

    const res = await register(activityId);
    expect(res.statusCode).toBe(201);
    const { registration } = res.json() as { registration: RegistrationBody };
    expect(registration.status).toBe('confirmed');
    expect(registration.memberId).toBe('member-a');
    expect(registration.activityId).toBe(activityId);
    expect(registration.waitlistSeq).toBeNull();

    const list = await listActivities();
    const items = (list.json() as { items: ActivityBody[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.confirmedCount).toBe(30);
    expect(items[0]?.waitlistCount).toBe(0);
  });

  // @ac AC-2.3
  it('AC-2.3 报名已截止后报名被拒：截止时刻整点即拒、不产生记录、人数不变', async () => {
    const created = await createActivity();
    const activityId = (created.json() as { activity: ActivityBody }).activity.id;

    // 截止时刻整点（2026-12-31 18:00:00 +08:00）就算已截止
    nowMs = Date.parse('2026-12-31T18:00:00+08:00');
    const atDeadline = await register(activityId);
    expect(atDeadline.statusCode).toBe(409);
    const body = atDeadline.json() as { reason: string; message: string };
    expect(body.reason).toBe('registration_closed');
    expect(body.message).toContain('报名已截止');

    // 截止之后 1 秒同样被拒
    nowMs = Date.parse('2026-12-31T18:00:01+08:00');
    const afterDeadline = await register(activityId);
    expect(afterDeadline.statusCode).toBe(409);
    expect((afterDeadline.json() as { reason: string }).reason).toBe('registration_closed');

    // 两次拒绝后：不产生记录，人数不变
    const after = await listActivities();
    const afterItems = (after.json() as { items: ActivityBody[] }).items;
    expect(afterItems[0]?.confirmedCount).toBe(0);
    expect(afterItems[0]?.waitlistCount).toBe(0);

    // 截止前 1 秒仍可报名（边界另一侧）
    nowMs = Date.parse('2026-12-31T17:59:59+08:00');
    const beforeDeadline = await register(activityId);
    expect(beforeDeadline.statusCode).toBe(201);
    expect((beforeDeadline.json() as { registration: RegistrationBody }).registration.status).toBe('confirmed');
  });
});
