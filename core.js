// Staff Hub rules. A plain script (no modules) so index.html works when double-clicked.
(() => {
  const DEPARTMENTS = ['Reception', 'Sales', 'Accounts', 'Design', 'Development'];
  const LEAVE = { annual: 'Annual', sick: 'Sick', family: 'Family' };
  const ALLOWANCE = { annual: 15, sick: 10, family: 3 };

  const PEOPLE = [
    ['dir', 'Naledi Fortune', null, 'director'],
    ['rec1', 'Ayesha Brink', 'Reception', 'head'], ['rec2', 'Tumi Radebe', 'Reception'],
    ['sal1', 'Marco Villiers', 'Sales', 'head'], ['sal2', 'Zinhle Cele', 'Sales'], ['sal3', 'Peter Adonis', 'Sales'],
    ['acc1', 'Farah Moosa', 'Accounts', 'head'], ['acc2', 'Sipho Maseko', 'Accounts'],
    ['des1', 'Lerato Kgosi', 'Design', 'head'], ['des2', 'Ruan Botha', 'Design'],
    ['dev1', 'Imani Sithole', 'Development', 'head'], ['dev2', 'Daniel Fisher', 'Development'], ['dev3', 'Kayla Jansen', 'Development'],
  ].map(([id, name, department, role = 'staff']) => ({ id, name, department, role }));

  const person = id => PEOPLE.find(p => p.id === id);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const utc = s => (/^\d{4}-\d\d-\d\d$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.startsWith(s) ? Date.parse(`${s}T00:00:00Z`) : NaN);
  const shift = (day, n) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);

  // Monday to Friday, both ends included. Public holidays are not counted out.
  function workingDays(from, to) {
    const a = utc(from), b = utc(to);
    if (!(a <= b) || b - a > 366 * 864e5) return 0;
    let n = 0;
    for (let t = a; t <= b; t += 864e5) if (![0, 6].includes(new Date(t).getUTCDay())) n++;
    return n;
  }

  function balance(state, who, type) {
    const mine = state.leave.filter(r => r.who === who && r.type === type);
    const sum = s => mine.filter(r => r.status === s).reduce((n, r) => n + workingDays(r.from, r.to), 0);
    return { allowance: ALLOWANCE[type], used: sum('approved'), pending: sum('pending'), left: ALLOWANCE[type] - sum('approved') - sum('pending') };
  }

  // Heads decide for their own team; the director decides for heads. Nobody decides for themselves.
  function approverFor(who) {
    const p = person(who);
    if (!p || p.role === 'director') return null;
    return p.role === 'head' ? PEOPLE.find(x => x.role === 'director') : PEOPLE.find(x => x.role === 'head' && x.department === p.department);
  }

  const overlaps = (a, b) => a.from <= b.to && b.from <= a.to;
  const alsoAway = (state, request) => state.leave.filter(r => r.id !== request.id && r.who !== request.who && r.status !== 'declined' && r.status !== 'cancelled'
    && person(r.who).department === person(request.who).department && overlaps(r, request));

  const copy = s => JSON.parse(JSON.stringify(s));
  const fail = message => { throw new Error(message); };
  const clean = (s, max) => String(s ?? '').trim().slice(0, max);
  const log = (s, who, text, now) => { s.log.unshift({ at: now.toISOString(), who, text }); s.log.length = Math.min(s.log.length, 100); };
  const nextId = (s, prefix) => `${prefix}${++s.seq}`;

  // Every change goes through here and is checked, so the screen cannot skip a rule.
  function act(state, who, action, now = new Date()) {
    const s = copy(state), me = person(who) || fail('Sign in first.'), today = iso(now);
    switch (action.type) {
      case 'clock': {
        const open = s.attendance.find(a => a.who === who && a.day === today);
        const time = now.toTimeString().slice(0, 5);
        if (!open) { s.attendance.push({ who, day: today, in: time, out: '' }); log(s, who, 'signed in', now); }
        else if (!open.out) { open.out = time; log(s, who, 'signed out', now); }
        else fail('You have already signed out today.');
        break;
      }
      case 'requestLeave': {
        const { leaveType, from, to } = action;
        if (!LEAVE[leaveType]) fail('Choose a type of leave.');
        if (!approverFor(who)) fail('The director has no approver in this demo.');
        const days = workingDays(from, to);
        if (!days) fail('Choose dates that include at least one working day, with the end on or after the start.');
        if (leaveType !== 'sick' && from < today) fail('Only sick leave can start in the past.');
        if (s.leave.some(r => r.who === who && ['pending', 'approved'].includes(r.status) && overlaps(r, { from, to }))) fail('You already have leave on some of those dates.');
        const left = balance(s, who, leaveType).left;
        if (days > left) fail(`That is ${days} days, but you have ${left} left.`);
        s.leave.unshift({ id: nextId(s, 'L'), who, type: leaveType, from, to, reason: clean(action.reason, 200), status: 'pending', note: '' });
        log(s, who, `asked for ${days} day${days === 1 ? '' : 's'} of ${LEAVE[leaveType].toLowerCase()} leave`, now);
        break;
      }
      case 'decideLeave': {
        const r = s.leave.find(x => x.id === action.id) || fail('Request not found.');
        if (r.status !== 'pending') fail('That request has already been decided.');
        if (approverFor(r.who)?.id !== who) fail('You are not the approver for this request.');
        const note = clean(action.note, 200);
        if (!action.approve && !note) fail('Add a short note saying why.');
        r.status = action.approve ? 'approved' : 'declined'; r.note = note;
        log(s, who, `${r.status} leave for ${person(r.who).name}`, now);
        break;
      }
      case 'cancelLeave': {
        const r = s.leave.find(x => x.id === action.id && x.who === who) || fail('Request not found.');
        if (r.status !== 'pending') fail('Only a waiting request can be cancelled.');
        r.status = 'cancelled'; log(s, who, 'cancelled a leave request', now);
        break;
      }
      case 'newProject': {
        if (me.role !== 'head') fail('Only department heads start projects.');
        const name = clean(action.name, 80), tasks = (action.tasks || []).map(t => clean(t, 100)).filter(Boolean).slice(0, 20);
        if (!name || !tasks.length) fail('A project needs a name and at least one task.');
        s.projects.unshift({ id: nextId(s, 'P'), name, department: me.department, stage: 'working', note: '', tasks: tasks.map(text => ({ text, done: false })) });
        log(s, who, `started “${name}”`, now);
        break;
      }
      case 'project': {
        const p = s.projects.find(x => x.id === action.id) || fail('Project not found.');
        const inTeam = me.department === p.department, isHead = inTeam && me.role === 'head', isDirector = me.role === 'director';
        if (action.step === 'task') {
          if (!inTeam || p.stage !== 'working') fail('Only the team can tick tasks while work is open.');
          const t = p.tasks[action.index] || fail('Task not found.');
          t.done = !t.done; log(s, who, `${t.done ? 'finished' : 'reopened'} “${t.text}”`, now);
        } else if (action.step === 'submit') {
          if (!inTeam || p.stage !== 'working') fail('Only the team can submit open work.');
          if (p.tasks.some(t => !t.done)) fail('Finish every task first.');
          p.stage = 'head'; p.note = ''; log(s, who, `submitted “${p.name}” for sign-off`, now);
        } else if (action.step === 'approve') {
          if (p.stage === 'head' && isHead) p.stage = 'director';
          else if (p.stage === 'director' && isDirector) p.stage = 'done';
          else fail('This is not waiting for your signature.');
          log(s, who, `signed off “${p.name}”`, now);
        } else if (action.step === 'return') {
          if (!((p.stage === 'head' && isHead) || (p.stage === 'director' && isDirector))) fail('This is not waiting for your signature.');
          const note = clean(action.note, 200) || fail('Add a short note saying what to fix.');
          p.stage = 'working'; p.note = note; p.tasks.forEach(t => { t.done = false; });
          log(s, who, `sent back “${p.name}”`, now);
        } else fail('Unknown step.');
        break;
      }
      default: fail('Unknown action.');
    }
    return s;
  }

  function inbox(state, who) {
    const me = person(who);
    return {
      leave: state.leave.filter(r => r.status === 'pending' && approverFor(r.who)?.id === who),
      projects: state.projects.filter(p => (p.stage === 'head' && me.role === 'head' && p.department === me.department) || (p.stage === 'director' && me.role === 'director')),
    };
  }

  // Made-up starting data, dated around today so the demo never looks stale.
  function seed(now = new Date()) {
    const today = iso(now);
    let monday = shift(today, 7);
    while (new Date(utc(monday)).getUTCDay() !== 1) monday = shift(monday, 1);
    const leave = (id, who, type, a, b, status, reason) => ({ id, who, type, from: shift(monday, a), to: shift(monday, b), status, reason, note: '' });
    const project = (id, name, department, stage, tasks, done) => ({ id, name, department, stage, note: '', tasks: tasks.map((text, i) => ({ text, done: i < done })) });
    return {
      version: 1, seq: 100,
      leave: [
        leave('L1', 'dev2', 'annual', 0, 4, 'pending', 'Family trip'),
        leave('L2', 'dev3', 'annual', 2, 3, 'approved', ''),
        leave('L3', 'sal2', 'family', 1, 1, 'pending', 'School event'),
        leave('L4', 'des1', 'annual', 7, 9, 'pending', ''),
      ],
      projects: [
        project('P1', 'Client website refresh', 'Development', 'head', ['Build pages', 'Test on phones', 'Hand over notes'], 3),
        project('P2', 'Quarter-end reconciliation', 'Accounts', 'director', ['Match statements', 'Chase missing slips', 'Prepare summary'], 3),
        project('P3', 'Brand signage set', 'Design', 'working', ['Draft layouts', 'Client review', 'Print files'], 1),
        project('P4', 'Spring sales campaign', 'Sales', 'working', ['Contact list', 'Offer sheet', 'Follow-up plan'], 2),
      ],
      attendance: ['rec1', 'rec2', 'dev1', 'dev3', 'acc1', 'des2'].map((who, i) => ({ who, day: today, in: `08:0${i}`, out: '' })),
      log: [],
    };
  }

  const valid = s => s?.version === 1 && Number.isInteger(s.seq) && ['leave', 'projects', 'attendance', 'log'].every(k => Array.isArray(s[k]))
    && [...s.leave, ...s.attendance].every(r => person(r?.who));

  globalThis.StaffRules = { DEPARTMENTS, LEAVE, PEOPLE, person, iso, shift, workingDays, balance, approverFor, alsoAway, act, inbox, seed, valid };
})();
