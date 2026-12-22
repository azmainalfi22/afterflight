"""Five more offices. The SB-3D's cockpit is built, then taken apart and put together again for each jet: other canopy
frames, other screens and gauges, other colours, and lighter hands so that all of them stay small.
    python pits.py wagtail|shearwater|ironbark|southerly|umbra [clay|all] [norender]"""
import re
import cockpit as C
from cockpit import *
STYLE = {   # panel, walls, frame, stripe, legend light, glass over the head
    'wagtail': dict(panel='8c9195', wall='6f7679', frame='c3c6c4', seat='3c4144', stripe='e8a413', light=[.95, .80, .45], glare='1a1b1c', canopy=[1, 1, 1, .015]),
    'shearwater': dict(panel='25383d', wall='2c454b', frame='1f3338', seat='23373b', stripe='2aa3a8', light=[.35, .95, 1.], glare='15191a', canopy=[.85, 1, 1, .02]),
    'ironbark': dict(panel='4b513c', wall='5a6048', frame='3c4130', seat='3a3626', stripe='d65a1c', light=[1., .62, .22], glare='191812', canopy=[1, 1, .95, .03]),
    'southerly': dict(panel='2b323a', wall='39434d', frame='242b32', seat='2b2f34', stripe='d9511f', light=[1., .42, .20], glare='131416', canopy=[1, .95, .85, .03]),
    'umbra': dict(panel='15141a', wall='1c1a24', frame='121118', seat='1d1b26', stripe='7d62d8', light=[.66, .50, 1.], glare='0c0b10', canopy=[.85, .78, 1, .035])}
def build(name):
    M = C.build(); M.name = name + '_pit'; P = lambda rx: [p for p in M.parts if re.fullmatch(rx, p.name)]
    def drop(rx): L = set(map(id, P(rx))); M.parts[:] = [p for p in M.parts if id(p) not in L]
    def move_(rx, f):
        for p in P(rx):
            v = np.empty(len(p.ob.data.vertices) * 3); p.ob.data.vertices.foreach_get('co', v); v = f(v.reshape(-1, 3)); p.ob.data.vertices.foreach_set('co', v.ravel()); p.ob.data.update()
    # a screen with its bezel and buttons, scaled about its own middle and slid along the panel (u right, v down)
    def screen(i, k, du=0., dv=0.):
        c0 = onp(*[(-.232, .118), (0, .128), (.232, .118)][i], 0); f = lambda v: c0 + (v - c0) * k + PX * du + PV * dv; move_(fr'(screen_{i + 1}|bezel{i}|osb{i}\d(True|False)|osc{i}\d-?1|bk{i}-?1)', f); n = M.nodes[f'screen_{i + 1}']; n['pivot'] = f(np.array(n['pivot']))
    def light(rx, r):
        for p in P(rx): o = p.ob; m = decimated(from_obj(o), r); n = to_obj('d', (m[0], m[1], None)); o.data = n.data
    # what the pilot does not look at stays simple: small files matter more here than the stitching on a boot
    drop(r'pk\d+|pipe\d|hose|vest|eject|ufk\d|tgr?\d+|grab|railpad|latch\d|clip|buck.*|gstrap.*|lap.*|bk\d.*|con[LR]k\d+[12]\d|con[LR]t\d+[02]|pedal.*|fwd|slot|floor|boot|con[LR]edge')
    light('hand[LR]', .115); light('arm[LR]', .2); light('leg', .10); light('torso', .11); light(r'osb.*|osc.*|key\d+|con[LR]b\d+', .32); light('rail|rear|canopy', .34); light(r'con[LR]k\d+|grip|tgrip|glare|gr\d', .36); light('seat.*|strap.*|mir.*|jett|gearh|hudbox|con[LR]pl\d', .4); A = M.add
    for p in M.parts: p.smooth = max(p.smooth, 62 if p.tag in ('button', 'key', 'knob', 'metal', 'plate', 'bezel') or p.name[:4] in ('lamp', 'conL', 'conR') else p.smooth)
    frame = dict(tag='frame', dens=1.1, smooth=50); drop(r'con[LR]t\d+[012][13]|con[LR]b\d+[02][02]')
    def hoop(y, w, top, foot, sec, lean=.02, n='h'): h, c, o = arch(y, w, top, foot, sec, lean=lean); A(n, h, **frame); return c, o
    bar = lambda n, pts, r: A(n, tube(catmull(pts, 11), r, 6), mir=True, **frame)
    if name == 'wagtail':      # nothing between the pilot and the sky; two screens that matter and a small one
        drop(r'hoop\d?|bolt\d+|mir\w*[02]|compass|gr[03]'); screen(1, .84, 0, -.012); screen(0, 1.06, .012); screen(2, 1.06, -.012); bar('rimtop', [(.455, .62, -.262), (.36, .80, -.255), (.20, .92, -.250), (.0, .95, -.248)], .010); move_(r'mir\w*1', lambda v: v + [.0, .10, -.045])
    if name == 'shearwater':   # one thin bow far forward, a wide middle screen
        drop(r'hoop\d?|bolt\d+|mir\w*1|compass|gr\d|latch\d'); hoop(.70, .44, .262, -.30, (.018, .012), lean=.05, n='bow'); screen(1, 1.24, 0, .010); screen(0, .92, -.030); screen(2, .92, .030); move_(r'mir\w*[02]', lambda v: v * [.96, 1.12, .93])
    if name == 'ironbark':     # flat armoured windscreen between two posts, a wall of gauges, small screens
        drop(r'mir\w*1|compass'); [bar(f'post{i}', [(x, y0, -.268), (x * .99, (y0 + y1) / 2 + .01, .0), (x * .86, y1, .262)], r) for i, (x, y0, y1, r) in enumerate(((.205, .93, .70, .017),))]; A('header', tube(catmull([(-.19, .69, .262), (0, .685, .275), (.19, .69, .262)], 12), .016, 7), **frame); screen(1, .78, 0, .024); screen(0, .86, 0, .012); screen(2, .86, 0, .012)
        for i, (u, v) in enumerate(((-.300, .335), (-.222, .335), (.222, .335), (.300, .335), (-.122, .022), (.122, .022), (-.122, .098), (.122, .098))):
            src = P('gr0')[0]; m = from_obj(src.ob); d = onp(u, v) - onp(-.300, .265); A(f'grx{i}', (m[0] + d, m[1], None), tag='gauge', proj=src.proj, dens=1.2)
    if name == 'southerly':    # a long canopy: heavy hoop, a spine along the top, big outer screens
        drop(r'mir\w*[02]|bolt\d+|compass|gr[12]'); A('spine', move(bevelled(box((0, .10, 0), (.040, .90, .020)), .006, 2), (0, 0, .318), rotm(-.03, 0, 0)), **frame); hoop(.30, .505, .330, -.30, (.022, .012), n='bow'); screen(0, 1.10, -.006); screen(2, 1.10, .006); screen(1, .96); move_(r'mir\w*1', lambda v: v + [0, -.02, -.012])
    if name == 'umbra':        # one dark sheet of glass across the whole panel
        drop(r'hoop\d?|bolt\d+|mir\w*|compass|gr\d|osb.*|osc.*|bk.*|bezel\d|lamp.*|tg.*|key\d+|ufk\d|jett|latch\d|grab|ufc'); [screen(i, 1.10, d, .012) for i, d in ((0, .010), (1, 0), (2, -.010))]; A('sheet', move(bevelled(prism(rounded([(-.350, -.262), (.350, -.262), (.350, -.020), (-.350, -.020)], .02, 24), .0005, .004), .001, 1), PO, PR), tag='sheet', dens=.8); bar('rimtop', [(.455, .62, -.262), (.36, .80, -.255), (.20, .92, -.250), (.0, .95, -.248)], .007)
        A('glowline', tube([tuple(onp(x, .285, .004)) for x in np.linspace(-.34, .34, 9)], .0022, 5), tag='glow')
    return M
