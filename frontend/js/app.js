import { apiGet, apiPost, apiPut } from './api.js';
import { Board } from './board.js';
import { DemoUi } from './demoUi.js';
import { GameUi } from './gameUi.js';
import { renderHistory, renderStandings } from './dataUi.js';
import { $, $$, createToast, formData, isEmail } from './ui.js';

const app = {
  session: null,
  board: null,
  game: null,
  demo: null
};

const elements = {
  toast: $('#toast'),
  level: $('#level'),
  playHelp: $('#play-help'),
  panels: $$('[data-panel]'),
  gamePanel: $('[data-panel="game"]'),
  playButton: $('#play-button'),
  demoButton: $('#demo-button'),
  submitButton: $('#submit-move-button'),
  quitButton: $('#quit-button'),
  timer: $('#timer'),
  playerMoves: $('#player-moves'),
  computerMoves: $('#computer-moves'),
  points: $('#points'),
  maxPoints: $('#max-points'),
  gameInfo: $('#game-info'),
  playDemoLink: $('#play-demo-link'),
  dirStart: $('[data-dir="start"]'),
  dirMove: $('[data-dir="move"]'),
  dirComp: $('[data-dir="comp"]'),
  dirEnd: $('[data-dir="end"]'),
  standings: $('#standings-list'),
  history: $('#history-list'),
  registerLink: $('#register-link'),
  registerSection: $('#register'),
  loginForm: $('#login-form'),
  registerForm: $('#register-form'),
  profileForm: $('#profile-form'),
  logoutButton: $('#logout-button'),
  accountLink: $('[data-account-link]'),
  authLink: $('[data-auth-link]'),
  authSections: $$('[data-auth-section]')
};

const demoElements = {
  panels: elements.panels,
  info: $('#demo-info'),
  forwardA: $('#demo-forward-a'),
  backA: $('#demo-back-a'),
  forwardB: $('#demo-forward-b'),
  backB: $('#demo-back-b'),
  counterA: $('#demo-counter-a'),
  counterB: $('#demo-counter-b'),
  replayOnly: $$('.replay-only'),
  selectButton: $('#demo-select-button'),
  controls: document.querySelector('#demo-controls'),
  returnPlay: $('#return-play-button'),
  notes: $('.demo-notes'),
  note: $('.demo-note'),
  pointer: $('#pointer'),
  dirs: $$('.dir')
};

window.addEventListener('DOMContentLoaded', init);

async function init() {
  app.board = new Board($('#board'));
  app.demo = new DemoUi({ board: app.board, elements: demoElements, onReturn: showPlayPanel });
  app.game = new GameUi({
    board: app.board,
    elements,
    onSaved: async () => {
      await Promise.allSettled([loadStandings(), loadHistory()]);
    },
    onMessage: showToast
  });

  elements.demoButton.addEventListener('click', startDemo);
  elements.playDemoLink.addEventListener('click', (event) => {
    event.preventDefault();
    showPlayPanel();
  });
  elements.registerLink.addEventListener('click', showRegister);
  elements.loginForm.addEventListener('submit', login);
  elements.registerForm.addEventListener('submit', register);
  elements.profileForm.addEventListener('submit', saveProfile);
  elements.logoutButton.addEventListener('click', logout);

  await refreshSession();
  await Promise.allSettled([loadLevels(), loadStandings(), loadHistory()]);
}

async function refreshSession() {
  const data = await apiGet('/api/session');
  app.session = data;
  renderAccount(data.player);
}

async function loadLevels() {
  const data = await apiGet('/api/player/levels');
  elements.level.textContent = '';

  if (!data.levels || data.levels.length === 0) {
    elements.level.append(new Option('no levels', ''));
    elements.playButton.disabled = true;
    return;
  }

  for (const level of data.levels) {
    elements.level.append(new Option(`level ${level}`, String(level)));
  }

  elements.playButton.disabled = false;
  elements.playHelp.innerHTML = app.session?.authenticated
    ? 'You can select a level and press PLAY button to start a game.<br>If you want to learn how the game is played press DEMO button.<br>'
    : 'You can select a level and press PLAY button to start a game.<br>If you want your games to be remembered and your rating to be shown among other players, you need to LOGIN.<br>If you want to learn how the game is played press DEMO button.<br>';
}

