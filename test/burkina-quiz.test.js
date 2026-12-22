'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { io: ioClient } = require('socket.io-client');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'burkina-quiz-test-'));
process.env.DATA_DIR = tmpDir;
process.env.ADMIN_USER = 'testadmin';
process.env.ADMIN_PASS = 'Sup3rS3cur3Pass!';
process.env.NODE_ENV = 'test';

const { server, setTopicsForTest, setCountdownMsForTest, setTransitionMsForTest } = require('../server');

const TEST_TOPICS = [
  {
    key: 'futbol',
    label: 'Fútbol',
    icon: 'ball',
    builtIn: true,
    disabled: false,
    questions: [
      { id: 't-fut-1', question: '¿Cuántos jugadores inician por equipo?', options: ['9', '10', '11', '12'], correct: 2, difficulty: 'facil', explanation: '11 jugadores.' },
      { id: 't-fut-2', question: '¿Cuántos minutos dura una parte?', options: ['30', '40', '45', '50'], correct: 2, difficulty: 'facil', explanation: '45 minutos.' },
      { id: 't-fut-3', question: '¿Qué tarjeta expulsa al instante?', options: ['Amarilla', 'Roja', 'Azul', 'Verde'], correct: 1, difficulty: 'facil', explanation: 'Tarjeta roja.' },
      { id: 't-fut-4', question: '¿Quién ganó el Mundial 2022?', options: ['Francia', 'Argentina', 'Brasil', 'España'], correct: 1, difficulty: 'media', explanation: 'Argentina.' },
      { id: 't-fut-5', question: '¿Distancia del penalti?', options: ['9m', '11m', '13m', '16m'], correct: 1, difficulty: 'dificil', explanation: '11 metros.' }
    ]
  },
  {
    key: 'cultura_general',
    label: 'Cultura General',
    icon: 'globe',
    builtIn: true,
    disabled: false,
    questions: [
      { id: 't-cg-1', question: '¿Capital de España?', options: ['Barcelona', 'Madrid', 'Sevilla', 'Valencia'], correct: 1, difficulty: 'facil', explanation: 'Madrid.' },
      { id: 't-cg-2', question: '¿Planeta más cercano al Sol?', options: ['Venus', 'Mercurio', 'Marte', 'Tierra'], correct: 1, difficulty: 'facil', explanation: 'Mercurio.' }
    ]
  },
  {
    key: 'politica',
    label: 'Política',
    icon: 'columns',
    builtIn: true,
    disabled: false,
    questions: [
      { id: 't-pol-1', question: '¿Sede de la ONU?', options: ['Ginebra', 'Nueva York', 'París', 'Viena'], correct: 1, difficulty: 'facil', explanation: 'Nueva York.' },
      { id: 't-pol-2', question: '¿Sede de la OTAN?', options: ['Bruselas', 'Roma', 'Madrid', 'Berlín'], correct: 0, difficulty: 'media', explanation: 'Bruselas.' }
    ]
  }
];

let baseUrl = '';

