import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect, type Socket } from 'socket.io-client';
import { createPartyServer } from '../src/index.ts';

const srv = createPartyServer();
await new Promise<void>((r) => srv.http.listen(0, r));
const port = (srv.http.address() as { port: number }).port;
const url = `http://localhost:${port}`;
const sockets: Socket[] = [];
const client = () => { const s = connect(url, { transports: ['websocket'], forceNew: true }); sockets.push(s); return s; };
const call = (s: Socket, ev: string, data: unknown) => new Promise<any>((r) => s.emit(ev, data, r));
const next = (s: Socket, ev: string) => new Promise<any>((r) => s.once(ev, r));
after(() => { sockets.forEach((s) => s.close()); srv.close(); });

test('full session: create, join, input relay, kick, results, reconnect', async () => {
  const host = client();
  const created = await call(host, 'host:create', { gameId: 'pixel-run', maxPlayers: 2, visibility: 'public' });
  assert.equal(created.ok, true);
  assert.match(created.code, /^PP-\d{4}$/);
  const { code, hostToken } = created;

  const pub = await (await fetch(`${url}/api/rooms/public`)).json();
  assert.ok(pub.some((r: any) => r.code === code));

  const a = client(), b = client(), c = client();
  const joinedEvt = next(host, 'player:joined');
  const ja = await call(a, 'player:join', { code: code.replace('PP-', ''), name: '  Vince<script> ' });
  assert.equal(ja.ok, true);
  assert.equal(ja.slot, 0);
  assert.equal(ja.name, 'Vincescript');
  assert.equal((await joinedEvt).name, 'Vincescript');
  const jb = await call(b, 'player:join', { code, name: 'Vincescript' });
  assert.equal(jb.slot, 1);
  assert.equal(jb.name, 'Vincescript 2', 'duplicate names are de-duplicated');
  const jc = await call(c, 'player:join', { code, name: 'Late' });
  assert.equal(jc.ok, false);
  assert.match(jc.error, /full/);

  // inputs are ignored before start
  let got = 0; host.on('input', () => got++);
  a.emit('player:input', { t: 'b', id: 'jump', d: true });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(got, 0);

  // non-host cannot start
  assert.equal((await call(a, 'host:start', { hostToken: 'nope' })).ok, false);
  assert.equal((await call(host, 'host:start', { hostToken })).ok, true);

  const inp = next(host, 'input');
  a.emit('player:input', { t: 'b', id: 'jump', d: true });
  assert.deepEqual(await inp, { p: ja.playerId, t: 'b', id: 'jump', d: true });
  // invalid control id is dropped
  a.emit('player:input', { t: 'b', id: 'hack', d: true });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(got, 1);

  // disconnect -> host told, reconnect with token restores slot
  const st = next(host, 'player:status');
  b.close();
  assert.deepEqual(await st, { playerId: jb.playerId, connected: false });
  const b2 = client();
  const rb = await call(b2, 'player:resume', { code, playerId: jb.playerId, token: jb.token });
  assert.equal(rb.ok, true);
  assert.equal(rb.slot, 1);
  assert.equal((await call(b2, 'player:resume', { code, playerId: jb.playerId, token: 'bad' })).ok, false);

  // results are stored and broadcast
  const res = next(a, 'game:results');
  const end = await call(host, 'host:end', { hostToken, results: [
    { playerId: ja.playerId, score: 170, place: 1, timeMs: 42000 },
    { playerId: jb.playerId, score: 9e9, place: 2 },
    { playerId: 'ghost', score: 5, place: 3 },
  ] });
  assert.equal(end.ok, true);
  const r = await res;
  assert.equal(r.results.length, 2);
  assert.equal(r.results[1].score, 1_000_000, 'scores are clamped');
  const lb = await (await fetch(`${url}/api/leaderboard?game=pixel-run`)).json();
  assert.equal(lb.top[0].name, 'Vincescript 2');
  assert.equal(lb.fastest[0].timeMs, 42000);

  // kick
  const kicked = next(a, 'kicked');
  assert.equal((await call(host, 'host:kick', { hostToken, playerId: ja.playerId })).ok, true);
  await kicked;

  // host reconnect
  host.close();
  const host2 = client();
  const hr = await call(host2, 'host:resume', { code, hostToken });
  assert.equal(hr.ok, true);
  assert.equal(hr.room.players.length, 1);
});

test('cannot create rooms for unreleased games or join started non-late-join games', async () => {
  const host = client();
  assert.equal((await call(host, 'host:create', { gameId: 'mini-racers' })).ok, false);
  const r = await call(host, 'host:create', { gameId: 'battle-blocks', maxPlayers: 4 });
  const p1 = client(), p2 = client(), p3 = client();
  await call(p1, 'player:join', { code: r.code, name: 'A' });
  await call(p2, 'player:join', { code: r.code, name: 'B' });
  assert.equal((await call(host, 'host:start', { hostToken: r.hostToken })).ok, true);
  const late = await call(p3, 'player:join', { code: r.code, name: 'C' });
  assert.equal(late.ok, false);
  assert.match(late.error, /started/);
});
