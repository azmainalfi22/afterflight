"""Drawing boards and materials of the SB-3D."""
from sb3d_geo import *
from paint import *
from paint import paint_stealth
def boards(M):
    e = lambda s: float(np.where(s < 9, edge(s), XR)); top, bot = Sheet(0, 7, 0, 19.3, 210), Sheet(0, 7, 0, 19.3, 210); side = Sheet(0, 19.3, -1.2, .6, 210); side.flow = 1; fin_ = Sheet(-.1, 2.8, 12.7, 17.9, 300); W = .010
    le = lambda o, x0=XR, x1=5.85, n=2: [(x, float(s_le(x)) + o) for x in np.linspace(x0, x1, n)]
    for sh in (top, bot):
        L = lambda *p, **k: sh.line(p, W, **k); up = sh is top
        # edge strips of absorbent material, with their joint line
        ch = [(float(edge(s)), s) for s in np.r_[np.linspace(2.35, 9, 30), 12.46, 14.15]]; inn = [(max(0, x - (.085 if s < 6 else .13 if s < 9 else .19)), s + (0 if s < 6 else .08 if s < 9 else .15)) for x, s in ch]; sh.poly(ch + inn[::-1], k='ram'); sh.line(inn, W)
        te = [(x, float(s_te(x))) for x in (2.25, 6.75)]; sh.poly([te[0], te[1], (te[1][0], te[1][1] - .13), (te[0][0], te[0][1] - .13)], k='ram'); sh.line([(te[0][0], te[0][1] - .13), (te[1][0], te[1][1] - .13)], W)
        st = [(1.93, 16.02), (2.0, 15.85), (4.25, 17.98), (4.36, 18.25), (4.36, 18.6), (4.25, 18.72), (2.0, 19.0), (1.93, 18.78)]; q = [(2.0, 16.10), (4.12, 18.12), (4.18, 18.3), (4.18, 18.52), (2.0, 18.80)]; sh.poly(st, k='ram'); sh.poly([(1.9, 16.02)] + q + [(1.9, 18.8)], v=0, k='ram'); sh.line(q, W); L((2.0, 17.05), (3.1, 17.75), (3.98, 18.15)); L((2.65, 16.75), (2.65, 18.68)); L((3.3, 17.38), (3.3, 18.6)); L((2.02, 17.4), (2.32, 17.2), (2.55, 17.5), (2.32, 17.72), close=True)
        # radome with a sawtooth joint
        x = np.linspace(0, .62, 7); sh.line([(v, 2.35 + (.10 if i % 2 else 0)) for i, v in enumerate(x)], W * 1.3)
        # wing structure: slat, spars, ribs
        sh.line(le(.62, 2.45, 5.75), W); L((2.45, float(s_le(2.45)) + .62), (2.45, float(s_le(2.45)) + .12)); L((5.75, float(s_le(5.75)) + .62), (5.75, float(s_le(5.75)) + .14)); L((4.05, float(s_le(4.05)) + .62), (4.05, float(s_le(4.05)) + .15))
        L((XR, 11.3), (5.85, 13.32)); L((XR, 12.7), (4.55, 13.4)); L((XR, 13.88), (5.95, 13.85)); L((5.95, 12.62), (5.95, 14.5))
        for v in (2.95, 3.65, 4.4, 5.15): L((v, float(s_le(v)) + .62), (v, 13.86)) if v < 4.9 or up else None
        sh.line([(XR - .03, 9.05), *sawline((XR - .03, 9.6), (XR - .03, 13.8), 9, .06)[1:], (XR - .03, 15.3)], W)
        for p in (((2.6, 12.0), (3.4, 12.45), (3.4, 12.95), (2.6, 12.6)), ((3.85, 13.0), (4.25, 13.2), (4.25, 13.55), (3.85, 13.4)), ((4.7, 13.05), (5.6, 13.4), (5.6, 13.62), (4.7, 13.45))): L(*p, close=True)
        sh.line([(HX[0], 14.045), (5.95, 14.005)], .02); L((4.55, 14.0), (4.55, 15)); 
        for a, b in (((2.3, 13.80), (5.9, 13.78)), (le(.68, 2.5, 5.7)[0], le(.68, 2.5, 5.7)[1]), ((2.28, 11.36), (5.8, 13.36))): sh.rivets(a, b, .075)
        for v in (2.95, 3.65, 4.4): sh.rivets((v + .03, float(s_le(v)) + .75), (v + .03, 13.75), .075)
    T = lambda *p, **k: top.line(p, W, **k)
    # spine and engine decks
    for s in (8.72, 11.05, 12.25): top.line([(0, s), (.42, s), (.55, s + .13), (.9, s + .13), (1.05, s), (1.62, s), (1.78, s + .16), (2.2, s + .16)], W); top.rivets((.02, s - .04), (.4, s - .04), .06)
    T((.42, 7.8), (.42, 8.95)); T((.42, 10.85), (.42, 13.0)); T((1.62, 8.6), (1.62, 13.0)); T((0, 7.6), (1.55, 7.6)); T((.95, 7.6), (.95, 6.6)); T((.62, 6.2), (.72, 7.1)); T((1.05, 7.3), (1.05, 8.72))
    d = [(.46, 13.05)] + sawline((.46, 13.05), (1.44, 13.05), 4, -.16)[1:] + sawline((1.44, 13.05), (1.44, 16.75), 1, 0)[1:] + sawline((1.44, 16.75), (.46, 16.75), 4, -.16)[1:]; top.line(d, W * 1.4, close=True); T((.46, 14.9), (1.44, 14.9)); T((.95, 14.9), (.95, 16.7)); T((0, 13.1), (.46, 13.1)); T((0, 15.0), (.46, 15.0)); T((1.44, 13.9), (1.8, 13.9)); T((1.44, 15.2), (1.8, 15.2)); T((.0, 16.6), (.46, 16.6)); [top.rivets((a, 13.2), (a, 16.65), .07) for a in (.51, 1.39)]; [top.rivets((.55, b), (1.35, b), .07) for b in (14.85, 14.95)]
    for p in (((.52, 3.7), (.66, 3.85), (.70, 4.7), (.58, 4.85)), ((.60, 5.0), (.74, 5.1), (.78, 5.75), (.66, 5.9)), ((.30, 2.7), (.44, 2.8), (.48, 3.15), (.34, 3.25)), ((.62, 8.9), (.95, 8.9), (1.0, 9.0), (1.0, 9.5), (.95, 9.6), (.62, 9.6), (.57, 9.5), (.57, 9.0)), ((1.16, 10.3), (1.5, 10.3), (1.55, 10.4), (1.55, 10.9), (1.16, 10.9)), ((.10, 11.3), (.32, 11.3), (.32, 11.9), (.10, 11.9)), ((1.85, 9.6), (2.1, 9.8), (2.1, 10.6), (1.85, 10.6)), ((1.75, 11.5), (2.1, 11.5), (2.1, 12.1), (1.75, 12.1)), ((.55, 11.4), (.9, 11.4), (.9, 12.1), (.55, 12.1))): T(*p, close=True)
    for i in range(9): y = 9.0 + i * .058; top.poly([(.63, y), (.94, y), (.94, y + .03), (.63, y + .03)], k='louvre'); top.poly([(.63, y), (.94, y), (.94, y + .03), (.63, y + .03)], v=150, k='bump')
    for i in range(7): y = 10.38 + i * .066; top.poly([(1.20, y), (1.50, y), (1.50, y + .034), (1.20, y + .034)], k='louvre')
    T((.18, 8.0), (.18, 8.55), (0, 8.55)); T((.20, 2.95), (.20, 3.2)); top.line([(0, 3.32), (.12, 3.45)], W)
    # soft two-tone camouflage in straight-edged fields
    for p in (((0, 2.4), (.8, 3.4), (.9, 5.2), (0, 4.6)), ((0, 7.9), (1.2, 7.4), (3.4, 10.4), (2.1, 12.4), (.3, 10.2)), ((3.6, 10.9), (5.6, 12.6), (6.2, 14.9), (4.6, 14.6), (3.3, 12.6)), ((0, 12.4), (1.1, 12.9), (2.6, 14.9), (1.3, 16.2), (0, 15.2)), ((2.3, 16.2), (3.9, 17.9), (3.2, 19.1), (2.4, 18.4))): top.poly(p, k='camo')
    # belly
    B = lambda *p, **k: bot.line(p, W, **k); zig = sawline
    bay = zig((.05, 10.55), (.93, 10.55), 2, .16) + zig((.93, 13.55), (.05, 13.55), 2, .16); bot.line(bay, .016, close=True); gear = zig((1.05, 11.35), (1.63, 11.35), 1, .14) + zig((1.63, 13.45), (1.05, 13.45), 1, .14); bot.line(gear, .016, close=True); bot.line([(0, 4.15), (.13, 4.0), (.25, 4.15), (.25, 5.85), (.13, 6.0), (0, 5.85)], .016)
    for pts in (bay, gear): c = np.mean(pts, 0); bot.line([tuple(c + (np.array(p) - c) * [1.12 if pts is gear else 1.07, 1.05]) for p in pts], .05, k='ram', close=True)
    for s in (9.6, 14.2, 15.6): B((0, s), (.6, s), (.75, s + .14), (1.7, s + .14)); 
    B((.98, 9.7), (.98, 10.5)); B((.98, 13.8), (.98, 17)); B((.5, 14.2), (.5, 16.9)); B((1.4, 14.3), (1.4, 16.9)); B((0, 3.0), (.45, 3.0)); B((0, 6.5), (.6, 6.5)); B((0, 7.6), (.6, 7.6)); [bot.rivets((.05, s), (.95, s), .07) for s in (9.55, 14.15, 15.55)]
    for p in (((.12, 6.7), (.4, 6.7), (.4, 7.3), (.12, 7.3)), ((.2, 8.2), (.5, 8.2), (.5, 9.1), (.2, 9.1)), ((1.1, 9.8), (1.5, 9.8), (1.5, 10.7), (1.1, 10.7)), ((.6, 14.6), (.9, 14.6), (.9, 15.4), (.6, 15.4)), ((1.05, 14.6), (1.35, 14.6), (1.35, 15.4), (1.05, 15.4))): B(*p, close=True)
    for p in (((0, 3.2), (.6, 4.0), (.6, 6.6), (0, 6.0)), ((.4, 8.0), (2.4, 9.4), (4.2, 12.4), (2.4, 13.3), (.5, 11.2)), ((0, 13.8), (1.8, 14.6), (1.6, 16.8), (0, 16.0))): bot.poly(p, k='camo')
    # flanks
    S = lambda *p, **k: side.line(p, W, **k); S((2.35, -.7), (2.42, -.35), (2.35, .1)); S((3.3, -.9), (3.45, .1)); S((4.9, -.9), (5.05, .1)); S((6.3, -.9), (6.5, .15)); S((7.5, -.95), (7.7, .15)); [S((s, -1), (s + .2, .15)) for s in (9.7, 11.2, 13.4, 14.8, 16.2)]; S((3.4, -.30), (9.0, -.34)); S((9.0, -.45), (16.8, -.32))
    for p in (((3.65, -.22), (4.35, -.24), (4.35, -.06), (3.65, -.05)), ((5.3, -.62), (6.0, -.64), (6.05, -.42), (5.3, -.42)), ((6.7, -.25), (7.2, -.25), (7.2, -.02), (6.7, -.02)), ((9.9, -.30), (10.9, -.30), (11.0, -.08), (9.9, -.08)), ((11.6, -.74), (13.1, -.74), (13.25, -.55), (13.1, -.36), (11.6, -.36), (11.45, -.55)), ((13.9, -.28), (14.6, -.28), (14.6, -.08), (13.9, -.08)), ((3.55, -.62), (4.4, -.65), (4.4, -.45), (3.55, -.44))): S(*p, close=True)
    for a, b in (((3.42, -.27), (6.3, -.29)), ((9.75, -.42), (16.7, -.29)), ((3.42, -.33), (6.3, -.35))): side.rivets(a, b, .07)
    for p in (((2.4, -1.2), (4.0, .4), (6.2, .4), (5.0, -1.2)), ((9.0, .4), (11.4, .4), (13.0, -1.2), (10.6, -1.2)), ((14.2, .5), (16.8, .5), (17, -1), (15.4, -1))): side.poly(p, k='camo')
    # fins: (height, station)
    F = lambda *p, **k: fin_.line(p, W, **k); H = [0, .28, 2.35, 2.62]; o = [(h, float(f_le(h))) for h in H] + [(h, float(f_te(h))) for h in H[::-1]]; inn = [(0, 13.14), (.24, 13.52), (2.28, 15.88), (2.42, 16.3), (2.42, 17.44), (0, 16.36)]; fin_.poly(o, k='ram'); fin_.poly([(-.1, 13.14)] + inn + [(-.1, 16.36)], v=0, k='ram'); fin_.line(inn, W); fin_.line([(.29, float(f_h(.29)) + .02), (2.09, float(f_h(2.09)) + .02)], .018); F((.29, 15.6), (.29, 16.6)); F((2.09, 16.6), (2.09, 17.5))
    for h in (.75, 1.3, 1.8): F((h, float(f_le(h)) + .22), (h, float(f_h(h)))); fin_.rivets((h + .03, float(f_le(h)) + .3), (h + .03, float(f_h(h)) - .08), .06)
    F((.0, 14.3), (.75, 14.75), (2.2, 16.3)); fin_.rivets((.3, 15.55), (2.05, 16.58), .06); F((.12, 14.6), (.12, 15.3), (.55, 15.45), (.55, 14.8), close=True); fin_.poly([(.9, 13), (2.8, 15), (2.8, 18), (2.0, 18), (1.2, 15.6)], k='camo')
    fin_.poly([(1.94, 14.5), (2.06, 14.5), (2.06, 18), (1.94, 18)], k='band'); fin_.poly([(2.10, 14.5), (2.13, 14.5), (2.13, 18), (2.10, 18)], k='band')
    K = Painter(M); s_ = Y0 - M.P[..., 1]; z = M.P[..., 2]; nz = M.N[..., 2]; flat = M.pmask('top', 'wing', 'stab', 'plate', 'bot', 'wingtip'); steep = M.pmask('fore', 'trunk'); fn = M.pmask('fin')
    bel = (steep & (nz < -.66)) | (flat & (nz < 0)); K.board('top', top, flat & (nz >= 0), K.x, s_); K.board('bot', bot, bel, K.x, s_); K.board('side', side, steep & ~bel, s_, z); h = (M.P - FO)[..., 0] * FD[0] + (M.P - FO)[..., 2] * FD[2]; K.board('fin', fin_, fn, h, s_); K.s = s_; K.h = h; return K
