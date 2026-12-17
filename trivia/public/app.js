// QuizHive web app: hosting, the trivia builder, the ready-made library,
// and the live screens for the host and for players' phones.

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const $note = document.getElementById('topbar-note');
const LETTERS = ['A', 'B', 'C', 'D'];
const TIMES = [10, 20, 30, 60];
const TOPICS = ['General Knowledge', 'Science', 'Geography', 'Sports', 'History', 'Movies', 'Music', 'Technology', 'Kenya'];
const XP_PER_LEVEL = 300;

// ---- tiny helpers -------------------------------------------------------

/** Builds an element. Text children are always text, never HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in el && key !== 'list') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

function show(...nodes) {
  $app.replaceChildren(...nodes);
}

let toastTimer;
function toast(message) {
  $toast.textContent = message;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 3200);
}

const store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or blocked: carry on without it */
    }
  },
  del(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status });
  return data;
}

function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  return `${n}${s}`;
}
const fmt = (n) => Number(n).toLocaleString();
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function setUrl(search) {
  history.replaceState(null, '', search ? `/${search}` : '/');
}

// ---- saved data ----------------------------------------------------------

const myTrivias = () => store.get('qh_my_trivias', []);
function saveMyTrivia(trivia) {
  const list = myTrivias().filter((t) => t.id !== trivia.id);
  list.unshift({ ...trivia, updatedAt: Date.now() });
  store.set('qh_my_trivias', list);
}
function deleteMyTrivia(id) {
  store.set('qh_my_trivias', myTrivias().filter((t) => t.id !== id));
}

function profile() {
  return store.get('qh_profile', { xp: 0, games: 0, awarded: [] });
}
function levelInfo(xp) {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp % XP_PER_LEVEL;
  return { level, into, pct: (into / XP_PER_LEVEL) * 100 };
}

let libraryCache = null;
async function loadLibrary() {
  if (!libraryCache) libraryCache = (await api('/api/library')).trivias;
  return libraryCache;
}

// ---- home -----------------------------------------------------------------

async function homeScreen() {
  stopLive();
  setUrl('');
  $note.textContent = '';
  const pinInput = h('input', {
    class: 'input huge',
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: 6,
    placeholder: 'Game PIN',
    'aria-label': 'Game PIN',
    onInput: (e) => (e.target.value = e.target.value.replace(/\D/g, '')),
    onKeydown: (e) => e.key === 'Enter' && go(),
  });
  const go = () => {
    const pin = pinInput.value.trim();
    if (pin.length !== 6) return toast('A game PIN has 6 digits.');
    joinScreen(pin);
  };

  const rejoin = h('div');
  const p = profile();
  const lvl = levelInfo(p.xp);

  show(
    h('div', { class: 'stack enter' },
      h('section', { class: 'hero' },
        h('div', { class: 'card yellow' },
          h('p', { class: 'eyebrow', style: 'color:#111' }, 'Live trivia for any room'),
          h('h1', {}, 'Ask. Answer. ', h('span', { class: 'mark', style: 'background:#fff' }, 'Climb.')),
          h('p', { style: 'font-size:18px;font-weight:600' },
            'Build your own trivia or pick a ready-made one. Players join on their phones with a PIN, link or QR code, race the clock, earn XP and fight for the top of the leaderboard.'),
          h('div', { class: 'row' },
            h('button', { class: 'btn big', onClick: createChoiceScreen }, 'Host a trivia'),
            h('button', { class: 'btn big ghost', onClick: libraryScreen }, 'Browse ready-made'),
          ),
        ),
        h('div', { class: 'card stack' },
          h('h2', {}, 'Join a game'),
          h('p', { class: 'muted' }, 'Type the 6-digit PIN on the host\'s screen, or scan their QR code.'),
          pinInput,
          h('button', { class: 'btn big wide yellow', onClick: go }, 'Enter'),
          p.games > 0 &&
            h('p', { class: 'small muted' }, `You're level ${lvl.level} with ${fmt(p.xp)} XP from ${plural(p.games, 'game')}.`),
        ),
      ),
      rejoin,
      h('section', { class: 'steps' },
        stepCard(1, 'Make it', 'Name your trivia, pick a topic, then write questions with 2 to 4 options each.'),
        stepCard(2, 'Invite', 'Share the game PIN, the link or the QR code. Everyone joins from their own phone.'),
        stepCard(3, 'Play', 'Fast right answers score more. Streaks add bonus points. Everyone earns XP at the end.'),
      ),
    ),
  );

  // Offer a way back into a game that's still running.
  for (const [key, label] of [['qh_host', 'hosting'], ['qh_player', 'playing']]) {
    const session = store.get(key);
    if (!session) continue;
    try {
      const info = await api(`/api/games/${session.pin}`);
      if (info.phase === 'final') {
        if (key === 'qh_host') store.del(key);
        continue;
      }
      rejoin.append(
        h('div', { class: 'card black row between enter' },
          h('div', { class: 'stack-sm' },
            h('p', { class: 'eyebrow', style: 'color:#ffd60a' }, `You were ${label}`),
            h('h3', {}, `${info.title} · PIN ${session.pin}`),
          ),
          h('div', { class: 'row' },
            h('button', { class: 'btn link', style: 'color:#fff', onClick: () => { store.del(key); homeScreen(); } }, 'Forget it'),
            h('button', {
              class: 'btn yellow',
              onClick: () => (key === 'qh_host' ? hostGame(session.pin, session.token) : playGame(session.pin, session.token)),
            }, 'Rejoin'),
          ),
        ),
      );
    } catch {
      store.del(key);
    }
  }
}

