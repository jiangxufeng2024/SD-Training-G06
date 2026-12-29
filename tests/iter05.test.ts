import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp, type App } from '../src/app.js';

const organizer = { 'x-user-id': 'org-1', 'x-user-role': 'organizer' };
const memberA = { 'x-user-id': 'member-a', 'x-user-role': 'member' };
const memberB = { 'x-user-id': 'member-b', 'x-user-role': 'member' };
const member = (id: string) => ({ 'x-user-id': id, 'x-user-role': 'member' });

const DEADLINE = '2026-12-31T18:00:00+08:00';

let app: App;
let dbPath: string;

beforeEach(async () => {
  dbPath = path.join(os.tmpdir(), `activity-iter05-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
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

function listRegistrations(activityId: number) {
  return app.inject({ method: 'GET', url: `/api/activities/${activityId}/registrations`, headers: organizer });
}

async function seedConfirmed(activityId: number, count: number) {
  for (let i = 1; i <= count; i++) {
    const res = await register(activityId, member(`seed-${i}`));
    expect(res.statusCode).toBe(201);
  }
}

interface ActivityBody {
  id: number;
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

describe('迭代 3 · 重复报名幂等与并发抢最后 1 个名额', () => {
  // @ac AC-2.2
  it('AC-2.2 重复报名被拒：409 already_registered、仍只有 1 条记录、人数不变', async () => {
    const activityId = await createActivityOk();

    const first = await register(activityId, memberA);
    expect(first.statusCode).toBe(201);
    expect((first.json() as { registration: RegistrationBody }).registration.status).toBe('confirmed');

    const again = await register(activityId, memberA);
    expect(again.statusCode).toBe(409);
    const body = again.json() as { reason: string; message: string };
    expect(body.reason).toBe('already_registered');
    expect(body.message).toContain('已报名该活动');

    const roster = await listRegistrations(activityId);
    const items = (roster.json() as { items: RegistrationBody[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.memberId).toBe('member-a');
    expect(items[0]?.status).toBe('confirmed');

    const list = await listActivities();
    const item = (list.json() as { items: ActivityBody[] }).items[0];
    expect(item?.confirmedCount).toBe(1);
    expect(item?.waitlistCount).toBe(0);

    // 候补中的同学重复报名同样被拒，候补序号与人数都不变
    const small = await createActivityOk({ title: '小型沙龙', capacity: 1 });
    expect((await register(small, memberA)).statusCode).toBe(201);
    const waitlisted = await register(small, memberB);
    expect(waitlisted.statusCode).toBe(201);
    expect((waitlisted.json() as { registration: RegistrationBody }).registration.waitlistSeq).toBe(1);

    const dupWaitlisted = await register(small, memberB);
    expect(dupWaitlisted.statusCode).toBe(409);
    expect((dupWaitlisted.json() as { reason: string }).reason).toBe('already_registered');

    const smallRoster = (await listRegistrations(small)).json() as { items: RegistrationBody[] };
    expect(smallRoster.items).toHaveLength(2);
    expect(smallRoster.items.find((r) => r.memberId === 'member-b')?.waitlistSeq).toBe(1);
    const smallItem = ((await listActivities()).json() as { items: ActivityBody[] }).items.find((a) => a.id === small);
    expect(smallItem?.confirmedCount).toBe(1);
    expect(smallItem?.waitlistCount).toBe(1);
  });

  // @ac AC-2.7
  it('AC-2.7 两人同时抢最后 1 个名额：恰好 1 人已报名、1 人候补 1 号，已报名 30 不超容量、总记录 2 条', async () => {
    const activityId = await createActivityOk({ capacity: 30 });
    await seedConfirmed(activityId, 29);

    const [resA, resB] = await Promise.all([register(activityId, memberA), register(activityId, memberB)]);
    expect(resA.statusCode).toBe(201);
    expect(resB.statusCode).toBe(201);
    const regA = (resA.json() as { registration: RegistrationBody }).registration;
    const regB = (resB.json() as { registration: RegistrationBody }).registration;

    expect([regA.status, regB.status].sort()).toEqual(['confirmed', 'waitlisted']);
    const waitlisted = regA.status === 'waitlisted' ? regA : regB;
    const confirmed = regA.status === 'confirmed' ? regA : regB;
    expect(waitlisted.waitlistSeq).toBe(1);
    expect(waitlisted.memberId).toBe(waitlisted === regA ? 'member-a' : 'member-b');
    expect(confirmed.waitlistSeq).toBeNull();

    const list = await listActivities();
    const item = (list.json() as { items: ActivityBody[] }).items[0];
    expect(item?.confirmedCount).toBe(30);
    expect(item?.confirmedCount).toBeLessThanOrEqual(item?.capacity ?? 0);
    expect(item?.waitlistCount).toBe(1);

    const roster = (await listRegistrations(activityId)).json() as { items: RegistrationBody[] };
    expect(roster.items).toHaveLength(31);
    const mine = roster.items.filter((r) => r.memberId === 'member-a' || r.memberId === 'member-b');
    expect(mine).toHaveLength(2);
    expect(roster.items.filter((r) => r.status === 'confirmed')).toHaveLength(30);
  });
});
