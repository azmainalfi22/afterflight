"""Colours of the hangar's other jets. One recipe, five characters: a base coat, a camouflage made of noise or facets,
one loud accent, and the same tired metal, soot and glass on all of them."""
from enemy import *
from paint import paint_stealth, Painter
C = dict(
    wagtail=dict(base='c3c6c4', camo='9ea6a8', belly='d9dad5', acc='e8a413', ram='8d9496', dirt=.55, metal=.25, camo_f=.55, camo_t=.50, y0=7.9, L=14.2),
    shearwater=dict(base='2f5560', camo='1f3c48', belly='a9bcbd', acc='d8e4e2', ram='27474f', dirt=.6, metal=.3, camo_f=.42, camo_t=.48, y0=9.1, L=15.6),
    ironbark=dict(base='5f6a45', camo='463a2c', belly='8d9180', acc='d65a1c', ram='4b5438', dirt=1., metal=.2, camo_f=.38, camo_t=.52, y0=8.6, L=16.6),
    southerly=dict(base='4c5966', camo='36414e', belly='97a3ac', acc='d9511f', ram='2b333b', dirt=.8, metal=.35, camo_f=.30, camo_t=.50, y0=12.2, L=21.8),
    umbra=dict(base='2a2832', camo='34313f', belly='26252d', acc='7d62d8', ram='201f27', dirt=.45, metal=.5, camo_f=.0, camo_t=.5, y0=9.6, L=16.8))
_g = lambda c, a: [c[0], c[1], c[2], a]
GLASS = {k: {'pbrMetallicRoughness': {'baseColorFactor': c, 'metallicFactor': .4, 'roughnessFactor': .035}, 'alphaMode': 'BLEND'} for k, c in dict(wagtail=[.55, .62, .66, .34], shearwater=[.45, .62, .62, .36], ironbark=[.62, .66, .60, .32], southerly=[.50, .42, .30, .44], umbra=[.62, .46, .80, .46]).items()}
def accents(name):
    """Loud paint and formation lights, drawn on the plan and side boards. v runs nose to tail."""
    c = C[name]; o = c['y0']; L = c['L']; S = lambda q: [(x, s - o) for x, s in q]; Z = lambda q: [(s - o, z) for s, z in q]
    def f(B):
        t, b, d = B['top'], B['bot'], B['side']; acc = lambda sh, q: sh.poly(q, k='accent'); glow = lambda q: d.poly(Z(q), k='light')
        if name == 'wagtail':
            for sh in (t, b): acc(sh, S([(3.35, 7.5), (4.4, 8.6), (4.4, 10.4), (3.35, 10.4)])); acc(sh, S([(3.05, 7.4), (3.20, 7.5), (3.20, 10.4), (3.05, 10.4)])); acc(sh, S([(1.9, 12.0), (2.8, 12.8), (2.8, 14.4), (1.9, 14.4)]))
            acc(d, Z([(11.0, 1.25), (15, 1.25), (15, 2.9), (12.2, 2.9)])); acc(d, Z([(10.7, 1.02), (15, 1.02), (15, 1.14), (10.85, 1.14)])); acc(t, S([(0, 5.9), (.10, 6.2), (.10, 10.5), (0, 10.5)])); glow([(2.0, .06), (2.7, .08), (2.7, .13), (2.0, .11)]); glow([(12.55, 1.7), (12.68, 1.7), (12.95, 2.3), (12.82, 2.3)])
        if name == 'shearwater':
            for sh in (t, b): acc(sh, S([(3.9, 10.9), (4.15, 11.2), (4.15, 13.7), (3.9, 13.7)])); acc(sh, S([(4.3, 11.4), (4.42, 11.5), (4.42, 13.7), (4.3, 13.7)]))
            acc(d, Z([(12.7, 1.9), (15.2, 1.9), (15.2, 2.25), (13.2, 2.25)])); acc(d, Z([(13.4, 2.38), (15.2, 2.38), (15.2, 2.5), (13.55, 2.5)])); glow([(2.6, .10), (3.3, .13), (3.3, .18), (2.6, .15)]); glow([(13.0, 1.2), (13.12, 1.2), (13.4, 1.75), (13.28, 1.75)])
        if name == 'ironbark':
            for sh in (t, b): acc(sh, S([(8.5, 7), (9.4, 7), (9.4, 9.2), (8.5, 9.2)]))
            acc(d, Z([(13.3, 1.75), (16, 1.75), (16, 2.4), (13.3, 2.4)])); acc(d, Z([(9.05, .3), (9.32, .3), (9.32, 2.1), (9.05, 2.1)])); d.poly(Z([(0, -1.2), (1.05, -1.2), (.7, .4), (0, .4)]), k='ram'); glow([(3.0, -.10), (3.9, -.08), (3.9, -.02), (3.0, -.04)]); glow([(14.2, .9), (14.32, .9), (14.32, 1.5), (14.2, 1.5)])
        if name == 'southerly':
            for sh in (t, b): acc(sh, S([(5.6, 13.6), (6.0, 14.0), (6.0, 16.1), (5.6, 16.1)])); acc(sh, S([(3.5, 18.6), (3.8, 18.9), (3.8, 21.2), (3.5, 21.2)]))
            acc(d, Z([(17.4, 1.95), (21, 1.95), (21, 2.55), (18.1, 2.55)])); acc(d, Z([(18.3, 2.7), (21, 2.7), (21, 2.84), (18.45, 2.84)])); [sh.poly(S([(0, 0), (1, 0), (1, 1.75), (0, 1.5)]), k='ram') for sh in (t, b)]; d.poly(Z([(0, -1), (1.6, -1), (1.6, 1), (0, 1)]), k='ram'); glow([(3.2, .16), (4.1, .18), (4.1, .24), (3.2, .22)]); glow([(17.9, 1.1), (18.05, 1.1), (18.5, 1.8), (18.35, 1.8)])
        if name == 'umbra':
            for sh in (t, b): sh.line(S([(1.2, 5.6), (5.75, 13.45)]), .11, k='ram'); sh.line(S([(1.55, 6.9), (5.4, 13.55)]), .016, k='accent')
            acc(t, S([(1.9, 14.9), (3.6, 15.9), (3.6, 16.05), (1.9, 15.05)])); t.poly(S([(4.9, 12.35), (5.06, 12.63), (5.06, 12.75), (4.9, 12.47)]), k='light'); glow([(3.0, -.02), (3.7, .0), (3.7, .035), (3.0, .015)])
    return f