function stepCard(n, title, text) {
  return h('div', { class: 'card flat stack-sm' },
    h('div', { class: 'row' }, h('span', { class: 'step-num' }, n), h('h3', {}, title)),
    h('p', { class: 'muted' }, text),
  );
}

// ---- joining ----------------------------------------------------------------

async function joinScreen(pin) {
  stopLive();
  const saved = store.get('qh_player');
  if (saved?.pin === pin) return playGame(pin, saved.token);

  let info;
  try {
    info = await api(`/api/games/${pin}`);
  } catch (err) {
    toast(err.message);
    return homeScreen();
  }
  if (info.phase === 'final') {
    toast('That game has already finished.');
    return homeScreen();
  }
  setUrl(`?pin=${pin}`);
  const nameInput = h('input', {
    class: 'input huge',
    style: 'letter-spacing:0',
    maxLength: 20,
    placeholder: 'Nickname',
    'aria-label': 'Nickname',
    value: store.get('qh_last_name', ''),
    onKeydown: (e) => e.key === 'Enter' && join(),
  });
  const btn = h('button', { class: 'btn big wide yellow', onClick: () => join() }, 'Join game');
  async function join() {
    const name = nameInput.value.trim();
    if (!name) return toast('Type a nickname first.');
    btn.disabled = true;
    try {
      const res = await api(`/api/games/${pin}/join`, { method: 'POST', body: { name } });
      store.set('qh_last_name', res.name);
      store.set('qh_player', { pin, token: res.token, name: res.name });
      playGame(pin, res.token);
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
    }
  }
  show(
    h('div', { class: 'narrow stack enter', style: 'margin-top:6vh' },
      h('div', { class: 'card stack' },
        h('p', { class: 'eyebrow' }, `Game PIN ${pin}`),
        h('h2', {}, info.title),
        h('div', {}, h('span', { class: 'tag' }, info.topic)),
        h('p', { class: 'muted' }, 'Pick the name everyone will see on the leaderboard.'),
        nameInput,
        btn,
      ),
      h('button', { class: 'btn link', onClick: homeScreen }, 'Back'),
    ),
  );
  nameInput.focus();
}

// ---- creating -----------------------------------------------------------------

function createChoiceScreen() {
  stopLive();
  setUrl('');
  const draft = store.get('qh_draft');
  show(
    h('div', { class: 'stack enter' },
      h('div', { class: 'stack-sm' }, h('p', { class: 'eyebrow' }, 'Host a trivia'), h('h1', {}, 'How do you want to play?')),
      h('div', { class: 'choice-grid' },
        h('button', { class: 'card choice', onClick: () => wizard(newDraft(), 0) },
          h('span', { class: 'icon' }, '+'),
          h('h2', {}, 'Make my own'),
          h('p', { class: 'muted' }, 'We\'ll ask for the name and topic of your trivia, then you write your own questions and options.'),
        ),
        h('button', { class: 'card choice black', onClick: libraryScreen },
          h('span', { class: 'icon' }, '★'),
          h('h2', {}, 'Use a ready-made trivia'),
          h('p', { style: 'opacity:.75' }, 'Pick from trivias that already exist, plus any you\'ve saved before. Play as is or edit a copy.'),
        ),
      ),
      Boolean(draft?.questions?.length) &&
        h('div', { class: 'card flat row between' },
          h('div', { class: 'stack-sm' }, h('p', { class: 'eyebrow' }, 'Unfinished draft'), h('h3', {}, draft.title || 'Untitled trivia')),
          h('div', { class: 'row' },
            h('button', { class: 'btn link', onClick: () => { store.del('qh_draft'); createChoiceScreen(); } }, 'Discard'),
            h('button', { class: 'btn', onClick: () => editorScreen(draft) }, 'Keep editing'),
          ),
        ),
      h('button', { class: 'btn link', style: 'align-self:flex-start', onClick: homeScreen }, 'Back'),
    ),
  );
}

const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correct: null, time: 20 });
const newDraft = () => ({ id: uid(), title: '', topic: '', questions: [blankQuestion()] });

