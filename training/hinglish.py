"""Devanagari -> everyday Hinglish spelling: schwa deletion, common word spellings, random spelling variation,
and English loanwords restored from the parallel English sentence."""
import re, random, difflib, unicodedata
C=dict(zip('कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ',"k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h l".split()))
NU={'क':'k','ख':'kh','ग':'g','ज':'z','ड':'d','ढ':'dh','फ':'f','य':'y','र':'r','ऩ':'n'}
V=dict(zip('अआइईउऊऋएऐओऔऑऍ',"a aa i ee u oo ri e ai o au o a".split())); M=dict(zip('ािीुूृेैोौॉॅ',"aa i ee u oo ri e ai o au o a".split()))
W={'है':'hai','हैं':'hain|hai','में':'mein|me','मैं':'main|mai','नहीं':'nahi|nahin','क्या':'kya','का':'ka','की':'ki','के':'ke','को':'ko','से':'se','और':'aur|or','यह':'yeh|ye','ये':'ye|yeh','वह':'woh|wo','वो':'wo|woh','मुझे':'mujhe|muje','मेरा':'mera','मेरी':'meri','मेरे':'mere','करो':'karo','करें':'karein|kare|karen','कर':'kar','दो':'do','दें':'dein|de','लिए':'liye|lie','पर':'par|pe','कल':'kal','आज':'aaj|aj','अभी':'abhi','कितने':'kitne','बजे':'baje','सुबह':'subah|subha','शाम':'shaam|sham','रात':'raat|rat','बंद':'band','चालू':'chalu|chaalu','गाना':'gaana|gana','गाने':'gaane|gane','आवाज़':'awaaz|awaz|aawaz','आवाज':'awaaz|awaz|aawaz','बारिश':'baarish|barish','मौसम':'mausam|mosam','समय':'samay','क्यों':'kyon|kyu|kyun','कैसे':'kaise','कैसा':'kaisa','कौन':'kaun|kon','हूँ':'hoon|hu|hun','हूं':'hoon|hu|hun','हो':'ho','था':'tha','थी':'thi','एक':'ek','कोई':'koi','कुछ':'kuch|kuchh','मेल':'mail','ईमेल':'email','लगाओ':'lagao','बताओ':'batao','बताएं':'batayein|bataye','जगा':'jaga','चलाओ':'chalao','बजाओ':'bajao','तक':'tak','बत्ती':'batti','नया':'naya','नई':'nayi|nai','नए':'naye|nae','गई':'gayi|gai','गए':'gaye|gae','बहुत':'bahut|bohot'}
def base(w):
    w=unicodedata.normalize('NFD',w); out=[]; i=0
    while i<len(w):
        c=w[i]
        if c in C:
            b=C[c]; i+=1
            if i<len(w) and w[i]=='\u093c': b=NU.get(c,b); i+=1
            if i<len(w) and w[i]=='\u094d': out.append([b,'']); i+=1
            elif i<len(w) and w[i] in M: out.append([b,M[w[i]]]); i+=1
            else: out.append([b,'@'])
        elif c in V: out.append(['',V[c]]); i+=1
        elif c in 'ंँ': out.append(['n','']); i+=1
        elif c=='ः': out.append(['h','']); i+=1
        elif '\u0966'<=c<='\u096f': out.append([str(ord(c)-0x966),'']); i+=1
        elif c in '\u200c\u200d\u093c': i+=1
        else: out.append([c,'']); i+=1
    if len(out)>1 and out[-1][1]=='@': out[-1][1]=''
    for j in range(len(out)-2,0,-1):
        if out[j][1]=='@' and out[j-1][1]!='' and out[j+1][1]!='' and out[j+1][0]: out[j][1]=''
    s=''.join(a+('a' if b=='@' else b) for a,b in out)
    s=re.sub(r'n(?=[pbm])','m',s); return re.sub(r'aa$','a',re.sub(r'ee$','i',re.sub(r'oo$','u',s)))
def skel(s):
    s=s.lower().replace('tch','ch').replace('ight','it').replace('tion','shn').replace('ph','f').replace('ck','k').replace('sh','s').replace('ch','c').replace('th','t'); s=re.sub(r'c(?=[eiy])','s',s).replace('c','k').replace('q','k').replace('x','ks').replace('w','v').replace('z','j').replace('g','j')
    return re.sub(r'(.)\1+',r'\1',re.sub(r'[aeiouyh]','',s))
def vary(s,r):
    for a,b,p in (('aa','a',.45),('ee','i',.4),('oo','u',.4),('v','w',.35),('ph','f',.5),('chh','ch',.6),('sh','s',.05)):
        if a in s and r.random()<p: s=s.replace(a,b)
    return s
LOAN={}
def learn(pairs):
    from collections import Counter,defaultdict
    n=defaultdict(Counter); tot=Counter()
    for hi,en in pairs:
        E=[e for e in re.findall(r"[a-z]+",en.lower()) if len(e)>2]
        for t in re.findall(r'[\u0900-\u097f\u200c\u200d]+',hi.replace('।','')):
            t=unicodedata.normalize('NFC',t); tot[t]+=1; b=base(t); k=skel(b)
            for e in E:
                if len(k)>1 and skel(e)==k and difflib.SequenceMatcher(None,b,e).ratio()>=.4: n[t][e]+=1
    for t,c in n.items():
        e,m=c.most_common(1)[0]
        if m>=2 and m/tot[t]>=.3 and t not in W: LOAN[t]=e
def romanise(hi,en,r):
    E=[e for e in re.findall(r"[a-z]+",en.lower()) if len(e)>2]; out=[]
    for t in re.findall(r'[\u0900-\u097f\u200c\u200d]+|[^\u0900-\u097f]+',hi.replace('।','')):
        if not re.match(r'[\u0900-\u097f]',t): out.append(t); continue
        t=unicodedata.normalize('NFC',t)
        if t in W: out.append(r.choice(W[t].split('|'))); continue
        if t in LOAN: out.append(LOAN[t] if r.random()<.9 else vary(base(t),r)); continue
        b=base(t); k=skel(b); best=max(E,key=lambda e:difflib.SequenceMatcher(None,b,e).ratio(),default=None)
        if best and len(k)>1 and skel(best)==k and difflib.SequenceMatcher(None,b,best).ratio()>=.5: out.append(best if r.random()<.85 else vary(b,r))
        else: out.append(vary(b,r))
    return re.sub(r'\s+',' ',''.join(out)).strip()
