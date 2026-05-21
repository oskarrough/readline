/* =========================================================================
   shared editor model
   ========================================================================= */
function makeEditor(){
  return { text: '', cursor: 0, killring: [], lastKill: null, mark: null };
}
function wordLeft(s, i){
  if (i === 0) return 0;
  let j = i;
  while (j > 0 && /\W/.test(s[j-1])) j--;
  while (j > 0 && /\w/.test(s[j-1])) j--;
  return j;
}
function wordRight(s, i){
  const n = s.length;
  if (i >= n) return n;
  let j = i;
  while (j < n && /\W/.test(s[j])) j++;
  while (j < n && /\w/.test(s[j])) j++;
  return j;
}
function kill(ed, txt, contig){
  if (!txt) return;
  if (contig && ed.killring.length) ed.killring[0] = txt + ed.killring[0]; // simple: contiguous appends to most recent
  else ed.killring.unshift(txt);
  if (ed.killring.length > 12) ed.killring.length = 12;
}
function killAppend(ed, txt){ // for ctrl+k where successive kills append at the end
  if (!txt) return;
  if (ed.killring.length) ed.killring[0] += txt;
  else ed.killring.unshift(txt);
}

/* apply a readline command to an editor; returns { handled, label, contig } */
function applyKey(ed, e){
  const ctrl = e.ctrlKey, meta = e.altKey, k = e.key;
  const t = ed.text, c = ed.cursor;

  if (ctrl && !meta){
    const lc = k.toLowerCase();
    switch(lc){
      case 'a': ed.cursor = 0; return ok('C-a · beginning of line');
      case 'e': ed.cursor = t.length; return ok('C-e · end of line');
      case 'b': if (c>0) ed.cursor--; return ok('C-b · back char');
      case 'f': if (c<t.length) ed.cursor++; return ok('C-f · forward char');
      case 'd':
        if (c < t.length) ed.text = t.slice(0,c) + t.slice(c+1);
        return ok('C-d · delete char under cursor');
      case 'h':
        if (c > 0){ ed.text = t.slice(0,c-1) + t.slice(c); ed.cursor--; }
        return ok('C-h · backspace');
      case 'k':
        if (ed.lastKill === 'k') killAppend(ed, t.slice(c));
        else kill(ed, t.slice(c), false);
        ed.text = t.slice(0,c);
        ed.lastKill = 'k';
        return { handled:true, label:'C-k · kill to end of line', stickyKill:true };
      case 'u':
        if (ed.lastKill === 'u') ed.killring[0] = t.slice(0,c) + ed.killring[0];
        else kill(ed, t.slice(0,c), false);
        ed.text = t.slice(c); ed.cursor = 0;
        ed.lastKill = 'u';
        return { handled:true, label:'C-u · kill to beginning of line', stickyKill:true };
      case 'w': {
        const j = wordLeft(t, c);
        if (ed.lastKill === 'w') ed.killring[0] = t.slice(j,c) + ed.killring[0];
        else kill(ed, t.slice(j,c), false);
        ed.text = t.slice(0,j) + t.slice(c);
        ed.cursor = j; ed.lastKill = 'w';
        return { handled:true, label:'C-w · kill word backward (whitespace bound)', stickyKill:true };
      }
      case 'y': {
        if (ed.killring.length){
          const y = ed.killring[0];
          ed.text = t.slice(0,c) + y + t.slice(c);
          ed.cursor = c + y.length;
          return ok('C-y · yank — paste latest kill');
        }
        return ok('C-y · killring empty');
      }
      case 't': {
        if (c > 0){
          const i = c === t.length ? c-2 : c-1;
          if (i >= 0){
            const arr = t.split('');
            [arr[i], arr[i+1]] = [arr[i+1], arr[i]];
            ed.text = arr.join('');
            if (c < t.length) ed.cursor++;
          }
        }
        return ok('C-t · transpose chars');
      }
      case 'l': return ok('C-l · clears screen in a real terminal');
      case 'r': return ok('C-r · reverse-i-search (not simulated)');
      case 'c': return ok('C-c · would send SIGINT, abandons the line');
      case '/': case '_': return ok('C-_ · undo (try editing then this in a real shell)');
    }
  }
  if (meta && !ctrl){
    const lc = k.toLowerCase();
    switch(lc){
      case 'b': ed.cursor = wordLeft(t,c); return ok('M-b · back one word');
      case 'f': ed.cursor = wordRight(t,c); return ok('M-f · forward one word');
      case 'd': {
        const j = wordRight(t,c);
        if (ed.lastKill === 'Md') ed.killring[0] += t.slice(c,j);
        else kill(ed, t.slice(c,j), false);
        ed.text = t.slice(0,c) + t.slice(j);
        ed.lastKill = 'Md';
        return { handled:true, label:'M-d · kill word forward', stickyKill:true };
      }
      case 'backspace': {
        const j = wordLeft(t,c);
        if (ed.lastKill === 'Mbs') ed.killring[0] = t.slice(j,c) + ed.killring[0];
        else kill(ed, t.slice(j,c), false);
        ed.text = t.slice(0,j) + t.slice(c);
        ed.cursor = j; ed.lastKill = 'Mbs';
        return { handled:true, label:'M-Backspace · kill word backward', stickyKill:true };
      }
      case 'u': {
        const j = wordRight(t,c);
        ed.text = t.slice(0,c) + t.slice(c,j).toUpperCase() + t.slice(j);
        ed.cursor = j;
        return ok('M-u · uppercase word');
      }
      case 'l': {
        const j = wordRight(t,c);
        ed.text = t.slice(0,c) + t.slice(c,j).toLowerCase() + t.slice(j);
        ed.cursor = j;
        return ok('M-l · lowercase word');
      }
      case 'c': {
        const j = wordRight(t,c);
        const w = t.slice(c,j);
        let i = 0;
        while (i < w.length && !/\w/.test(w[i])) i++;
        const cap = w.slice(0,i) + (w[i]||'').toUpperCase() + w.slice(i+1).toLowerCase();
        ed.text = t.slice(0,c) + cap + t.slice(j);
        ed.cursor = j;
        return ok('M-c · capitalize word');
      }
      case 't': {
        // transpose words around cursor
        const start = wordLeft(t, c);
        const end1 = wordRight(t, start);
        const startNext = wordRight(t, end1);
        const endNext = wordRight(t, startNext);
        if (end1 > start && endNext > startNext){
          const w1 = t.slice(start, end1);
          const sep = t.slice(end1, startNext);
          const w2 = t.slice(startNext, endNext);
          ed.text = t.slice(0, start) + w2 + sep + w1 + t.slice(endNext);
          ed.cursor = endNext;
        }
        return ok('M-t · transpose words');
      }
      case '.': return ok('M-. · yank last arg of previous history command');
      case 'y': return ok('M-y · cycle through killring (after C-y)');
    }
  }

  // unmodified
  if (k === 'Backspace'){
    if (c > 0){ ed.text = t.slice(0,c-1) + t.slice(c); ed.cursor--; }
    return ok('Backspace');
  }
  if (k === 'Delete'){
    if (c < t.length) ed.text = t.slice(0,c) + t.slice(c+1);
    return ok('Delete');
  }
  if (k === 'ArrowLeft'){ if (c > 0) ed.cursor--; return ok('←'); }
  if (k === 'ArrowRight'){ if (c < t.length) ed.cursor++; return ok('→'); }
  if (k === 'Home'){ ed.cursor = 0; return ok('Home (= C-a)'); }
  if (k === 'End'){ ed.cursor = t.length; return ok('End (= C-e)'); }
  if (k.length === 1 && !ctrl && !meta){
    ed.text = t.slice(0,c) + k + t.slice(c);
    ed.cursor++;
    return ok('insert "' + (k === ' ' ? '·' : k) + '"');
  }

  return { handled:false };

  function ok(label){ return { handled:true, label, stickyKill:false }; }
}