/** The guided questions: name first, then topic. */
function wizard(draft, step) {
  const steps = [
    { key: 'title', ask: 'What\'s the name of your trivia?', hint: 'Something your players will see on the big screen.', placeholder: 'e.g. Friday Night Brain Battle', max: 60 },
    { key: 'topic', ask: 'What\'s the topic of the trivia?', hint: 'Pick one or type your own.', placeholder: 'e.g. Science', max: 40 },
  ];
  const s = steps[step];
  const input = h('input', {
    class: 'input title',
    maxLength: s.max,
    placeholder: s.placeholder,
    value: draft[s.key],
    'aria-label': s.ask,
    onInput: (e) => (draft[s.key] = e.target.value),
    onKeydown: (e) => e.key === 'Enter' && next(),
  });
  function next() {
    draft[s.key] = input.value.trim();
    if (!draft[s.key]) return toast(step === 0 ? 'Give your trivia a name.' : 'Give your trivia a topic.');
    store.set('qh_draft', draft);
    if (step + 1 < steps.length) wizard(draft, step + 1);
    else editorScreen(draft);
  }
  show(
    h('div', { class: 'wizard enter' },
      h('div', { class: 'progress' }, [0, 1, 2].map((i) => h('span', { class: i <= step ? 'on' : '' }))),
      h('p', { class: 'eyebrow' }, `Step ${step + 1} of 3`),
      h('h1', {}, s.ask),
      h('p', { class: 'muted', style: 'font-size:18px' }, s.hint),
      input,
      s.key === 'topic' &&
        h('div', { class: 'chips' },
          TOPICS.map((t) => h('button', { class: 'chip', onClick: () => { input.value = t; draft.topic = t; next(); } }, t)),
        ),
      h('div', { class: 'row between' },
        h('button', { class: 'btn link', onClick: () => (step === 0 ? createChoiceScreen() : wizard(draft, step - 1)) }, 'Back'),
        h('button', { class: 'btn big yellow', onClick: next }, step + 1 < steps.length ? 'Next' : 'Next: questions'),
      ),
    ),
  );
  input.focus();
}

/** Returns the first problem with a trivia, or null if it's ready to host. */
function checkTrivia(t) {
  if (!t.title.trim()) return { message: 'Give your trivia a name.' };
  if (!t.topic.trim()) return { message: 'Give your trivia a topic.' };
  if (!t.questions.length) return { message: 'Add at least one question.' };
  for (const [i, q] of t.questions.entries()) {
    const n = i + 1;
    if (!q.text.trim()) return { index: i, message: `Question ${n} needs a question.` };
    if (q.options.some((o) => !o.trim())) return { index: i, message: `Fill in every option for question ${n}, or remove the empty ones.` };
    if (q.correct == null || q.correct >= q.options.length) return { index: i, message: `Tap the letter of the right answer for question ${n}.` };
  }
  return null;
}

