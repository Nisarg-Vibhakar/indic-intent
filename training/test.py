"""One-time test on the held-out split, using the shipped int8 file. Run one process per language: python test_final.py hi-IN"""
import sys, time, json, onnxruntime as ort; from common import *
l=sys.argv[1]; o=ort.SessionOptions(); o.intra_op_num_threads=1; s=ort.InferenceSession('final/model_int8.onnx',o); tok=PreTrainedTokenizerFast(tokenizer_file='final/tokenizer.json',pad_token='<pad>')
d=load(l,'test'); X=tok(['query: '+u.lower() for u in d.utt],truncation=True,max_length=64)['input_ids']; y=d.intent.to_numpy(); ok=[]; ms=[]
for x,t in zip(X,y):
    a=np.array([x],np.int64); b=time.perf_counter(); p=s.run(None,{'input_ids':a,'attention_mask':np.ones_like(a)})[0]; ms.append((time.perf_counter()-b)*1e3); ok.append(int(p.argmax()==t))
r=dict(lang=l,n=len(ok),acc=round(float(np.mean(ok)),4),p50_ms=round(float(np.median(ms)),1),p95_ms=round(float(np.percentile(ms,95)),1)); json.dump(r,open(f'final/test_{l}.json','w')); print(r)