def recolour(name, inner):
    s = STYLE[name]
    def f(M, T, **k):
        m = M.pmask; mid = T['mid'][..., None]; tint = lambda t, c, a: T.__setitem__('base', np.where(m(*t)[..., None], T['base'] * (1 - a) + hexc(c) * (1 + mid * .5) * a, T['base']))
        dark = T['base'].max(-1, keepdims=True) < .09; keep = T['base'].copy(); tint(('panel', 'console', 'plate', 'bezel'), s['panel'], .82); T['base'] = np.where(dark, keep, T['base']); tint(('wall',), s['wall'], .85); tint(('frame',), s['frame'], .9); tint(('seat', 'pad'), s['seat'], .8); tint(('glare',), s['glare'], .8)
        st = m('stripe'); T['base'] = np.where((st & (T['base'].max(-1) > .3))[..., None], hexc(s['stripe']), T['base']); lit = T['emit'].max(-1, keepdims=True) * m('panel', 'bezel', 'key', 'gauge', 'plate', 'console')[..., None]; T['emit'] = np.where(lit > 0, lit * np.array(s['light']) * 1.05, T['emit'])
        solid(T, m('sheet'), '050507', .10, .1, .02); g = m('glow'); solid(T, g, '0a0812', .4, 0); T['emit'] = np.where(g[..., None], np.array(s['light']) * 1.6, T['emit']); return inner(M, T, **k)
    return f
if __name__ == '__main__':
    name = sys.argv[1]; mode = sys.argv[2] if len(sys.argv) > 2 else 'all'; M = build(name); V = [CAMS[int(c)] for c in os.environ.get('V', '0')]
    if mode == 'clay': M.finish(clay=True); clay([M.sk], V, f'{WORK}/{name}_pit.png', res=(620, 350), spp=8, sun=(40, 0, 150)); sys.exit()
    M.finish(size=int(os.environ.get('TEX', 896)), ao=int(os.environ.get('AO', 32)), dist=1.2); C.pack_tex = recolour(name, C.pack_tex); M.uvmats = ('screen',); T = C.paint(M); T['emit_size'] = 448
    M.export(T, {'glass': GLASS, 'canopy': dict(CANOPY, pbrMetallicRoughness=dict(CANOPY['pbrMetallicRoughness'], baseColorFactor=STYLE[name]['canopy'])), 'screen': SCREEN}, quality=dict(base=76, orm=62, normal=74, emit=76))