function editorScreen(draft) {
  stopLive();
  const save = () => store.set('qh_draft', draft);
  const list = h('div', { class: 'stack' });
  const errorLine = h('p', { class: 'error-text' });

  function renderList() {
    list.replaceChildren(...draft.questions.map((q, i) => questionCard(q, i)));
  }

  function questionCard(q, i) {
    const card = h('div', { class: 'card qcard', 'data-q': i });
    const optRows = q.options.map((opt, oi) =>
      h('div', { class: `opt-row ${q.correct === oi ? 'correct' : ''}` },
        h('button', {
          class: 'letter-btn',
          title: 'Mark as the right answer',
          'aria-label': `Mark option ${LETTERS[oi]} as the right answer`,
          'aria-pressed': String(q.correct === oi),
          onClick: () => { q.correct = oi; save(); renderList(); },
        }, q.correct === oi ? '✓' : LETTERS[oi]),
        h('input', {
          class: 'input',
          maxLength: 80,
          placeholder: `Option ${LETTERS[oi]}`,
          value: opt,
          onInput: (e) => { q.options[oi] = e.target.value; save(); },
        }),
        q.options.length > 2
          ? h('button', {
              class: 'icon-btn',
              title: 'Remove option',
              'aria-label': `Remove option ${LETTERS[oi]}`,
              onClick: () => {
                q.options.splice(oi, 1);
                if (q.correct === oi) q.correct = null;
                else if (q.correct > oi) q.correct -= 1;
                save();
                renderList();
              },
            }, '×')
          : h('span'),
      ),
    );
    card.append(
      h('div', { class: 'row between' },
        h('h3', {}, `Question ${i + 1}`),
        h('div', { class: 'row' },
          h('select', {
            class: 'select',
            'aria-label': 'Time to answer',
            onChange: (e) => { q.time = Number(e.target.value); save(); },
          }, TIMES.map((t) => h('option', { value: t, selected: q.time === t }, `${t} sec`))),
          draft.questions.length > 1 &&
            h('button', { class: 'icon-btn', title: 'Delete question', 'aria-label': `Delete question ${i + 1}`, onClick: () => { draft.questions.splice(i, 1); save(); renderList(); } }, '🗑'),
        ),
      ),
      h('textarea', {
        class: 'textarea',
        maxLength: 200,
        rows: 2,
        placeholder: 'Type your question',
        value: q.text,
        onInput: (e) => { q.text = e.target.value; save(); },
      }),
      h('p', { class: 'small muted' }, 'Type the options, then tap the letter of the right one.'),
      ...optRows,
      q.options.length < 4
        ? h('button', { class: 'btn sm ghost', style: 'align-self:flex-start', onClick: () => { q.options.push(''); save(); renderList(); } }, '+ Add option')
        : '',
    );
    return card;
  }

  function validate() {
    document.querySelectorAll('.qcard.invalid').forEach((c) => c.classList.remove('invalid'));
    const problem = checkTrivia(draft);
    errorLine.textContent = problem ? problem.message : '';
    if (problem?.index != null) {
      const card = list.querySelector(`[data-q="${problem.index}"]`);
      card?.classList.add('invalid');
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return !problem;
  }

  const finalTrivia = () => ({
    id: draft.id,
    title: draft.title.trim(),
    topic: draft.topic.trim(),
    questions: draft.questions.map((q) => ({ text: q.text.trim(), options: q.options.map((o) => o.trim()), correct: q.correct, time: q.time })),
  });

  renderList();
  show(
    h('div', { class: 'stack enter' },
      h('div', { class: 'progress' }, [0, 1, 2].map(() => h('span', { class: 'on' }))),
      h('div', { class: 'card stack' },
        h('p', { class: 'eyebrow' }, 'Step 3 of 3 · Your questions'),
        h('div', { class: 'row', style: 'align-items:flex-end' },
          h('label', { class: 'field', style: 'flex:2;min-width:220px' }, 'Name',
            h('input', { class: 'input', maxLength: 60, value: draft.title, onInput: (e) => { draft.title = e.target.value; save(); } })),
          h('label', { class: 'field', style: 'flex:1;min-width:160px' }, 'Topic',
            h('input', { class: 'input', maxLength: 40, value: draft.topic, onInput: (e) => { draft.topic = e.target.value; save(); } })),
        ),
      ),
      list,
      h('button', {
        class: 'btn ghost big',
        onClick: () => {
          draft.questions.push(blankQuestion());
          save();
          renderList();
          list.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          list.lastElementChild?.querySelector('textarea')?.focus();
        },
      }, '+ Add question'),
      h('div', { class: 'editor-bar' },
        h('button', { class: 'btn link', onClick: createChoiceScreen }, 'Back'),
        errorLine,
        h('span', { class: 'spacer' }),
        h('span', { class: 'small muted' }, plural(draft.questions.length, 'question')),
        h('button', {
          class: 'btn ghost',
          onClick: () => {
            if (!validate()) return;
            saveMyTrivia(finalTrivia());
            toast('Saved to your trivias.');
          },
        }, 'Save'),
        h('button', {
          class: 'btn yellow',
          onClick: () => {
            if (!validate()) return;
            const t = finalTrivia();
            saveMyTrivia(t);
            store.del('qh_draft');
            hostTrivia(t);
          },
        }, 'Save & host'),
      ),
    ),
  );
}

// ---- ready-made library ------------------------------------------------------

async function libraryScreen() {
  stopLive();
  setUrl('');
  show(h('p', { class: 'muted' }, 'Loading trivias…'));
  let library = [];
  try {
    library = await loadLibrary();
  } catch (err) {
    toast(err.message);
  }
  const mine = myTrivias();
  const libCard = (t, own) =>
    h('button', { class: 'card lib-card', onClick: () => previewScreen(t, own) },
      h('div', {}, h('span', { class: 'tag' }, t.topic)),
      h('h3', {}, t.title),
      h('span', { class: 'spacer' }),
      h('p', { class: 'small muted' }, `${plural(t.questions.length, 'question')}${own ? ' · made by you' : ''}`),
    );
  show(
    h('div', { class: 'stack enter' },
      h('div', { class: 'row between' },
        h('div', { class: 'stack-sm' }, h('p', { class: 'eyebrow' }, 'Library'), h('h1', {}, 'Pick a trivia')),
        h('button', { class: 'btn', onClick: () => wizard(newDraft(), 0) }, '+ Make my own'),
      ),
      mine.length > 0 && h('h2', { class: 'mt' }, 'Your trivias'),
      mine.length > 0 && h('div', { class: 'lib-grid' }, mine.map((t) => libCard(t, true))),
      h('h2', { class: 'mt' }, 'Ready-made'),
      h('div', { class: 'lib-grid' }, library.map((t) => libCard(t, false))),
      h('button', { class: 'btn link', style: 'align-self:flex-start', onClick: homeScreen }, 'Back'),
    ),
  );
}

function previewScreen(trivia, own) {
  const copyForEditing = () => ({
    id: own ? trivia.id : uid(),
    title: own ? trivia.title : `${trivia.title} (my copy)`,
    topic: trivia.topic,
    questions: trivia.questions.map((q) => ({ ...q, options: [...q.options] })),
  });
  show(
    h('div', { class: 'stack enter' },
      h('div', { class: 'card yellow stack' },
        h('div', {}, h('span', { class: 'tag', style: 'background:#fff' }, trivia.topic)),
        h('h1', {}, trivia.title),
        h('p', { style: 'font-weight:700' }, plural(trivia.questions.length, 'question')),
        h('div', { class: 'row' },
          h('button', { class: 'btn big', onClick: () => hostTrivia(trivia) }, 'Host this trivia'),
          h('button', { class: 'btn big ghost', onClick: () => editorScreen(copyForEditing()) }, own ? 'Edit' : 'Edit a copy'),
          own &&
            h('button', {
              class: 'btn link',
              onClick: () => {
                if (!confirm(`Delete "${trivia.title}"?`)) return;
                deleteMyTrivia(trivia.id);
                libraryScreen();
              },
            }, 'Delete'),
        ),
      ),
      h('div', { class: 'card' },
        trivia.questions.map((q, i) =>
          h('div', { class: 'preview-q' },
            h('div', { class: 'row between' }, h('h3', {}, `${i + 1}. ${q.text}`), h('span', { class: 'small muted' }, `${q.time} sec`)),
            h('div', { class: 'preview-opts' },
              q.options.map((o, oi) => h('span', { class: oi === q.correct ? 'correct' : '' }, `${LETTERS[oi]}  ${o}`)),
            ),
          ),
        ),
      ),
      h('button', { class: 'btn link', style: 'align-self:flex-start', onClick: libraryScreen }, 'Back'),
    ),
  );
}

async function hostTrivia(trivia) {
  try {
    const { pin, hostToken } = await api('/api/games', {
      method: 'POST',
      body: { title: trivia.title, topic: trivia.topic, questions: trivia.questions },
    });
    store.set('qh_host', { pin, token: hostToken });
    store.set('qh_last_trivia', trivia);
    hostGame(pin, hostToken);
  } catch (err) {
    toast(err.message);
  }
}

// ---- live connection ------------------------------------------------------------

let live = null; // { es, offset, view, render }

function stopLive() {
  if (live) live.es.close();
  live = null;
}

function connect(pin, token, render, onGone) {
  stopLive();
  const es = new EventSource(`/api/games/${pin}/stream?token=${encodeURIComponent(token)}`);
  const session = { es, offset: 0, view: null, key: '' };
  live = session;
  es.onmessage = (e) => {
    if (live !== session) return;
    const view = JSON.parse(e.data);
    session.offset = view.serverNow - Date.now();
    session.view = view;
    render(view, session);
  };
  es.onerror = async () => {
    if (live !== session) return;
    // The browser retries by itself; only give up if the game is gone or we were refused.
    try {
      await api(`/api/games/${pin}`);
    } catch (err) {
      if (err.status === 404 && live === session) {
        stopLive();
        onGone();
      }
    }
  };
}

/** Says whether this view is a new screen (so it should animate in). */
function isNewScreen(session, view) {
  const key = `${view.phase}:${view.qIndex}`;
  const fresh = key !== session.key;
  session.key = key;
  return fresh;
}

const secondsLeft = (endsAt) => Math.max(0, Math.ceil((endsAt - (Date.now() + (live?.offset ?? 0))) / 1000));

// Keeps every countdown on screen ticking.
setInterval(() => {
  const view = live?.view;
  if (!view?.endsAt || view.phase !== 'question') return;
  const left = secondsLeft(view.endsAt);
  const msLeft = Math.max(0, view.endsAt - (Date.now() + live.offset));
  document.querySelectorAll('[data-timer]').forEach((el) => {
    el.textContent = left;
    el.classList.toggle('low', left <= 5);
  });
  document.querySelectorAll('[data-timebar]').forEach((el) => {
    el.style.width = `${(msLeft / (view.question.time * 1000)) * 100}%`;
  });
  if (left === 0) document.querySelectorAll('[data-answer]').forEach((b) => (b.disabled = true));
}, 200);

function timerEl(view) {
  const left = secondsLeft(view.endsAt);
  return h('div', { class: `timer ${left <= 5 ? 'low' : ''}`, 'data-timer': true, 'aria-label': 'Seconds left' }, left);
}
function timebarEl(view) {
  const pct = (Math.max(0, view.endsAt - (Date.now() + (live?.offset ?? 0))) / (view.question.time * 1000)) * 100;
  return h('div', { class: 'timebar' }, h('div', { 'data-timebar': true, style: `width:${pct}%` }));
}

// ---- host screens ----------------------------------------------------------------

async function joinBaseUrl() {
  const { hostname, origin } = location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    // Phones can't open "localhost", so point them at this computer's Wi-Fi address.
    try {
      const { lanUrls } = await api('/api/info');
      if (lanUrls?.length) return lanUrls[0];
    } catch {
      /* fall back to this address */
    }
  }
  return origin;
}

