/* XSeg optical lettering. The interactive masks are four hand-drawn SVG
   paths in the wordmark's coordinate system. */
(() => {
  'use strict'
  const $=id=>document.getElementById(id)
  const cover=$('cover'), word=$('wordplane'), surf=$('optic'), field=$('waves')
  const btn=$('scanWord'), motion=$('motion'), viewer=$('viewer')
  const c=surf.getContext('2d'), g=field.getContext('2d')
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
  const smooth=t=>(t=clamp(t),t*t*(3-2*t))
  const mix=(a,b,u)=>a+(b-a)*u
  const tau=Math.PI*2
  const marks=Array.from(btn.querySelectorAll('i'))
  const palette=[
    ['#00747b','#56d9bd','#00545f'],
    ['#ce5b24','#ffbe63','#a64118'],
    ['#086988','#52cfd6','#06445a'],
    ['#dc6c2d','#ffbf7a','#a2421c']
  ]
  const glyphs=marks.map((mark,i)=>{
    const node=$('glyph'+i)
    const path=new Path2D(node.getAttribute('d'))
    const bounds=[[0,3,100,103],[105,1,197,106],[201,25,279,106],[282,25,362,136]][i]
    mark.style.setProperty('--tint',palette[i][0])
    return {path,bounds,mark,fill:palette[i],on:false,t:0,from:0,start:-1000}
  })
  const strokes=Array.from(document.querySelectorAll('#heroX path'),v=>new Path2D(v.getAttribute('d')))
  const hit=document.createElement('canvas').getContext('2d')
  const PAD=156, W=372, H=140
  let w,h,mid,s,ox,oy,box,scale,density,ceiling,floor,flash=-Infinity
  let frame=0,last=0,fieldTime=-1000,breathe=0
  let visible=true,stopped=media.matches,automatic=null,press=null,lastPoint=null
  let pending=new Set(),lens={x:0,y:0,r:0,u:0,v:0,goal:0}
  let aim={x:0,y:0,strength:0,target:0},ripples=[]
  const allowed=()=>visible&&$('lettering').open&&cover.offsetWidth>0&&!document.hidden&&!viewer.open
  const count=()=>glyphs.filter(a=>a.on).length
  function schedule(){
    if(!frame&&!stopped&&allowed())frame=requestAnimationFrame(tick)
  }
  function measure(){
    box=cover.getBoundingClientRect()
    const q=word.getBoundingClientRect()
    w=box.width;h=cover.clientHeight;s=q.width/W
    if(!w||!h||!s)return
    ox=q.left-box.left+2*s;oy=q.top-box.top+s;mid=oy+55*s
    ceiling=(7-oy)/s+10
    floor=(cover.querySelector('.cover-foot').getBoundingClientRect().top-box.top-oy-7)/s-10
    scale=Math.min(devicePixelRatio||1,2,Math.sqrt(4000000/(w*h)))
    field.width=Math.round(w*scale);field.height=Math.round(h*scale)
    g.setTransform(scale,0,0,scale,0,0)
    density=Math.min(3,Math.max(2,s*(devicePixelRatio||1)*1.22))
    surf.width=Math.round((W+PAD*2)*density);surf.height=Math.round((H+PAD*2)*density)
    surf.style.cssText='left:'+(-PAD*s)+'px;top:'+(-PAD*s)+'px;width:'+((W+PAD*2)*s)+'px;height:'+((H+PAD*2)*s)+'px'
    c.setTransform(density,0,0,density,(PAD+2)*density,(PAD+1)*density)
    paintField();paintLogo()
    word.classList.add('ready')
    schedule()
  }
  // Two fans of bent rays converge towards the lettering. A local displacement
  // field makes them flex together, keeping each ray continuous as the pointer moves.
  function paintField(){
    g.clearRect(0,0,w,h)
    const reach=Math.max(56,w*.5-152*s),mobile=w<720,high=Math.min(h*.59,reach*.94,458)
    const N=mobile?23:41, samples=Math.min(98,Math.ceil(reach/7)+8)
    const t=breathe*.42
    const age=(performance.now()-flash)/1300
    const impulse=age<1 ? 1.06-1.25*age : -2
    for(const side of [0,1]){
      const sign=side?-1:1
      g.save()
      if(side){g.translate(w,0);g.scale(-1,1)}
      const px=side?w-aim.x:aim.x, py=aim.y
      const grad=g.createLinearGradient(0,0,reach,0)
      const ink=side?'221,107,43':'0,137,143'
      const pale=side?'240,145,54':'3,171,163'
      grad.addColorStop(0,'rgba('+ink+',.55)')
      grad.addColorStop(.4,'rgba('+pale+',.76)')
      grad.addColorStop(.72,'rgba('+ink+',.53)')
      grad.addColorStop(1,'rgba('+pale+',0)')
      g.strokeStyle=grad
      const beat=.12*Math.sin(t+side*2.8)
      for(let i=0;i<N;i++){
        const a=i/(N-1),v=a*2-1
        g.beginPath()
        for(let j=-1;j<=samples;j++){
          const u=j/samples
          const x=reach*u
          const theta=(u*.91+.26+beat*.58+side*.25)*tau
          const sweep=.252*Math.sin(theta+v*.8+side*.2)
          const fan=.36*v*Math.cos(u*3.93+.71+beat*3+side*.85)
          const fold=.22*Math.sin((u*.86+v*.157+side*.18)*tau+beat*3)
          let y=mid+high*(.06+(sweep+fan+fold)*(1-.92*smooth(u*.96))*sign)
          if(impulse>-.2){
            const ring=(u-impulse)*10
            y+=(y-mid+12*v)*.32*Math.exp(-ring*ring)
          }
          if(aim.strength>.001){
            const dy=y-py,dx=x-px,d=dx*dx+dy*dy
            const radius=mobile?72:157
            y+=dy*aim.strength*1.51*Math.exp(-d/(radius*radius*.66))
          }
          for(const p of ripples){
            const gap=x-(side?w-p.x:p.x)
            const dy=y-p.y,d=Math.sqrt(gap*gap+dy*dy)
            const dr=(d-p.age*(mobile?295:550))/(mobile?24:37)
            if(Math.abs(dr)<3)y+=dy/(d+.01)*Math.exp(-dr*dr)*19*(1-p.age)
          }
          if(j<0)g.moveTo(x,y);else g.lineTo(x,y)
        }
        const key=i===0||i===N-1||i===Math.floor(N*.5)
        g.lineWidth=key?1.17:mobile?.64:.77
        g.globalAlpha=(key?.84:.37+.14*Math.cos(a*tau))*(mobile?.78:1)
        g.stroke()
      }
      g.restore()
    }
  }
  function tone(x,y,x1,y1,a,b){
    const gradient=c.createLinearGradient(x,y,x1,y1)
    gradient.addColorStop(0,a);gradient.addColorStop(1,b)
    return gradient
  }
  function solid(i){
    if(i){c.fillStyle='#11242d';c.fill(glyphs[i].path,'evenodd');return}
    const fills=[tone(7,103,91,1,'#007078','#41d4bc'),tone(2,3,96,96,'#ffb153','#ed623a'),'#124754']
    strokes.forEach((path,n)=>{c.fillStyle=fills[n];c.fill(path)})
  }
  // The selected layer is offset from the original in both depth and colour.
  // Use the exact same cut-outs for all slices, including the counters of e and g.
  function slice(a,index,k,underLens=false){
    const [x,y,x1,y1]=a.bounds, [base,light,edge]=a.fill
    const dir=index%2?-1:1, path=a.path
    c.save()
    c.lineJoin='round'
    const lift=underLens?0:1.8*Math.sin(k*Math.PI)
    const separation=underLens?3.5:6.45*k
    c.translate(((index-1.5)*4-1.2*dir)*k,-lift)
    c.fillStyle=underLens?'#f7fffc':'#fffffc'
    c.fill(path,'evenodd')
    // Rear and middle contour sheets, visible through the front translucent face.
    for(let j=2;j>=1;j--){
      c.save()
      c.translate(dir*separation*j*.38,separation*j*.67)
      c.fillStyle=base+(j===1?'50':'24')
      c.fill(path,'evenodd')
      c.strokeStyle=base+(j===1?'d1':'89');c.lineWidth=.92;c.stroke(path)
      c.restore()
    }
    c.translate(-dir*separation*.25,-separation*.94)
    c.save()
    c.clip(path,'evenodd')
    c.fillStyle=tone(x,y1,x1,y,base+'bd',light+'80')
    c.fillRect(x-1,y-1,x1-x+2,y1-y+2)
    c.lineWidth=underLens?.95:.8
    c.strokeStyle=underLens?'#ffffffc9':'#ffffff96'
    c.beginPath()
    for(let m=x-140;m<x1+146;m+=underLens?4.6:4){
      c.moveTo(m,0);c.lineTo(m+dir*93,141)
    }
    c.stroke()
    c.restore()
    c.strokeStyle=edge;c.lineWidth=underLens?1.36:1.05;c.stroke(path)
    c.restore()
  }
  const circle=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,tau)}
  function glass(){
    // Keep even the outer tick marks clear of both lines of text.
    const x=lens.x, available=Math.min(lens.y-ceiling,floor-lens.y)
    const r=Math.min(lens.r,available+17,(floor-ceiling)*.5)
    if(r<1)return
    const y=clamp(lens.y,ceiling+r,floor-r)
    c.save()
    c.globalAlpha=smooth(r/25)
    circle(x,y,r)
    c.save()
    c.clip()
    c.fillStyle='#f7fdfb';c.fillRect(x-r,y-r,2*r,2*r)
    c.translate(x,y);c.scale(1.105,1.105);c.translate(-x,-y)
    for(const [i,a] of glyphs.entries()){
      const [l,b,j,z]=a.bounds
      if(x+r<l||x-r>j||y+r<b||y-r>z)continue
      if(a.on){
        c.fillStyle=a.fill[0]+'20';c.strokeStyle=a.fill[2];c.lineWidth=1.42
        c.fill(a.path,'evenodd');c.stroke(a.path)
      }else slice(a,i,1,true)
    }
    c.restore()
    const thin=Math.max(.8,1.05/s)
    c.strokeStyle='#ffffffee';c.lineWidth=thin*3;circle(x,y,r);c.stroke()
    c.strokeStyle='#106f74c7';c.lineWidth=thin;circle(x,y,r+.5);c.stroke()
    c.beginPath()
    for(let j=0;j<32;j++){
      if(j%8&&r<34)continue
      const ang=tau*j/32,ax=Math.cos(ang),ay=Math.sin(ang)
      const inner=r+2.4,outer=inner+(j%8?2.6:7.2)
      c.moveTo(x+inner*ax,y+inner*ay);c.lineTo(x+outer*ax,y+outer*ay)
    }
    c.lineWidth=thin;c.strokeStyle='#20525a9d';c.stroke()
    c.restore()
  }
  function paintLogo(){
    c.clearRect(-PAD-3,-PAD-2,W+2*PAD+3,H+2*PAD+2)
    glyphs.forEach((a,i)=>{
      if(a.t<1){c.save();c.globalAlpha=1-a.t;solid(i);c.restore()}
      if(a.t>0){c.save();c.globalAlpha=a.t;slice(a,i,a.t);c.restore()}
    })
    if(automatic){
      const x=automatic.x
      c.save()
      c.globalAlpha=smooth((x+50)/38)*smooth((416-x)/42)
      c.fillStyle=tone(x-50,0,x,0,'#25b3ab00','#00acaa30')
      c.fillRect(x-50,-6,50,144)
      c.fillStyle='#159698';c.fillRect(x-.62,-7,1.24,146)
      circle(x,-7,2.8);c.fill();circle(x,139,2.8);c.fill()
      c.restore()
    }else if(!stopped)glass()
  }
  const name=()=>document.documentElement.lang==='zh'
  function describe(){
    const n=count(),zh=name(),done=n===4
    btn.classList.toggle('running',!!automatic)
    btn.setAttribute('aria-pressed',done?'true':n?'mixed':'false')
    $('scanAction').textContent=automatic?(zh?'停止扫描':'Stop scan'):
      done?(zh?'还原字标':'Restore logo'):n?(zh?'继续扫描':'Scan rest'):(zh?'扫描字标':'Scan logo')
    $('scanStatus').textContent=zh?'已分层 '+n+' / 4 个字母':n+' of 4 letters separated'
    motion.setAttribute('aria-pressed',String(stopped))
    const prompt=stopped?(zh?'开启动效':'Enable motion'):(zh?'暂停动效':'Pause motion')
    motion.title=prompt;motion.setAttribute('aria-label',prompt)
    cover.classList.toggle('still',stopped)
  }
  function select(a,on,now){
    if(a.on===on)return
    a.on=on;a.start=now;a.from=a.t
    if(on&&count()===4&&!stopped)flash=now
    if(!on)flash=-Infinity
    a.mark.classList.toggle('on',on)
    if(stopped)a.t=on?1:0
  }
  function settle(){
    for(const a of glyphs)a.t=a.on?1:0
    automatic=null;lens.r=lens.goal=0
    aim.target=aim.strength=0;ripples=[];last=0;flash=-Infinity
    cancelAnimationFrame(frame);frame=0
    endInput()
    describe()
    if(w&&h&&s){paintLogo();paintField()}
  }
  function reset(){
    automatic=null
    glyphs.forEach(a=>select(a,false,performance.now()))
    lens.goal=0;describe()
    if(stopped)paintLogo();else schedule()
  }
  function autoScan(){
    if(automatic){automatic=null;describe();paintLogo();return}
    if(count()===4){reset();return}
    if(stopped){
      glyphs.forEach(a=>select(a,true,performance.now()))
      paintLogo()
    }else{
      lens.r=lens.goal=0
      automatic={start:performance.now(),x:-50}
      schedule()
    }
    describe()
  }
  function tick(now){
    frame=0
    if(stopped||!allowed())return
    const dt=last?clamp((now-last)*.001,.001,.065):.016
    last=now;breathe+=dt
    let update=!!automatic||lens.goal!==lens.r||
      (lens.r>0&&(Math.abs(lens.u-lens.x)>.05||Math.abs(lens.v-lens.y)>.05))
    if(automatic){
      const u=clamp((now-automatic.start)/1810)
      const scan=automatic.x=mix(-50,416,.58*u+.42*smooth(u))
      for(const a of glyphs)if(!a.on&&scan>=(a.bounds[0]+a.bounds[2])*.5){
        select(a,true,now);describe()
      }
      if(u>=1){automatic=null;describe()}
    }
    for(const a of glyphs){
      const target=a.on?1:0
      if(a.t!==target){
        a.t=mix(a.from,target,smooth((now-a.start)/(a.on?355:300)))
        update=true
      }
    }
    const follow=1-Math.exp(-dt*33)
    lens.x=mix(lens.x,lens.u,follow);lens.y=mix(lens.y,lens.v,follow)
    lens.r=mix(lens.r,lens.goal,1-Math.exp(-dt*19))
    if(Math.abs(lens.r-lens.goal)<.075)lens.r=lens.goal
    if(update)paintLogo()
    aim.strength=mix(aim.strength,aim.target,1-Math.exp(-dt*9))
    if(now-fieldTime>(aim.strength>.05||ripples.length||now-flash<1300?20:48)){
      fieldTime=now
      ripples=ripples.filter(q=>(q.age=(now-q.start)/1000)<1)
      paintField()
    }
    schedule()
  }
  const coords=e=>({x:e.clientX-box.left,y:e.clientY-box.top})
  const local=p=>({x:(p.x-ox)/s,y:(p.y-oy)/s})
  function followPoint(p){
    if(stopped||automatic)return
    const v=local(p)
    const outside=Math.hypot(Math.max(0,-v.x,v.x-363),Math.max(0,-v.y,v.y-135))
    aim.x=p.x;aim.y=p.y;aim.target=press?1.32:.83
    if(outside>39){lens.goal=0;return}
    if(lens.r<2){lens.x=v.x;lens.y=v.y}
    lens.u=v.x;lens.v=v.y
    const max=press?67:47
    lens.goal=Math.max(max,Math.min(68,31/s))*smooth(1-outside/39)
  }
  function leave(){
    lens.goal=0;aim.target=0
  }
  // Sample the whole stroke, so a fast movement still hits narrow letter stems.
  // True fill tests preserve both internal holes. Toggle a glyph only once per gesture.
  function strokeTo(p){
    let altered=false
    const now=performance.now(),v=local(p),a=lastPoint||v
    const n=Math.max(1,Math.min(200,Math.ceil(Math.hypot(v.x-a.x,v.y-a.y)/4)))
    for(let j=1;j<=n;j++){
      const x=mix(a.x,v.x,j/n),y=mix(a.y,v.y,j/n)
      if(x<0||x>363||y<0||y>136)continue
      for(const q of glyphs){
        if(pending.has(q)||!hit.isPointInPath(q.path,x,y,'evenodd'))continue
        pending.add(q)
        if(press.paint===null)press.paint=!q.on
        select(q,press.paint,now);altered=true
      }
    }
    lastPoint=v
    if(altered){describe();if(stopped)paintLogo()}
  }
  function endInput(){
    const id=press?.id
    press=null;lastPoint=null;pending.clear()
    cover.classList.remove('touching')
    if(id!=null&&cover.hasPointerCapture(id))cover.releasePointerCapture(id)
    leave()
  }
  const clickable=el=>el.closest('button,a,.authors,.project-name')
  cover.addEventListener('pointerdown',e=>{
    if(press||!e.isPrimary||e.button!==0||clickable(e.target))return
    box=cover.getBoundingClientRect()
    const p=coords(e)
    if(automatic){automatic=null;describe()}
    press={id:e.pointerId,paint:null,origin:p,touch:e.pointerType==='touch',moved:false}
    cover.setPointerCapture(e.pointerId)
    cover.classList.add('touching')
    followPoint(p)
    if(!press.touch)strokeTo(p)
    if(!stopped){
      ripples.push({...p,age:0,start:performance.now()})
      if(ripples.length>3)ripples.shift()
      schedule()
    }
  })
  cover.addEventListener('pointermove',e=>{
    if(!allowed()||!e.isPrimary||(press&&press.id!==e.pointerId))return
    if(!press&&(clickable(e.target)||e.pointerType==='touch')){leave();return}
    const p=coords(e)
    followPoint(p)
    if(!press)return
    if(press.touch&&!press.moved){
      const x=Math.abs(p.x-press.origin.x),y=Math.abs(p.y-press.origin.y)
      if(x<5||x<y)return
      press.moved=true;strokeTo(press.origin)
    }
    strokeTo(p)
  },{passive:true})
  function finish(e){
    if(!press||press.id!==e.pointerId)return
    if(e.type==='pointerup'){
      if(press.touch&&!press.moved)strokeTo(press.origin)
      strokeTo(coords(e))
    }
    endInput()
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])cover.addEventListener(type,finish)
  cover.addEventListener('pointerleave',()=>{if(!press)leave()})
  // Some touch browsers omit the click following a horizontal drag. Accept a
  // stationary touch release, then ignore only its own compatibility click.
  function tapControl(control,action){
    let start=null,lastTouch=-Infinity
    control.addEventListener('pointerdown',e=>{
      if(e.isPrimary&&e.pointerType==='touch')start={id:e.pointerId,x:e.clientX,y:e.clientY}
    })
    control.addEventListener('pointercancel',()=>{start=null})
    control.addEventListener('pointerup',e=>{
      if(!start||start.id!==e.pointerId)return
      const moved=Math.hypot(start.x-e.clientX,start.y-e.clientY)
      start=null
      if(moved>10)return
      lastTouch=performance.now()
      action()
    })
    control.addEventListener('click',e=>{
      if(e.detail&&e.pointerType!=='mouse'&&performance.now()-lastTouch<600)return
      action()
    })
  }
  tapControl(btn,autoScan)
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&allowed()){endInput();reset()}
  })
  function setPause(quiet){
    stopped=quiet;settle();schedule()
  }
  media.addEventListener('change',e=>setPause(e.matches))
  tapControl(motion,()=>setPause(!stopped))
  window.addEventListener('blur',endInput)
  window.addEventListener('scroll',()=>{
    if(!visible)return
    box=cover.getBoundingClientRect()
    if(!press)leave()
  },{passive:true})
  function sync(){
    if(!allowed())settle()
    else{last=0;measure()}
  }
  new MutationObserver(()=>{describe();measure()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
  new MutationObserver(sync).observe(viewer,{attributes:true,attributeFilter:['open']})
  document.addEventListener('visibilitychange',sync)
  const io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;sync()})
  io.observe(cover)
  $('lettering').addEventListener('toggle',sync)
  const resize=new ResizeObserver(measure)
  for(const node of [cover,word,cover.querySelector('.cover-copy')])resize.observe(node)
  describe()
  if($('lettering').open)measure()
})()