/* render an editor into a `[data-before][caret][data-after]` term */
function renderEditor(ed, termEl){
  const before = termEl.querySelector('[data-before]');
  const after  = termEl.querySelector('[data-after]');
  before.textContent = ed.text.slice(0, ed.cursor);
  after.textContent  = ed.text.slice(ed.cursor);
}

/* =========================================================================
   global session counter
   ========================================================================= */
let sessionMoves = 0;
const sessionCountEl = document.getElementById('session-count');
function bumpSession(){ sessionMoves++; sessionCountEl.textContent = sessionMoves; }

/* =========================================================================
   tabs
   ========================================================================= */
const tabButtons = document.querySelectorAll('nav.tabs button[data-tab]');
const panels = {
  tutorial: document.getElementById('panel-tutorial'),
  playground: document.getElementById('panel-playground'),
  cheatsheet: document.getElementById('panel-cheatsheet'),
  challenge: document.getElementById('panel-challenge'),
};
let activeTab = 'tutorial';

function activateTab(name){
  if (!panels[name]) name = 'tutorial';
  activeTab = name;
  tabButtons.forEach(x => x.classList.toggle('active', x.dataset.tab === name));
  Object.entries(panels).forEach(([k,p]) => p.classList.toggle('active', k === name));
  // focus the right thing
  if (name === 'playground') document.querySelector('[data-play-term]').focus();
  if (name === 'challenge')  document.querySelector('[data-chal-term]').focus();
}

tabButtons.forEach(b => b.addEventListener('click', () => setRoute(b.dataset.tab)));