async function hostGame(pin, token) {
  setUrl('');
  const joinUrl = `${await joinBaseUrl()}/?pin=${pin}`;
  // Built once so the QR code doesn't reload every time someone joins.
  const joinPanel = h('div', { class: 'card join-panel' },
    h('p', { class: 'eyebrow' }, 'Join at'),
    h('div', { class: 'link-box' },
      h('code', {}, joinUrl.replace(/^https?:\/\//, '')),
      h('button', {
        class: 'btn sm yellow',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(joinUrl);
            toast('Link copied.');
          } catch {
            prompt('Copy this link', joinUrl);
          }
        },
      }, 'Copy'),
    ),
    h('div', {}, h('p', { class: 'eyebrow' }, 'Game PIN'), h('div', { class: 'pin' }, pin)),
    h('img', { class: 'qr', src: `/api/qr?data=${encodeURIComponent(joinUrl)}`, alt: `QR code to join game ${pin}` }),
    h('p', { class: 'small muted' }, 'Scan with a phone camera to join.'),
  );

  const act = async (action, body = {}) => {
    try {
      await api(`/api/games/${pin}/${action}`, { method: 'POST', body: { token, ...body } });
    } catch (err) {
      toast(err.message);
    }
  };

  const seen = new Set(); // players already shown, so only newcomers animate in
  connect(pin, token, (view, session) => {
    $note.textContent = `PIN ${pin}`;
    const fresh = isNewScreen(session, view);
    const screen = {
      lobby: () => hostLobby(view, joinPanel, act, seen),
      question: () => hostQuestion(view, act),
      reveal: () => hostReveal(view, act),
      final: () => hostFinal(view),
    }[view.phase]();
    if (fresh) screen.classList.add('enter');
    show(screen);
  }, () => {
    store.del('qh_host');
    toast('That game has ended.');
    homeScreen();
  });
}

