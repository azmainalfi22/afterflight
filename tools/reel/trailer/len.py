# writes the shots' lengths from the plan into shots.js
import subprocess, json, os, re; os.chdir(os.path.dirname(os.path.abspath(__file__)))
L={k:json.loads(subprocess.run(['python3','-c','import plan,json;print(json.dumps({n:round((plan.T[n][1]-plan.T[n][0])/30+.04,3) for n in plan.T if not n.startswith("black")}))'],env={**os.environ,'KIND':k},capture_output=True,text=True).stdout) for k in ('wide','up')}
s=open('shots.js').read(); s=re.sub(r"const LEN = .*?\[TALL", lambda m:"const LEN = "+json.dumps(L)+"[TALL", s); open('shots.js','w').write(s)