/* =========================================================================
   hash router  —  #tutorial/3 · #playground · #cheatsheet · #challenge/2
   ========================================================================= */
function parseHash(){
  const raw = location.hash.replace(/^#\/?/, '');           // tolerate #foo and #/foo
  const [tab, stepStr] = raw.split('/');
  const step = parseInt(stepStr, 10);
  return { tab: tab || 'tutorial', step: Number.isFinite(step) ? step : null };
}

// write the URL; the hashchange listener (or the fallback below) applies it
function setRoute(tab, step){
  const hash = '#' + tab + (step ? '/' + step : '');
  if (location.hash === hash) applyRoute();   // no hashchange will fire — apply directly
  else location.hash = hash;                  // triggers hashchange → applyRoute
}

// read the URL and move the app to match it
function applyRoute(){
  const { tab, step } = parseHash();
  activateTab(tab);
  if (tab === 'tutorial' && step != null){
    const i = Math.min(Math.max(step - 1, 0), lessons.length - 1);
    if (i !== lessonIdx){ lessonIdx = i; loadLesson(); }
  }
  if (tab === 'challenge' && step != null){
    const i = Math.min(Math.max(step - 1, 0), challenges.length - 1);
    if (i !== chalState.idx){ chalState.idx = i; loadChallenge(); }
  }
}

window.addEventListener('hashchange', applyRoute);

/* =========================================================================
   tutorial
   ========================================================================= */
const lessons = [
  {
    title: 'The shape of it',
    body: `
      <p>Think of it as <em>Emacs for a single line of text</em>.</p>
      <p>The keys are GNU <b class="amber">readline</b>'s. It's a library, not a shell feature — bash, psql, gdb, the python REPL, node's old REPL, and a hundred other tools link against it. Learning these once buys you fluency everywhere. You're already leaning on it every time you tab-complete a filename or nudge the cursor in a prompt; it's just invisible.</p>
      <p>Default mode is <em>emacs</em>. The mental model is small once you see it:</p>
      <ul class="muted">
        <li><span class="kbd">Ctrl</span> moves and edits <em>by character</em></li>
        <li><span class="kbd">Alt</span> (a.k.a. <span class="kbd">Meta</span>) moves and edits <em>by word</em></li>
        <li>Anything that <em>deletes</em> a meaningful chunk feeds the <b class="amber">killring</b>, which <span class="kbd">Ctrl+Y</span> yanks back</li>
      </ul>
      <div class="aside">There's a vi mode too — <code>set -o vi</code> in bash, or <code>set editing-mode vi</code> in <code>~/.inputrc</code>. But the emacs keys are the default everywhere, so that's what we'll learn.</div>
    `,
    seed: 'echo hello, readline',
    cursorAt: 'end',
    try: { keys: 'just read', kind: 'none' },
  },
  {
    title: 'The endpoints',
    body: `
      <p>Two keys, used constantly. <span class="kbd amber">Ctrl+A</span> snaps the caret to the start of the line. <span class="kbd amber">Ctrl+E</span> snaps it to the end.</p>
      <div class="aside">Mnemonic: <em>A</em> for the alpha of the line, <em>E</em> for the end. Easy.</div>
    `,
    seed: 'git commit -m "the bug is finally dead"',
    cursorAt: 'middle',
    try: { keys: ['Control+a', 'Control+e'], kind: 'sequence', goalLabel: 'press Ctrl+A then Ctrl+E' },
  },
  {
    title: 'Character steps',
    body: `
      <p>Same family, smaller granularity: <span class="kbd amber">Ctrl+B</span> back one character, <span class="kbd amber">Ctrl+F</span> forward one. These are the literal arrow keys without leaving home row — most people just keep using the arrow keys, which is fine.</p>
      <p>Backspace is what you'd expect. <span class="kbd">Ctrl+D</span> deletes the character <em>under</em> the cursor (and, famously, exits a shell when the line is empty).</p>
    `,
    seed: 'cat /etc/hosts',
    cursorAt: 'middle',
    try: { keys: ['Control+b', 'Control+f', 'Control+d'], kind: 'any', goalLabel: 'Ctrl+B, Ctrl+F, Ctrl+D' },
  },
  {
    title: 'Word steps — meet Meta',
    body: `
      <p>Now the <span class="kbd">Alt</span> key — readline calls it <em>Meta</em>. The same letters that meant "character" with Ctrl now mean "word":</p>
      <p><span class="kbd amber">Alt+B</span> back one word, <span class="kbd amber">Alt+F</span> forward one word.</p>
      <div class="aside">Over SSH or in tmux, Alt sometimes arrives as <span class="kbd">Esc</span> then the letter. If <span class="kbd">Alt+B</span> does nothing, try tapping <span class="kbd">Esc</span> first, then <span class="kbd">B</span>.</div>
    `,
    seed: 'rsync -av --delete /src/ user@host:/dst/',
    cursorAt: 'end',
    try: { keys: ['Alt+b', 'Alt+f'], kind: 'any', goalLabel: 'Alt+B / Alt+F to hop words' },
  },
  {
    title: 'Killing — the small ones',
    body: `
      <p>Now the good part. <em>Killing</em> in readline-speak means deleting into a stash — the <b class="amber">killring</b> — from which you can paste with <span class="kbd amber">Ctrl+Y</span>.</p>
      <p><span class="kbd amber">Ctrl+W</span> kills the word behind the cursor (whitespace boundary — handy for paths).<br>
      <span class="kbd amber">Alt+Backspace</span> kills the word behind the cursor (word-character boundary — more surgical).<br>
      <span class="kbd amber">Alt+D</span> kills the word in <em>front</em> of the cursor.</p>
      <div class="aside">Watch the killring panel update as you try these. Successive kills in a row append to a single entry — that's intentional.</div>
    `,
    seed: 'docker run --rm -it ubuntu:22.04 bash',
    cursorAt: 'end',
    try: { keys: ['Control+w', 'Alt+d', 'Alt+Backspace'], kind: 'any-with-yank', goalLabel: 'kill a word (any of C-w, M-d, M-Backspace)' },
  },
  {
    title: 'Killing — the big ones',
    body: `
      <p>Two more, the line-eaters:</p>
      <p><span class="kbd amber">Ctrl+K</span> kills from the cursor to the <em>end</em> of the line. K for "kill the rest."<br>
      <span class="kbd amber">Ctrl+U</span> kills from the cursor to the <em>beginning</em> of the line. <em>Especially</em> useful when you've mistyped a long command and want a clean slate — go to end (or stay there), press <span class="kbd">Ctrl+U</span>, retype.</p>
      <div class="aside">In some terminals, <span class="kbd">Ctrl+U</span> is the OS-level "kill line" too, so it works even before readline gets the keystroke — that's why it survives places that don't have readline at all.</div>
    `,
    seed: 'sudo apt install vim emacs nano micro neovim',
    cursorAt: 'middle',
    try: { keys: ['Control+k', 'Control+u'], kind: 'any', goalLabel: 'kill with Ctrl+K or Ctrl+U' },
  },
  {
    title: 'Yanking — the killring pays out',
    body: `
      <p>Kill something. Now <span class="kbd amber">Ctrl+Y</span> pastes the most recent kill at the cursor.</p>
      <p>The classic move is: I'm typing a command, realize I need to do something else first, <span class="kbd">Ctrl+U</span> to stash the line, run my errand, <span class="kbd">Ctrl+Y</span> to restore it. The killring is a tiny working memory.</p>
      <p>After a <span class="kbd">Ctrl+Y</span>, <span class="kbd amber">Alt+Y</span> rotates through older entries.</p>
    `,
    seed: 'kubectl logs -n production api-server-7b9c',
    cursorAt: 'end',
    try: { keys: ['Control+w', 'Control+y'], kind: 'sequence', goalLabel: 'kill a word (C-w), then yank it back (C-y)' },
  },
  {
    title: 'Transpose and case',
    body: `
      <p>The grace notes.</p>
      <p><span class="kbd amber">Ctrl+T</span> swaps the two characters around the cursor — for the moment you type <code>teh</code> and realize. Move onto the <code>h</code>, hit <span class="kbd">Ctrl+T</span>.</p>
      <p><span class="kbd amber">Alt+T</span> swaps the two words around the cursor.</p>
      <p><span class="kbd amber">Alt+U</span> / <span class="kbd amber">Alt+L</span> / <span class="kbd amber">Alt+C</span> uppercase, lowercase, capitalize the word in front of the cursor.</p>
    `,
    seed: 'teh quick brown fox',
    cursorAt: 'middle',
    try: { keys: ['Control+t', 'Alt+u', 'Alt+l', 'Alt+c'], kind: 'any', goalLabel: 'C-t, M-u, M-l, M-c' },
  },
  {
    title: 'History, beyond the up arrow',
    body: `
      <p>Not simulated here, but essential in real terminals:</p>
      <p><span class="kbd amber">Ctrl+R</span> opens a <em>reverse incremental search</em> through your history — start typing, it finds the most recent match, press <span class="kbd">Ctrl+R</span> again for the next-older one. <span class="kbd">Enter</span> accepts, <span class="kbd">Esc</span> or <span class="kbd">Ctrl+G</span> cancels.</p>
      <p><span class="kbd amber">Alt+.</span> inserts the last argument of the previous command. Run <code>ls /some/long/path</code>, then type <code>cd </code> and tap <span class="kbd">Alt+.</span> — the path appears. Tap it again, you get the previous command's last arg, and so on.</p>
      <p><span class="kbd amber">Ctrl+P</span> / <span class="kbd amber">Ctrl+N</span> are previous / next history — the same as Up / Down.</p>
      <div class="aside"><span class="kbd">Ctrl+S</span> would do <em>forward</em> incremental search, but most terminals eat that key for XOFF flow control. <code>stty -ixon</code> in your shell rc releases it.</div>
    `,
    seed: '',
    cursorAt: 'end',
    try: { keys: 'just read', kind: 'none' },
  },
  {
    title: 'You\'re done — what to do now',
    body: `
      <p>The whole table is in the cheatsheet tab. The playground has a live killring you can prod. The challenge tab grades you against specific targets — try it.</p>
      <div class="aside">The best way to internalize these is to <em>refuse to use the arrow keys for a week</em>. You will be slow for two days. Then suddenly faster than you were.</div>
      <p>A bit of history: Brian Fox wrote readline in 1988 to make bash POSIX-compliant, and it split into its own library in 1994. Chet Ramey has maintained both bash and readline as a sole, unpaid volunteer ever since — you've been leaning on his work this whole time.</p>
      <p class="muted">A last note. The keys live in <code>~/.inputrc</code>; edit it, then <span class="kbd">Ctrl+X Ctrl+R</span> reloads it live — no relaunch. <code>bind -p</code> dumps the current map; the manual is <code>man 3 readline</code>. Bend them to your taste.</p>
    `,
    seed: '',
    cursorAt: 'end',
    try: { keys: 'just read', kind: 'none' },
  },
];

const tutEditor = makeEditor();
let lessonIdx = 0;
const lessonDone = new Array(lessons.length).fill(false);

const lessonIndexEl = document.getElementById('lesson-index');
const lessonTitleEl = document.getElementById('lesson-title');
const lessonChapterEl = document.getElementById('lesson-chapter');
const lessonContentEl = document.getElementById('lesson-content');
const lessonTryEl = document.getElementById('lesson-try-keys');
const lessonStatusEl = document.getElementById('lesson-status');
const lessonProgressEl = document.getElementById('lesson-progress');
const lessonProgressTextEl = document.getElementById('lesson-progress-text');
const lessonTotalEl = document.getElementById('lesson-total');
const tutTerm = document.querySelector('[data-tut-term]');

function buildLessonIndex(){
  lessonIndexEl.innerHTML = '';
  lessons.forEach((l, i) => {
    const li = document.createElement('li');
    li.dataset.idx = i;
    li.innerHTML = `<span class="num">${String(i+1).padStart(2,'0')}</span><span>${l.title}</span><span class="check"></span>`;
    li.addEventListener('click', () => setRoute('tutorial', i+1));
    lessonIndexEl.appendChild(li);
  });
  lessonTotalEl.textContent = lessons.length;
}

function updateLessonIndex(){
  Array.from(lessonIndexEl.children).forEach((li, i) => {
    li.classList.toggle('current', i === lessonIdx);
    li.classList.toggle('done', lessonDone[i]);
    li.querySelector('.check').textContent = lessonDone[i] ? '✓' : '';
  });
  const done = lessonDone.filter(Boolean).length;
  lessonProgressEl.style.width = ((done / lessons.length) * 100).toFixed(1) + '%';
  lessonProgressTextEl.textContent = `${done} / ${lessons.length}`;
}

function loadLesson(){
  const L = lessons[lessonIdx];
  lessonChapterEl.innerHTML = `Lesson <b>${lessonIdx+1}</b> of <b>${lessons.length}</b>`;
  lessonTitleEl.textContent = L.title;
  lessonContentEl.innerHTML = L.body;

  // seed editor
  tutEditor.text = L.seed || '';
  if (L.cursorAt === 'end') tutEditor.cursor = tutEditor.text.length;
  else if (L.cursorAt === 'middle') tutEditor.cursor = Math.floor(tutEditor.text.length/2);
  else if (typeof L.cursorAt === 'number') tutEditor.cursor = L.cursorAt;
  else tutEditor.cursor = 0;
  tutEditor.killring = []; tutEditor.lastKill = null;
  renderEditor(tutEditor, tutTerm);

  // try-keys area
  if (L.try.kind === 'none'){
    lessonTryEl.textContent = '';
    lessonStatusEl.textContent = '(no key drill — read on)';
    lessonDone[lessonIdx] = true; // reading-only lessons auto-complete
  } else {
    lessonTryEl.innerHTML = renderTryKeys(L.try);
    lessonStatusEl.textContent = lessonDone[lessonIdx] ? '✓ done' : '';
  }
  updateLessonIndex();

  // nav buttons
  document.getElementById('lesson-prev').disabled = lessonIdx === 0;
  document.getElementById('lesson-next').textContent = lessonIdx === lessons.length-1 ? 'finish ✓' : 'next →';
}

function renderTryKeys(t){
  if (typeof t.keys === 'string') return `<span class="faint">${t.keys}</span>`;
  const seq = t.kind === 'sequence';
  const join = seq ? ' then ' : ' / ';
  return `<span class="faint">${t.goalLabel || ''}</span>`;
}

function lessonKeyMatches(L, e){
  if (L.try.kind === 'none') return false;
  const tag = keyTag(e);
  if (L.try.kind === 'sequence'){
    L.try._seqIdx = L.try._seqIdx || 0;
    if (tag === normalizeTag(L.try.keys[L.try._seqIdx])){
      L.try._seqIdx++;
      if (L.try._seqIdx === L.try.keys.length){ L.try._seqIdx = 0; return true; }
    } else if (tag === normalizeTag(L.try.keys[0])){
      L.try._seqIdx = 1;
    } else {
      L.try._seqIdx = 0;
    }
    return false;
  }
  if (L.try.kind === 'any' || L.try.kind === 'any-with-yank'){
    const set = L.try.keys.map(normalizeTag);
    return set.includes(tag);
  }
  return false;
}

function keyTag(e){
  const parts = [];
  if (e.ctrlKey) parts.push('Control');
  if (e.altKey) parts.push('Alt');
  parts.push(e.key);
  return parts.join('+').toLowerCase();
}
function normalizeTag(s){
  return s.toLowerCase();
}

document.getElementById('lesson-prev').addEventListener('click', () => {
  if (lessonIdx > 0) setRoute('tutorial', lessonIdx);      // lessonIdx is 0-based → prev = lessonIdx
});
document.getElementById('lesson-next').addEventListener('click', () => {
  if (lessonIdx < lessons.length-1) setRoute('tutorial', lessonIdx+2);
  else { lessonDone[lessonIdx] = true; updateLessonIndex(); }
});

/* tutorial key handling — only when its panel is active */
tutTerm.addEventListener('click', () => tutTerm.focus());
tutTerm.tabIndex = 0;
document.addEventListener('keydown', e => {
  if (activeTab !== 'tutorial') return;
  // never steal browser shortcuts that aren't ours
  if (e.metaKey) return; // leave cmd alone (mac browser shortcuts)
  const res = applyKey(tutEditor, e);
  if (res.handled){
    e.preventDefault();
    bumpSession();
    renderEditor(tutEditor, tutTerm);
    if (!res.stickyKill) tutEditor.lastKill = null;
    // lesson completion?
    const L = lessons[lessonIdx];
    if (L.try.kind !== 'none' && lessonKeyMatches(L, e)){
      lessonDone[lessonIdx] = true;
      lessonStatusEl.textContent = '✓ done';
      lessonStatusEl.className = 'green';
      updateLessonIndex();
    }
  }
});

buildLessonIndex();
loadLesson();

/* =========================================================================
   playground
   ========================================================================= */
const playEditor = makeEditor();
const playTerm = document.querySelector('[data-play-term]');
const playLastKey = document.getElementById('play-last-key');
const playKR = document.getElementById('play-killring');
const krCount = document.getElementById('kr-count');

function renderPlay(){
  renderEditor(playEditor, playTerm);
  krCount.textContent = playEditor.killring.length;
  if (!playEditor.killring.length){
    playKR.className = 'empty';
    playKR.textContent = 'empty';
  } else {
    playKR.className = '';
    playKR.innerHTML = '<ol>' + playEditor.killring.map(s =>
      `<li><code>${escapeHtml(s).replace(/ /g,'·')}</code></li>`).join('') + '</ol>';
  }
}
function escapeHtml(s){ return s.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]); }