function hostLobby(view, joinPanel, act, seen) {
  const players = view.players;
  return h('div', { class: 'lobby' },
    joinPanel,
    h('div', { class: 'stack' },
      h('div', { class: 'card stack' },
        h('div', { class: 'row between' },
          h('div', { class: 'stack-sm' },
            h('div', {}, h('span', { class: 'tag' }, view.topic)),
            h('h1', {}, view.title),
            h('p', { class: 'muted' }, plural(view.total, 'question')),
          ),
          h('div', { style: 'text-align:right' }, h('div', { class: 'count-badge' }, players.length), h('p', { class: 'small muted' }, players.length === 1 ? 'player' : 'players')),
        ),
      ),
      h('div', { class: 'card stack' },
        h('div', { class: 'row between' },
          h('h3', {}, 'Players'),
          players.length > 0 && h('p', { class: 'small muted' }, 'Tap a name to remove it.'),
        ),
        h('div', { class: 'players' },
          players.length === 0
            ? h('div', { class: 'empty' }, h('span', { class: 'dots' }, 'Waiting for players'))
            : players.map((p) =>
                h('button', {
                  class: `chip player-chip ${p.connected ? '' : 'offline'} ${seen.has(p.id) ? '' : 'pop'}`,
                  onAnimationend: () => seen.add(p.id),
                  title: p.connected ? 'Remove' : 'Offline · Remove',
                  onClick: () => confirm(`Remove ${p.name}?`) && act('kick', { playerId: p.id }),
                }, p.name),
              ),
        ),
      ),
      h('div', { class: 'row end' },
        h('button', { class: 'btn link', onClick: () => confirm('End this game for everyone?') && act('end') }, 'End game'),
        h('button', { class: 'btn big yellow', disabled: players.length === 0, onClick: () => act('start') }, 'Start game'),
      ),
    ),
  );
}

function optionTile(view, i, { counts, max } = {}) {
  const q = view.question;
  const revealed = q.correct != null;
  const cls = ['option', revealed && (i === q.correct ? 'correct' : 'dim')].filter(Boolean).join(' ');
  return h('div', { class: cls },
    counts && h('span', { class: 'bar', style: `width:${max ? (counts[i] / max) * 100 : 0}%` }),
    h('span', { class: 'letter' }, revealed && i === q.correct ? '✓' : LETTERS[i]),
    h('span', { class: 'opt-label' }, q.options[i]),
    counts && h('span', { class: 'opt-count' }, counts[i]),
  );
}

function hostQuestion(view, act) {
  const players = view.players.length;
  return h('div', {},
    h('div', { class: 'q-head' },
      h('div', { class: 'stack-sm' },
        h('p', { class: 'eyebrow' }, `Question ${view.qIndex + 1} of ${view.total}`),
        h('h3', {}, view.title),
      ),
      timerEl(view),
    ),
    h('div', { style: 'margin-top:14px' }, timebarEl(view)),
    h('div', { class: 'q-text' }, view.question.text),
    h('div', { class: 'options' }, view.question.options.map((_, i) => optionTile(view, i))),
    h('div', { class: 'q-foot' },
      h('div', { class: 'answered' }, h('b', {}, view.answered), ` of ${players} answered`),
      h('button', { class: 'btn ghost', onClick: () => act('reveal') }, 'Skip timer'),
    ),
  );
}

function boardRows(entries, { meId, showXp } = {}) {
  return h('div', { class: 'board' },
    h('div', { class: 'board-head' }, h('span', {}, '#'), h('span', {}, 'Player'), h('span', {}, showXp ? 'XP' : ''), h('span', { style: 'text-align:right' }, 'Points')),
    entries.map((e) =>
      h('div', { class: `board-row ${e.id === meId ? 'me' : ''}` },
        h('span', { class: 'rank' }, e.rank),
        h('span', {}, e.name, e.streak >= 2 && !showXp ? h('span', { class: 'small muted' }, `  ${e.streak} in a row`) : null),
        showXp ? h('span', { class: 'xp' }, `+${fmt(e.xp)} XP`) : h('span'),
        h('span', { class: 'pts' }, fmt(e.score)),
      ),
    ),
  );
}

function hostReveal(view, act) {
  const max = Math.max(1, ...view.counts);
  return h('div', { class: 'stack' },
    h('div', { class: 'q-head' },
      h('p', { class: 'eyebrow' }, `Question ${view.qIndex + 1} of ${view.total} · Answer`),
      h('button', { class: 'btn big yellow', onClick: () => act('next') }, view.isLast ? 'Final results' : 'Next question'),
    ),
    h('div', { class: 'q-text', style: 'padding:10px 0' }, view.question.text),
    h('div', { class: 'options' }, view.question.options.map((_, i) => optionTile(view, i, { counts: view.counts, max }))),
    h('div', { class: 'card stack mt' },
      h('h2', {}, 'Leaderboard'),
      view.leaderboard.length ? boardRows(view.leaderboard) : h('p', { class: 'muted' }, 'No players yet.'),
    ),
  );
}

