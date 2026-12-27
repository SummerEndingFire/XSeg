'use strict'
const el=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q))
let en=document.documentElement.lang==='en'
const tr=(cn,eng)=>en?eng:cn
const set=(id,msg)=>el(id).textContent=msg
const pct=(value,n=2)=>Number(value).toFixed(n)+'%'
const num=x=>Number(x).toLocaleString('en-US')
const groups=[[26,136,154],[228,18,46],[159,55,109],[20,138,76],[27,93,176]]
const chosen=[136,26,159,228,55,20]
const byId=n=>SCANS.find(s=>s.order===n)
let page=0,sample=0,histMode=0,method=0,step=2,study=0,metric=0,group='all',eae=true,apg=true
let bigMode=1, bigIndex=0
function options(id,labels,on,action){
 const box=el(id)
 box.replaceChildren(...labels.map((label,i)=>{
  const b=document.createElement('button')
  b.classList.toggle('on',on===i)
  b.setAttribute('aria-pressed',String(i===on))
  b.textContent=label
  if(!label)b.setAttribute('aria-label',tr('图组 ','Set ')+(i+1))
  b.onclick=e=>{const key=e.detail===0;action(i);if(key)el(id).children[i]?.focus({preventScroll:true})}
  return b
 }))
}
function loadScan(s){
 if(s.img)return s.ready
 const img=new Image()
 s.img=img
 img.src='data:image/jpeg;base64,'+s.rgb
 const raw=atob(s.bits)
 s.mask=Uint8Array.from({length:s.w*s.h},(_,i)=>(raw.charCodeAt(i>>3)>>(7-(i&7)))&1)
 s.ready=img.decode()
 return s.ready
}
function renderScan(c,s,style='image'){
 c.width=s.w;c.height=s.h
 let g=c.getContext('2d',{willReadFrequently:true})
 g.drawImage(s.img,0,0)
 if(style==='image')return g
 let image=g.getImageData(0,0,s.w,s.h),p=image.data,w=s.w,mask=s.mask
 for(let i=0;i<mask.length;i++){
  let j=i*4,r=p[j],a=p[j+1],b=p[j+2]
  if(['max','min','diff'].includes(style)){
   const hi=Math.max(r,a,b),lo=Math.min(r,a,b),y=style==='max'?hi:style==='min'?lo:hi-lo
   p[j]=p[j+1]=p[j+2]=y
  }else if(style==='mask'){
   const cl=mask[i]?[55,70,223]:[255,255,255]
   p[j]=cl[0];p[j+1]=cl[1];p[j+2]=cl[2]
  }else if(mask[i]){
   const edge=!mask[i-w]||!mask[i+w]||!mask[i-1]||!mask[i+1]
   const f=edge?1:style==='ghost'?.27:.81
   p[j]=r*(1-f)+251*f;p[j+1]=a*(1-f)+26*f;p[j+2]=b*(1-f)+113*f
  }
 }
 g.putImageData(image,0,0)
 if(style==='box'||style==='ghost'){
  g.lineWidth=Math.max(2,w/220);g.strokeStyle='#3546e5';g.setLineDash([9,5]);g.strokeRect(...s.box)
 }
 return g
}
function compare(){
 for(const layer of ['before','after']){
  el(layer).replaceChildren(...groups[page].map(n=>{
   const c=document.createElement('canvas')
   renderScan(c,byId(n),layer==='before'?'image':'overlay')
   return c
  }))
 }
 options('pages',groups.map(()=>''),page,i=>{page=i;compare()})
}
el('split').oninput=()=>el('compare').style.setProperty('--cut',el('split').value+'%')
el('back').onclick=()=>{page=(page+groups.length-1)%groups.length;compare()}
el('forward').onclick=()=>{page=(page+1)%groups.length;compare()}
function gallery(){
 const s=byId(groups.flat()[bigIndex])
 options('bigMode',[tr('原图','X-ray'),tr('叠加','Overlay'),tr('掩码','Mask'),tr('外接框','Box')],bigMode,i=>{bigMode=i;gallery()})
 renderScan(el('big'),s,['image','overlay','mask','box'][bigMode])
 set('filename',s.id+' · '+s.w+' × '+s.h)
}
el('zoom').onclick=()=>{el('video').hidden=true;el('galleryView').hidden=false;bigIndex=page*3;gallery();el('viewer').showModal()}
function moveBig(by){bigIndex=(bigIndex+by+groups.flat().length)%groups.flat().length;gallery()}
el('bigprev').onclick=()=>moveBig(-1)
el('bignext').onclick=()=>moveBig(1)
let localMovie
el('film').onclick=async()=>{
 const vid=el('video')
 el('galleryView').hidden=true;vid.hidden=false;el('viewer').showModal()
 // The built-in local HTTP server does not advertise byte ranges. A blob enables seeking.
 if(location.protocol!=='file:'&&!vid.src.startsWith('data:')){
  if(!localMovie)localMovie=fetch(vid.src).then(r=>{if(!r.ok)throw Error('Video');return r.blob()}).then(blob=>URL.createObjectURL(blob)).catch(()=>vid.src)
  const src=await localMovie
  if(vid.src!==src)vid.src=src
 }
 if(el('viewer').open&&!vid.hidden){vid.currentTime=0;vid.play().catch(()=>{})}
}
el('viewer').onclose=()=>el('video').pause()
el('viewer').onclick=e=>{if(e.target===el('viewer')){const box=e.target.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)e.target.close()}}
el('viewer').onkeydown=e=>{if(el('galleryView').hidden)return;if(e.key==='ArrowLeft')moveBig(-1);if(e.key==='ArrowRight')moveBig(1)}
document.querySelector('.close').onclick=()=>el('viewer').close()
function histogram(){
 const s=byId(chosen[sample]),fg=100*s.fg/(s.w*s.h),bg=100*(1-s.fg/(s.box[2]*s.box[3]))
 const data=histMode===0?STUDY.area:STUDY.bg,rate=histMode===0?fg:bg
 renderScan(el('scan'),s,histMode?'box':'overlay')
 set('scanid',s.id+'  /  '+s.w+' × '+s.h)
 options('histMode',[tr('前景占比','Foreground'),tr('框内背景占比','Background in box')],histMode,i=>{histMode=i;histogram()})
 el('histTitle').innerHTML=(histMode?tr('框内背景占比中位数','Median background in box'):tr('前景占比中位数','Median foreground coverage'))+'<b>'+pct(data.median)+'</b>'
 el('hist').replaceChildren()
 const idx=data.bins.findIndex((_,j)=>rate<data.bins[j+1]||j===data.hist.length-1)
 function show(i){
  const n=data.hist[i],bins=data.bins
  set('barNote','['+bins[i]+'%, '+bins[i+1]+'%'+(i===data.hist.length-1?']':')')+'　·　'+num(n)+tr(' 张图像',' images')+'　·　'+pct(100*n/STUDY.nonempty))
 }
 data.hist.forEach((val,i)=>{
  const b=document.createElement('button')
  b.classList.toggle('on',idx===i)
  b.innerHTML='<i style="height:'+val*95/Math.max(...data.hist)+'%"></i>'
  // Equal 10% bins share labelled boundaries. The foreground bins have unequal widths.
  if(histMode){
   if(i%2===0)b.innerHTML+='<span class="boundary" aria-hidden="true">'+data.bins[i]+'%</span>'
   if(i===data.hist.length-1)b.innerHTML+='<span class="boundary final" aria-hidden="true">100%</span>'
  }else b.innerHTML+='<span>'+data.bins[i]+'–'+data.bins[i+1]+'%</span>'
  b.setAttribute('aria-label',data.bins[i]+'%–'+data.bins[i+1]+'%, '+num(val)+tr(' 张图像',' images'))
  b.onfocus=b.onmouseenter=b.onclick=()=>show(i)
  b.onmouseleave=b.onblur=()=>show(idx)
  el('hist').append(b)
 })
 show(idx)
 set('current',tr('当前样本　前景占比 ','Sample · foreground ')+pct(fg)+tr('　框内背景占比 ','  ·  background in box ')+pct(bg))
 all('#thumbs button').forEach((b,i)=>{b.classList.toggle('on',i===sample);b.setAttribute('aria-pressed',String(i===sample))})
}
function methodDemo(){
 const s=byId(159),m=el('mechanism'),ap=method===0
 all('[data-method]').forEach(b=>{b.classList.toggle('on',Number(b.dataset.method)===method);b.setAttribute('aria-pressed',String(Number(b.dataset.method)===method))})
 options('methodTabs',[tr('APG 选点','APG prompts'),tr('EAE 通道','EAE channels')],method,i=>{method=i;step=i?1:2;methodDemo()})
 const steps=ap?[tr('初始区域','Region'),tr('空间聚类','Clusters'),tr('双点提示','Point pair')]:['RGB','MAX','MIN','MAX − MIN']
 options('steps',steps,step,i=>{step=i;methodDemo()})
 el('callout').hidden=ap
 const ctx=renderScan(m,s,ap?'ghost':['image','max','min','diff'][step])
 if(ap){
  const text=[
   tr('确定前景范围','Locate the foreground'),
   tr('按位置分成两簇','Group points by location'),
   tr('选择间距最大的跨簇点对','Select the most distant pair')
  ]
  set('methodtitle',text[step])
  set('methoddesc',[
   tr('粉色区域标出前景，蓝色虚线框圈出候选区域。','Pink marks the foreground. The dashed blue box outlines the candidate region.'),
   tr('K-means 按像素坐标对候选点聚类。蓝色和橙色分别标出两个簇。','K-means groups the candidate points by their pixel coordinates. Blue and orange mark the two clusters.'),
   tr('从两个簇中各选一个点，使两点间距最大。靠近边界的点随掩码平移后，可能落到原前景之外。','Select one point from each cluster to maximize the distance between them. When the mask shifts, points near its boundary can move outside the original foreground.')
  ][step])
  if(step===1)for(let [x,y,v] of s.cloud){ctx.beginPath();ctx.fillStyle=v?'#3444f1':'#ff7a00';ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill()}
  if(step===2){
   const pair=s.pts[4]
   ctx.beginPath();ctx.moveTo(...pair[0]);ctx.lineTo(...pair[1]);ctx.lineWidth=2.5;ctx.strokeStyle='#2535df';ctx.stroke()
   for(const [x,y] of pair){ctx.beginPath();ctx.fillStyle='#3346ed';ctx.strokeStyle='white';ctx.lineWidth=3;ctx.arc(x,y,8,0,Math.PI*2);ctx.fill();ctx.stroke()}
  }
  const [p1,p2]=s.pts[4]
  const separation=Math.hypot(p1[0]-p2[0],p1[1]-p2[1])
  set('pixel',[
   tr('前景像素 ','Foreground pixels ')+num(s.fg),
   tr('候选点 ','Candidate points ')+num(s.cloud.length),
   tr('点间距 ','Point separation ')+separation.toFixed(1)+' px'
  ][step])
  el('callout').replaceChildren()
 }else{
  set('methodtitle',tr('伪彩色图像中的通道差异','Channel cues in pseudocolor'))
  set('methoddesc',[
   tr('图中显示原始 RGB 图像。计算前景与背景的强度差时，按 0.299 R + 0.587 G + 0.114 B 转为灰度。','The preview shows the original RGB image. For the contrast baseline, we convert each pixel to grayscale using 0.299 R + 0.587 G + 0.114 B.'),
   tr('取每个像素的 R、G、B 三个通道中的最大值，作为 EAE 的一个输入通道。','Take the maximum RGB value at each pixel. This is one input channel to the energy-aware encoder.'),
   tr('取每个像素的 R、G、B 三个通道中的最小值。MIN 与 MAX 共同构成 EAE 的双通道输入。','Use the minimum channel value at each pixel. Together with MAX it forms the input to EAE.'),
   tr('逐像素计算最大通道值与最小通道值之差。通道差越大，显示越亮。','Brighter pixels have a larger gap between their highest and lowest RGB values.')
  ][step])
  set('pixel',step===3?tr('通道极差','Channel range'):tr('伪彩色通道','Pseudocolor channels'))
  el('callout').innerHTML=tr(STUDY.contrastN+' 张图像的前景与背景平均强度差（绝对值）为 ','Mean absolute difference in foreground and background intensity across '+STUDY.contrastN+' images · ')+'<b>'+STUDY.contrast[step].toFixed(2)+'</b> / 255'+(step===0?tr('（灰度）',' (luma)'):'')
 }
}
function explainShift(d,k){
 const id=study?159:({all:159,tall:176,wide:27,other:20})[group]
 const s=byId(id),[left,top,w,h]=s.box
 const example=el('example')
 const panels=[]
 for(const vertical of [false,true]){
   const dx=vertical?0:d,dy=vertical?d:0
   const c=document.createElement('canvas')
   c.width=(w+38)*2;c.height=(h+38)*2
   const ctx=c.getContext('2d')
   ctx.scale(2,2)
   const ox=19-left,oy=19-top
   const marked=(x,y)=>x>=0&&x<s.w&&y>=0&&y<s.h&&s.mask[y*s.w+x]
   let intersect=0
   for(let y=top;y<top+h+dy;y++)for(let x=left;x<left+w+dx;x++){
    const before=marked(x,y),after=marked(x-dx,y-dy)
    if(before||after){
     if(before&&after)intersect++
     ctx.fillStyle=before&&after?'#c6cbf5':before?'#3746df':'#e84275'
     ctx.fillRect(x+ox,y+oy,1,1)
    }
   }
   const draw=s.pts[k].map(([x,y])=>[x+dx,y+dy])
   if(study)for(const [x,y]of draw){
    ctx.beginPath();ctx.arc(x+ox+.5,y+oy+.5,4.8,0,Math.PI*2)
    ctx.fillStyle='#10172d';ctx.strokeStyle='white';ctx.lineWidth=1.8;ctx.fill();ctx.stroke()
   }
   const f=document.createElement('figure'),cap=document.createElement('figcaption')
   const result=study?(draw.every(([x,y])=>marked(x,y))?tr('双点命中','Pair hit'):tr('未同时命中','Pair miss')):(metric?'Dice '+pct(100*intersect/s.fg):'IoU '+pct(100*intersect/(2*s.fg-intersect)))
   cap.textContent=(vertical?tr('下移 ','Down '):tr('右移 ','Right '))+d+' px　'+result
   f.append(c,cap);panels.push(f)
 }
 example.replaceChildren(...panels)
 set('indiv',tr('单图演示 · ','Single-image example · ')+s.id)
 set('indivdesc',tr('浅紫色表示重叠区域，蓝色和粉色分别表示仅属于原掩码和仅属于平移后掩码的区域。','Light purple marks overlap. Blue and pink mark areas unique to the original and translated masks, respectively. ')+(study?tr('黑点表示随掩码平移的提示点。两点均落在原前景内才算命中。','The black dots move with the mask. Both must stay in the original foreground for a pair hit.'):''))
}
function graph(xs,ys,labels,index,change){
 const x=i=>42+518*parseFloat(xs[i])/parseFloat(xs[xs.length-1]),y=v=>244-2.1*v
 const colors=['#3746df','#e84275']
 let svg='<svg viewBox="0 0 590 282" role="img" aria-label="'+el('charttitle').textContent+'">'
 for(const p of [0,25,50,75,100]){
  svg+='<text x="33" y="'+(y(p)+4)+'" text-anchor="end">'+p+'%</text><path d="M42 '+y(p)+'H560" fill="none" stroke="#d9dfec"/>'
 }
 svg+='<path stroke="#8991bb" stroke-dasharray="4 4" d="M'+x(index)+' 20 V244"/>'
 xs.forEach((v,i)=>{svg+='<text x="'+x(i)+'" y="269" text-anchor="middle">'+v+'</text>'})
 ys.forEach((series,j)=>{
  svg+='<polyline points="'+series.map((n,i)=>x(i)+','+y(n)).join(' ')+'" fill="none" stroke="'+colors[j]+'" stroke-width="3.5" stroke-linejoin="round"/>'
  series.forEach((n,i)=>{svg+='<circle cx="'+x(i)+'" cy="'+y(n)+'" r="'+(i===index?7:4.5)+'" fill="'+colors[j]+'"/>'})
 })
 xs.forEach((_,i)=>{let left=i?(x(i-1)+x(i))/2:0,right=i+1<xs.length?(x(i+1)+x(i))/2:590;svg+='<rect x="'+left+'" y="12" width="'+(right-left)+'" height="263" fill="transparent" data-i="'+i+'"><title>'+labels[0]+' '+pct(ys[0][i])+' / '+labels[1]+' '+pct(ys[1][i])+'</title></rect>'})
 el('chart').innerHTML=svg+'</svg>'
 all('#chart rect').forEach(r=>r.onclick=()=>change(Number(r.dataset.i)))
 el('keys').innerHTML=labels.map((t,j)=>'<span><i style="background:'+colors[j]+'"></i>'+t+'</span>').join('')
 el('readout').innerHTML=ys.map((v,j)=>'<div>'+labels[j]+'<strong>'+pct(v[index])+'</strong></div>').join('')
}
function redraw(){
 let i=Number(el('offset').value),k=Number(el('weight').value),d=STUDY.ds[i]
 set('dist',d+' px');set('alpha',STUDY.betas[k].toFixed(2))
 el('shapeconfig').hidden=study!==0;el('ptconfig').hidden=study===0
 if(!study){
  const data=STUDY.shift[group],labels=[tr('水平平移','Horizontal'),tr('竖直平移','Vertical')]
  const values=[0,1].map(j=>data.values.map(v=>v[metric*2+j]))
  graph(STUDY.ds.map(v=>v+' px'),values,labels,i,j=>{el('offset').value=j;redraw()})
  set('charttitle',tr('平移后的平均 ','Mean score after translation · ')+(metric?'Dice':'IoU'))
  set('chartn','n = '+num(data.n))
  let diff=values[0][i]-values[1][i]
  const label=metric?'Dice':'IoU',delta=Math.abs(diff).toFixed(2)
  const trend=tr('水平平移的平均 '+label+' 比竖直平移'+(diff>0?'高 ':'低 ')+delta+' 个百分点。','Mean '+label+' is '+delta+' percentage points '+(diff>0?'higher':'lower')+' for horizontal shifts than for vertical shifts. ')
  const shapeNote=group==='tall'||group==='wide'
    ?tr('该组沿外接框短边方向平移时，掩码重叠度更低。','Shifting along the shorter side of the box yields less overlap in this group.')
    :tr('样本按整张前景掩码的外接框形状分组。','Groups are based on the bounding box of all foreground pixels in each image.')
  set('conclusion',i?trend+shapeNote:tr('平移距离为 0，两个掩码完全重合。','At zero displacement, the masks overlap exactly.'))
 }else{
  const data=STUDY.pt[i],labels=[tr('双点命中率','Pair hit rate'),tr('相对跨度','Relative span')]
  set('charttitle',tr('双点命中率与相对跨度','Pair hit rate and relative span'));set('chartn','n = '+STUDY.ptN)
  graph(STUDY.betas,[0,1].map(j=>data.map(v=>v[j])),labels,k,j=>{el('weight').value=j;redraw()})
  const pairNote=d
    ?tr('在当前位移下，两点均落在原前景内才计为命中。','A pair counts as a hit only when both shifted points remain inside the original foreground.')
    :tr('平移距离为 0 时，各权重下的双点命中率均为 100%。','At zero displacement, every tested weight yields a 100% pair hit rate.')
  set('conclusion',tr('α 越大，选点时越侧重两点间距。α 越小，越侧重远离背景。','Larger α favors wider spacing. Smaller α favors points deeper inside the foreground. ')+pairNote)
 }
 explainShift(d,k)
 el('chart').firstElementChild.setAttribute('aria-label',el('charttitle').textContent)
}
function lab(){
 options('studyMode',[tr('掩码平移','Mask shift'),tr('双点选择','Point selection')],study,i=>{study=i;lab()})
 options('metric',['IoU','Dice'],metric,i=>{metric=i;lab()})
 el('shape').replaceChildren(...['all','tall','wide','other'].map((s,i)=>new Option([tr('全部','All'),tr('高 ≥ 2 倍宽','Tall · H ≥ 2W'),tr('宽 ≥ 2 倍高','Wide · W ≥ 2H'),tr('其余','Other')][i],s,false,group===s)))
 el('tick').innerHTML=STUDY.ds.map(n=>'<span>'+n+'</span>').join('')
 redraw()
}
function results(){
 el('eae').setAttribute('aria-checked',String(eae));el('apg').setAttribute('aria-checked',String(apg))
 const k=+eae+2*apg,v=[[tr('基线（均未启用）','Baseline (neither)'),67.87,77.45],['EAE',70.89,79.50],['APG',71.90,81.62],['EAE + APG',72.83,82.31]]
 el('scores').innerHTML=v.map(([title,m,d],i)=>'<tr class="'+(i===k?'active':'')+'"><td>'+title+'</td><td>'+pct(m)+'</td><td>'+pct(d)+'</td></tr>').join('')
 const difference=(v[k][1]-v[0][1]).toFixed(2)
 const note=k?tr('比基线高 '+difference+' 个百分点',difference+' percentage points above baseline'):tr('基线配置，EAE 和 APG 均未启用','Baseline with both EAE and APG disabled')
 el('delta').innerHTML='<b>'+pct(v[k][1])+'</b> mIoU<small>'+note+'</small>'
}
function update(){compare();histogram();methodDemo();lab();results()}
el('eae').onclick=()=>{eae=!eae;results()}
el('apg').onclick=()=>{apg=!apg;results()}
el('shape').onchange=()=>{group=el('shape').value;redraw()}
el('weight').oninput=el('offset').oninput=redraw
all('[data-method]').forEach(b=>b.onclick=()=>{method=Number(b.dataset.method);step=method?1:2;methodDemo()})
const packaged=!!el('offlineReader')
const homeBase=el('homeLink').getAttribute('href')
let prepared=false
function closeNav(){
 el('chapters').classList.remove('open')
 el('menu').setAttribute('aria-expanded','false')
}
el('menu').onclick=()=>el('menu').setAttribute('aria-expanded',String(el('chapters').classList.toggle('open')))
all('nav a').forEach(a=>a.addEventListener('click',closeNav))
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&el('chapters').classList.contains('open')){closeNav();el('menu').focus()}
})
document.addEventListener('click',e=>{if(!e.target.closest('header'))closeNav()})
function language(next){
 const changed=next!==en
 en=next
 document.documentElement.lang=en?'en':'zh'
 document.title=tr('论文解读与拓展实验 · XSeg','Analysis and experiments · XSeg')
 el('lang').title=en?'中文':'English'
 el('lang').setAttribute('aria-label',tr('Switch to English','切换到中文'))
 el('homeLink').href=packaged?'#home':en?homeBase:homeBase+(homeBase.includes('?')?'&':'?')+'lang=zh'
 if(changed&&prepared)update()
}
el('lang').onclick=()=>{
 language(!en)
 if(!packaged){
  try{
   const u=new URL(location.href)
   if(en)u.searchParams.delete('lang')
   else u.searchParams.set('lang','zh')
   history.replaceState(null,'',u.href)
  }catch{}
 }
}
language(packaged?document.documentElement.lang==='en':new URLSearchParams(location.search).get('lang')!=='zh')
function focusChapter(hash){
 const node=['#dataset','#method','#lab','#results','#cite','#lettering'].includes(hash)?el(hash.slice(1)):null
 if(!node)return
 if(node.id==='lettering')node.open=true
 node.scrollIntoView({behavior:'instant',block:'start'})
}
if(packaged)window.showProject=()=>{
 closeNav()
 language(document.documentElement.lang==='en')
 scrollmark()
}
window.addEventListener('hashchange',()=>{if(location.hash==='#lettering')focusChapter('#lettering')})
const orig=el('copyBtn').innerHTML
let copyTimeout
el('copyBtn').onclick=async()=>{
 const button=el('copyBtn')
 try{await navigator.clipboard.writeText(el('bib').textContent);button.textContent=tr('已复制','Copied')}
 catch{
  const range=document.createRange();range.selectNodeContents(el('bib'));const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);button.textContent=document.execCommand('copy')?tr('已复制','Copied'):tr('按 Ctrl+C 复制','Press Ctrl+C')
 }
 clearTimeout(copyTimeout);copyTimeout=setTimeout(()=>button.innerHTML=orig,2400)
}
function scrollmark(){
 if(packaged&&el('reader').hidden)return
 let idx=0
 all('nav a').forEach((a,i)=>{if(document.querySelector(a.hash).getBoundingClientRect().top<=122)idx=i})
 if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-3)idx=all('nav a').length-1
 all('nav a').forEach((a,i)=>{
  a.classList.toggle('active',i===idx)
  if(i===idx)a.setAttribute('aria-current','location')
  else a.removeAttribute('aria-current')
 })
}
window.addEventListener('scroll',scrollmark,{passive:true})
scrollmark()
window.ready=Promise.all([...new Set(groups.flat().concat(chosen))].map(n=>loadScan(byId(n)))).then(()=>{
 chosen.forEach((n,i)=>{
  let button=document.createElement('button'),img=new Image();img.src=byId(n).img.src;img.alt=byId(n).id;button.append(img);button.onclick=()=>{sample=i;histogram()};el('thumbs').append(button)
 })
 el('flowimg').src=byId(159).img.src;renderScan(el('flowmask'),byId(159),'mask')
 prepared=true
 update()
 if(location.hash)focusChapter(location.hash)
 scrollmark()
})