playTerm.addEventListener('click', () => playTerm.focus());
document.addEventListener('keydown', e => {
  if (activeTab !== 'playground') return;
  if (e.metaKey) return;
  const res = applyKey(playEditor, e);
  if (res.handled){
    e.preventDefault();
    bumpSession();
    if (!res.stickyKill) playEditor.lastKill = null;
    playLastKey.innerHTML = '<b>' + res.label + '</b>';
    renderPlay();
  }
});

document.getElementById('play-focus').addEventListener('click', () => playTerm.focus());
document.getElementById('play-seed').addEventListener('click', () => {
  playEditor.text = 'git commit -m "wip: refactor the readline trainer and clean up notes"';
  playEditor.cursor = playEditor.text.length;
  playEditor.killring = []; playEditor.lastKill = null;
  renderPlay(); playTerm.focus();
});
document.getElementById('play-clear').addEventListener('click', () => {
  playEditor.text = ''; playEditor.cursor = 0; playEditor.killring = []; playEditor.lastKill = null;
  renderPlay(); playTerm.focus();
});

renderPlay();

/* =========================================================================
   cheatsheet
   ========================================================================= */
const cheat = [
  ['Cursor motion', [
    ['Beginning / end of line', 'C-a · C-e'],
    ['Back / forward one char', 'C-b · C-f'],
    ['Back / forward one word', 'M-b · M-f'],
    ['Clear screen', 'C-l'],
  ]],
  ['Deleting (fills killring)', [
    ['Backspace · delete char', 'C-h · C-d'],
    ['Kill word backward (ws bound)', 'C-w'],
    ['Kill word backward (word chars)', 'M-Backspace'],
    ['Kill word forward', 'M-d'],
    ['Kill to end of line', 'C-k'],
    ['Kill to start of line', 'C-u'],
  ]],
  ['Yank & undo', [
    ['Yank last kill', 'C-y'],
    ['Cycle through killring after yank', 'M-y'],
    ['Undo (varies by terminal)', 'C-_  /  C-/'],
  ]],
  ['Case & transposition', [
    ['Transpose chars around cursor', 'C-t'],
    ['Transpose words around cursor', 'M-t'],
    ['Uppercase / lowercase next word', 'M-u · M-l'],
    ['Capitalize next word', 'M-c'],
  ]],
  ['History', [
    ['Previous / next history', 'C-p · C-n'],
    ['Reverse incremental search', 'C-r'],
    ['Forward search (may need stty -ixon)', 'C-s'],
    ['Yank last arg of previous command', 'M-.'],
    ['!! · history expansion: last command', '!!'],
    ['!$ · last arg of last command', '!$'],
  ]],
  ['Process control (not readline strictly, but learned together)', [
    ['SIGINT — abandon current line', 'C-c'],
    ['EOF — exit shell on empty line', 'C-d'],
    ['Suspend foreground job', 'C-z'],
    ['Pause / resume terminal output', 'C-s · C-q'],
  ]],
];
const cheatGrid = document.getElementById('cheat-grid');
cheat.forEach(([title, rows]) => {
  const sec = document.createElement('section');
  sec.innerHTML = `<h3>${title}</h3>` + rows.map(([d,k]) =>
    `<div class="crow"><span class="desc">${d}</span><span class="keys">${k.split('·').map(p =>
      `<span class="kbd">${p.trim()}</span>`).join(' ')}</span></div>`).join('');
  cheatGrid.appendChild(sec);
});

