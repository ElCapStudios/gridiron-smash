'use strict';

// Browser checks that start real matches in headless Chromium.
// Playwright is not part of the game. Install it outside this folder and
// point PLAYWRIGHT_MODULE at it, for example:
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node tests/browser/match-checks.cjs
// Give check names to run only some of them, for example: ... match-checks.cjs storage

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../../index.html')).href;
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const LANDSCAPE = { width: 1024, height: 768 };
const PORTRAIT = { width: 768, height: 1024 };
const BLOCK_STORAGE = "Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, opts = {}) {
  const touch = opts.touch !== false;
  const context = await browser.newContext({ viewport: opts.viewport || LANDSCAPE, hasTouch: touch, isMobile: touch });
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(GAME_URL);
  return { context, page, errors };
}

async function waitForTitle(page) {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'));
}

// PLAY, sport, 1 PLAYER, first character. Returns when the match object exists.
// opts.players is 1 or 2. opts.picks lists the character keys, one per player.
async function startMatch(page, sport, opts = {}) {
  const players = opts.players || 1;
  const picks = opts.picks || ['football', 'football'];
  await waitForTitle(page);
  await page.locator('#b-play').click();
  await page.locator('#b-' + sport).click();
  await page.locator('#b-' + players + 'p').click();
  if (sport === 'wrestle' && players === 1) await page.locator('#b-pickrival').click();
  for (let i = 0; i < players; i++) await page.locator('[id="card-c:' + picks[i] + '"]').click();
  if (sport === 'wrestle' && players === 1) await page.locator('[id="card-r:rookie"]').click();
}

// Wait until the match clock runs. Football and soccer give dbg as an object.
async function matchLive(page) {
  await page.waitForFunction(() => window.__g && window.__g.dbg && window.__g.dbg.state && window.__g.dbg.state.phase === 'live', null, { timeout: 20000 });
}

async function footballLive(page) {
  await startMatch(page, 'football');
  await page.waitForFunction(() => window.__g && window.__g.dbg && window.__g.dbg.state.phase === 'live', null, { timeout: 20000 });
}

