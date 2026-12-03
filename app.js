(() => {
  const R = globalThis.StaffRules;
  if (!globalThis.React || !globalThis.ReactDOM) { document.getElementById('root').textContent = 'Staff Hub could not load React. Check your internet connection and reload.'; return; }
  const { createElement: h, useState, useEffect } = React;
  const KEY = 'staff-hub', ME = 'staff-hub-user';
  const STAGES = { working: 'In progress', head: 'Waiting for department head', director: 'Waiting for director', done: 'Signed off' };
  const nice = day => new Date(`${day}T12:00:00`).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
  const span = r => (r.from === r.to ? nice(r.from) : `${nice(r.from)} – ${nice(r.to)}`);
  const days = r => { const n = R.workingDays(r.from, r.to); return `${n} day${n === 1 ? '' : 's'}`; };
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the demo still works without saving */ } };
  const Badge = ({ kind, children }) => h('span', { className: `badge ${kind}` }, children);
  const Empty = ({ children }) => h('p', { className: 'empty' }, children);
  const Card = ({ title, children, wide }) => h('section', { className: wide ? 'card wide' : 'card' }, title && h('h2', null, title), children);

  function SignIn({ onPick }) {
    const group = (title, people) => h('div', { key: title }, h('h2', null, title), h('div', { className: 'people' }, people.map(p =>
      h('button', { key: p.id, onClick: () => onPick(p.id) }, h('strong', null, p.name), h('span', null, p.role === 'head' ? 'Department head' : p.role === 'director' ? 'Director' : 'Team member')))));
    return h('main', { className: 'signin' }, h('h1', null, 'Staff Hub'), h('p', null, 'A demo company. Pick anyone to sign in as them; there are no passwords.'),
      group('Management', R.PEOPLE.filter(p => p.role === 'director')), R.DEPARTMENTS.map(d => group(d, R.PEOPLE.filter(p => p.department === d))));
  }

  function Today({ state, me, run, go }) {
    const today = R.iso(new Date()), mine = state.attendance.find(a => a.who === me.id && a.day === today), waiting = R.inbox(state, me.id);
    const count = waiting.leave.length + waiting.projects.length;
    const here = state.attendance.filter(a => a.day === today && !a.out);
    const away = state.leave.filter(r => r.status === 'approved' && r.from <= today && today <= r.to);
    return [
      h(Card, { key: 'me', title: 'Your day' },
        h('p', { className: 'big' }, !mine ? 'Not signed in' : mine.out ? `Done: ${mine.in} to ${mine.out}` : `In since ${mine.in}`),
        !mine?.out && h('button', { className: 'primary', onClick: () => run({ type: 'clock' }) }, mine ? 'Sign out' : 'Sign in')),
      h(Card, { key: 'wait', title: 'Waiting for you' },
        h('p', { className: 'big' }, count ? `${count} to decide` : 'Nothing waiting'),
        count > 0 && h('button', { className: 'primary', onClick: () => go('Approvals') }, 'Open approvals')),
      h(Card, { key: 'here', title: `In the office (${here.length})` }, here.length ? h('ul', null, here.map(a => h('li', { key: a.who }, h('span', null, R.person(a.who).name), h('small', null, `since ${a.in}`)))) : h(Empty, null, 'Nobody has signed in yet.')),
      h(Card, { key: 'away', title: 'On leave today' }, away.length ? h('ul', null, away.map(r => h('li', { key: r.id }, h('span', null, R.person(r.who).name), h('small', null, R.LEAVE[r.type])))) : h(Empty, null, 'Nobody is on leave today.')),
    ];
  }

  function Leave({ state, me, run }) {
    const today = R.iso(new Date());
    const [form, setForm] = useState({ leaveType: 'annual', from: '', to: '', reason: '' });
    const set = k => e => setForm({ ...form, [k]: e.target.value, ...(k === 'from' && (!form.to || form.to < e.target.value) ? { to: e.target.value } : {}) });
    const approver = R.approverFor(me.id), mine = state.leave.filter(r => r.who === me.id), n = R.workingDays(form.from, form.to);
    const input = (label, key, props) => h('label', null, label, h('input', { value: form[key], onChange: set(key), ...props }));
    return [
      h(Card, { key: 'bal', title: 'Days left', wide: true }, h('div', { className: 'balances' }, Object.entries(R.LEAVE).map(([type, label]) => { const b = R.balance(state, me.id, type);
        return h('div', { key: type }, h('strong', null, b.left), h('span', null, `${label}, of ${b.allowance}`), b.pending > 0 && h('small', null, `${b.pending} waiting`)); }))),
      approver ? h(Card, { key: 'new', title: 'Ask for leave' }, h('form', { onSubmit: e => { e.preventDefault(); if (run({ type: 'requestLeave', ...form }, `Sent to ${approver.name}.`)) setForm({ leaveType: 'annual', from: '', to: '', reason: '' }); } },
        h('label', null, 'Type', h('select', { value: form.leaveType, onChange: set('leaveType') }, Object.entries(R.LEAVE).map(([v, l]) => h('option', { key: v, value: v }, l)))),
        input('From', 'from', { type: 'date', required: true, min: form.leaveType === 'sick' ? undefined : today }),
        input('To', 'to', { type: 'date', required: true, min: form.from || undefined }),
        input('Reason (optional)', 'reason', { maxLength: 200 }),
        h('p', { className: 'hint' }, n ? `${n} working day${n === 1 ? '' : 's'}. ` : '', `${approver.name} decides.`),
        h('button', { className: 'primary' }, 'Send request'))) : h(Card, { key: 'new' }, h(Empty, null, 'The director approves others and does not request leave in this demo.')),
      h(Card, { key: 'mine', title: 'Your requests' }, mine.length ? h('ul', null, mine.map(r => h('li', { key: r.id, className: 'stack' },
        h('div', { className: 'line' }, h('strong', null, `${R.LEAVE[r.type]}, ${span(r)}`), h(Badge, { kind: r.status }, r.status)),
        h('small', null, days(r), r.note && ` · “${r.note}”`),
        r.status === 'pending' && h('button', { onClick: () => run({ type: 'cancelLeave', id: r.id }, 'Request cancelled.') }, 'Cancel')))) : h(Empty, null, 'No requests yet.')),
    ];
  }

  function Decision({ onApprove, onReturn, approveLabel, returnLabel }) {
    const [note, setNote] = useState('');
    return h('div', { className: 'decide' }, h('input', { value: note, onChange: e => setNote(e.target.value), placeholder: 'Note (needed to say no)', 'aria-label': 'Note', maxLength: 200 }),
      h('button', { onClick: () => onReturn(note) }, returnLabel), h('button', { className: 'primary', onClick: () => onApprove(note) }, approveLabel));
  }

  function Approvals({ state, me, run }) {
    const { leave, projects } = R.inbox(state, me.id);
    return [
      h(Card, { key: 'l', title: `Leave (${leave.length})` }, leave.length ? h('ul', null, leave.map(r => { const clash = R.alsoAway(state, r), b = R.balance(state, r.who, r.type);
        return h('li', { key: r.id, className: 'stack' }, h('strong', null, R.person(r.who).name), h('span', null, `${R.LEAVE[r.type]}, ${span(r)} (${days(r)})`), r.reason && h('small', null, r.reason),
          h('small', null, `${b.left} days left if approved`),
          clash.length > 0 && h('p', { className: 'warn' }, `Also away then: ${clash.map(c => `${R.person(c.who).name} (${span(c)}, ${c.status})`).join(', ')}`),
          h(Decision, { approveLabel: 'Approve', returnLabel: 'Decline', onApprove: note => run({ type: 'decideLeave', id: r.id, approve: true, note }, 'Leave approved.'), onReturn: note => run({ type: 'decideLeave', id: r.id, approve: false, note }, 'Leave declined.') })); })) : h(Empty, null, 'No leave waiting for you.')),
      h(Card, { key: 'p', title: `Project sign-off (${projects.length})` }, projects.length ? h('ul', null, projects.map(p => h('li', { key: p.id, className: 'stack' }, h('strong', null, p.name), h('small', null, p.department),
        h('ul', { className: 'ticks' }, p.tasks.map((t, i) => h('li', { key: i }, `✓ ${t.text}`))),
        h(Decision, { approveLabel: 'Sign off', returnLabel: 'Send back', onApprove: () => run({ type: 'project', id: p.id, step: 'approve' }, 'Signed off.'), onReturn: note => run({ type: 'project', id: p.id, step: 'return', note }, 'Sent back to the team.') })))) : h(Empty, null, 'No projects waiting for your signature.')),
    ];
  }

  function Projects({ state, me, run }) {
    const [name, setName] = useState(''), [tasks, setTasks] = useState('');
    const list = me.role === 'director' ? state.projects : state.projects.filter(p => p.department === me.department);
    return [
      ...list.map(p => { const open = p.stage === 'working' && p.department === me.department, done = p.tasks.filter(t => t.done).length;
        return h(Card, { key: p.id, title: p.name }, h('div', { className: 'line' }, h(Badge, { kind: p.stage }, STAGES[p.stage]), h('small', null, `${p.department} · ${done} of ${p.tasks.length}`)),
          h('progress', { value: done, max: p.tasks.length, 'aria-label': `${p.name} progress` }),
          p.note && h('p', { className: 'warn' }, `Sent back: ${p.note}`),
          h('ul', null, p.tasks.map((t, i) => h('li', { key: i }, h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: t.done, disabled: !open, onChange: () => run({ type: 'project', id: p.id, step: 'task', index: i }) }), t.text)))),
          open && h('button', { className: 'primary', disabled: done < p.tasks.length, onClick: () => run({ type: 'project', id: p.id, step: 'submit' }, 'Submitted to the department head.') }, 'Submit for sign-off')); }),
      !list.length && h(Card, { key: 'none' }, h(Empty, null, 'Your department has no projects yet.')),
      me.role === 'head' && h(Card, { key: 'new', title: 'Start a project' }, h('form', { onSubmit: e => { e.preventDefault(); if (run({ type: 'newProject', name, tasks: tasks.split('\n') }, 'Project started.')) { setName(''); setTasks(''); } } },
        h('label', null, 'Name', h('input', { value: name, onChange: e => setName(e.target.value), required: true, maxLength: 80 })),
        h('label', null, 'Tasks, one per line', h('textarea', { value: tasks, onChange: e => setTasks(e.target.value), required: true, rows: 4 })),
        h('button', { className: 'primary' }, 'Start project'))),
    ];
  }

  const Activity = ({ state }) => h(Card, { title: 'What has happened', wide: true }, state.log.length ? h('ul', null, state.log.map((e, i) => h('li', { key: i }, h('span', null, `${R.person(e.who)?.name ?? 'Someone'} ${e.text}`), h('small', null, new Date(e.at).toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }))))) : h(Empty, null, 'Actions taken in this demo will appear here.'));

  const PAGES = { Today, Leave, Projects, Approvals, Activity };

  function App() {
    const [state, setState] = useState(() => { const s = read(KEY, null); return R.valid(s) ? s : R.seed(); });
    const [user, setUser] = useState(() => read(ME, null));
    const [page, setPage] = useState('Today');
    const [message, setMessage] = useState({ text: '', bad: false });
    useEffect(() => write(KEY, state), [state]);
    useEffect(() => write(ME, user), [user]);
    const me = R.person(user);
    const go = p => { setPage(p); setMessage({ text: '' }); };
    if (!me) return h(SignIn, { onPick: id => { setUser(id); go('Today'); } });
    const run = (action, done = '') => { try { setState(R.act(state, me.id, action)); setMessage({ text: done }); return true; } catch (e) { setMessage({ text: e.message, bad: true }); return false; } };
    const w = R.inbox(state, me.id), count = w.leave.length + w.projects.length;
    const tabs = Object.keys(PAGES).filter(p => p !== 'Approvals' || me.role !== 'staff');
    const current = tabs.includes(page) ? page : 'Today';
    return h(React.Fragment, null,
      h('header', null, h('h1', null, 'Staff Hub'),
        h('nav', null, tabs.map(t => h('button', { key: t, 'aria-current': t === current ? 'page' : undefined, onClick: () => go(t) }, t, t === 'Approvals' && count > 0 && h('b', null, count)))),
        h('div', { className: 'who' }, h('span', null, h('strong', null, me.name), h('small', null, me.department ?? 'Director')), h('button', { onClick: () => setUser(null) }, 'Switch person'))),
      h('p', { id: 'status', role: 'status', className: message.bad ? 'bad' : '' }, message.text),
      h('main', { key: `${me.id}-${current}` }, h(PAGES[current], { state, me, run, go })),
      h('footer', null, 'Demo with made-up people. Everything stays in this browser. ', h('button', { onClick: () => { if (confirm('Put the demo data back to the start?')) { setState(R.seed()); go('Today'); } } }, 'Reset demo')));
  }

  ReactDOM.createRoot(document.getElementById('root')).render(h(App));
})();
