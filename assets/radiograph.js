/* XSeg | The front page is a virtual inspection surface.
 * Three layers: a motionless dot field, cached radiographs, and a temporary
 * exposure traced with a pointer. When the exposure expires the loop stops.
 */
;(() => {
  'use strict'
  const el=id=>document.getElementById(id)
  const stage=el('welcome'), field=el('scanField'), light=el('scanLight')
  const logo=stage.querySelector('.home-word')
  const still=field.getContext('2d'), ctx=light.getContext('2d')
  if(!still || !ctx || !window.Path2D || !window.ResizeObserver) return
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const contrast=matchMedia('(forced-colors: active)')
  const PI=Math.PI,TAU=2*PI
  const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v))
  const lerp=(a,b,k)=>a+(b-a)*k
  const smooth=v=>(v=clamp(v),v*v*(3-2*v))
  const hypot=Math.hypot
  function randomSource(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  }
  function sheet(w,h,scale=1){
    const node=document.createElement('canvas')
    node.width=Math.max(1,Math.ceil(w*scale))
    node.height=Math.max(1,Math.ceil(h*scale))
    const c=node.getContext('2d')
    c.setTransform(scale,0,0,scale,0,0)
    return c
  }
  const dot=(c,x,y,r,paint)=>{
    c.beginPath(); c.arc(x,y,r,0,TAU); c.fillStyle=paint;c.fill()
  }
  const stops=(g,keys)=>{
    keys.forEach(([p,color])=>g.addColorStop(p,color))
    return g
  }
  const blue='#1559a0',petrol='#007f85',amber='#eb843a',mint='#13b4a4'
  let W=0,H=0,S=1,radius=0,mark,items=[],zones=[],particles=[]
  let dirty=true,shown=true,frame=0,prev=0,mode='idle',introStart=0
  let held=null,touch=false,span=0,inside=false,t0=0,tip=null,head=null,opacity=0
  let path=[],dust=[],pulses=[],lastPlot=null,prevSpeed=0,layoutKey='',burstId=0
  let animatedStart=true
  const cache=new Map()
  const open=()=>!stage.hidden&&!document.hidden&&shown&&!contrast.matches
  // Thin, slightly curved rows with sampled brightness, like a detector array.
  // Leave the central reading column free instead of fading the entire page.
  function fieldArt(){
    const g=still, rand=randomSource(6691)
    g.clearRect(0,0,W,H)
    particles=[]
    for(const right of [false,true]){
      const f=right?-1:1,side=right?W:0
      const compact=W<760
      const xspan=Math.min(W*(compact?.73:.495),H*1.05)
      const base=right?(compact?.131:.318):(compact?.86:.69)
      const sy=H*base
      const spread=Math.min(1.1*H,W)
      const halo=g.createRadialGradient(side,sy,0,side,sy,xspan*.99)
      halo.addColorStop(0,right?'#b7e8eb45':'#b5e9e334')
      halo.addColorStop(1,'#d0efed00')
      g.fillStyle=halo; g.fillRect(0,0,W,H)
      const size=clamp(Math.min(W,H*1.45)/1340,.58,1.3)
      const rows=compact?23:34,step=clamp(size*7.1,4.6,8)
      const curvey=(u,q)=>{
        const side=right?-1:1
        const drift=.126*Math.sin(u*5.21-1.27)+.052*Math.sin(u*9.3-.28)+.09*u
        const wave=.225*q*Math.cos(5*u+.65)+.052*Math.cos(q*4.7+u*6.41+.41)
        const slope=.021*Math.sin(u*10.1+q*4.3+1.75)
        return sy+side*(drift+wave+slope)*spread*(compact?.57:.87)
      }
      for(let j=0;j<rows;j++){
        const p=j/(rows-1),q=p-.5
        const copper=j>=rows-5 && j<=rows-3
        const shade=copper?'#eb995b':j%6===0?'#3069aa':right?'#198ba1':'#168e88'
        const offset=.2*p+.07*rand()
        for(let i=0;(i+offset)*step<xspan;i++){
          const u=(i+offset)*step/xspan
          const x=side+f*(u*xspan+Math.sin(4.6*u+4*p)*size*5)
          const y=curvey(u,q)
          const k=(1-smooth((u-.1)/.84))*(.37+.63*Math.sin(PI*Math.pow(p,.66)))
          const a=k*(.287+.188*Math.sin(2.7*u+1.8*p)+.13*rand())
          const r=Math.max(size,.81)*(.78+rand()*.25)*(.95+.23*Math.cos(p*6.3))*(1-.23*u)
          if(x<0||x>W||y<0||y>H||a<.016)continue
          g.globalAlpha=clamp(a*(compact?.74:.96))
          dot(g,x,y,r,shade)
          if(k>.13 && (i+j)%3===0)particles.push([x,y,r,copper?amber:petrol])
        }
      }
      // Isolated grains break up the perfect sampling lattice.
      for(let j=0;j<(compact?70:155);j++){
        const u=rand()*.81,q=rand()-.5
        const x=side+f*u*xspan,y=curvey(u,q)+(rand()+rand()-1)*.185*spread
        const r=(.38+Math.pow(rand(),3)*1.45)*size
        g.globalAlpha=(1-u)*(.12+rand()*.39)
        dot(g,x,y,r,j%5===3?amber:petrol)
      }
      g.globalAlpha=1
    }
  }

  // A translucent shell, metal edges and progressively denser interior layers.
  // Drawing parts separately keeps each lens, wire and screw visible through
  // the part above it. The same drawing works at both mobile and desktop sizes.
  function drawing(c){
    c.lineJoin='round'; c.lineCap='round'
    const ink='#084d92', ocean='#057e9a', sea='#029e9d', fire='#db7226'
    const line=(shape,color=ink,w=.85,alpha=.72,fill='')=>{
      const p=typeof shape==='string'?new Path2D(shape):shape
      c.globalAlpha=alpha
      if(fill){c.fillStyle=fill;c.fill(p,'evenodd')}
      if(w>0){c.lineWidth=w;c.strokeStyle=color;c.stroke(p)}
      c.globalAlpha=1
    }
    const oval=(x,y,rx,ry=rx,color=ink,w=1,a=.7,fill='')=>{
      const p=new Path2D()
      p.ellipse(x,y,rx,ry,0,0,TAU)
      line(p,color,w,a,fill)
    }
    const box=(x,y,w,h,r=0,color=ink,stroke=1,a=.72,fill='')=>{
      const p=new Path2D()
      if(r && p.roundRect)p.roundRect(x,y,w,h,Math.min(r,w*.5,h*.5))
      else p.rect(x,y,w,h)
      line(p,color,stroke,a,fill)
    }
    const pose=(x,y,angle,fn,sx=1,sy=1)=>{
      c.save();c.translate(x,y);c.rotate(angle);c.scale(sx,sy);fn();c.restore()
    }
    const rim=(x,y,r,width,metal=ink,opacity=.72)=>{
      const g=stops(c.createRadialGradient(x,y,Math.max(.1,r-width),x,y,r),
        [[0,metal+'70'],[.1,metal+'cc'],[.29,metal+'50'],[.58,metal+'12'],[.75,metal+'39'],[.93,metal+'c1'],[1,metal+'28']])
      oval(x,y,r,r,metal,.6,opacity,g)
    }
    function teeth(x,y,r,n,len,color=ink,weight=.66,alpha=.73){
      const path=new Path2D()
      for(let i=0;i<n;i++){
        const a=TAU*i/n,dx=Math.cos(a),dy=Math.sin(a),k=len*(i%5===0?1.55:1)
        path.moveTo(x+dx*r,y+dy*r);path.lineTo(x+dx*(r-k),y+dy*(r-k))
      }
      line(path,color,weight,alpha)
    }
    function screw(x,y,r=2.3){
      oval(x,y,r,r,ink,.65,.88,'#65b6c93a')
      line('M'+(x-.6*r)+' '+(y+.45*r)+'l'+(1.2*r)+' '+(-.9*r),ink,.72,.88)
    }
    const shade=(x1,y1,x2,y2,color=sea)=>stops(c.createLinearGradient(x1,y1,x2,y2),[
        [0,color+'55'],[.07,color+'1a'],[.29,color+'10'],[.67,color+'35'],[.96,color+'10'],[1,color+'64']])
    return {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}
  }

  function camera(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}=drawing(c)
    box(-115,-60,230,136,13,sea,2,.67,shade(-115,-58,115,70))
    box(-110,-55,220,126,10,ocean,.8,.67)
    line('M-114 -20H113M-114 -15H113M-112 58H113M-112 62H113',ocean,.95,.66)
    // Top plate, range finder, winder and the frame behind the lens.
    box(-95,-72,29,12,3,ink,1.6,.67,'#2589bb20')
    box(-90,-77,18,5,2,ink,1,.81,'#2589bb25')
    box(-56,-67,21,7,2,fire,.9,.86,'#efa03658')
    box(60,-71,35,11,2,ink,1.4,.75,'#257db933')
    for(let i=0;i<15;i++)line('M'+(63+i*2.1)+' -69v6',ink,.72)
    box(-104,-49,50,21,4,ink,1.35,.78,'#4fa3bf3a')
    box(-100,-45,42,13,2,ocean,.64,.72)
    for(let i=-97;i<-59;i+=2.4)line('M'+i+' -43v9',sea,.75)
    box(65,-49,35,22,5,ink,1.5,.68,'#0b64ba42')
    box(70,-44,25,12,3,ink,.7,.89)
    box(-12,-52,43,17,2,ocean,.96,.89,'#0b64ba2c')
    for(let i=0;i<6;i++)box(-8+6*i,-49,2,7,1,fire,1,.6)
    oval(-38,-39,7,7,ink,1.7,.86,'#38c7c366')
    oval(-38,-39,3,3,ink,1)
    // A stack of contact plates, flex cable and a rechargeable cell.
    for(let i=0;i<3;i++){
      box(-104+3*i,-10+3*i,49-6*i,62-6*i,5,fire,.95,.56,shade(-104,-10,-54,47,fire))
    }
    for(let i=0;i<14;i++)line('M-92 '+(i*3.25)+'h24',fire,1.05,.42)
    for(let i=-1;i<3;i++)line('M-92 '+(i*2-12)+'v-5h50q11 0 11 12v27h22',fire,.8,.8)
    box(-41,-18,102,70,7,ocean,1.35,.61,shade(-34,0,70,0,ink))
    box(-34,-12,88,56,1,ink,.75,.82)
    for(let j=0;j<5;j++)box(79,j*12-6,20,6,1,ink,.9,.63,'#2483bd47')
    for(let j=0;j<3;j++)line('M'+(86+j*4)+' -23v14l-19 17v28l7 10v12h-77',ocean,.68,.83)
    for(const x of [-106,106])for(const y of [-52,66])screw(x,y)
    box(-122,-36,8,20,4,ink,1.8,.9)
    box(114,-36,8,20,4,ink,1.8,.9)
    pose(11,11,0,()=>{
      oval(0,0,62,62,ink,1.3,.8,'#d2f3fc91')
      for(const [r,hue] of [[60,ocean],[56,ink],[51,ink],[46,sea],[44,ink],[38,ocean],[32,ink]]){
        rim(0,0,r,3.9,hue,.5)
      }
      teeth(0,0,55,136,3.4,ink,.74,.8)
      teeth(0,0,42,80,1.5,ocean,.65,.7)
      const glass=stops(c.createRadialGradient(0,0,2,0,0,37),[
        [0,'#eafffbbc'],[.52,'#79e6d54c'],[.85,'#388cca76'],[1,'#1764b03a']])
      oval(0,0,36,36,ink,1.2,.87,glass)
      for(let i=0;i<8;i++)pose(0,0,i*PI/4,()=>{
        line('M7 -15L35 -3Q34 16 22 25L16 5L16 -6Z',ink,.75,.66,'#0969b74a')
        oval(29,6,1.32,1.32,ink,.8,.7,'#138790')
      })
      oval(0,0,17,17,ink,1.5)
      for(let j=0;j<6;j++)pose(0,0,j*PI/3,()=>screw(47.5,0,1.45))
      line('M-20 -42A46 46 0 0 1 20 -42',fire,2.7,.79)
    })
  }

  function headphones(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}=drawing(c)
    // Padding, wire cores and two self-adjusting rods in the headband.
    const arch='M-97 22C-125 -148 125 -148 97 22'
    for(const [width,color,a] of [[20,sea,.23],[16,sea,.24],[10,ocean,.15],[4,ink,.38],[1.3,ink,.78]])line(arch,color,width,a)
    line('M-103 25C-136 -163 130 -162 102 24M-87 17C-105 -131 105 -131 87 17',ocean,1.15,.87)
    line('M-99 18C-123 -148 123 -148 99 18',fire,1.4,.8)
    line('M-76 -54Q0 -136 76 -54Q0 -120 -76 -54Z',sea,1.15,.72,'#5ed7ce2a')
    for(let i=-5;i<=5;i++){
      const x=i*9,y=-94+x*x/175
      line('M'+x+' '+y+'l'+(-x/26)+' 6',ocean,.85,.71)
    }
    for(const side of [-1,1])pose(0,0,0,()=>{
      pose(97,0,.09,()=>{
        box(-8,-24,16,60,6,ink,1.6,.71,shade(-8,0,8,0))
        box(-5,-21,10,15,2,ink,.9,.89)
        for(let j=0;j<5;j++)line('M-5 '+(j*4)+'h9',ink,.8,.65)
        screw(0,-14,2.55)
      })
      line('M98 12 Q118 48 91 67',ink,4,.49)
      line('M99 12 Q122 49 93 68',ink,1,.89)
      pose(77,58,.37,()=>{
        oval(-11,0,31,58,sea,1.35,.9,shade(-41,0,28,0))
        oval(-6,0,32,53,ocean,7,.18)
        oval(-6,0,26,50,sea,1.2,.88)
        oval(-10,0,23,44,sea,.8,.66)
        pose(9,0,0,()=>{
          oval(0,0,50,50,ink,1.9,.68,'#7fcbc331')
          for(const [d,w,h] of [[49,5,ink],[41,6,ocean],[32,6,fire],[25,4,fire],[20,5,ink],[14,4,ocean]]){
            rim(0,0,d,w,h,.69)
          }
          teeth(0,0,44,68,4.2,ink,.95,.68)
          teeth(0,0,32,65,4.3,fire,1,.76)
          for(let i=0;i<5;i++)pose(0,0,i*TAU/5,()=>screw(35,0))
          oval(0,0,10,10,ink,1.3,.92,shade(-10,0,10,0,ink))
        },.75,1)
        line('M14 -9 Q1 -53 21 -55 L27 -67',fire,1.35,.8)
        box(24,-9,23,21,6,ink,1.05,.88,shade(24,0,44,0,ink))
        screw(35,1,3.3)
        for(let j=0;j<3;j++)oval(26+j*3.5,22,1,2,ink,.65,.8,ink)
      })
    },side,1)
  }


  function watch(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}=drawing(c)
    for(const side of [-1,1])pose(0,0,0,()=>{
      box(-24,47,48,82,8,ocean,.8,.6,shade(-24,45,24,53,sea))
      for(let i=0;i<6;i++){
        const k=i*12+52
        box(-22,k,44,12,3,ink,.88,.64)
        box(-13,k-3,26,12,2,ocean,.8,.85,shade(-11,k,18,k,ink))
        line('M-21 '+(k+7)+'h42',ink,.8,.62)
      }
      box(-32,34,9,26,4,ink,1.55,.82,shade(-30,30,-24,30,ink))
      box(23,34,9,26,4,ink,1.55,.82,shade(25,30,31,30,ink))
      for(const x of [-26,26])screw(x,53,1.9)
    },1,side)
    box(52,-7,11,16,2,ink,1.15,.74,shade(52,0,63,0))
    for(let j=-5;j<=6;j+=2)line('M54 '+j+'h8',ink,.76)
    oval(0,0,55,55,ocean,2,.7,shade(-55,-50,56,44))
    rim(0,0,52,6,ink,.7);rim(0,0,46,3,sea,.74)
    teeth(0,0,43,60,3.5,ink,.9,.89);teeth(0,0,42,12,6,ink,2,.84)
    for(const [cx,cy,r,m] of [[-13,7,17,ink],[12,-10,13,fire],[16,13,9,ink],[-12,-18,6,fire]]){
      pose(cx,cy,0,()=>{
        rim(0,0,r,4,m,.89);teeth(0,0,r+1,24,2.5,m,1.2,.81)
        for(let i=0;i<5;i++)pose(0,0,TAU*i/5,()=>line('M0 0h'+(r-3),m,1.7,.57))
        oval(0,0,r*.31,r*.31,m,1,.96)
      })
    }
    line('M-22 -12L0 0L26 -19',ink,3.7,.96)
    line('M6 -7L-18 29',fire,1.3,1)
    screw(0,0,3)
  }
  function keys(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}=drawing(c)
    rim(-53,-16,32,5,ink,.75)
    rim(-50,-15,30,3,ocean,.58)
    for(const [dy,r,tint] of [[-23,-.18,ocean],[10,.78,ink],[1,.22,fire]]){
      pose(-26,dy,r,()=>{
        const path='M-8 -14Q0 -22 18 -16L30 -7H98L106 0L98 7H94L88 2L84 7H79L71 0L65 6H59L55 2L51 7H32L20 17H1Q-14 14 -8 -14ZM-3 -4v8h8v-8Z'
        line(path,tint,1.55,.92,shade(-7,-14,68,9,tint))
        oval(10,0,17,17,tint,1.25,.65)
        line('M23 -4H98M27 -1H91M7 -8H17L21 -2v5L15 8H7',tint,.85,.86)
        line('M26 -2H94',tint,2.33,.37)
      })
    }
    pose(-64,-25,-1.01,()=>{
      box(-6,-26,79,52,12,sea,2,.85,shade(-5,-26,74,25,sea))
      box(8,-21,59,42,6,ocean,1.1,.85)
      box(12,-17,34,34,3,ink,1.1,.73,'#216cab21')
      rim(29,0,14,4,ink,.76)
      for(let j=0;j<3;j++)box(51,j*12-15,12,9,1,ink,.7,.7,'#247aa14a')
      for(let y=-6;y<=6;y+=4)line('M31 '+y+'h18l7 '+y,fire,.95)
      screw(2,0,3.8)
    })
  }
  function spectacles(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw,shade}=drawing(c)
    for(const side of [-1,1])pose(0,0,0,()=>{
      const rim='M12 -17 C18 -49 102 -54 112 -20 C119 8 97 45 61 44 C34 43 10 15 12 -17Z'
      line(rim,ocean,4,.43,shade(13,5,110,-17))
      line(rim,ink,1.15,.95)
      line('M113 -24L118 -30H126V-15H111Z',ink,1.5,.91,'#2989ba52')
      screw(120,-21,2.2)
      line('M120 -20 Q99 -22 68 -17L-52 22Q-94 30 -109 14',fire,5.5,.46)
      line('M120 -21Q99 -25 68 -19L-52 20Q-94 26 -109 12',fire,1.25,.89)
      line('M118 -21L103 -20L47 -7',ink,1.55,.9)
      oval(16,3,3,10,ocean,1.22,.73)
    },side,1)
    line('M-13 -17Q0 -28 13 -17M-12 -13Q0 -22 12 -13',ink,2.3,.8)
  }
  // Examples based on the labels in XSeg, supplementary Table 7. Parts and
  // colors are illustrative. No radiographs or predicted masks are used.
  function scissors(c){
    const {ink,sea,fire,line,oval,pose,rim,screw}=drawing(c)
    for(const side of [1,-1])pose(0,0,0,()=>{
      pose(0,0,.325,()=>{
        const steel=stops(c.createLinearGradient(0,-11,0,11),[
          [0,'#195a9bdc'],[.12,'#54bfdb9c'],[.32,'#6cccd482'],
          [.68,'#327eb9b8'],[.89,'#165aa7d1'],[1,'#79d3dfbb']])
        const blade='M-60 -10Q-52 -13 -34 -10L-3 -12Q21 -12 38 -9L124 -3Q141 -1 140 3Q134 7 118 7L19 10Q10 10 2 14L-43 5Q-56 1 -60 -10Z'
        line(blade,ink,1.75,.94,steel)
        line('M5 7Q37 2 64 3L137 3L124 6L17 9Z',ink,.62,.72,'#174e964c')
        line('M10 -9Q24 -10 39 -7L119 -2',sea,1,.74)
        line('M-52 -6L-14 -3L-5 8L-37 2Z',ink,1,.85,'#0a63a54a')
        for(let j=0;j<13;j++)line('M'+(j*6+28)+' 5l4 -2',ink,.54,.59)
        const coat=stops(c.createLinearGradient(-127,-29,-46,17),[
          [0,'#e78425ae'],[.18,'#ffc35455'],[.34,'#f89f446c'],[.61,'#f3843484'],[.92,'#ffc96064'],[1,'#d7652cc1']])
        const outer='M-20 -12Q-38 -12 -55 -30C-78 -55 -123 -47 -134 -21C-147 9 -111 32 -78 24Q-63 21 -52 12Q-38 4 -22 8Z'
        const hole='M-66 -20C-86 -41 -116 -30 -121 -14C-128 6 -102 17 -84 11Q-62 5 -62 -9Q-62 -16 -66 -20Z'
        pose(-20,0,0,()=>{
          pose(20,0,0,()=>{
            line(outer+hole,fire,1.7,.96,coat)
            line('M-26 -8Q-42 -11 -58 -28C-79 -48 -118 -42 -130 -19C-140 6 -110 27 -79 21Q-64 18 -50 8Q-38 3 -25 4',fire,1.15,.77)
            line(hole,'#be5828',2.6,.48)
            line('M-65 -18Q-70 -26 -80 -29M-116 3Q-105 16 -84 11',fire,2.1,.86)
            for(let j=0;j<6;j++)line('M'+(-49+j*3.6)+' '+(-19+j*1.5)+'l-2 6',fire,1,.85)
          })
        },side>0?1:.88,side>0?1:.91)
        screw(-39,-3,2.4)
      })
    },1,side)
    rim(0,0,12,3.6,ink,.92)
    oval(0,0,8,8,ink,1,.83,'#8fe1dfc0')
    screw(0,0,5.3)
    line('M-3 2L3 -2',ink,1.9,1)
  }

  function fruitKnife(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,screw}=drawing(c)
    const blade=stops(c.createLinearGradient(0,-27,7,30),[
      [0,'#0a438aca'],[.12,'#3e98cbd4'],[.2,'#89cdde8b'],[.42,'#6cd1db67'],
      [.64,'#408cbca7'],[.78,'#226ba8b2'],[.8,'#9ae8e8db'],[1,'#3561a9c6']])
    line('M-114 -10L-100 -16L-28 -13L-12 -20L3 -20L3 12L-24 10L-43 5L-109 10Z',ink,1.35,.84,'#1d67a67a')
    line('M-107 -5L-44 -8L-21 -10M-108 6L-41 0L-23 5',ocean,.94,.86)
    line('M-12 -25Q76 -24 144 -14Q120 13 77 21Q46 27 3 26Q0 16 -12 15Z',ink,1.64,.98,blade)
    line('M2 19Q100 23 144 -14Q93 34 3 26Z',ink,1,.85,'#c0f3f399')
    line('M-2 -21Q66 -21 136 -13M-1 -18Q69 -18 109 -14',ink,.9,.74)
    line('M-6 -16L7 -15L13 19L1 20Z',ocean,1,.77,'#1553904f')
    line('M14 15Q82 17 123 -4',sea,1.15,.74)
    for(let j=0;j<20;j++)line('M'+(12+j*4.7)+' '+(19-j*j*.034)+'l4 -3',ink,.56,.71)
    const plastic=stops(c.createLinearGradient(0,-24,0,26),[
      [0,'#b24e21a1'],[.14,'#ff9d40bd'],[.36,'#ffb13f6d'],[.56,'#f9d1775e'],[.84,'#f48b3984'],[1,'#c75622d9']])
    const grip='M-139 -14Q-139 -24 -124 -26Q-85 -30 -48 -23Q-27 -20 -16 -24L-10 20L-21 25Q-31 14 -47 15Q-76 16 -103 23Q-126 29 -136 18Z'
    line(grip,fire,2,.94,plastic)
    line('M-131 -14Q-90 -24 -47 -17L-21 -17M-131 13Q-116 22 -99 17Q-64 8 -43 11L-21 16',fire,1.26,.93)
    for(const x of [-99,-68,-35]){
      rim(x,-3,6,2.3,ink,.88)
      oval(x,-3,3.2,3.2,ink,.9,.91,'#52bcc6bf')
    }
    oval(-123,0,6,6,fire,2.8,.88)
    oval(-123,0,4,4,ocean,.8,.9,'#def3eecc')
    for(let i=0;i<9;i++)line('M'+(-87+i*4.8)+' -17l-1 -4',fire,1.15,.76)
    pose(-13,0,-.145,()=>{
      box(-6,-27,12,55,3,ink,1.6,.9,'#055ba874')
      for(const x of [-3,0,3])line('M'+x+' -23v46',ink,.94,.88)
    })
  }

  function lighter(c){
    const {ink,ocean,sea,fire,line,oval,box,pose,rim,teeth,screw}=drawing(c)
    const amber=stops(c.createLinearGradient(-42,0,42,0),[
      [0,'#bf4618ae'],[.105,'#f68c2857'],[.24,'#ef782d84'],[.34,'#ffb63f4f'],
      [.68,'#f8b64567'],[.85,'#ffb74584'],[1,'#d8551bab']])
    box(-41,-55,82,171,13,fire,2.1,.9,amber)
    box(-36,-50,72,161,10,fire,1.07,.8)
    box(-30,-42,60,140,8,fire,1.12,.85,'#ff9b272b')
    line('M-30 -5C-14 0 11 -11 30 -7V89Q30 98 20 98H-20Q-30 98 -30 89Z',fire,1,.74,'#f5893154')
    line('M-3 -40L-4 94M3 -40L4 94M-37 103H37M-38 107H38',fire,1,.86)
    line('M-36 -38H36M-33 -33H33',fire,2,.68)
    box(-17,-45,9,127,3,ocean,1,.83,'#28b7c05f')
    line('M-12 -29V80',ink,1.8,.8)
    box(6,-71,15,96,7,ink,1.1,.8,'#0e6ba74d')
    for(let i=-55;i<20;i+=4)line('M7 '+i+'l13 3',ink,1,.76)
    box(-40,-66,80,15,4,ocean,1.8,.84,'#0d689c4f')
    box(13,-83,34,19,4,fire,1.6,.9,amber)
    for(let i=18;i<=43;i+=4)line('M'+i+' -78v-4',fire,1,.84)
    const metal=stops(c.createLinearGradient(-40,0,18,0),[
      [0,'#0955a2c4'],[.1,'#2c7fbd92'],[.52,'#87ddd58c'],[.84,'#0b67a7af'],[1,'#0c459bb8']])
    line('M-41 -98Q-40 -104 -34 -104H-6Q-3 -82 19 -81L20 -65H-41Z',ink,1.8,.92,metal)
    box(-31,-99,8,21,3,ink,1,.94,'#dffbfbba')
    box(-18,-99,8,21,3,ink,1,.94,'#dffbfbba')
    box(-21,-79,16,31,3,ink,1.3,.82,'#2b95b885')
    rim(11,-100,17,6,ink,.94);teeth(11,-100,18,28,3,ink,1.4,.97)
    rim(11,-100,9,3,ocean,.9);screw(11,-100,4)
    line('M-39 -70H19M-38 -62H38M-31 -59H32',ink,1.2,.82)
    for(const x of [-29,28])screw(x,-56,2)
  }

  function handcuffs(c){
    const {ink,ocean,sea,line,oval,box,pose,rim,screw}=drawing(c)
    const band=stops(c.createLinearGradient(-57,-54,45,57),[
      [0,'#0756a7de'],[.15,'#409dc3aa'],[.29,'#98dadb73'],[.54,'#1563aebe'],
      [.81,'#89ceddad'],[1,'#09488aaa']])
    for(const side of [-1,1])pose(0,0,0,()=>{
      pose(-81,9,-.585,()=>{
        const arc='M51 0C51 36 31 61 0 61C-33 61 -54 32 -54 -2C-54 -36 -34 -61 0 -61C33 -61 51 -35 51 0ZM36 0C36 -24 24 -46 0 -46C-23 -46 -39 -25 -39 -1C-39 24 -23 46 0 46C25 46 36 23 36 0Z'
        line(arc,ink,1.8,.96,band)
        line('M49 7C46 35 28 57 0 57C-28 57 -50 33 -50 -2C-50 -30 -32 -57 0 -57Q42 -57 48 -13',ink,.95,.94)
        line('M38 12Q28 50 0 50C-24 50 -43 26 -43 -1Q-39 -51 0 -51Q33 -51 38 -14',ocean,1.23,.85)
        line('M-54 5C-49 41 -28 61 0 61Q32 61 46 29L29 23Q19 46 0 46Q-35 46 -39 4Z',ocean,1.3,.82,'#2a95b448')
        for(let i=0;i<=12;i++)pose(-1,0,-.42+i*.063,()=>line('M41 0l6 2',ink,.92,.73))
        box(30,-34,29,67,6,ink,1.9,.92,'#4789bdbb')
        box(34,-28,21,54,4,ink,1,.86,'#a5e7e87a')
        box(54,-10,13,21,6,ink,1.8,.86,'#178bb453')
        line('M43 2A5 5 0 1 1 47 2L49 11H41Z',ink,1,.91,'#0d4f8a')
        for(const y of [-22,21])screw(44,y,2.65)
        rim(-46.5,3,9.4,3.2,ink,.9);screw(-46.5,3,4)
      })
    },side,1)
    for(let j=-1;j<=1;j++)pose(j*15,-26+Math.abs(j)*1.5,-j*.2,()=>{
      const w=j===0?7:12,h=j===0?12:7
      oval(0,0,w,h,ink,4.9,.79)
      oval(0,0,w,h,'#78c5cf',1.43,.94)
    })
  }
  const targets={scissors,fruitKnife,lighter,handcuffs}
  const art={camera,headphones,watch,keys,spectacles,...targets}
  function tile(kind){
    if(cache.has(kind)) return cache.get(kind)
    const s=sheet(320,320,2.25)
    s.translate(160,160)
    art[kind](s)
    // Very fine, alternating sensor rows are confined to exactly the exposed material.
    s.globalCompositeOperation='source-atop';s.fillStyle='rgba(15,86,155,.105)'
    for(let j=-144;j<145;j+=2.4)s.fillRect(-150,j,300,.64)
    cache.set(kind,s.canvas)
    return s.canvas
  }

  // Derive a thin, offset outline from each drawn silhouette, including
  // the finger holes and open cuffs. Nothing is classified by the browser.
  const contours=new Map()
  function contour(key){
    if(contours.has(key))return contours.get(key)
    const n=480,mask=sheet(n,n),edge=sheet(n,n)
    mask.drawImage(tile(key),0,0,n,n)
    const rgba=mask.getImageData(0,0,n,n)
    const a=rgba.data
    for(let j=3;j<a.length;j+=4)a[j]=clamp((a[j]-6)/28)*255
    mask.putImageData(rgba,0,0)
    function expand(d){
      for(let k=0;k<24;k++){
        const t=k*TAU/24
        edge.drawImage(mask.canvas,d*Math.cos(t),d*Math.sin(t))
      }
      edge.drawImage(mask.canvas,0,0)
    }
    expand(6.3)
    edge.globalCompositeOperation='destination-out'
    expand(3.6)
    edge.globalCompositeOperation='source-in'
    edge.fillStyle='#e8622e';edge.fillRect(0,0,n,n)
    contours.set(key,edge.canvas)
    return edge.canvas
  }

  // Expose the actual paths from the SVG masthead, including its holes.
  // The rim, inner laminae and stepped density changes stay registered on
  // high-density screens because these layers share the SVG's viewBox.
  function developLogo(){
    const s=sheet(372,140,3),rand=randomSource(641)
    s.translate(2,1)
    s.lineJoin='round'
    const shapes=Array.from(logo.querySelectorAll('g path'))
    for(const [i,element] of shapes.entries()){
      const p=new Path2D(element.getAttribute('d')), warm=i===1
      const outline=warm?'#a65419':i===0?'#006773':'#124d82'
      const edge=warm?'#f59c43':i===0?'#00a594':'#0f87a2'
      if(i===2){
        s.fillStyle='#155671a1';s.fill(p)
        continue
      }
      const shine=stops(s.createLinearGradient(0,1,25,125),warm?[
        [0,'#f89e4b'],[.24,'#ffe4af'],[.68,'#ffbc64'],[1,'#e56826']
      ]:[
        [0,'#198794'],[.22,'#86dddb'],[.47,'#b9f2e9'],[.71,'#48c9c3'],[.92,'#238da8'],[1,'#396998']
      ])
      s.fillStyle=shine;s.fill(p,'evenodd')
      s.save();s.clip(p,'evenodd')
      for(const [w,color,op] of [[27,edge,.15],[23,edge,.17],[17,outline,.13],[12,outline,.15],[7,edge,.22],[4,outline,.45],[1.4,outline,.8]]){
        s.lineWidth=w;s.globalAlpha=op;s.strokeStyle=color;s.stroke(p)
      }
      for(let j=0;j<3;j++){
        s.save();s.translate((j+1)*2.08,(j+1)*1.08);s.strokeStyle=outline
        s.lineWidth=.58;s.globalAlpha=.52-.12*j;s.stroke(p);s.restore()
      }
      s.globalAlpha=.37;s.strokeStyle='#f4ffff';s.lineWidth=.7
      for(let j=0;j<3;j++){
        s.save();s.translate(-1.5*(j+1),-1.2*(j+1));s.stroke(p);s.restore()
      }
      // Fine detector sampling, with alternating intensity on the two axes.
      s.globalAlpha=.23;s.fillStyle=outline
      for(let y=0;y<139;y+=2)s.fillRect(0,y,366,.49)
      for(let x=1;x<366;x+=4){
        for(let y=0;y<140;y+=4){
          s.globalAlpha=.13+rand()*.34
          s.fillRect(x,y,rand()<.11?1.5:.88,.9)
        }
      }
      s.restore()
      s.strokeStyle=outline;s.globalAlpha=.9;s.lineWidth=1.16;s.stroke(p)
      s.globalAlpha=1
    }
    return s.canvas
  }
  let logoFilm=null
  function rect(node){
    const u=node.getBoundingClientRect(),v=stage.getBoundingClientRect()
    return {x:u.left-v.left,y:u.top-v.top,w:u.width,h:u.height}
  }
  // Reuse a feathered knockout under each line of prose. This avoids a box
  // with a sharp cutoff if a user scans straight through the text.
  function protect(node,padding=3){
    if(!node || !node.getClientRects().length)return
    const r=document.createRange()
    r.selectNodeContents(node)
    const boxes=Array.from(r.getClientRects()).filter(t=>t.width&&t.height)
    if(!boxes.length)return
    const base=stage.getBoundingClientRect()
    const a=Math.min(...boxes.map(b=>b.left))-base.left-padding,
          b=Math.min(...boxes.map(b=>b.top))-base.top-padding,
          w=Math.max(...boxes.map(b=>b.right))-base.left+padding-a,
          h=Math.max(...boxes.map(b=>b.bottom))-base.top+padding-b
    const feather=clamp(radius*.23,13,35)
    const c=sheet(w+2*feather,h+2*feather)
    const pw=c.canvas.width,ph=c.canvas.height
    const buf=c.createImageData(pw,ph),bufData=buf.data
    for(let j=0;j<ph;j++){
      const dy=Math.max(0,Math.abs(j+.5-ph/2)-h*.5)
      for(let i=0;i<pw;i++){
        const dx=Math.max(0,Math.abs(i+.5-pw/2)-w*.5)
        bufData[(i+j*pw)*4+3]=Math.round(255*(1-smooth(Math.sqrt(dx*dx+dy*dy)/feather)))
      }
    }
    c.putImageData(buf,0,0)
    zones.push({x:a-feather,y:b-feather,w:pw,h:ph,alpha:c.canvas})
  }
  function resize(){
    const {width,height}=stage.getBoundingClientRect()
    if(!width||!height)return false
    const dpr=clamp(devicePixelRatio||1,.6,Math.min(2,Math.sqrt(3600000/(width*height))))
    const key=[width,height,dpr].join(':')
    const small=width<760
    mark=rect(logo)
    W=width;H=height;S=dpr
    radius=clamp(Math.min(W*.132,H*.174),small?67:98,186)
    stage.classList.toggle('fit-scan',H<=window.innerHeight+1)
    if(key!==layoutKey){
      for(const c of [field,light]){
        c.width=Math.ceil(W*S);c.height=Math.ceil(H*S)
        c.getContext('2d').setTransform(S,0,0,S,0,0)
      }
      fieldArt()
      layoutKey=key
    }
    zones=[]
    const qs=s=>stage.querySelector(s)
    protect(qs('.home-venue'),5);protect(qs('.home-subtitle'),6);protect(qs('.byline'),6)
    protect(qs('.home-actions'),5);protect(el('homeLang'),8)
    items=[]
    const add=(key,x,y,scale,angle)=>items.push({key,x,y,scale,angle,bound:scale*158})
    const size=clamp(Math.min(W/1370,H/830),.58,1.45)
    const action=rect(qs('.home-actions'))
    const roof=rect(qs('.home-venue')).y
    const foot=action.y+action.h
    const floor=H-foot
    if(H<490&&W>=500){
      // Landscape phones have wide side margins but almost no space
      // between the action row and the viewport edge.
      const k=clamp(Math.min(W/1260,H/745),.32,.62)
      const topY=mark.y+mark.h*.38
      const bottomY=H*.752
      add('scissors',W*.207,topY,k,-.34)
      add('fruitKnife',W*.80,topY,k,-.21)
      add('lighter',W*.092,bottomY,k*.91,.19)
      add('handcuffs',W*.906,bottomY,k*.96,-1.29)
    }else if(W<980){
      const room=Math.min(roof+16,mark.y-8)
      const spare=W>=560&&roof>155&&floor>130
      const k=clamp(Math.min(W/658,room/216),.28,.83)
      const h=clamp(Math.min(W/630,floor/242),.23,.76)
      add('scissors',W*(spare?.205:.248),Math.max(47,room*.513),k,-.42)
      add('fruitKnife',W*(spare?.795:.755),Math.max(67,room*.553),k,room<152?-.13:-.26)
      add('lighter',W*(spare?.185:.216),foot+floor*.52,h*.77,floor<85?-1.35:.285)
      add('handcuffs',W*(spare?.783:.712),foot+floor*.492,Math.min(W/615,floor/198,.85),floor<130?-.08:-.18)
      if(spare){
        add('watch',W*.5,roof*.424,Math.min(W/1390,roof/425),.4)
        add('camera',W*.472,foot+floor*.5,Math.min(W/1310,floor/235),.12)
      }
    }else{
      add('camera',W*.823,H*.305,size*1.09,.235)
      add('headphones',W*.163,H*.68,size*1.03,-.39)
      add('watch',W*.164,H*.209,size*.76,.35)
      add('keys',W*.823,H*.793,size*.96,-.44)
      if(floor>123)add('spectacles',W*.48,foot+floor*.465,size*1.1,-.082)
      const high=clamp(roof*.72,72,H*.193)
      const crown=Math.min(size,high/112)
      add('scissors',W*.332,high,crown*.96,-.49)
      add('fruitKnife',W*.648,high*.76,crown,-.265)
      add('lighter',W*.092,H*.416,size*.695,.22)
      add('handcuffs',W*.881,H*.562,size*.845,-.255)
    }
    dirty=false
    return true
  }


  function stain(){
    const r=180,c=sheet(360,360)
    c.fillStyle=stops(c.createRadialGradient(r,r,0,r,r,r),[
      [0,'#f4fbfb'],[.28,'#ecf8f7fa'],[.53,'#eef7f8de'],[.75,'#dff6f373'],
      [.91,'#cef1f01c'],[1,'#c4f3f000']])
    c.fillRect(0,0,r*2,r*2)
    return c.canvas
  }
  const stainImage=stain()
  const grain=sheet(9,9)
  grain.fillStyle='#0d83852c';grain.fillRect(0,0,1,1)
  const grainPattern=ctx.createPattern(grain.canvas,'repeat')
  // Trail length depends on distance and time, not the display refresh rate.
  function scatter(x,y,vx,vy,time,strength){
    const rand=randomSource(++burstId*76213)
    const n=(held!==null?4:2)+(strength>.48?1:0)
    const angle=Math.atan2(vy,vx)
    const cos=Math.cos(angle),sin=Math.sin(angle)
    for(let j=0;j<n;j++){
      const s=rand()>.65?-1:1, broad=rand()<.15
      const phase=Math.sin((x*1.3+y)*.038+burstId*.27)*7
      const t=(3+rand()*12+phase*.48)*(s===1?.78:1)
      const k=s*(broad?8+rand()*24:t)
      const scatter=(broad?2.3:1)*(5+rand()*11+strength*18)
      const hue=rand()
      dust.push({x:x-k*sin+(rand()-.5)*5,y:y+k*cos+(rand()-.5)*5,
        dx:cos*(rand()*8-4)-sin*s*scatter,dy:sin*(rand()*8-4)+cos*s*scatter,
        r:(broad?.65:.79)+Math.pow(rand(),2)*1.20,
        color:s<0?(hue>.4?amber:'#edaa55'):(hue>.4?petrol:hue<.22?blue:mint),
        time,life:(.36+rand()*.46)*(held===null?1:1.32),shape:rand()})
    }
  }
  function record(point,now,bypass=false){
    if(!lastPlot){
      lastPlot={...point}
      path.push({...point,time:now,focus:span})
      return
    }
    const dx=point.x-lastPlot.x,dy=point.y-lastPlot.y
    const gap=hypot(dx,dy)
    if(gap<3.7)return
    const count=Math.min(44,Math.max(1,Math.round(gap/(W>640?6.3:5.4))))
    for(let i=1;i<=count;i++){
      const x=lastPlot.x+dx*i/count,y=lastPlot.y+dy*i/count
      if(!bypass && gap<Math.max(W,H)*.78)scatter(x,y,dx,dy,now,prevSpeed)
      if(bypass && burstId%2===0)scatter(x,y,dx,dy,now,0)
      else if(bypass)burstId++
      if((burstId%3===1||i===count)&&!bypass)path.push({x,y,time:now,focus:span})
    }
    if(path.length>98)path=path.slice(-98)
    if(dust.length>420)dust=dust.slice(-420)
    lastPlot={...point}
  }
  function trail(now){
    ctx.globalAlpha=1
    for(const d of dust){
      const t=clamp((now-d.time)/d.life),ease=1-(1-t)**2
      const x=d.x+d.dx*ease,y=d.y+d.dy*ease
      const r=d.r*(1-.51*t)*(mode==='intro'?.91:1)
      ctx.globalAlpha=(mode==='intro'?.61*opacity:.88)*(1-smooth((t-.18)/.81))
      if(d.shape>.91){
        const b=r*1.67
        ctx.strokeStyle=d.color;ctx.lineWidth=1
        ctx.beginPath();ctx.moveTo(x-b,y);ctx.lineTo(x+b,y);ctx.moveTo(x,y-b);ctx.lineTo(x,y+b);ctx.stroke()
      }else dot(ctx,x,y,r,d.color)
    }
    ctx.globalAlpha=1
    for(const p of pulses){
      const t=(now-p.time)/.72
      if(t>=1)continue
      const d=radius*(.05+1.24*(1-(1-t)**2))
      ctx.globalAlpha=.5*(1-smooth(t))
      ctx.beginPath();ctx.arc(p.x,p.y,d,0,TAU)
      ctx.strokeStyle=petrol;ctx.lineWidth=.85;ctx.stroke()
      for(let i=0;i<34;i++){
        const a=i*TAU/34
        dot(ctx,p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,i%4===0?1.5:.77,i%5===0?amber:blue)
      }
    }
    ctx.globalAlpha=1
  }
  function ray(x,y,r,amount,scale){
    const c=ctx,a=(.63+scale*.37)*r
    c.save();c.translate(x,y);c.globalAlpha=amount
    // A very narrow, graduated detector slit, with paired energy bands.
    const g=stops(c.createLinearGradient(0,-a,0,a),[
      [0,'#16afa600'],[.22,'#1aa5a7bb'],[.5,'#007e83'],[.78,'#18b7b5cc'],[1,'#16afa600']])
    c.save()
    c.scale(1,a/23)
    const slit=stops(c.createRadialGradient(0,0,0,0,0,23),[
      [0,'#e7fffdd9'],[.09,'#78e8dcab'],[.38,'#5be1d24f'],[.7,'#5dcfc017'],[1,'#5dcfc000']])
    c.fillStyle=slit;c.fillRect(-23,-23,46,46);c.restore()
    c.fillStyle=g;c.fillRect(-.63,-a,1.26,2*a)
    c.fillStyle='#f8ffffbb';c.fillRect(1,-a*.7,1.24,1.4*a)
    c.fillStyle='#de853544';c.fillRect(-2.5,-a*.48,.78,.96*a)
    c.fillStyle=g
    for(let y1=-Math.floor(a*.136);y1<=a*.136;y1++){
      if(Math.abs(y1)<2)continue
      c.fillRect(2.5,y1*6,y1%5===0?5:2,.78)
    }
    // Ranging brackets sit either side of the actual activation point.
    const d=9+scale*4
    c.lineWidth=1;c.strokeStyle='#e5fffd';c.beginPath();c.arc(0,0,d-1,0,TAU);c.stroke()
    c.strokeStyle='#027f84';c.lineWidth=1.45
    for(let i=0;i<4;i++){
      c.beginPath();c.arc(0,0,d,i*PI/2+.27,i*PI/2+1.29);c.stroke()
    }
    for(const k of [-1,1]){
      dot(c,0,a*.85*k,1.62,k<0?mint:amber)
      c.fillStyle=k<0?'#0c9e98':'#e89848';c.fillRect(-4,k*a*.85-.55,8,1.1)
    }
    if(scale>.08){
      c.globalAlpha=amount*scale*.6
      for(let i=0;i<56;i++){
        const t=i/56*TAU
        const r1=r*.80
        dot(c,Math.cos(t)*r1,Math.sin(t)*r1,i%7===0?1.72:.92,i%7===0?amber:petrol)
      }
    }
    c.restore()
  }
  function render(now){
    const c=ctx
    c.clearRect(0,0,W,H)
    if(!head)return
    const x=head.x,y=head.y,r=radius*(1+span*.59)
    // Combine recent exposures once, then composite each silhouette through
    // the mask. In the wake of a drag the image persists longer than a hover.
    let x0=x-r-2,y0=y-r-2,x1=x+r+2,y1=y+r+2
    function expose(px,py,n,a){
      c.globalAlpha=clamp(a)
      c.drawImage(stainImage,px-n,py-n,2*n,2*n)
      x0=Math.min(x0,px-n);y0=Math.min(y0,py-n);x1=Math.max(x1,px+n);y1=Math.max(y1,py+n)
    }
    let ox=-1000,oy=0
    for(let j=path.length-1;j>=0;j--){
      const p=path[j]
      if(hypot(ox-p.x,oy-p.y)<Math.max(16,radius*.22))continue
      const life=.49+.76*p.focus
      const t=clamp((now-p.time)/life)
      if(t===1)continue
      const b=(.69+p.focus*.53)*(1-.42*t)
      expose(p.x,p.y,radius*b,opacity*(.32+p.focus*.42)*(1-smooth(t)))
      ox=p.x;oy=p.y
    }
    if(opacity>.002)expose(x,y,r,opacity)
    // When the beam is centered on a study object, gently open the
    // exposure around its silhouette so the tips are legible on a phone.
    let emphasis=0
    for(const o of items){
      o.focus=0
      if(mode!=='manual'||span<=.14||!targets[o.key])continue
      const proximity=1-smooth((hypot(o.x-x,o.y-y)/r-.25)/.61)
      o.focus=proximity*smooth((span-.14)/.77)
      if(o.focus>0){
        emphasis=Math.max(emphasis,o.focus)
        expose(o.x,o.y,o.scale*220,o.focus*opacity)
      }
    }
    c.globalAlpha=1
    c.globalCompositeOperation='source-atop'
    // Sparse film grain outside solid features keeps a scan visible in gaps.
    c.fillStyle=grainPattern
    c.fillRect(x0,y0,x1-x0,y1-y0)
    for(const o of items){
      if(mode!=='manual'||o.x+o.bound<x0||o.x-o.bound>x1||o.y+o.bound<y0||o.y-o.bound>y1)continue
      c.save();c.translate(o.x,o.y);c.rotate(o.angle);c.scale(o.scale,o.scale)
      c.drawImage(tile(o.key),-160,-160,320,320)
      if(o.focus>0){
        c.globalAlpha=.9*o.focus
        c.drawImage(contour(o.key),-160,-160,320,320)
      }
      c.restore()
    }
    if(x1>mark.x&&x0<mark.x+mark.w&&y1>mark.y&&y0<mark.y+mark.h){
      if(!logoFilm)logoFilm=developLogo()
      c.drawImage(logoFilm,mark.x,mark.y,mark.w,mark.h)
    }
    c.globalCompositeOperation='source-over'
    // Grains of the field brighten, bend slightly and relax into place.
    const d0=r*1.24
    for(const [u,v,z,tint] of particles){
      const dx=x-u,dy=y-v
      if(Math.abs(dx)>d0||Math.abs(dy)>d0)continue
      const d=Math.sqrt(dx*dx+dy*dy)
      if(d>=d0)continue
      const k=(1-d/d0),bend=k*(.05+prevSpeed*.24)*Math.sin(k*PI)
      c.globalAlpha=clamp(k*1.12*opacity)*(1-.93*emphasis)
      dot(c,u+dx*bend,v+dy*bend,z*(1.08+.8*k),tint)
    }
    c.globalAlpha=1
    trail(now)
    if(opacity>.008)ray(x,y,r,opacity,span)
    c.globalCompositeOperation='destination-out'
    for(const z of zones)c.drawImage(z.alpha,z.x,z.y)
    c.globalCompositeOperation='source-over'
  }


  function schedule(){
    if(!frame&&open())frame=requestAnimationFrame(advance)
  }
  function endCapture(){
    const id=held
    held=null
    stage.classList.remove('scanning')
    if(id!==null&&stage.hasPointerCapture(id))stage.releasePointerCapture(id)
  }
  function reset(){
    if(frame)cancelAnimationFrame(frame)
    endCapture()
    frame=0;prev=0;prevSpeed=0;mode='idle'
    opacity=0;span=0;head=tip=lastPlot=null
    path=[];dust=[];pulses=[]
    ctx.clearRect(0,0,W,H)
  }
  function runIntro(now){
    const t=(now-introStart)/2.1
    if(t>=1){reset();return false}
    if(t<0)return false
    // One short sweep of the wordmark, interrupted by any manual scan.
    const cy=mark.y+mark.h*.417
    const u=smooth((t-.035)/.9)
    tip={x:mark.x-.29*radius+u*(mark.w+radius*.58),y:cy+.08*mark.h*Math.sin(TAU*u)}
    span=0
    opacity=smooth((t-.02)/.17)*(1-smooth((t-.68)/.30))
    head={...tip}
    return true
  }
  function advance(){
    frame=0
    if(!open()){reset();return}
    const now=performance.now()*.001
    if(dirty&&!resize())return
    const dt=prev?clamp(now-prev,.001,.066):.016
    prev=now
    if(mode==='idle'){
      if(animatedStart&&!reduce.matches&&W>0){
        animatedStart=false;mode='intro';introStart=now+.19;schedule()
      }
      return
    }
    const resting=reduce.matches
    if(mode==='intro'){
      if(!runIntro(now)){
        if(mode==='intro')schedule()
        return
      }
    }else{
      if(!tip||!head){reset();return}
      const delay=now-t0
      const aim=held===null?0:1
      const k=resting?1:1-Math.exp(-dt/.032)
      head.x=lerp(head.x,tip.x,k);head.y=lerp(head.y,tip.y,k)
      const velocity=hypot(head.x-tip.x,head.y-tip.y)
      prevSpeed=lerp(prevSpeed,clamp(velocity/31),1-Math.exp(-dt/.13))
      span=resting?aim:lerp(span,aim,1-Math.exp(-dt/(aim?.105:.19)))
      if(resting){
        opacity=1
      }else{
        const fade=inside?(touch?.42:1.52):.01
        const target=aim?1:1-smooth((delay-fade)/(inside?.75:.31))
        opacity=target<opacity?target:lerp(opacity,target,1-Math.exp(-dt/.053))
        if(!opacity){reset();return}
      }
    }
    if(!resting)record(head,now,mode==='intro')
    dust=dust.filter(d=>now-d.time<d.life)
    path=path.filter(p=>now-p.time<.5+p.focus*.78)
    pulses=pulses.filter(p=>now-p.time<.72)
    render(now)
    if(resting)return
    if(held!==null&&span>.999&&dust.length===0&&!pulses.length&&!path.length&&
        hypot(head.x-tip.x,head.y-tip.y)<.01&&prevSpeed<.002)return
    schedule()
  }
  function position(e){
    return {x:e.pageX,y:e.pageY}
  }
  const control=n=>n instanceof Element && n.closest('a,button,input,select,textarea,summary')
  function fade(){
    if(mode!=='manual'||held!==null)return
    if(reduce.matches){reset();return}
    if(inside){
      inside=false;t0=performance.now()*.001
      schedule()
    }
  }
  function follow(e,down){
    if(!open() || !e.isPrimary || (held!==null&&held!==e.pointerId))return
    if(!down&&(reduce.matches || (e.pointerType==='touch'&&held===null)))return
    if(held===null&&control(e.target)){fade();return}
    if(!down&&held===null&&e.buttons)return
    if(dirty&&!resize())return
    animatedStart=false
    const p=position(e)
    const now=performance.now()*.001
    if(mode==='intro'||!head||(!inside&&hypot(head.x-p.x,head.y-p.y)>radius*1.15)){
      if(mode==='intro')reset()
      head={...p};lastPlot=null;prevSpeed=0
    }
    mode='manual'
    inside=true;touch=e.pointerType==='touch'
    tip=p;t0=now
    if(down){
      held=e.pointerId
      stage.classList.add('scanning')
      if(!reduce.matches){
        pulses.push({...p,time:now})
        if(pulses.length>3)pulses.shift()
      }
      try{stage.setPointerCapture(held)}catch{}
    }
    schedule()
  }
  function release(e){
    if(e.pointerId!==held)return
    endCapture()
    if(reduce.matches){reset();return}
    t0=performance.now()*.001
    if(e.type==='pointercancel'||e.pageX<0||e.pageX>W||e.pageY<0||e.pageY>H)inside=false
    schedule()
  }
  function wake(){
    dirty=true
    if(!open())reset()
    else schedule()
  }
  function preference(){
    reset();animatedStart=false
    stage.classList.toggle('scannable',!contrast.matches)
    wake()
  }
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary){if(e.pointerType==='touch')reset();return}
    if(e.button!==0||control(e.target))return
    const copy=e.target.closest('.byline, .home-venue, .home-subtitle')
    if(copy&&e.pointerType==='mouse')return
    follow(e,true)
  })
  stage.addEventListener('pointermove',e=>follow(e,false),{passive:true})
  stage.addEventListener('pointerleave',fade)
  for(const kind of ['pointerup','pointercancel','lostpointercapture']){
    stage.addEventListener(kind,release)
  }
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!stage.hidden){animatedStart=false;reset()}
  })
  window.addEventListener('blur',reset)
  window.addEventListener('pagehide',reset)
  window.addEventListener('pageshow',wake)
  window.addEventListener('resize',wake,{passive:true})
  document.addEventListener('visibilitychange',wake)
  reduce.addEventListener('change',preference)
  contrast.addEventListener('change',preference)
  new MutationObserver(wake).observe(document.documentElement,{attributeFilter:['lang']})
  new MutationObserver(wake).observe(stage,{attributeFilter:['hidden']})
  const observer=new ResizeObserver(wake)
  observer.observe(stage);observer.observe(logo);observer.observe(stage.querySelector('.frontmatter'))
  if(document.fonts)document.fonts.ready.then(wake)
  if('IntersectionObserver'in window)new IntersectionObserver(([entry])=>{
    shown=entry.isIntersecting;wake()
  }).observe(stage)
  stage.classList.add('scannable')
  if(!stage.hidden)resize()
  schedule()
})()