function podium(board) {
  const top = [board[1], board[0], board[2]];
  const places = ['p2', 'p1', 'p3'];
  return h('div', { class: 'podium' },
    top.map((e, i) =>
      e
        ? h('div', { class: `podium-col ${places[i]} pop`, style: `animation-delay:${[0.3, 0.6, 0][i]}s` },
            h('div', { class: 'podium-name' }, e.name),
            h('div', { class: 'podium-block' },
              h('span', { class: 'place' }, ordinal(e.rank)),
              h('span', {}, `${fmt(e.score)} pts`),
              h('span', { class: 'small' }, `+${fmt(e.xp)} XP`),
            ),
          )
        : h('div'),
    ),
  );
}

function hostFinal(view) {
  const board = view.leaderboard;
  store.del('qh_host');
  const again = store.get('qh_last_trivia');
  return h('div', { class: 'stack' },
    h('div', { style: 'text-align:center' }, h('p', { class: 'eyebrow' }, view.title), h('h1', {}, 'Final results')),
    board.length ? podium(board) : h('p', { class: 'muted', style: 'text-align:center' }, 'Nobody played this time.'),
    board.length > 0 && h('div', { class: 'card stack' }, h('h2', {}, 'Leaderboard'), boardRows(board, { showXp: true })),
    h('div', { class: 'row end' },
      h('button', { class: 'btn ghost big', onClick: homeScreen }, 'Done'),
      again && h('button', { class: 'btn big yellow', onClick: () => hostTrivia(again) }, 'Host again'),
    ),
  );
}

// ---- player screens --------------------------------------------------------------

function playGame(pin, token) {
  setUrl(`?pin=${pin}`);
  let sending = false;

  const answer = async (choice) => {
    if (sending) return;
    sending = true;
    document.querySelectorAll('[data-answer]').forEach((b) => (b.disabled = true));
    try {
      await api(`/api/games/${pin}/answer`, { method: 'POST', body: { token, choice } });
    } catch (err) {
      toast(err.message);
    } finally {
      sending = false;
    }
  };

  connect(pin, token, (view, session) => {
    $note.textContent = view.me ? view.me.name : '';
    if (view.phase === 'kicked') {
      stopLive();
      store.del('qh_player');
      show(statusCard('👋', 'You were removed', 'The host took you out of this game.', h('button', { class: 'btn yellow', onClick: homeScreen }, 'Back home')));
      return;
    }
    const fresh = isNewScreen(session, view);
    const screen = {
      lobby: () => playerLobby(view),
      question: () => playerQuestion(view, answer),
      reveal: () => playerReveal(view),
      final: () => playerFinal(view),
    }[view.phase]();
    if (fresh) screen.classList.add('enter');
    show(screen);
  }, () => {
    store.del('qh_player');
    toast('That game has ended.');
    homeScreen();
  });
}

function statusCard(emoji, big, text, ...extra) {
  return h('div', { class: 'phone' },
    h('div', { class: 'card status' },
      emoji && h('div', { class: 'emoji' }, emoji),
      h('div', { class: 'big' }, big),
      text && h('p', { class: 'muted', style: 'font-size:18px' }, text),
      ...extra,
    ),
  );
}

function meBar(view) {
  return h('div', { class: 'me-bar' },
    h('span', {}, view.me.name),
    h('span', { class: 'small muted' }, view.qIndex > 0 || view.phase !== 'question' ? `${ordinal(view.me.rank)} place` : ''),
    h('span', { class: 'score' }, `${fmt(view.me.score)} pts`),
  );
}

function playerLobby(view) {
  return h('div', { class: 'phone' },
    h('div', { class: 'card yellow status' },
      h('p', { class: 'eyebrow', style: 'color:#111' }, 'You\'re in!'),
      h('div', { class: 'big' }, view.me.name),
      h('p', { style: 'font-weight:700' }, 'Look for your name on the host\'s screen.'),
    ),
    h('div', { class: 'card stack-sm', style: 'text-align:center' },
      h('h3', {}, view.title),
      h('div', {}, h('span', { class: 'tag' }, view.topic)),
      h('p', { class: 'muted' }, `${plural(view.total, 'question')} · ${plural(view.playerCount, 'player')} here`),
      h('p', { class: 'dots', style: 'font-weight:800;margin-top:8px' }, 'Waiting for the host to start'),
    ),
  );
}

