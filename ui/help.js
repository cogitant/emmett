// Help, Emmett Pro, the policies and the questions at the first start.
const TERMS = 1; // Raise this when the terms or privacy policy change in a way that matters, so everyone is asked again.
const POLICIES = { privacy: 'Privacy policy', terms: 'Terms of service', refunds: 'Refund policy', cookies: 'Cookie policy', licences: 'Licences and credits' };

// Turns the simple marks in our own policy files into a page. Everything goes in as plain text.
function policyText(text) {
  const nodes = [];
  for (const line of text.split('\n').filter(Boolean)) {
    const [, mark = '', words] = line.match(/^(#+|-)? ?(.*)$/);
    if (mark === '-') {
      if (nodes.at(-1)?.tagName !== 'UL') nodes.push(el('ul'));
      nodes.at(-1).append(el('li', { textContent: words }));
    } else nodes.push(el({ '#': 'h2', '##': 'h3' }[mark] ?? 'p', { textContent: words }));
  }
  return nodes;
}
async function openPolicy(id) {
  const { text, missing } = await emmett.policy(id);
  const dialog = el('dialog', { onclose: () => dialog.remove(), ariaLabel: POLICIES[id], className: 'policy' });
  const words = el('div', { lang: 'en', tabIndex: 0 }, ...policyText(text));
  dialog.append(missing ? el('p', { className: 'note' }, 'Draft: the business details are not filled in yet.') : '', words, el('div', { className: 'actions' }, button('Close', 'primary', () => dialog.close())));
  document.body.append(dialog);
  dialog.showModal();
}
const policyButtons = (ids) => el('div', { className: 'actions' }, ...ids.map((id) => button(POLICIES[id], 'secondary', () => work(() => openPolicy(id)))));

const FEEDBACK = { problem: 'Something is not working', idea: 'An idea', other: 'Something else' };
async function feedbackDialog({ kind = 'problem', about = '' } = {}) {
  const { way, facts } = await emmett.feedbackWay();
  const choice = dropdown(about ? { market: 'A marketplace item' } : FEEDBACK, about ? 'market' : kind, () => {});
  const words = el('textarea', { rows: 6, maxLength: 5000, value: about ? `${about}: ` : '' });
  const include = el('input', { type: 'checkbox' });
  const write = () => [`[${choice.value}]`, words.value.trim(), ...(include.checked ? ['', ...facts] : [])].join('\n');
  openDialog(about || kind === 'problem' ? 'Report a problem' : 'Give feedback', [
    el('label', { className: 'field' }, 'What is it about?', choice),
    el('label', { className: 'field' }, 'Your message', words),
    el('label', { className: 'row check' }, include, el('span', { className: 'text' }, el('strong', {}, 'Include these details'), el('span', { className: 'muted', textContent: ` ${facts.join(', ')}` }))),
    el('p', { className: 'muted' }, { github: 'Your text is copied and GitHub opens. Paste it there. What you post on GitHub is public.', email: 'Your text is copied and your email app opens. Paste it there and send it.', file: 'There is no contact address yet, so your text is saved as a file on this computer.' }[way]),
    el('p', { className: 'muted' }, 'Nothing is sent until you send it yourself. Leave out passwords and private details.'),
  ], { github: 'Copy and open GitHub', email: 'Copy and open email', file: 'Save file' }[way], async () => {
    if (!words.value.trim()) return 'Write a message first.';
    if (await emmett.feedbackSend(write())) { say('Thank you. Your text is ready to send.'); buddy.show('done'); }
  });
}

function refresh() {
  return work(async () => { await refreshPill(); await show(current, true); say('Refreshed.'); });
}
function restart() {
  openDialog('Restart Emmett?', [el('p', {}, 'Emmett closes and opens again. A running timer stops. Your computer stays on.')], 'Restart', () => emmett.restart());
}

Object.assign(views, {
  async help() {
    const { details, version } = await emmett.business();
    const online = toggle(prefs.online === true, () => work(async () => { await setPref('online', online.checked); }));
    const line = (label, value) => el('div', { className: 'row' }, el('span', { className: 'muted' }, label), el('strong', { className: 'text right', textContent: value || t('Not filled in yet') }));
    return [...heading('Help', 'Get help, send feedback, and decide about your data.'),
      el('div', { className: 'rows' },
        row('Report a problem', 'You see the text before you send it', button('Report', 'secondary', () => work(() => feedbackDialog()))),
        row('Give feedback', 'Ideas are welcome too', button('Write', 'secondary', () => work(() => feedbackDialog({ kind: 'idea' })))),
        row('Refresh this app', 'Reads everything again. You can also press F5', button('Refresh', 'secondary', refresh)),
        row('Restart Emmett', 'Useful when something looks stuck', button('Restart', 'secondary', restart))),
      el('h2', {}, 'Your data'),
      el('div', { className: 'rows' },
        row('Allow online features', 'Reads the community shelf from GitHub and tests your internet in the PC checkup. No cookies or tracking', online),
        row('Save a copy of my data', 'Everything Emmett remembers, as one file. It includes your notes', button('Save', 'secondary', () => work(async () => { if (await emmett.dataSave()) say('Saved.'); }))),
        row('Delete all my data', 'Deletes settings, modes, notes, lists and favourites, also those left by Axolio and Poise. Undo information for earlier changes goes too. Files you saved, pictures you made and the browser extension stay. This cannot be undone',
          sure('Delete', 'Really delete everything?', () => work(async () => { if (!await emmett.dataDelete()) say('A mode could not be turned off, so nothing was deleted. Turn it off in Modes first.'); })))),
      el('p', { className: 'muted' }, 'Emmett has no accounts and sends no emails, so there is nothing to unsubscribe from.'),
      el('h2', {}, 'Policies'), policyButtons(Object.keys(POLICIES)), el('p', { className: 'muted' }, 'The policies are in English for now.'),
      el('h2', {}, 'Who makes Emmett'),
      el('div', { className: 'rows' }, line('Name', details.name), line('Address', [details.address, details.country].filter(Boolean).join(', ')), line('Email', details.email),
        details.registration ? line('Registration', details.registration) : null, line('Version', version))];
  },
  async pro() {
    const list = (items) => el('ul', {}, ...items.map((item) => el('li', {}, item)));
    return [...heading('Emmett Pro', 'Coming soon. It cannot be bought yet.'),
      el('div', { className: 'grid two' },
        el('section', { className: 'card' }, el('h3', {}, 'What we are thinking of'),
          list(['Modes that switch on by time or app', 'A history of your PC checkups', 'Planned cleanups that ask you first', 'Your setup on several computers']),
          el('p', { className: 'muted' }, 'These are ideas, not promises. They can change.')),
        el('section', { className: 'card' }, el('h3', {}, 'What you can count on'),
          list(['The full price with taxes, before you pay', 'No payment details asked for before that', 'No trial that turns into a payment without asking', 'Cancelling is as easy as subscribing']),
          policyButtons(['refunds']))),
      el('div', { className: 'actions top spaced' }, button('Suggest something for Pro', 'primary', () => work(() => feedbackDialog({ kind: 'idea' })))),
      el('div', { className: 'rows' }, row('Show Emmett Pro in the menu', 'You can always find it in Settings', toggle(prefs.proMenu, savePrefAnd('proMenu', drawNav))))];
  },
});

// Asked once. Nothing is ticked in advance, both answers about online features look the same, and Quit is always there.
function welcome() {
  const agree = el('input', { type: 'checkbox' });
  const age = el('input', { type: 'checkbox' });
  const online = (value) => el('input', { type: 'radio', name: 'online', value });
  const check = (box, label) => el('label', { className: 'row check' }, box, el('span', { className: 'text' }, label));
  const problem = el('p', { role: 'alert' });
  const form = el('form', {}, el('h2', { tabIndex: -1, autofocus: true }, 'Welcome to Emmett'),
    el('p', {}, 'Your data stays on this computer. Emmett uses no cookies, no tracking and no accounts.'),
    el('fieldset', { className: 'rows' }, el('legend', {}, 'May Emmett use online features?'),
      check(online('yes'), 'Yes, read the community shelf from GitHub and test my internet'), check(online('no'), 'No, stay offline')),
    el('div', { className: 'rows spaced' }, check(agree, 'I have read and accept the terms of service, and I have seen the privacy policy'),
      check(age, 'I am 16 or older, or my parent or guardian has agreed')),
    policyButtons(['terms', 'privacy', 'cookies']), problem,
    el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Continue'), el('button', { type: 'button', className: 'secondary', onclick: () => emmett.quit() }, 'Quit')));
  for (const node of form.querySelectorAll('.actions button.secondary')) node.type = 'button';
  const dialog = el('dialog', { ariaLabel: 'Welcome to Emmett', oncancel: (event) => event.preventDefault() }, form);
  // Pressing Escape twice closes any dialog, so it comes back until there is an answer.
  dialog.onclose = () => { if (prefs.agreed < TERMS) dialog.showModal(); else dialog.remove(); };
  form.onsubmit = (event) => {
    event.preventDefault();
    const answer = form.querySelector('[name=online]:checked')?.value;
    if (!answer || !agree.checked || !age.checked) { problem.textContent = t('Please answer all three points to continue.'); return; }
    work(async () => { await setPref('online', answer === 'yes'); await setPref('agreed', TERMS); dialog.close(); await show(current, true); });
  };
  document.body.append(dialog);
  dialog.showModal();
}

for (const [id, label, action] of [['refresh', 'Refresh', refresh], ['restart', 'Restart Emmett', restart]]) {
  const node = document.getElementById(id);
  Object.assign(node, { title: t(label), ariaLabel: t(label), onclick: action });
  node.append(icon(id));
}
addEventListener('keydown', (event) => {
  if ((event.key === 'F5' || (event.key === 'r' && (event.ctrlKey || event.metaKey))) && !document.querySelector('dialog[open]')) { event.preventDefault(); refresh(); }
});