/* =========================================================================
   challenge
   ========================================================================= */
const challenges = [
  { title: 'Snap to start, then to end',
    instr: 'Without using the arrow keys, move the cursor first to the beginning of the line, then back to the end.',
    start: 'echo "the cursor is in the middle"', cursorAt: 14,
    target: 'echo "the cursor is in the middle"', checkCursorEnd: true,
    needs: ['Control+a', 'Control+e'], hint: 'C-a then C-e.' },

  { title: 'Kill the trailing word',
    instr: 'Cursor sits at the end. Remove " world" in a single stroke.',
    start: 'echo hello world', cursorAt: 16, target: 'echo hello',
    needs: ['Control+w'], hint: 'C-w kills the word behind the cursor.' },

  { title: 'Strip the prefix',
    instr: 'Cursor at the start. Remove "sudo " (the word and its trailing space) using a single stroke.',
    start: 'sudo apt install vim', cursorAt: 0, target: 'apt install vim',
    needs: ['Alt+d'], hint: 'M-d kills the word in front.' },

  { title: 'Salvage a long line',
    instr: 'Kill the whole line from the cursor (which is at the end), then yank it right back where it was. The text must be identical.',
    start: 'docker run --rm -it ubuntu:22.04 bash', cursorAt: 38,
    target: 'docker run --rm -it ubuntu:22.04 bash',
    needs: ['Control+u', 'Control+y'], orderMatters: true,
    hint: 'C-u to kill backwards to start, C-y to paste it back.' },

  { title: 'Fix a transposition',
    instr: 'Cursor is between the "e" and "h" of "teh". Swap them so the line reads "the quick brown fox".',
    start: 'teh quick brown fox', cursorAt: 2, target: 'the quick brown fox',
    needs: ['Control+t'], hint: 'C-t — the typo fix.' },

  { title: 'Capitalize the right word',
    instr: 'Cursor is at the start of "readline". Capitalize it to "Readline" (and only it).',
    start: 'man readline is your friend', cursorAt: 4, target: 'man Readline is your friend',
    needs: ['Alt+c'], hint: 'M-c capitalizes the word in front of the cursor.' },

  { title: 'Walk by word',
    instr: 'Move forward by exactly two words from where the cursor is now. (No editing — just position.)',
    start: 'rsync -av --delete src/ dst/', cursorAt: 6,
    target: 'rsync -av --delete src/ dst/',
    targetCursor: 18,
    needs: ['Alt+f', 'Alt+f'], hint: 'M-f, M-f.' },
];