function playerQuestion(view, answer) {
  const q = view.question;
  if (view.myAnswer != null) {
    return h('div', { class: 'phone' },
      meBar(view),
      h('div', { class: 'card status' },
        h('p', { class: 'eyebrow' }, 'Answer locked in'),
        h('div', { class: 'option', style: 'width:100%' }, h('span', { class: 'letter' }, LETTERS[view.myAnswer]), h('span', { class: 'opt-label' }, q.options[view.myAnswer])),
        h('p', { class: 'dots', style: 'font-weight:800' }, 'Waiting for everyone else'),
      ),
    );
  }
  const timeUp = secondsLeft(view.endsAt) === 0;
  return h('div', { class: 'phone' },
    meBar(view),
    h('div', { class: 'q-head' },
      h('p', { class: 'eyebrow' }, `Question ${view.qIndex + 1} of ${view.total}`),
      timerEl(view),
    ),
    timebarEl(view),
    h('div', { class: 'q-text' }, q.text),
    h('div', { class: 'options' },
      q.options.map((opt, i) =>
        h('button', { class: 'option', 'data-answer': true, disabled: timeUp, onClick: () => answer(i) },
          h('span', { class: 'letter' }, LETTERS[i]),
          h('span', { class: 'opt-label' }, opt),
        ),
      ),
    ),
  );
}

function playerReveal(view) {
  const r = view.result;
  const q = view.question;
  const head = !r.answered
    ? statusBlock('⏰', 'Time\'s up', 'You didn\'t answer this one.')
    : r.correct
      ? statusBlock('✓', 'Correct!', `+${fmt(r.points)} points${r.bonus ? ` · +${fmt(r.bonus)} streak bonus` : ''}`, true)
      : statusBlock('✗', 'Not quite', 'No points this time.');
  return h('div', { class: 'phone' },
    meBar(view),
    head,
    h('div', { class: 'card stack-sm' },
      h('p', { class: 'eyebrow' }, 'Right answer'),
      h('div', { class: 'option correct' }, h('span', { class: 'letter' }, '✓'), h('span', { class: 'opt-label' }, q.options[q.correct])),
    ),
    h('div', { class: 'card black status', style: 'padding:22px' },
      h('p', { class: 'eyebrow', style: 'color:#ffd60a' }, 'Your place'),
      h('div', { class: 'big' }, ordinal(view.me.rank)),
      h('p', {}, `${fmt(view.me.score)} points${view.me.streak >= 2 ? ` · ${view.me.streak} in a row` : ''}`),
    ),
  );
}

function statusBlock(icon, big, text, good = false) {
  return h('div', { class: `card status pop ${good ? 'yellow' : ''}` },
    h('div', { class: 'emoji', style: 'font-weight:900' }, icon),
    h('div', { class: 'big' }, big),
    h('p', { style: 'font-weight:700;font-size:18px' }, text),
  );
}

const xpBefore = {}; // game -> XP this phone had before that game's XP was added

function playerFinal(view) {
  store.del('qh_player');
  // Add this game's XP to the XP kept on this phone, once.
  const p = profile();
  const awardKey = `${view.pin}:${view.me.id}`;
  if (!p.awarded.includes(awardKey)) {
    xpBefore[awardKey] = p.xp;
    p.xp += view.me.xp;
    p.games += 1;
    p.awarded = [...p.awarded.slice(-50), awardKey];
    store.set('qh_profile', p);
  }
  const startXp = xpBefore[awardKey] ?? p.xp - view.me.xp;
  const lvl = levelInfo(p.xp);
  const levelledUp = levelInfo(startXp).level < lvl.level;
  const rank = view.me.rank;
  const medal = { 1: '🏆', 2: '🥈', 3: '🥉' }[rank] ?? '🎉';

  const bar = h('div', { style: `width:${levelledUp ? 0 : levelInfo(startXp).pct}%` });
  requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = `${lvl.pct}%`)));

  return h('div', { class: 'phone' },
    h('div', { class: `card status ${rank <= 3 ? 'yellow' : ''}` },
      h('div', { class: 'emoji' }, medal),
      h('p', { class: 'eyebrow', style: 'color:#111' }, 'You finished'),
      h('div', { class: 'big' }, ordinal(rank)),
      h('p', { style: 'font-weight:700;font-size:18px' }, `${fmt(view.me.score)} points · ${view.me.correct} of ${view.total} right`),
    ),
    h('div', { class: 'card stack', style: 'text-align:center;align-items:center' },
      h('p', { class: 'eyebrow' }, 'XP earned'),
      h('div', { class: 'xp-big' }, `+${fmt(view.me.xp)} XP`),
      levelledUp && h('span', { class: 'tag pop' }, `Level up! You're now level ${lvl.level}`),
      h('div', { class: 'levelbar' }, bar),
      h('p', { class: 'small muted' }, `Level ${lvl.level} · ${fmt(lvl.into)} / ${XP_PER_LEVEL} XP to level ${lvl.level + 1} · ${fmt(p.xp)} XP total`),
    ),
    h('div', { class: 'card stack' }, h('h2', {}, 'Leaderboard'), boardRows(view.leaderboard, { meId: view.me.id, showXp: true })),
    h('button', { class: 'btn big wide', onClick: homeScreen }, 'Done'),
  );
}

// ---- start -----------------------------------------------------------------------

document.querySelector('.logo').addEventListener('click', (e) => {
  e.preventDefault();
  homeScreen();
});

const startPin = new URLSearchParams(location.search).get('pin');
if (startPin && /^\d{6}$/.test(startPin)) joinScreen(startPin);
else homeScreen();
