"""python holdtest.py <model.onnx> <tokenizer.json> : locked Hinglish and not-a-command phrases"""
import sys,json,numpy as np,onnxruntime as ort
from transformers import PreTrainedTokenizerFast
s=ort.InferenceSession(sys.argv[1]); tok=PreTrainedTokenizerFast(tokenizer_file=sys.argv[2],pad_token='<pad>'); N=json.load(open('intents.json'))+['none']
def f(u):
    a=np.array([tok('query: '+u.lower(),truncation=True,max_length=64)['input_ids']],np.int64); z=s.run(None,{'input_ids':a,'attention_mask':np.ones_like(a)})[0][0]; p=np.exp(z-z.max()); p/=p.sum(); return N[p.argmax()],float(p.max())
H=json.load(open('holdout2.json')); S=json.load(open('stress.json')); G=json.load(open('gujarati.json'))['items']
sets={'hinglish LOCKED':H['hinglish'],**{'none-'+k+' LOCKED':[(u,None) for u in v] for k,v in H['none'].items()},**{'stress '+k:v for k,v in S.items()},'gujarati':G}
for n,I in sets.items():
    R=[(u,w,*f(u)) for u,w in I]; ok=[(g==w) if w else (g=='none' or c<.5) for u,w,g,c in R]; print(n,sum(ok),'/',len(ok))
    if '-v' in sys.argv: [print('    ',u[:48],'| want',w or 'none','| got',g,round(c,2)) for (u,w,g,c),k in zip(R,ok) if not k]
