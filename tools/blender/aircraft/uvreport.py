from kit import *
M = Model.load(sys.argv[1]); a = tri_area(np.dstack([M.data['uv'], np.zeros(M.data['uv'].shape[:2])])); n = np.bincount(M.data['pid'], a); r = sorted([(float(v), M.sk[1][i].name) for i, v in enumerate(n)], reverse=True)
print('sum', round(sum(n), 3)); print(' '.join(f'{k}:{v * 100:.1f}' for v, k in r[:40]))
