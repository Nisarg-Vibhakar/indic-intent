import os,torch,onnxruntime as ort
from transformers import AutoConfig,AutoModel,PreTrainedTokenizerFast
from onnxruntime.quantization import quantize_dynamic,QuantType
class Net(torch.nn.Module):
    def __init__(s):
        super().__init__(); c=AutoConfig.from_pretrained('train2/out/config.json'); c._attn_implementation='eager'; s.enc=AutoModel.from_config(c); s.head=torch.nn.Linear(384,61)
    def forward(s,input_ids,attention_mask):
        h=s.enc(input_ids=input_ids,attention_mask=attention_mask).last_hidden_state; k=attention_mask.unsqueeze(-1).to(h.dtype); return s.head((h*k).sum(1)/k.sum(1))
m=Net().eval(); print(m.load_state_dict(torch.load('train2/out/best.pt')))
t=PreTrainedTokenizerFast(tokenizer_file='final/tokenizer.json',pad_token='<pad>')(['query: hello there','query: नमस्ते'],padding=True,return_tensors='pt'); a=(t['input_ids'],t['attention_mask'])
torch.onnx.export(m,a,'final/fp32.onnx',input_names=['input_ids','attention_mask'],output_names=['logits'],dynamic_axes={'input_ids':{0:'b',1:'n'},'attention_mask':{0:'b',1:'n'},'logits':{0:'b'}},opset_version=17,dynamo=False)
quantize_dynamic('final/fp32.onnx','final/model_int8.onnx',weight_type=QuantType.QInt8,per_channel=True)
print('MB',[os.path.getsize('final/'+f)/1e6 for f in ('model_int8.onnx','tokenizer.json')])