const chalState = { idx: 0, score: 0, editor: makeEditor(), used: [], won: false };
const chalTerm = document.querySelector('[data-chal-term]');
const chalTitleEl = document.getElementById('chal-title');
const chalInstrEl = document.getElementById('chal-instr');
const chalTargetEl = document.getElementById('chal-target-text');
const chalIdxEl = document.getElementById('chal-idx');
const chalTotalEl = document.getElementById('chal-total');
const chalScoreEl = document.getElementById('chal-score');
const chalFeedback = document.getElementById('chal-feedback');

function loadChallenge(){
  const C = challenges[chalState.idx];
  chalState.editor.text = C.start;
  chalState.editor.cursor = C.cursorAt;
  chalState.editor.killring = [];
  chalState.editor.lastKill = null;
  chalState.used = [];
  chalState.won = false;
  chalTitleEl.textContent = (chalState.idx+1) + '. ' + C.title;
  chalInstrEl.textContent = C.instr;
  chalTargetEl.textContent = '"' + C.target + '"' + (C.targetCursor!==undefined ? '   ↪ cursor at col ' + C.targetCursor : (C.checkCursorEnd ? '   ↪ cursor at end' : ''));
  chalIdxEl.textContent = chalState.idx+1;
  chalTotalEl.textContent = challenges.length;
  chalScoreEl.textContent = chalState.score;
  chalFeedback.textContent = '';
  chalFeedback.className = 'chal-feedback';
  renderEditor(chalState.editor, chalTerm);
}