async function loadStandings() {
  const data = await apiGet('/api/standings');
  renderStandings(elements.standings, data.players || []);
}

async function loadHistory() {
  if (!app.session?.authenticated) {
    elements.history.textContent = '';
    return;
  }

  const data = await apiGet('/api/player/history');
  renderHistory(elements.history, data.games || [], (id) => startReplay(id).catch(showError));
}

async function startDemo() {
  const data = await apiGet('/api/demo/random');
  app.demo.startDemo(data.demo);
  location.hash = '#table';
}

async function startReplay(id) {
  const data = await apiGet(`/api/player/replay?id=${encodeURIComponent(id)}`);
  app.demo.startReplay(data.replay);
  location.hash = '#table';
}

function showPlayPanel() {
  app.game?.reset();
  demoElements.notes.classList.remove('is-visible');
  demoElements.note.classList.add('hidden');
  demoElements.note.innerHTML = '';
  demoElements.pointer.classList.add('hidden');
  demoElements.pointer.style.display = 'none';
  location.hash = '#table';
}

async function login(event) {
  event.preventDefault();
  const body = formData(elements.loginForm);

  if (!body.username || !body.password) {
    showToast('Username and password are required.');
    return;
  }

  await apiPost('/api/auth/login', body);
  elements.loginForm.reset();
  await afterAccountChange('Logged in.');
}

async function register(event) {
  event.preventDefault();
  const body = formData(elements.registerForm);

  if (!body.username || !body.password) {
    showToast('Username and password are required.');
    return;
  }

  if (body.password !== body.repeatPassword) {
    showToast('Passwords do not match.');
    return;
  }

  if (body.email && !isEmail(body.email)) {
    showToast('Email is not valid.');
    return;
  }

  await apiPost('/api/auth/register', body);
  elements.registerForm.reset();
  await afterAccountChange('Registered.');
}

async function saveProfile(event) {
  event.preventDefault();
  const body = formData(elements.profileForm);

  if (!body.username) {
    showToast('Username is required.');
    return;
  }

  if (body.email && !isEmail(body.email)) {
    showToast('Email is not valid.');
    return;
  }

  if (body.password || body.repeatPassword) {
    if (body.password !== body.repeatPassword) {
      showToast('Passwords do not match.');
      return;
    }
  } else {
    delete body.password;
    delete body.repeatPassword;
  }

  await apiPut('/api/player/profile', body);
  await afterAccountChange('Profile saved.');
}

async function logout() {
  await apiPost('/api/auth/logout');
  showPlayPanel();
  await afterAccountChange('Logged out.');
}

async function afterAccountChange(message) {
  await refreshSession();
  await Promise.allSettled([loadLevels(), loadStandings(), loadHistory()]);
  showToast(message);
}

function renderAccount(player) {
  const loggedIn = Boolean(player);
  elements.accountLink.textContent = loggedIn ? 'Profile' : 'Login';
  elements.accountLink.setAttribute('href', loggedIn ? '#profile' : '#login');
  elements.authLink.classList.toggle('hidden', !loggedIn);
  for (const section of elements.authSections) section.classList.toggle('hidden', !loggedIn);
  elements.loginForm.classList.toggle('hidden', loggedIn);
  document.querySelector('#login').classList.toggle('hidden', loggedIn);
  elements.registerSection.classList.add('hidden');
  elements.registerLink.classList.toggle('hidden', loggedIn);
  elements.registerForm.classList.toggle('hidden', loggedIn);
  document.querySelector('#profile').classList.toggle('hidden', !loggedIn);
  elements.profileForm.classList.toggle('hidden', !loggedIn);

  if (loggedIn) {
    elements.profileForm.username.value = player.username || '';
    elements.profileForm.email.value = player.email || '';
    elements.profileForm.password.value = '';
    elements.profileForm.repeatPassword.value = '';
  }
}

function showRegister(event) {
  event.preventDefault();
  elements.registerSection.classList.remove('hidden');
  elements.registerLink.classList.add('hidden');
  location.hash = '#register';
}

function showError(error) {
  showToast(error.message || 'Unexpected error.');
}

const showToast = createToast(elements.toast);

window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  showError(event.reason);
});
