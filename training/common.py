import glob, json, numpy as np, pandas as pd, torch
from transformers import AutoModel, PreTrainedTokenizerFast
L=['en-US','hi-IN','ta-IN','te-IN','kn-IN','ml-IN','bn-BD','ur-PK']
def load(l,split):
    return pd.concat(pd.read_parquet(f,columns=['id','utt','intent']) for f in sorted(glob.glob(f'massive/{l}/{split}/*.parquet')))
def tokenizer(): return PreTrainedTokenizerFast(tokenizer_file='pruned/tokenizer.json',pad_token='<pad>')
class Net(torch.nn.Module):
    def __init__(s,path='pruned'):
        super().__init__(); s.enc=AutoModel.from_pretrained(path,attn_implementation='eager'); s.drop=torch.nn.Dropout(0.1); s.head=torch.nn.Linear(384,60)
    def forward(s,input_ids,attention_mask):
        h=s.enc(input_ids=input_ids,attention_mask=attention_mask).last_hidden_state
        k=attention_mask.unsqueeze(-1).to(h.dtype); return s.head(s.drop((h*k).sum(1)/k.sum(1)))
