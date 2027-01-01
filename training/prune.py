"""Trim multilingual-e5-small's vocabulary to English + Indian scripts. Uses no test data."""
import json, re, sys, torch
from safetensors.torch import load_file
from transformers import AutoModel, AutoConfig
CAP={'latin':12000,'arab':7000}
BLOCKS={'deva':(0x900,0x97F),'beng':(0x980,0x9FF),'gujr':(0xA80,0xAFF),'taml':(0xB80,0xBFF),
        'telu':(0xC00,0xC7F),'knda':(0xC80,0xCFF),'mlym':(0xD00,0xD7F),'arab':(0x600,0x6FF)}
tj=json.load(open('base/tokenizer.json',encoding='utf-8')); V=tj['model']['vocab']
def kind(p):
    s=p.replace('\u2581','').replace('\u200c','').replace('\u200d','')
    if s=='' : return 'common'
    ks=set()
    for c in s:
        o=ord(c)
        for k,(a,b) in BLOCKS.items():
            if a<=o<=b: ks.add(k); break
        else:
            if c.isascii() and c.isalpha(): ks.add('latin')
            elif c.isascii(): ks.add('common')
            else: return None
    ks.discard('common')
    return 'common' if not ks else (ks.pop() if len(ks)==1 else None)
import glob, pandas as pd
from tokenizers import Tokenizer
T=Tokenizer.from_file('base/tokenizer.json'); LS=['en-US','hi-IN','ta-IN','te-IN','kn-IN','ml-IN','bn-BD','ur-PK','hi-Latn','none']
seen=set()
for l in LS:
    for f in glob.glob(f'massive/{l}/train/*.parquet'):
        for e in T.encode_batch(('query: '+pd.read_parquet(f,columns=['utt']).utt).tolist()): seen|=set(e.ids)
special=seen|{a['id'] for a in tj['added_tokens']}|{0,1,2,3}
keep=[];n={}
for i,(p,s) in enumerate(V):
    if i in special: keep.append(i); continue
    k=kind(p)
    if k is None: continue
    if k in CAP and n.get(k,0)>=CAP[k] and len(p.replace('\u2581',''))>1: continue
    n[k]=n.get(k,0)+1; keep.append(i)
for a in tj['added_tokens']:
    if a['id'] not in keep: keep.append(a['id'])
keep=sorted(keep); old2new={o:i for i,o in enumerate(keep)}
print('kept',len(keep),'of',len(V),n)
tj['model']['vocab']=[V[i] for i in keep if i<len(V)]
tj['model']['unk_id']=old2new[tj['model']['unk_id']]
for a in tj['added_tokens']: a['id']=old2new[a['id']]
import os; os.makedirs('pruned',exist_ok=True)
json.dump(tj,open('pruned/tokenizer.json','w',encoding='utf-8'),ensure_ascii=False)
m=AutoModel.from_pretrained('base'); E=m.get_input_embeddings().weight.data
m.resize_token_embeddings(len(keep)); m.get_input_embeddings().weight.data.copy_(E[torch.tensor(keep)])
m.config.vocab_size=len(keep); m.save_pretrained('pruned')
P=sum(p.numel() for p in m.parameters()); print('params',P,'int8 est MB',round(P/1e6,1))
json.dump(keep,open('pruned/keep.json','w'))