STYLE = dict(base='66707a', camo='515a65', ram='747d86', panel=.16, metal=.42, dirt=.85)
def details(M, K, T):
    q, s = T['q'], K.s; m = M.pmask; lou = K.get('louvre', .004); T['base'] = mix(T['base'], hexc('121315'), lou * .85); T['height'] -= lou * .012; T['base'] = mix(T['base'], hexc('c98a2e'), K.get('band') * clamp(.9 - T['wear'] - clamp(T['mid'] * 2)) * .85)
    # heat: titanium around the nozzles, burnt blue and straw towards the petal tips
    hot = sstep(16.75, 17.1, s) * m('top', 'trunk').astype(np.float32); T['base'] = mix(T['base'], hexc('5a5654') * (1 + T['mid'][..., None]), hot * .75); T['metal'] = lerp(T['metal'], .9, hot * .8); T['rough'] = lerp(T['rough'], .42, hot * .6)
    noz = m('nozzle'); r = np.hypot(np.abs(q[..., 0]) - XN, q[..., 2] - ZE); t = clamp((s - 17.2) / 1.1); inner = noz & (r < np.interp(s, [17.2, 17.8, 18.4], [.565, .515, .463])); wv = np.sin(t * 9 + T['mid'] * 7) * .5 + .5; c = hexc('77716a') * (1 - t[..., None] * .25); c = c * lerp(np.array([1.06, .98, .86]), np.array([.80, .86, 1.04]), (wv * sstep(.25, .9, t))[..., None]); c = c * (1 + T['mid'][..., None] * .5 + T['stre'][..., None] * .15); c = mix(c, hexc('1b1917'), sstep(.80, 1.0, t) * .55); T['base'] = np.where(noz[..., None], c, T['base']); T['metal'] = np.where(noz, .95, T['metal']); T['rough'] = np.where(noz, .36 + T['mid'] * .3 + T['stre'] * .1, T['rough']); T['height'] = np.where(noz, -.0016 * (np.abs(((s * 4.2) % 1) - .5) < .035) + T['mid'] * .0008, T['height'])
    ic = hexc('3a322c') * (1 + T['mid'][..., None] * .8); T['base'] = np.where(inner[..., None], mix(ic, hexc('8a7f74'), clamp(T['mid'] * 2)), T['base']); T['metal'] = np.where(inner, .7, T['metal']); T['rough'] = np.where(inner, .6, T['rough'])
    pipe = m('pipe'); solid(T, pipe, '2a2420', .7, .6); T['emit'] = np.where(pipe[..., None], hexc('ff5a12') ** 2.2 * (6. * sstep(15.9, 16.3, s)[..., None]), T['emit'])
    solid(T, m('duct'), '8f9294', .5, .15); T['base'] = np.where(m('duct')[..., None], T['base'] * lerp(1., .30, sstep(7.6, 10.2, s))[..., None], T['base']); solid(T, m('fan'), '4a4b4e', .35, .9)
    # soot behind the engines and from the gun, oil under the bays
    T['base'] = mix(T['base'], hexc('1d1b1a'), clamp((T['stre'] - .4) * 2) * sstep(14.8, 17, s) * m('top', 'trunk', 'boom', 'beaver') * .35); gx = np.abs(K.x - 1.38) ; T['base'] = mix(T['base'], hexc('151413'), m('top') * np.exp(-(gx / .07) ** 2) * sstep(8.05, 8.2, s) * sstep(10.4, 8.2, s) * (.35 + T['stre'] * .8))
    solid(T, m('baybox', 'brakebay', 'doorin'), 'c9cbc4', .55, .05); solid(T, m('gearleg'), 'b9bcba', .38, .35); solid(T, m('rim'), 'a8acae', .35, .5); solid(T, m('tyre'), '1a1a1b', .88, 0); solid(T, m('store'), 'b4b8ba', .45, .1); solid(T, m('aerial'), '43484d', .6, .1); solid(T, m('probe', 'wick', 'hole'), '2b2c2e', .4, .7)
    sen = m('sensor'); solid(T, sen, '4a2f14', .08, .9, .02); solid(T, m('gun'), '3b3e41', .42, .8)
    st = m('store'); T['base'] = np.where((st & (np.abs(s - 11.1) < .04))[..., None], hexc('c9a227'), T['base']); T['base'] = np.where((st & (np.abs(s - 11.9) < .03))[..., None], hexc('7a4a22'), T['base']); T['base'] = np.where((st & (s < 10.85))[..., None], hexc('55585a'), T['base'])
    # cockpit, seen through gold glass
    solid(T, m('sill', 'bow', 'bow2'), '34383c', .5, .3); si = m('sill') & (q[..., 2] < np.interp(s, [3.3, 4.2, 5.5, 7.6], [.38, .50, .64, .88])); solid(T, si, '23262a', .8, 0); solid(T, m('dash'), '1b1c1e', .85, 0); solid(T, m('seat'), '2a2c2e', .7, .1); y, z = q[..., 1], q[..., 2]; hx, hy, hz = 0, float(Y(5.25)), .955
    pad = m('seat') & (z > hz - .72) & (y > hy - .225) & (y < hy + .12); solid(T, pad, '4d5136', .92, 0); solid(T, m('p_suit'), '4c5540', .92, 0); solid(T, m('p_vest'), '363d33', .9, 0); solid(T, m('p_helmet'), 'c9ccce', .30, 0, .05); solid(T, m('p_visor'), '1a1c22', .06, .85, .02); solid(T, m('p_mask'), '26282a', .7, 0); solid(T, m('p_hose'), '2c2e30', .7, 0); solid(T, m('straps'), '6d6a55', .9, 0)
    hs = m('p_helmet') & (np.abs(q[..., 0]) < .022) & (z > hz + .03); T['base'] = np.where(hs[..., None], hexc('c98a2e'), T['base']); g = m('p_suit') & (y > hy + .19); solid(T, g, '2f3230', .85, 0)
    d = m('dash') & (M.N[..., 1] < -.8) & (z > .38) & (z < .66); gx, gz = (q[..., 0] * 7.2) % 1, (z * 7.2) % 1; scr = d & (gx > .08) & (gx < .92) & (gz > .08) & (gz < .92); T['emit'] = np.where(scr[..., None], np.array([.10, .75, .55]) * (.3 + (np.sin(gz * 60) > .3) * (np.sin(gx * 23 + gz * 9) > 0))[..., None], T['emit'])
    # lights
    for k, c, p in (('nav_r', '20ff70', 15), ('nav_l', 'ff2818', 15), ('white', 'fff2dc', 14), ('strip', 'b8ff9a', 3.4)): mm = m(k); T['base'] = np.where(mm[..., None], hexc(c) * .5 + .2, T['base']); T['metal'] = np.where(mm, 0, T['metal']); T['rough'] = np.where(mm, .25, T['rough']); T['emit'] = np.where(mm[..., None], linear(hexc(c)) * p, T['emit'])
    # what those lamps light up around them: tail floodlights on the fins, a green breath beside each strip
    P = np.stack([np.abs(M.P[..., 0]), M.P[..., 1], M.P[..., 2]], -1).astype(np.float32); lin_ = linear(T['base']).astype(np.float32); y = lambda s: float(Y(s)); own = m('nav_r', 'nav_l', 'white', 'strip', 'pipe', 'nozzle', 'dash')
    fin_c = FO + FD * 1.55 + np.array([0, float(Y(f_le(1.55))) - .55, 0]); L = [((3.3, y(16.9), .55), (1., .93, .80), 5.5), ((.25, y(14.9), 1.15), (1., .93, .80), 2.2), ((0, y(8.6), 1.75), (.9, .95, 1.), 1.5), ((5.35, y(13.05), .32), (.55, 1., .45), .10), ((1.70, y(8.62), .75), (.55, 1., .45), .10), (tuple(fin_c + FN * .3), (.55, 1., .45), .10), (tuple(fin_c - FN * .3), (.55, 1., .45), .10)]
    for p, c, e in L: d = np.array(p, np.float32) - P; r2 = (d ** 2).sum(-1); nl = clamp((d * M.N).sum(-1) / np.sqrt(r2 + 1e-6)); T['emit'] += (lin_ * np.array(c, np.float32)) * (nl * e / (r2 + .35) * ~own)[..., None]