def details(name):
    c = C[name]
    def f(M, K, T):
        P, N, q, m = M.P, M.N, T['q'], M.pmask; s = c['y0'] - P[..., 1]; body = m('body', 'spine', 'hump', 'cowl', 'wing', 'fin', 'stab', 'canard', 'flap', 'aileron', 'rudder', 'rudder_r', 'elev', 'lerx', 'boom', 'vent', 'fair', 'mid', 'pyl', 'pod', 'finpod', 'beaver', 'elevon', 'coaming').astype(np.float32)
        # camouflage: soft clouds for the painted ones, tilted facets for the quiet one
        if c['camo_f']: k = sstep(c['camo_t'] - .035, c['camo_t'] + .035, fbm(q * np.array([1, .8, 1.4], np.float32), c['camo_f'], 3))
        else: h, _ = plates(q, .62, 3.); k = h
        T['base'] = mix(T['base'], hexc(c['camo']) * (1 + T['mid'][..., None] * .3), k * body * .85); under = sstep(.15, .55, -N[..., 2]) * body; T['base'] = mix(T['base'], hexc(c['belly']) * (1 + T['mid'][..., None] * .25 + T['fine'][..., None] * .06), under * .8 * (1 - T['grime'] * .6))
        a = K.get('accent', .002); T['base'] = mix(T['base'], hexc(c['acc']) * (1 + T['mid'][..., None] * .2), a * body * clamp(.98 - T['wear'] * .9 - clamp(T['mid'] - .2) * 2)); T['rough'] = lerp(T['rough'], .40, a * body * .6); T['metal'] = lerp(T['metal'], .05, a * body)
        if name == 'umbra': e = clamp(1 - np.abs(N[..., 2])); T['base'] = mix(T['base'], hexc('4a3f86'), e * .22 * body); T['rough'] = lerp(T['rough'], .34, body * .5)
        lit = K.get('light', .002); T['emit'] += lit[..., None] * np.array([.55, 1., .42] if name != 'umbra' else [.55, .40, 1.]) * 2.4; T['base'] = mix(T['base'], hexc('b9c7a0'), lit)
        # heat and soot
        L = c['L']; hot = sstep(L * .80, L * .88, s) * m('body', 'fair', 'mid', 'cowl') if name != 'ironbark' else sstep(11.2, 11.9, s) * m('cowl'); T['base'] = mix(T['base'], hexc('57524e') * (1 + T['mid'][..., None]), hot * .55); T['base'] = mix(T['base'], hexc('1b1918'), clamp((T['stre'] - .45) * 2.2) * sstep(L * .62, L * .95, s) * body * .3)
        noz = m('nozzle'); w = np.sin(s * 11 + T['mid'] * 6) * .5 + .5; tone = hexc('6b655f') * lerp(np.array([1.06, .97, .86]), np.array([.80, .84, 1.02]), w[..., None]); T['base'] = np.where(noz[..., None], tone * (1 + T['mid'][..., None] * .4), T['base']); T['metal'] = np.where(noz, .92, T['metal']); T['rough'] = np.where(noz, .38 + T['mid'] * .2, T['rough'])
        pipe = m('pipe'); solid(T, pipe, '2a2420', .7, .6); T['emit'] = np.where(pipe[..., None], hexc('ff5a12') ** 2.2 * 5., T['emit'])
        th = m('throat'); solid(T, th, 'aeb1b0', .5, .1); T['base'] = np.where(th[..., None], T['base'] * lerp(.95, .22, clamp((1 - M.ao) * 1.7))[..., None], T['base']); solid(T, m('fan'), '3c3e42', .34, .9); solid(T, m('edge'), '8b9094', .36, .8); solid(T, m('bare'), '4b4e52', .36, .9); solid(T, m('gunport'), '2c2e30', .5, .6)
        if name == 'ironbark': g = np.exp(-((s - .3) / 1.1) ** 2) * m('body') * clamp(.35 + T['stre']); T['base'] = mix(T['base'], hexc('121110'), g * .85)
        else: T['base'] = mix(T['base'], hexc('16171a'), m('body') * sstep(.60, .85, N[..., 2]) * sstep(L * .07, L * .09, s) * (s < L * .215) * .92); T['rough'] = np.where(m('body') & (s < L * .215) & (N[..., 2] > .72), .75, T['rough'])        # no glare in the pilot's eyes
        solid(T, m('frame'), '2b2e31', .45, .4); solid(T, m('well', 'dash', 'well_wall'), '17181a', .85, 0); solid(T, m('seat'), '2a2c2e', .7, .1); solid(T, m('hudglass'), '1f3a30', .1, .2); solid(T, m('gearleg'), 'b9bcba', .38, .35); solid(T, m('rim'), 'a8acae', .35, .5); solid(T, m('tyre'), '1a1a1b', .88, 0); solid(T, m('store'), 'b4b8ba', .45, .1); solid(T, m('pylon'), '565d61', .5, .3); solid(T, m('lamp'), 'c8c4b0', .2, .1)
        st = m('store'); T['base'] = np.where((st & (P[..., 1] % 1.3 > 1.24))[..., None], hexc('c9a227'), T['base']); solid(T, m('p_suit'), '4d543f', .85, 0); solid(T, m('p_helmet'), 'e4e4de', .32, .05); solid(T, m('p_visor'), '10100c', .06, .6, .02); solid(T, m('p_mask', 'p_hose'), '22252a', .6, 0); hp = m('p_helmet') & (np.abs(P[..., 0]) < .035); T['base'] = np.where(hp[..., None], hexc(c['acc'] if name != 'shearwater' else '2aa3a8'), T['base'])
    return f
def paint_fleet(M, name):
    c = C[name]; K = auto_boards(M, 1.05 if name != 'southerly' else 1.35, .0085, True, 11, accents(name)); K.s = c['y0'] - M.P[..., 1]
    return paint_stealth(M, K, dict(base=c['base'], camo=c['camo'], ram=c['ram'], panel=.15, metal=c['metal'], dirt=c['dirt']), details(name))