function checkChallenge(){
  if (chalState.won) return;
  const C = challenges[chalState.idx];
  if (chalState.editor.text !== C.target) return;
  if (C.targetCursor !== undefined && chalState.editor.cursor !== C.targetCursor) return;
  if (C.checkCursorEnd && chalState.editor.cursor !== C.target.length) return;

  // optionally check that the right keys were used
  const used = chalState.used.map(k => k.toLowerCase());
  let usedOk = true;
  if (C.needs){
    if (C.orderMatters){
      // check that needs appears as a subsequence in used
      let j = 0;
      for (const u of used){ if (j < C.needs.length && u === C.needs[j].toLowerCase()) j++; }
      usedOk = j === C.needs.length;
    } else {
      usedOk = C.needs.every(n => used.includes(n.toLowerCase()));
    }
  }

  chalState.won = true;
  chalState.score++;
  chalScoreEl.textContent = chalState.score;
  chalFeedback.className = 'chal-feedback ok';
  chalFeedback.textContent = usedOk
    ? '✓ correct — and you used the canonical key(s). next round in 1.4s.'
    : '✓ correct — though there is a more direct key. moving on in 1.4s.';

  setTimeout(() => {
    setRoute('challenge', (chalState.idx + 1) % challenges.length + 1);
  }, 1400);
}

