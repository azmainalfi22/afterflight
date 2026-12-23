// The pilot of the game checks (test/game/bot.mjs) at the controls of the real page: ["skip", 120, "bot"] in play.cjs. botKind = 'novice' or 'pro'.
(() => {
  let Bot = null, pilot = null, of = null, seen = ''; window.botLog = []; window.botKind = 'pro'; window.botReady = import(new URL('test/game/bot.mjs', document.baseURI)).then((m) => { Bot = m.Bot; });
  window.bot = (dt = 1 / 30) => {
    const g = app.game, p = g.player, s = app.input.s; if (!p?.alive) return !!g.over; s.device = 'pad'; const leg = g.campaign.leg; if (!pilot || of !== leg) { pilot = new Bot(g, window.botKind); of = leg; }
    const o = g.state.objective, key = [o?.title, o?.done].join('|'); if (key !== seen) { seen = key; botLog.push([Math.round(g.time), o?.title, o?.done + '/' + o?.total, 'hp ' + Math.round(p.hp), 'score ' + Math.round(g.score)]); }
    pilot.drive(dt); return !!g.over;
  };
})();