const CHECKS = {
  // C2: with site storage blocked, every sport must still start, and a new best must not throw.
  async storage(launch) {
    const browser = await launch();
    for (const sport of ['football', 'soccer', 'basket', 'wrestle']) {
      const { context, page, errors } = await open(browser, { init: BLOCK_STORAGE });
      await startMatch(page, sport);
      await sleep(1500);
      assert.deepEqual(errors, [], sport + ': no page error with storage blocked');
      assert.ok(await page.evaluate(() => !!(window.__g && window.__g.scene)), sport + ': match starts with storage blocked');
      // Wrestling has health bars in place of the scorebar.
      if (sport !== 'wrestle') assert.match(await page.evaluate(() => document.getElementById('scorebar').textContent), /BEST/, sport + ': scorebar shows BEST with storage blocked');
      if (sport === 'football') {
        await page.evaluate(() => window.__g.dbg.td());
        await sleep(300);
        assert.deepEqual(errors, [], 'football: a new best score does not throw with storage blocked');
      }
      await context.close();
    }
    // Control: with storage on, the best score is still read and saved.
    const { context, page, errors } = await open(browser, { init: "localStorage.setItem('gs_best', '9');" });
    await footballLive(page);
    assert.equal(await page.evaluate(() => window.__g.dbg.state.best), 9, 'best score is read');
    await page.evaluate(() => { window.__g.dbg.td(); window.__g.dbg.td(); });
    assert.equal(await page.evaluate(() => localStorage.getItem('gs_best')), '12', 'new best score is saved');
    assert.deepEqual(errors, [], 'no page error with storage on');
    await context.close();
  },

  // C3: a SPIN tap at the end of the touchdown party must not use up the field goal kick.
  async kick(launch) {
    const browser = await launch();
    const { context, page, errors } = await open(browser);
    await footballLive(page);
    // A real tap on SPIN, and in the same task the party clock jumps to its end.
    // So the tap is still in the 0.24 s press buffer when the kick starts.
    await page.evaluate(() => {
      window.addEventListener('pointerdown', (e) => {
        const S = window.__g.dbg.state;
        if (e.target.id === 'ta1' && S.phase === 'td') S.t = 2.2;
      }, true);
      window.__g.dbg.td();
    });
    const box = await page.locator('#ta1').boundingBox();
    const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tap();
    await page.waitForFunction(() => window.__g.dbg.state.phase !== 'td', null, { timeout: 5000, polling: 'raf' });
    await sleep(800);
    const s = await page.evaluate(() => ({ phase: window.__g.dbg.state.phase, kickAnim: window.__g.dbg.state.kickAnim }));
    assert.equal(s.phase, 'kick', 'the party tap does not kick the ball');
    assert.equal(s.kickAnim, 0, 'the kick still waits for a tap');
    // A new tap still kicks.
    await tap();
    await page.waitForFunction(() => window.__g.dbg.state.kickAnim > 0 || window.__g.dbg.state.phase === 'kickfly', null, { timeout: 5000, polling: 'raf' });
    assert.deepEqual(errors, [], 'no page error');
    await context.close();
  },

  // L2: the match must hold while the TURN SIDEWAYS overlay shows, and run again after.
  async portrait(launch) {
    const browser = await launch();
    const overlay = (page) => page.evaluate(() => getComputedStyle(document.getElementById('rotate')).display);
    // Count the match updates that the game loop makes.
    const countUpdates = (page) => page.evaluate(() => {
      if (!window.__g.__counted) {
        const update = window.__g.update;
        window.__g.update = function (dt) { window.__updates++; return update.call(this, dt); };
        window.__g.__counted = true;
      }
      window.__updates = 0;
    });
    const updates = (page) => page.evaluate(() => window.__updates);
    const clock = (page) => page.evaluate(() => window.__g.dbg.state.clock);

    const { context, page, errors } = await open(browser);
    await footballLive(page);
    await page.setViewportSize(PORTRAIT);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('rotate')).display !== 'none');
    await countUpdates(page);
    const c1 = await clock(page);
    await sleep(1500);
    assert.equal(await updates(page), 0, 'no match update behind the overlay');
    assert.equal(await clock(page), c1, 'the clock holds behind the overlay');
    await page.setViewportSize(LANDSCAPE);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('rotate')).display === 'none');
    await countUpdates(page);
    await sleep(1000);
    assert.ok(await updates(page) > 0, 'the match runs again in landscape');
    assert.deepEqual(errors, [], 'no page error');
    await context.close();

    // Control: a tall window with no touch shows no overlay, so the match keeps running.
    const desk = await open(browser, { touch: false, viewport: PORTRAIT });
    await footballLive(desk.page);
    assert.equal(await overlay(desk.page), 'none', 'no overlay without touch');
    await countUpdates(desk.page);
    await sleep(1000);
    assert.ok(await updates(desk.page) > 0, 'the match runs in a tall window with no touch');
    assert.deepEqual(desk.errors, [], 'no page error');
    await desk.context.close();
  },

  // P7: with WebGL off, the page must say so in place of LOADING... for ever.
  async nowebgl(launch) {
    const browser = await launch(['--disable-webgl', '--disable-3d-apis']);
    const { context, page, errors } = await open(browser);
    await page.waitForFunction(() => document.getElementById('loading').textContent !== 'LOADING...', null, { timeout: 10000 }).catch(() => {});
    assert.equal(await page.locator('#loading').textContent(), '3D DID NOT START ON THIS DEVICE. ASK A GROWN-UP.', 'a plain message shows');
    assert.deepEqual(errors, [], 'no page error');
    await context.close();
  },

  // D1: a kid who runs the ball into the net scores, the same as a shot.
  async soccerrun(launch) {
    const browser = await launch();
    // Put a player with the ball near the goal they attack, bots far away.
    const carry = (page, who, x) => page.evaluate(({ who, x }) => {
      const d = window.__g.dbg;
      const pl = who === 'p1' ? d.p1 : d.p2;
      d.bots.forEach((b) => { b.p.set(24, 0, 30); b.noGrab = 9; });
      const z = who === 'p1' ? -38 : 38;
      pl.p.set(x, 0, z);
      pl.face.a = who === 'p1' ? Math.PI : 0;
      d.state.owner = pl;
    }, { who, x });
    const goals = (page) => page.evaluate(() => ({ g1: window.__g.dbg.state.g1, g2: window.__g.dbg.state.g2, phase: window.__g.dbg.state.phase, owned: !!window.__g.dbg.state.owner }));

    // Blue runs into the far goal with the ball: one goal.
    {
      const { context, page, errors } = await open(browser, { touch: false });
      await startMatch(page, 'soccer');
      await matchLive(page);
      await carry(page, 'p1', 0);
      await page.keyboard.down('ArrowUp');
      await page.waitForFunction(() => window.__g.dbg.state.g1 > 0, null, { timeout: 4000 }).catch(() => {});
      await page.keyboard.up('ArrowUp');
      const s = await goals(page);
      assert.equal(s.g1, 1, 'running the ball into the net scores');
      assert.equal(s.phase, 'goal', 'the goal starts the goal pause');
      assert.equal(s.owned, false, 'the ball is let go');
      await sleep(300);
      assert.equal((await goals(page)).g1, 1, 'the goal counts once');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // Bad control: running past the end line outside the posts does not score.
    {
      const { context, page, errors } = await open(browser, { touch: false });
      await startMatch(page, 'soccer');
      await matchLive(page);
      await carry(page, 'p1', 12);
      await page.keyboard.down('ArrowUp');
      await sleep(1800);
      await page.keyboard.up('ArrowUp');
      const s = await goals(page);
      assert.equal(s.g1, 0, 'no goal outside the posts');
      assert.equal(s.phase, 'live', 'the match goes on');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // Two players: red runs the other way into the other goal.
    {
      const { context, page, errors } = await open(browser, { touch: false });
      await startMatch(page, 'soccer', { players: 2 });
      await matchLive(page);
      await carry(page, 'p2', 0);
      await page.keyboard.down('KeyK');
      await page.waitForFunction(() => window.__g.dbg.state.g2 > 0, null, { timeout: 4000 }).catch(() => {});
      await page.keyboard.up('KeyK');
      const s = await goals(page);
      assert.equal(s.g2, 1, 'player 2 scores by running the ball into the net');
      assert.equal(s.g1, 0, 'blue has no goal');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
  },

  // D2: in 2-player football, the tackler looks like the character player 2 picked.
  async p2pick(launch) {
    const browser = await launch();
    // The body group of a character is scaled by its size: HOOPER is 1.14, the others 1.
    const bodyScale = (page) => page.evaluate(() => window.__g.dbg.p2.o.children[0].scale.x);
    {
      const { context, page, errors } = await open(browser, { touch: false });
      await startMatch(page, 'football', { players: 2, picks: ['football', 'hooper'] });
      await matchLive(page);
      assert.equal(await bodyScale(page), 1.14, 'player 2 is the HOOPER they picked');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // Control: a pick that is not tall gives the normal size.
    {
      const { context, page, errors } = await open(browser, { touch: false });
      await startMatch(page, 'football', { players: 2, picks: ['hooper', 'soccer'] });
      await matchLive(page);
      assert.equal(await bodyScale(page), 1, 'player 2 is the SOCCER PLAYER they picked');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
  },

  // D3: MENU in a match pauses it, with RESUME and QUIT. A tab switch pauses it too.
  async pause(launch) {
    const browser = await launch();
    const shown = (page, id) => page.evaluate((id) => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); }, id);
    const clock = (page) => page.evaluate(() => window.__g.dbg.state.clock);
    const { context, page, errors } = await open(browser, { touch: false });
    await footballLive(page);

    // MENU pauses: the pause screen shows, the title does not, and the clock holds.
    await page.locator('#pause').click();
    assert.equal(await shown(page, 's-pause'), true, 'MENU shows the pause screen');
    assert.equal(await shown(page, 's-title'), false, 'MENU does not quit to the title');
    const c1 = await clock(page);
    await sleep(1000);
    assert.equal(await clock(page), c1, 'the clock holds while paused');
    // RESUME goes back to the same match.
    await page.locator('#b-resume').click();
    assert.equal(await shown(page, 's-pause'), false, 'RESUME hides the pause screen');
    await sleep(600);
    assert.ok(await clock(page) < c1, 'the clock runs after RESUME');

    // Escape pauses and then resumes.
    await page.keyboard.press('Escape');
    assert.equal(await shown(page, 's-pause'), true, 'Escape pauses');
    await page.keyboard.press('Escape');
    assert.equal(await shown(page, 's-pause'), false, 'Escape again resumes');

    // A tab switch pauses.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get() { return true; } });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get() { return 'hidden'; } });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await shown(page, 's-pause'), true, 'a tab switch pauses');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get() { return false; } });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get() { return 'visible'; } });
    });
    await page.locator('#b-resume').click();

    // The end of the match is held too. The result screen must wait for RESUME.
    await page.evaluate(() => { window.__g.dbg.state.clock = 0.05; });
    await page.waitForFunction(() => window.__g.dbg.state.phase === 'over', null, { timeout: 20000 });
    await page.locator('#pause').click();
    await sleep(1600);
    assert.equal(await shown(page, 's-result'), false, 'the result screen waits while paused');
    await page.locator('#b-resume').click();
    // Match timers count drawn frames, and a busy test machine draws few of them.
    await page.waitForFunction(() => !document.getElementById('s-result').classList.contains('hidden'), null, { timeout: 20000 });
    assert.deepEqual(errors, [], 'no page error');
    await context.close();

    // QUIT leaves the match for the title.
    const q = await open(browser, { touch: false });
    await footballLive(q.page);
    await q.page.locator('#pause').click();
    await q.page.locator('#b-quit').click();
    assert.equal(await shown(q.page, 's-title'), true, 'QUIT shows the title');
    assert.equal(await shown(q.page, 's-pause'), false, 'QUIT hides the pause screen');
    assert.deepEqual(q.errors, [], 'no page error');
    await q.context.close();
  },

  // D4: a SHOOT tap made just before the kid gets the ball is not thrown away.
  async shootbuffer(launch) {
    const browser = await launch();
    // Both sports: the bots are far away and the ball is loose, away from blue.
    // Soccer gives dbg as an object. Basketball gives it as a function and the
    // same pieces under raw.
    const parts = (sport) => (sport === 'soccer'
      ? 'window.__g.dbg'
      : 'window.__g.raw');
    for (const sport of ['soccer', 'basket']) {
      const P = parts(sport);
      const setup = (page) => page.evaluate((P) => {
        const d = eval(P);
        d.bots.forEach((b) => { b.p.set(24, 0, -30); b.noGrab = 99; });
        d.state.owner = null;
        d.bp.set(0, 0.3, -10); d.bv.set(0, 0, 0);
        d.p1.p.set(0, 0, 8);
      }, P);
      const giveBall = (page) => page.evaluate((P) => {
        const d = eval(P);
        d.state.loose = 0;
        d.bp.set(d.p1.p.x, 0.3, d.p1.p.z); d.bv.set(0, 0, 0);
      }, P);
      // Soccer: the ball flies. Basketball: a shot is in the air.
      const shot = (page) => page.evaluate(({ P, sport }) => {
        const d = eval(P);
        return sport === 'soccer' ? (!d.state.owner && Math.hypot(d.bv.x, d.bv.z) > 5) : d.state.shotBy === d.p1;
      }, { P, sport });
      const owner = (page) => page.evaluate((P) => eval(P).state.owner === eval(P).p1, P);
      const wait = async (page) => { await page.waitForFunction(({ P, sport }) => {
        const d = eval(P);
        return sport === 'soccer' ? (!d.state.owner && Math.hypot(d.bv.x, d.bv.z) > 5) : d.state.shotBy === d.p1;
      }, { P, sport }, { timeout: 1500 }).catch(() => {}); };

      const live = async (page) => {
        await startMatch(page, sport);
        await page.waitForFunction((sport) => window.__g && (sport === 'soccer' ? window.__g.dbg.state.phase === 'live' : window.__g.dbg().phase === 'live'), sport, { timeout: 20000 });
      };

      // A tap, then the ball comes to blue a moment later: the shot happens.
      {
        const { context, page, errors } = await open(browser, { touch: false });
        await live(page);
        await setup(page);
        await page.keyboard.press('Space');
        await sleep(50);
        await giveBall(page);
        await wait(page);
        assert.equal(await shot(page), true, sport + ': a tap just before the pickup still shoots');
        assert.deepEqual(errors, [], sport + ': no page error');
        await context.close();
      }
      // Control: no tap, so blue keeps the ball.
      {
        const { context, page, errors } = await open(browser, { touch: false });
        await live(page);
        await setup(page);
        await giveBall(page);
        await sleep(700);
        assert.equal(await owner(page), true, sport + ': with no tap blue keeps the ball');
        assert.deepEqual(errors, [], sport + ': no page error');
        await context.close();
      }
      // Bad control: an old tap, long before the pickup, is gone.
      {
        const { context, page, errors } = await open(browser, { touch: false });
        await live(page);
        await setup(page);
        await page.keyboard.press('Space');
        await sleep(1500);
        await giveBall(page);
        await sleep(700);
        assert.equal(await owner(page), true, sport + ': an old tap does not shoot');
        assert.deepEqual(errors, [], sport + ': no page error');
        await context.close();
      }
    }
  },

  // D5: the RUN button does nothing in wrestling, so it is hidden there.
  async wrestlerun(launch) {
    const browser = await launch();
    const display = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display, id);
    const { context, page, errors } = await open(browser);   // touch on
    await startMatch(page, 'wrestle');
    await sleep(500);
    assert.equal(await display(page, 'tr1'), 'none', 'RUN is hidden in 1 player wrestling');
    assert.notEqual(await display(page, 'ta1'), 'none', 'PUNCH is still there');
    assert.notEqual(await display(page, 'ts1'), 'none', 'SLAM is still there');
    // Control: the next sport shows RUN again.
    await page.locator('#pause').click();
    await page.locator('#b-quit').click();
    await startMatch(page, 'football');
    await sleep(500);
    assert.notEqual(await display(page, 'tr1'), 'none', 'RUN shows in football');
    assert.deepEqual(errors, [], 'no page error');
    await context.close();

    // Two player wrestling hides both RUN buttons.
    const two = await open(browser);
    await startMatch(two.page, 'wrestle', { players: 2 });
    await sleep(500);
    assert.equal(await display(two.page, 'tr1'), 'none', 'RUN 1 is hidden in 2 player wrestling');
    assert.equal(await display(two.page, 'tr2'), 'none', 'RUN 2 is hidden in 2 player wrestling');
    assert.deepEqual(two.errors, [], 'no page error');
    await two.context.close();
  },

  // D7: the title has a SOUND button that is saved, and a FULL SCREEN button.
  async soundfs(launch) {
    const browser = await launch();
    // A fake audio engine that counts the sounds the game makes, and a fake
    // full screen call that counts the requests.
    const STUBS = `
      window.__sounds = 0; window.__fs = 0;
      const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, value: 0 });
      window.AudioContext = class {
        constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
        resume() {}
        createOscillator() { window.__sounds++; return { type: '', frequency: param(), connect() {}, start() {}, stop() {} }; }
        createGain() { return { gain: param(), connect() {} }; }
        createBuffer() { return { getChannelData() { return new Float32Array(10); } }; }
        createBufferSource() { window.__sounds++; return { buffer: null, connect() {}, start() {} }; }
        createBiquadFilter() { return { type: '', frequency: param(), Q: { value: 0 }, connect() {} }; }
      };
      Element.prototype.requestFullscreen = function () { window.__fs++; return Promise.resolve(); };
    `;
    const label = (page, id) => page.locator('#' + id).textContent();
    const sounds = (page) => page.evaluate(() => window.__sounds);

    // Control: with the sound on, a match makes sounds.
    {
      const { context, page, errors } = await open(browser, { init: STUBS });
      await waitForTitle(page);
      assert.equal(await page.locator('#b-sound').count(), 1, 'the title has a SOUND button');
      assert.equal(await label(page, 'b-sound'), 'SOUND ON', 'the sound starts on');
      await startMatch(page, 'football');
      await sleep(500);
      assert.ok(await sounds(page) > 0, 'a match makes sounds with the sound on');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // SOUND OFF is quiet, and it is still off after the page loads again.
    {
      const { context, page, errors } = await open(browser, { init: STUBS });
      await waitForTitle(page);
      await page.locator('#b-sound').click();
      assert.equal(await label(page, 'b-sound'), 'SOUND OFF', 'the button says SOUND OFF');
      assert.equal(await page.evaluate(() => localStorage.getItem('gs_mute')), '1', 'the choice is saved');
      await startMatch(page, 'football');
      await sleep(500);
      assert.equal(await sounds(page), 0, 'a match is quiet with the sound off');
      await page.reload();
      await waitForTitle(page);
      assert.equal(await label(page, 'b-sound'), 'SOUND OFF', 'the choice is kept after a reload');
      await startMatch(page, 'football');
      await sleep(500);
      assert.equal(await sounds(page), 0, 'a match is still quiet after a reload');
      // Back on again.
      await page.locator('#pause').click();
      await page.locator('#b-quit').click();
      await page.locator('#b-sound').click();
      assert.equal(await label(page, 'b-sound'), 'SOUND ON', 'the button says SOUND ON again');
      assert.equal(await page.evaluate(() => localStorage.getItem('gs_mute')), '0', 'the sound-on choice is saved');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // FULL SCREEN asks the page to go full screen.
    {
      const { context, page, errors } = await open(browser, { init: STUBS });
      await waitForTitle(page);
      assert.equal(await page.locator('#b-full').count(), 1, 'the title has a FULL SCREEN button');
      await page.locator('#b-full').click();
      assert.equal(await page.evaluate(() => window.__fs), 1, 'FULL SCREEN asks for full screen');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // Control: a browser with no full screen has no button.
    {
      const { context, page, errors } = await open(browser, { init: 'Element.prototype.requestFullscreen = undefined; Element.prototype.webkitRequestFullscreen = undefined;' });
      await waitForTitle(page);
      assert.equal(await page.locator('#b-full').isVisible(), false, 'no FULL SCREEN button when the browser cannot do it');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
    // With storage blocked the buttons still work, for this visit.
    {
      const { context, page, errors } = await open(browser, { init: BLOCK_STORAGE + STUBS });
      await waitForTitle(page);
      await page.locator('#b-sound').click();
      assert.equal(await label(page, 'b-sound'), 'SOUND OFF', 'SOUND OFF works with storage blocked');
      assert.deepEqual(errors, [], 'no page error');
      await context.close();
    }
  },

  // D8: the title offers one big button that plays the last game again.
  async replay(launch) {
    const browser = await launch();
    const replayShown = (page) => page.locator('#b-replay').isVisible();
    const quit = async (page) => { await page.locator('#pause').click(); await page.locator('#b-quit').click(); };
    const { context, page, errors } = await open(browser, { touch: false });
    await waitForTitle(page);
    assert.equal(await page.locator('#b-replay').count(), 1, 'the title has a replay button');
    assert.equal(await replayShown(page), false, 'no replay button before any game');

    // 2 player soccer, with a tall character for player 1.
    await startMatch(page, 'soccer', { players: 2, picks: ['hooper', 'wrestler'] });
    await matchLive(page);
    await quit(page);
    assert.equal(await replayShown(page), true, 'the replay button shows after a game');
    assert.equal(await page.locator('#b-replay').textContent(), 'PLAY SOCCER AGAIN', 'it names the sport');
    // One tap starts the same game. No other screen.
    await page.locator('#b-replay').click();
    await matchLive(page);
    const same = await page.evaluate(() => ({ two: !!window.__g.dbg.p2, size: window.__g.dbg.p1.o.children[0].scale.x }));
    assert.equal(same.two, true, 'it is still a 2 player game');
    assert.equal(same.size, 1.14, 'player 1 keeps the HOOPER pick');
    await quit(page);

    // The choice is saved: it is still there after a reload.
    await page.reload();
    await waitForTitle(page);
    assert.equal(await replayShown(page), true, 'the replay button is kept after a reload');
    assert.equal(await page.locator('#b-replay').textContent(), 'PLAY SOCCER AGAIN', 'it still names soccer');

    // Wrestling remembers the rival too.
    await page.locator('#b-play').click();
    await page.locator('#b-wrestle').click();
    await page.locator('#b-1p').click();
    await page.locator('#b-pickrival').click();
    await page.locator('[id="card-c:football"]').click();
    await page.locator('[id="card-r:tigre"]').click();
    await page.waitForFunction(() => window.__g && window.__g.dbg && window.__g.dbg().foe === 'EL TIGRE');
    await quit(page);
    assert.equal(await page.locator('#b-replay').textContent(), 'PLAY WRESTLING AGAIN', 'it names wrestling');
    await page.locator('#b-replay').click();
    await page.waitForFunction(() => window.__g && window.__g.dbg && window.__g.dbg().foe === 'EL TIGRE');
    assert.deepEqual(errors, [], 'no page error');
    await context.close();

    // With storage blocked, the button still works in the same visit, and is gone after a reload.
    const blocked = await open(browser, { touch: false, init: BLOCK_STORAGE });
    await startMatch(blocked.page, 'football');
    await matchLive(blocked.page);
    await quit(blocked.page);
    assert.equal(await replayShown(blocked.page), true, 'the replay button works with storage blocked');
    await blocked.page.reload();
    await waitForTitle(blocked.page);
    assert.equal(await replayShown(blocked.page), false, 'nothing is saved with storage blocked');
    assert.deepEqual(blocked.errors, [], 'no page error');
    await blocked.context.close();
  },
};

async function main() {
  const names = process.argv.slice(2);
  const run = names.length ? names : Object.keys(CHECKS);
  let failed = 0;
  for (const name of run) {
    if (!CHECKS[name]) throw new Error('unknown check ' + name);
    const browsers = [];
    const launch = async (args = GL_ARGS) => { const b = await chromium.launch({ args }); browsers.push(b); return b; };
    try {
      await CHECKS[name](launch);
      console.log('PASS ' + name);
    } catch (e) {
      failed++;
      console.log('FAIL ' + name + ': ' + (e && e.message ? e.message.split('\n').slice(0, 6).join('\n') : e));
    } finally {
      for (const b of browsers) await b.close();
    }
  }
  console.log(failed ? failed + ' failed' : 'all ' + run.length + ' passed');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