chalTerm.addEventListener('click', () => chalTerm.focus());
document.addEventListener('keydown', e => {
  if (activeTab !== 'challenge') return;
  if (e.metaKey) return;
  const res = applyKey(chalState.editor, e);
  if (res.handled){
    e.preventDefault();
    bumpSession();
    chalState.used.push(keyTag(e));
    if (!res.stickyKill) chalState.editor.lastKill = null;
    renderEditor(chalState.editor, chalTerm);
    checkChallenge();
  }
});

document.getElementById('chal-skip').addEventListener('click', () => {
  setRoute('challenge', (chalState.idx + 1) % challenges.length + 1);
});
document.getElementById('chal-reset-round').addEventListener('click', loadChallenge);
document.getElementById('chal-restart').addEventListener('click', () => {
  chalState.idx = 0; chalState.score = 0; loadChallenge(); setRoute('challenge', 1);
});
document.getElementById('chal-hint').addEventListener('click', () => {
  const C = challenges[chalState.idx];
  chalFeedback.className = 'chal-feedback';
  chalFeedback.innerHTML = '<span class="muted">hint · </span><span class="amber">' + C.hint + '</span>';
});

loadChallenge();

/* honor a deep-link hash now that every panel has been built */
applyRoute();

/* =========================================================================
   prevent the browser from doing something unkind with our keys
   ========================================================================= */
window.addEventListener('keydown', e => {
  // Ctrl+W would close the tab; we swallow it only when our terminals are active.
  const inOur = (activeTab !== null);
  if (!inOur) return;
  if (e.metaKey) return; // mac cmd shortcuts pass
  // already preventDefault'd above when handled; but explicit guard for the dangerous ones:
  if (e.ctrlKey && ['w','d','k','u','t','h','r','/','_'].includes(e.key.toLowerCase())){
    // these can hit browser shortcuts (Ctrl+W close tab, Ctrl+R reload). preventDefault is in applyKey path,
    // but if a tab handler missed it, this is a final safety net.
    e.preventDefault();
  }
}, true);