function connectClient() {
  return new Promise((resolve, reject) => {
    const s = ioClient(baseUrl, { transports: ['websocket'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

function waitForState(socket, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('room:state', onState);
      reject(new Error('Timeout esperando room:state'));
    }, timeoutMs);
    function onState(state) {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('room:state', onState);
        resolve(state);
      }
    }
    socket.on('room:state', onState);
  });
}

function extractCookies(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

describe('Burkina Quiz — Backend, Multiplayer & Admin Security', () => {
  before(async () => {
    setTopicsForTest(TEST_TOPICS);
    setCountdownMsForTest(0);
    setTransitionMsForTest(0);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('expone /healthz y los 3 temas iniciales (Fútbol, Cultura General, Política) con headers seguros', async () => {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.ok(health.headers.get('content-security-policy').includes("default-src 'self'"));

    const res = await fetch(`${baseUrl}/api/topics`);
    assert.equal(res.status, 200);
    const data = await res.json();
    const keys = data.topics.map((t) => t.key);
    assert.deepEqual(keys, ['futbol', 'cultura_general', 'politica']);
    for (const t of data.topics) {
      assert.ok(t.questionCount >= 2, `Tema ${t.key} debe tener preguntas cargadas`);
    }
  });

  it('protege endpoints de admin con auth por cookie HttpOnly y CSRF token', async () => {
    // Sin sesión -> 401
    const unauth = await fetch(`${baseUrl}/api/admin/topics`);
    assert.equal(unauth.status, 401);

    // Login sin CSRF -> 403
    const noCsrf = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testadmin', password: 'Sup3rS3cur3Pass!' })
    });
    assert.equal(noCsrf.status, 403);

    // Obtener CSRF pre-login
    const csrfRes = await fetch(`${baseUrl}/api/admin/csrf`);
    const loginCookie = extractCookies(csrfRes);
    const { csrfToken: loginCsrf } = await csrfRes.json();

    // Contraseña errónea -> 401
    const badLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        'X-CSRF-Token': loginCsrf
      },
      body: JSON.stringify({ username: 'testadmin', password: 'wrong-password' })
    });
    assert.equal(badLogin.status, 401);

    // Login válido -> 200 + cookie HttpOnly
    const okLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        'X-CSRF-Token': loginCsrf
      },
      body: JSON.stringify({ username: 'testadmin', password: 'Sup3rS3cur3Pass!' })
    });
    assert.equal(okLogin.status, 200);
    const rawSetCookies = okLogin.headers.getSetCookie();
    assert.ok(rawSetCookies.some((c) => c.includes('bq_admin_session=') && c.includes('HttpOnly')));
    const sessionCookie = extractCookies(okLogin);
    const { csrfToken } = await okLogin.json();

    // Crear tema sin CSRF -> 403
    const createNoCsrf = await fetch(`${baseUrl}/api/admin/topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ label: 'Cine', questions: [] })
    });
    assert.equal(createNoCsrf.status, 403);

    // Crear tema con CSRF -> 200
    const createOk = await fetch(`${baseUrl}/api/admin/topics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
        'X-CSRF-Token': csrfToken
      },
      body: JSON.stringify({
        label: 'Cine',
        icon: 'star',
        questions: [
          {
            question: '¿Quién dirigió Jurassic Park?',
            options: ['Steven Spielberg', 'James Cameron', 'Ridley Scott', 'George Lucas'],
            correct: 0,
            difficulty: 'facil',
            explanation: 'Estrenada en 1993.'
          }
        ]
      })
    });
    assert.equal(createOk.status, 200);
    const created = await createOk.json();
    assert.ok(created.topics.some((t) => t.key === 'cine'));

    // Borrar tema personalizado
    const delOk = await fetch(`${baseUrl}/api/admin/topics/cine`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie, 'X-CSRF-Token': csrfToken }
    });
    assert.equal(delOk.status, 200);

    // Logout invalida sesión
    const logoutRes = await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'X-CSRF-Token': csrfToken }
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/admin/topics`, {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(afterLogout.status, 401);
  });

  it('soporta partida multijugador 3v2 con consenso de equipo y puntuación justa', async () => {
    const clients = await Promise.all([
      connectClient(),
      connectClient(),
      connectClient(),
      connectClient(),
      connectClient()
    ]);

    try {
      const [p1, p2, p3, p4, p5] = clients;

      // p1 crea sala (entra en Equipo A)
      const created = await emitAck(p1, 'room:create', { name: 'Ana' });
      assert.equal(created.ok, true);
      const code = created.code;

      // p2..p5 se unen (auto-balance: A, B, A, B, A -> 3v2!)
      for (const [sock, name] of [
        [p2, 'Beto'],
        [p3, 'Carla'],
        [p4, 'Diego'],
        [p5, 'Elena']
      ]) {
        const joined = await emitAck(sock, 'room:join', { code, name });
        assert.equal(joined.ok, true);
      }

      // Configuramos 5 preguntas rápidas de los 3 temas
      const cfgRes = await emitAck(p1, 'host:config', {
        topics: ['futbol', 'cultura_general', 'politica'],
        questionCount: 5,
        timePerQuestion: 15
      });
      assert.equal(cfgRes.ok, true);

      // Empezar partida 3v2
      const qPromise = waitForState(p1, (s) => s.phase === 'question');
      const startRes = await emitAck(p1, 'game:start', {});
      assert.equal(startRes.ok, true);

      const qState = await qPromise;
      const teamACount = qState.players.filter((p) => p.team === 'A').length;
      const teamBCount = qState.players.filter((p) => p.team === 'B').length;
      assert.equal(teamACount, 3);
      assert.equal(teamBCount, 2);

      // Todos responden -> se resuelve automáticamente a fase 'reveal'
      const revealPromise = waitForState(p1, (s) => s.phase === 'reveal');
      // Equipo A (p1, p3, p5): 2 votan opción 0, 1 vota opción 1 -> consenso = 0
      await emitAck(p1, 'game:answer', { optionIndex: 0 });
      await emitAck(p3, 'game:answer', { optionIndex: 0 });
      await emitAck(p5, 'game:answer', { optionIndex: 1 });
      // Equipo B (p2, p4): ambos votan opción 2 -> consenso = 2
      await emitAck(p2, 'game:answer', { optionIndex: 2 });
      await emitAck(p4, 'game:answer', { optionIndex: 2 });

      const revealState = await revealPromise;
      assert.equal(revealState.reveal.teamA.choice, 0);
      assert.equal(revealState.reveal.teamB.choice, 2);
      assert.equal(typeof revealState.reveal.correctIndex, 'number');
    } finally {
      clients.forEach((c) => c.disconnect());
    }
  });

  it('soporta comodines 50/50 y x2 privados por equipo y filtro de dificultad', async () => {
    const [p1, p2] = await Promise.all([connectClient(), connectClient()]);
    try {
      const created = await emitAck(p1, 'room:create', { name: 'Leo' });
      const code = created.code;
      await emitAck(p2, 'room:join', { code, name: 'Mia' });

      const cfgRes = await emitAck(p1, 'host:config', {
        topics: ['futbol'],
        questionCount: 5,
        timePerQuestion: 15,
        difficulty: 'facil'
      });
      assert.equal(cfgRes.ok, true);

      const q1Promise = waitForState(p1, (s) => s.phase === 'question');
      const q2Promise = waitForState(p2, (s) => s.phase === 'question');
      await emitAck(p1, 'game:start', {});
      const [s1, s2] = await Promise.all([q1Promise, q2Promise]);
      assert.equal(s1.round.difficulty, 'facil');
      assert.equal(s1.lifelines.fiftyAvailable, true);
      assert.equal(s2.lifelines.fiftyAvailable, true);

      // Equipo A (p1) activa 50/50 -> solo Equipo A ve 2 opciones eliminadas, Equipo B no
      const p1FiftyState = waitForState(p1, (s) => s.lifelines?.eliminatedOptions?.length === 2);
      const p2FiftyState = waitForState(p2, (s) => s.phase === 'question');
      const fiftyRes = await emitAck(p1, 'game:useLifeline', { type: 'fifty' });
      assert.equal(fiftyRes.ok, true);
      const [after1, after2] = await Promise.all([p1FiftyState, p2FiftyState]);
      assert.equal(after1.lifelines.fiftyAvailable, false);
      assert.equal(after1.lifelines.eliminatedOptions.length, 2);
      assert.equal(after2.lifelines.eliminatedOptions.length, 0);

      // No se puede votar una opción eliminada
      const badVote = await emitAck(p1, 'game:answer', { optionIndex: after1.lifelines.eliminatedOptions[0] });
      assert.ok(badVote.error);

      // Equipo A activa x2 y ambos responden
      const dblRes = await emitAck(p1, 'game:useLifeline', { type: 'double' });
      assert.equal(dblRes.ok, true);
      const validOpt = [0, 1, 2, 3].find((i) => !after1.lifelines.eliminatedOptions.includes(i));
      const revPromise = waitForState(p1, (s) => s.phase === 'reveal');
      await emitAck(p1, 'game:answer', { optionIndex: validOpt });
      await emitAck(p2, 'game:answer', { optionIndex: 0 });
      const rev = await revPromise;
      assert.equal(rev.reveal.teamA.doubleUsed, true);
      assert.equal(rev.reveal.teamB.doubleUsed, false);

      // Volver al lobby, desactivar ambos comodines y comprobar que se bloquean
      await emitAck(p1, 'game:backToLobby', {});
      const cfgOff = await emitAck(p1, 'host:config', { lifelineFifty: false, lifelineDouble: false });
      assert.equal(cfgOff.ok, true);
      const qNoLifePromise = waitForState(p1, (s) => s.phase === 'question');
      await emitAck(p1, 'game:start', {});
      const sNoLife = await qNoLifePromise;
      assert.equal(sNoLife.lifelines.fiftyAvailable, false);
      assert.equal(sNoLife.lifelines.doubleAvailable, false);
      const blockedFifty = await emitAck(p1, 'game:useLifeline', { type: 'fifty' });
      const blockedDouble = await emitAck(p1, 'game:useLifeline', { type: 'double' });
      assert.ok(blockedFifty.error);
      assert.ok(blockedDouble.error);
    } finally {
      p1.disconnect();
      p2.disconnect();
    }
  });

  it('resuelve la ronda si el jugador pendiente abandona y permite volver al lobby en mitad de partida', async () => {
    const [p1, p2, p3] = await Promise.all([connectClient(), connectClient(), connectClient()]);
    try {
      const created = await emitAck(p1, 'room:create', { name: 'Sofía' });
      const code = created.code;
      await emitAck(p2, 'room:join', { code, name: 'Mateo' });
      await emitAck(p3, 'room:join', { code, name: 'Lucía' });

      const qPromise = waitForState(p1, (s) => s.phase === 'question');
      const startRes = await emitAck(p1, 'game:start', {});
      assert.equal(startRes.ok, true);
      await qPromise;

      // No se permite reiniciar partida con game:start mientras ya está en curso
      const dupStart = await emitAck(p1, 'game:start', {});
      assert.ok(dupStart.error);

      // p1 y p2 responden; falta p3
      await emitAck(p1, 'game:answer', { optionIndex: 0 });
      await emitAck(p2, 'game:answer', { optionIndex: 1 });

      // p3 abandona la sala -> debe resolver automáticamente la pregunta a 'reveal'
      const revPromise = waitForState(p1, (s) => s.phase === 'reveal');
      const leaveRes = await emitAck(p3, 'room:leave', {});
      assert.equal(leaveRes.ok, true);
      const rev = await revPromise;
      assert.equal(rev.phase, 'reveal');
      assert.equal(rev.players.length, 2);

      // El host puede volver al lobby en mitad de la partida
      const lobbyPromise = waitForState(p2, (s) => s.phase === 'lobby');
      const backRes = await emitAck(p1, 'game:backToLobby', {});
      assert.equal(backRes.ok, true);
      const lobbyState = await lobbyPromise;
      assert.equal(lobbyState.phase, 'lobby');
    } finally {
      p1.disconnect();
      p2.disconnect();
      p3.disconnect();
    }
  });

  it('permite transferir el rol de anfitrión y expulsar jugadores en plena partida', async () => {
    const [p1, p2, p3] = await Promise.all([connectClient(), connectClient(), connectClient()]);
    try {
      const created = await emitAck(p1, 'room:create', { name: 'Raúl' });
      const code = created.code;
      const j2 = await emitAck(p2, 'room:join', { code, name: 'Nora' });
      const j3 = await emitAck(p3, 'room:join', { code, name: 'Hugo' });

      const qPromise = waitForState(p1, (s) => s.phase === 'question');
      await emitAck(p1, 'game:start', {});
      await qPromise;

      // Un jugador que no es host no puede transferir host ni expulsar
      const unauthTransfer = await emitAck(p2, 'host:transferHost', { targetId: j3.playerId });
      assert.ok(unauthTransfer.error);
      const unauthKick = await emitAck(p2, 'host:kick', { targetId: j3.playerId });
      assert.ok(unauthKick.error);

      // El host (p1) cede el rol de anfitrión a p2 en plena partida
      const hostChangePromise = waitForState(p2, (s) => s.hostId === j2.playerId);
      const transferRes = await emitAck(p1, 'host:transferHost', { targetId: j2.playerId });
      assert.equal(transferRes.ok, true);
      const afterTransfer = await hostChangePromise;
      assert.equal(afterTransfer.hostId, j2.playerId);

      // El antiguo host (p1) ya no puede expulsar
      const oldHostKick = await emitAck(p1, 'host:kick', { targetId: j3.playerId });
      assert.ok(oldHostKick.error);

      // El nuevo host (p2) puede expulsar a p3 en plena partida
      const kickStatePromise = waitForState(p2, (s) => s.players.length === 2);
      const kickRes = await emitAck(p2, 'host:kick', { targetId: j3.playerId });
      assert.equal(kickRes.ok, true);
      const afterKick = await kickStatePromise;
      assert.equal(afterKick.players.some((p) => p.id === j3.playerId), false);
    } finally {
      p1.disconnect();
      p2.disconnect();
      p3.disconnect();
    }
  });

  it('emite notificaciones room:notice cuando alguien entra, se desconecta, reconecta o sale', async () => {
    const p1 = await connectClient();
    const p2 = await connectClient();
    let p2Reconnected = null;
    try {
      const notices = [];
      p1.on('room:notice', (n) => notices.push(n));

      const created = await emitAck(p1, 'room:create', { name: 'Clara' });
      const code = created.code;

      const joinNotice = new Promise((resolve) => p1.once('room:notice', resolve));
      const j2 = await emitAck(p2, 'room:join', { code, name: 'Iker' });
      const nJoin = await joinNotice;
      assert.equal(nJoin.lead, 'Iker');
      assert.match(nJoin.text, /unido/);

      const discNotice = new Promise((resolve) => p1.once('room:notice', resolve));
      p2.disconnect();
      const nDisc = await discNotice;
      assert.equal(nDisc.lead, 'Iker');
      assert.match(nDisc.text, /desconectado/);

      p2Reconnected = await connectClient();
      const reconNotice = new Promise((resolve) => p1.once('room:notice', resolve));
      await emitAck(p2Reconnected, 'room:rejoin', { code, playerId: j2.playerId });
      const nRecon = await reconNotice;
      assert.equal(nRecon.lead, 'Iker');
      assert.match(nRecon.text, /reconectado/);

      const leaveNotice = new Promise((resolve) => p1.once('room:notice', resolve));
      await emitAck(p2Reconnected, 'room:leave', {});
      const nLeave = await leaveNotice;
      assert.equal(nLeave.lead, 'Iker');
      assert.match(nLeave.text, /salido/);
    } finally {
      p1.disconnect();
      p2.disconnect();
      if (p2Reconnected) p2Reconnected.disconnect();
    }
  });

  it('evita preguntas repetidas entre partidas en la misma sala, reinicia solo el mazo agotado y prioriza las más antiguas', async () => {
    const [p1, p2] = await Promise.all([connectClient(), connectClient()]);

    async function playFullGame(host, guest) {
      const seenQuestions = [];
      let statePromise = waitForState(host, (s) => s.phase === 'question');
      const startRes = await emitAck(host, 'game:start', {});
      assert.equal(startRes.ok, true);
      let state = await statePromise;

      while (true) {
        seenQuestions.push(state.round.question);
        const revealPromise = waitForState(host, (s) => s.phase === 'reveal');
        await emitAck(host, 'game:answer', { optionIndex: 0 });
        await emitAck(guest, 'game:answer', { optionIndex: 0 });
        const revealState = await revealPromise;

        const nextPhasePromise = waitForState(host, (s) =>
          revealState.reveal.isLastQuestion ? s.phase === 'finished' : s.phase === 'question'
        );
        const nextRes = await emitAck(host, 'game:next', {});
        assert.equal(nextRes.ok, true);
        const nextState = await nextPhasePromise;
        if (nextState.phase === 'finished') break;
        state = nextState;
      }
      return seenQuestions;
    }

    try {
      const created = await emitAck(p1, 'room:create', { name: 'Vera' });
      const code = created.code;
      await emitAck(p2, 'room:join', { code, name: 'Omar' });

      // 3 temas = 9 preguntas totales; pedimos 5 por partida
      const cfg1 = await emitAck(p1, 'host:config', {
        topics: ['futbol', 'cultura_general', 'politica'],
        questionCount: 5,
        timePerQuestion: 15
      });
      assert.equal(cfg1.ok, true);

      // Partida 1: 5 preguntas
      const game1 = await playFullGame(p1, p2);
      assert.equal(game1.length, 5);
      assert.equal(new Set(game1).size, 5);

      // Partida 2 directa desde 'finished': deben salir SOLO las 4 restantes, 0 repetidas
      const game2 = await playFullGame(p1, p2);
      assert.equal(game2.length, 4);
      const overlap12 = game2.filter((q) => game1.includes(q));
      assert.deepEqual(overlap12, []);

      // Partida 3 (todas agotadas): reinicia mazo priorizando las 5 de la Partida 1 -> 0 repetidas de la Partida 2
      const game3 = await playFullGame(p1, p2);
      assert.equal(game3.length, 5);
      const overlap23 = game3.filter((q) => game2.includes(q));
      assert.deepEqual(overlap23, []);
    } finally {
      p1.disconnect();
      p2.disconnect();
    }
  });

  it('al agotar un tema no borra las preguntas ya usadas de otros temas y no marca preguntas no mostradas si se vuelve al lobby', async () => {
    const [p1, p2] = await Promise.all([connectClient(), connectClient()]);

    async function playFullGame(host, guest) {
      const seen = [];
      let statePromise = waitForState(host, (s) => s.phase === 'question');
      const startRes = await emitAck(host, 'game:start', {});
      assert.equal(startRes.ok, true);
      let state = await statePromise;
      while (true) {
        seen.push(state.round.question);
        const revP = waitForState(host, (s) => s.phase === 'reveal');
        await emitAck(host, 'game:answer', { optionIndex: 0 });
        await emitAck(guest, 'game:answer', { optionIndex: 0 });
        const rev = await revP;
        const nextP = waitForState(host, (s) => (rev.reveal.isLastQuestion ? s.phase === 'finished' : s.phase === 'question'));
        await emitAck(host, 'game:next', {});
        const next = await nextP;
        if (next.phase === 'finished') break;
        state = next;
      }
      return seen;
    }

    try {
      const created = await emitAck(p1, 'room:create', { name: 'Inés' });
      const code = created.code;
      await emitAck(p2, 'room:join', { code, name: 'Gael' });

      // Empezar partida de 'futbol' (5 preguntas), ver SOLO la 1ª y volver al lobby
      await emitAck(p1, 'host:config', { topics: ['futbol'], questionCount: 5, timePerQuestion: 15 });
      const firstQP = waitForState(p1, (s) => s.phase === 'question');
      await emitAck(p1, 'game:start', {});
      const firstQState = await firstQP;
      const shownFootballQ = firstQState.round.question;

      const lobbyP = waitForState(p1, (s) => s.phase === 'lobby');
      await emitAck(p1, 'game:backToLobby', {});
      await lobbyP;

      // Cambiar a 'politica' (2 preguntas), jugarla entera 2 veces para forzar el reinicio del mazo de 'politica'
      await emitAck(p1, 'host:config', { topics: ['politica'], questionCount: 5 });
      const pol1 = await playFullGame(p1, p2);
      assert.equal(pol1.length, 2);
      const pol2 = await playFullGame(p1, p2);
      assert.equal(pol2.length, 2);

      // Volver a 'futbol': deben salir las 4 preguntas que NO se llegaron a mostrar, y NO la que sí se mostró
      const lobbyP2 = waitForState(p1, (s) => s.phase === 'lobby');
      await emitAck(p1, 'game:backToLobby', {});
      await lobbyP2;
      await emitAck(p1, 'host:config', { topics: ['futbol'], questionCount: 5 });
      const futRemaining = await playFullGame(p1, p2);
      assert.equal(futRemaining.length, 4);
      assert.equal(futRemaining.includes(shownFootballQ), false);
    } finally {
      p1.disconnect();
      p2.disconnect();
    }
  });

  it('emite fase countdown antes de empezar y fase transition pausada al avanzar de pregunta', async () => {
    const p1 = await connectClient();
    const p2 = await connectClient();
    try {
      setCountdownMsForTest(180);
      setTransitionMsForTest(180);
      const created = await emitAck(p1, 'room:create', { name: 'Sofía' });
      const code = created.code;
      await emitAck(p2, 'room:join', { code, name: 'Nico' });
      await emitAck(p1, 'host:config', { topics: ['politica'], questionCount: 2, timePerQuestion: 15 });

      const cdP = waitForState(p2, (s) => s.phase === 'countdown');
      const qP = waitForState(p2, (s) => s.phase === 'question');
      const startRes = await emitAck(p1, 'game:start', {});
      assert.equal(startRes.ok, true);

      const cdState = await cdP;
      assert.equal(cdState.round, undefined);
      assert.equal(cdState.countdownTotal, 2);
      assert.ok(cdState.countdownEndsAt > cdState.serverNow);

      const qState = await qP;
      assert.equal(qState.round.index, 0);

      // Resolver pregunta 1 y comprobar fase transition al pulsar game:next
      const revP = waitForState(p2, (s) => s.phase === 'reveal');
      await emitAck(p1, 'game:answer', { optionIndex: 0 });
      await emitAck(p2, 'game:answer', { optionIndex: 1 });
      await revP;

      const trP = waitForState(p2, (s) => s.phase === 'transition');
      const nextQ2P = waitForState(p2, (s) => s.phase === 'question' && s.round.index === 1);
      const nextRes = await emitAck(p1, 'game:next', {});
      assert.equal(nextRes.ok, true);

      const trState = await trP;
      assert.equal(trState.round, undefined);
      assert.equal(trState.transition.kind, 'next-question');
      assert.equal(trState.transition.by, 'Sofía');
      assert.equal(trState.transition.nextNumber, 2);
      assert.equal(trState.transition.total, 2);
      assert.equal(trState.transition.durationMs, 180);

      await nextQ2P;
    } finally {
      setCountdownMsForTest(0);
      setTransitionMsForTest(0);
      p1.disconnect();
      p2.disconnect();
    }
  });
});
