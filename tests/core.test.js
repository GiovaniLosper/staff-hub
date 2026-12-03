import test from 'node:test';
import assert from 'node:assert/strict';
import '../core.js';
const R = globalThis.StaffRules;
const now = new Date(2026, 11, 3, 9, 0);
const fresh = () => R.seed(now);
const ask = (s, who, from, to, leaveType = 'annual') => R.act(s, who, { type: 'requestLeave', leaveType, from, to }, now);

test('counts working days only', () => {
  assert.equal(R.workingDays('2026-12-04', '2026-12-07'), 2);
  assert.equal(R.workingDays('2026-12-05', '2026-12-06'), 0);
  assert.equal(R.workingDays('2026-02-31', '2026-03-04'), 0);
});
test('leave goes to the department head, and a head to the director', () => {
  assert.equal(R.approverFor('dev2').id, 'dev1');
  assert.equal(R.approverFor('dev1').id, 'dir');
});
test('only the right approver can decide, once, and never themselves', () => {
  const s = fresh(), decide = (who, id) => R.act(s, who, { type: 'decideLeave', id, approve: true }, now);
  assert.throws(() => decide('sal1', 'L1'), /not the approver/);
  assert.throws(() => decide('dev2', 'L1'), /not the approver/);
  assert.throws(() => decide('des1', 'L4'), /not the approver/);
  const after = decide('dev1', 'L1');
  assert.equal(after.leave.find(r => r.id === 'L1').status, 'approved');
  assert.equal(s.leave.find(r => r.id === 'L1').status, 'pending');
  assert.throws(() => R.act(after, 'dev1', { type: 'decideLeave', id: 'L1', approve: true }, now), /already/);
});
test('declining needs a reason', () => assert.throws(() => R.act(fresh(), 'dev1', { type: 'decideLeave', id: 'L1', approve: false }, now), /why/));
test('balances, clashes and past dates are enforced', () => {
  assert.throws(() => ask(fresh(), 'sal3', '2027-01-04', '2027-02-26'), /you have 15 left/);
  const s = ask(fresh(), 'sal3', '2027-01-04', '2027-01-08');
  assert.equal(R.balance(s, 'sal3', 'annual').left, 10);
  assert.throws(() => ask(s, 'sal3', '2027-01-08', '2027-01-11'), /already have leave/);
  assert.throws(() => ask(fresh(), 'sal3', '2026-11-02', '2026-11-03'), /past/);
  assert.ok(ask(fresh(), 'sal3', '2026-12-01', '2026-12-02', 'sick'));
});
test('shows who else in the team is away', () => {
  const s = fresh();
  assert.deepEqual(R.alsoAway(s, s.leave[0]).map(r => r.who), ['dev3']);
});
test('a project needs both signatures, in order', () => {
  const step = (s, who, step, extra) => R.act(s, who, { type: 'project', id: 'P1', step, ...extra }, now);
  let s = fresh();
  assert.throws(() => step(s, 'dir', 'approve'), /not waiting/);
  assert.throws(() => step(s, 'dev2', 'approve'), /not waiting/);
  s = step(s, 'dev1', 'approve');
  s = step(s, 'dir', 'approve');
  assert.equal(s.projects.find(p => p.id === 'P1').stage, 'done');
});
test('work cannot be submitted unfinished, and sending back reopens it', () => {
  assert.throws(() => R.act(fresh(), 'des2', { type: 'project', id: 'P3', step: 'submit' }, now), /every task/);
  const s = R.act(fresh(), 'dev1', { type: 'project', id: 'P1', step: 'return', note: 'Fix the menu' }, now);
  const p = s.projects.find(x => x.id === 'P1');
  assert.deepEqual([p.stage, p.note, p.tasks.some(t => t.done)], ['working', 'Fix the menu', false]);
});
test('sign in, sign out, then no more that day', () => {
  let s = R.act(fresh(), 'sal2', { type: 'clock' }, now);
  s = R.act(s, 'sal2', { type: 'clock' }, now);
  assert.throws(() => R.act(s, 'sal2', { type: 'clock' }, now), /already signed out/);
});
test('stored data is checked', () => { assert.ok(R.valid(fresh())); assert.ok(!R.valid({ version: 1 })); });
