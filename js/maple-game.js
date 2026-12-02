const endpoint = 'https://qixia-waline.fuqianglea.workers.dev/api/qixia/maple-scores';
const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
const overlay = document.querySelector('#overlay'), form = document.querySelector('#form');
const nickname = document.querySelector('#nickname'), scoreEl = document.querySelector('#score'), timeEl = document.querySelector('#time');
const rank = document.querySelector('#ranking'), rankStatus = document.querySelector('#rank-status');
try { nickname.value = localStorage.getItem('qixia-maple-nickname') || ''; } catch {}
// Use the same artwork as the site's ambient leaves. Sample its alpha mask so
// cutting scores follow the actual visible leaf instead of its transparent box.
const leafFiles = ['discussion-maple.webp', 'leaf-acer-palmatum.webp', 'leaf-acer-gold.webp', 'leaf-trident-maple.webp'];
const leafArt = leafFiles.map(file => {
  const image = new Image();
  const art = { image, mask: [] };
  image.onload = () => {
    const sample = document.createElement('canvas');
    sample.width = sample.height = 48;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });
    sampleContext.drawImage(image, 0, 0, 48, 48);
    const pixels = sampleContext.getImageData(0, 0, 48, 48).data;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
      if (pixels[(y * 48 + x) * 4 + 3] >= 64) art.mask.push({ x: (x + .5) / 24 - 1, y: (y + .5) / 24 - 1 });
    }
  };
  image.src = '/images/' + file;
  return art;
});
let width=0,height=0,leaves=[],particles=[],trail=[],score=0,end=0,last=0,spawn=0,playing=false,player='';
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);ctx.setTransform(d,0,0,d,0,0)}
window.addEventListener('resize',resize);resize();
function split(poly,a,b,side){const cross=p=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);let out=[];for(let i=0;i<poly.length;i++){let p=poly[i],q=poly[(i+1)%poly.length],u=cross(p)*side,v=cross(q)*side;if(u>=0)out.push(p);if((u<0&&v>0)||(u>0&&v<0)){let t=u/(u-v);out.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t})}}return out}
function polygon(l){let c=Math.cos(l.angle),s=Math.sin(l.angle);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({x:l.x+l.r*(x*c-y*s),y:l.y+l.r*(x*s+y*c)}))}
function drawLeaf(l,clip){
  if (!l.art.image.complete || !l.art.image.naturalWidth) return;
  ctx.save();
  if (clip) { ctx.beginPath();clip.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.clip(); }
  ctx.translate(l.x,l.y);ctx.rotate(l.angle);ctx.drawImage(l.art.image,-l.r,-l.r,l.r*2,l.r*2);ctx.restore();
}
const usedLeafArt = new Set();
function addLeaf(){
  const available=leafArt.filter(art=>art.mask.length);if(!available.length)return;
  let choices=available.filter(art=>!usedLeafArt.has(art));
  if(!choices.length){usedLeafArt.clear();choices=available}
  const art=choices[Math.floor(Math.random()*choices.length)];usedLeafArt.add(art);
  const r=38+Math.random()*14;
  leaves.push({x:width*(.12+Math.random()*.76),y:-r,vx:(Math.random()-.5)*20,vy:55+Math.random()*45,r,angle:Math.random()*6,spin:(Math.random()-.5)*1.2,phase:Math.random()*Math.PI*2,art});
}
function cut(a,b){
  if(!playing||Math.hypot(b.x-a.x,b.y-a.y)<2)return;
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
  for(let i=leaves.length-1;i>=0;i--){
    const l=leaves[i],c=Math.cos(l.angle),s=Math.sin(l.angle);
    let positive=0,negative=0,near=false;
    for(const p of l.art.mask){
      const x=l.x+l.r*(p.x*c-p.y*s),y=l.y+l.r*(p.x*s+p.y*c);
      const side=dx*(y-a.y)-dy*(x-a.x);if(side>=0)positive++;else negative++;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(len*len)));
      if(Math.hypot(x-(a.x+t*dx),y-(a.y+t*dy))<l.r*.09)near=true;
    }
    const total=positive+negative,small=Math.min(positive,negative);
    if(!near||!total||small<total*.025)continue;
    const halves=[split(polygon(l),a,b,1),split(polygon(l),a,b,-1)];
    const points=Math.round(20+80*small/(total/2));score+=points;scoreEl.textContent=score;leaves.splice(i,1);
    particles.push({leaf:{...l},poly:halves[0],vx:nx*90,vy:ny*90+20,life:1},{leaf:{...l},poly:halves[1],vx:-nx*90,vy:-ny*90+20,life:1},{text:'+'+points,x:l.x,y:l.y,life:1});
  }
}
let prev=null;function point(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}canvas.addEventListener('pointerdown',e=>{prev=point(e);if(e.pointerType!=='mouse')canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'&&e.buttons===0)return;let p=point(e);if(prev)cut(prev,p);prev=p;trail.push({...p,life:1})});canvas.addEventListener('pointerleave',()=>prev=null);canvas.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')prev=null});
async function leaderboard(){try{const res=await fetch(endpoint);if(!res.ok)throw Error();const data=await res.json();rank.replaceChildren();if(!data.scores.length){let li=document.createElement('li');li.className='notice';li.textContent='还没有记录，来留下第一片秋色。';rank.append(li)}for(const [i,item] of data.scores.entries()){let li=document.createElement('li'),n=document.createElement('span'),name=document.createElement('span'),points=document.createElement('span');n.className='rank';n.textContent=String(i+1).padStart(2,'0');name.className='player';name.textContent=item.nickname;points.className='points';points.textContent=item.score;li.append(n,name,points);rank.append(li)}rankStatus.textContent='排行榜记录来自所有访客'}catch{rank.replaceChildren();let li=document.createElement('li');li.className='notice';li.textContent='排行榜暂时无法加载，请稍后再试。';rank.append(li)}}
async function finish(){playing=false;leaves=[];overlay.hidden=false;document.querySelector('#overlay-title').textContent='本局结束';document.querySelector('#message').textContent=`${player}，你获得了 ${score} 分。`;form.querySelector('button').firstChild.textContent='再玩一次 ';rankStatus.textContent='正在提交成绩…';try{let res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:player,score})});if(!res.ok)throw Error();await leaderboard()}catch{rankStatus.textContent='成绩提交失败，请检查网络后再试。'}}
form.addEventListener('submit',e=>{e.preventDefault();player=nickname.value.trim();if(!player)return;try{localStorage.setItem('qixia-maple-nickname',player)}catch{}score=0;scoreEl.textContent='0';timeEl.textContent='60';leaves=[];particles=[];trail=[];prev=null;spawn=0;end=performance.now()+60000;last=performance.now();playing=true;overlay.hidden=true});
function frame(now){
  let dt=Math.min((now-last)/1000||0,.04);last=now;ctx.clearRect(0,0,width,height);
  if(playing){
    let remaining=Math.max(0,Math.ceil((end-now)/1000));timeEl.textContent=remaining;
    if(!remaining)finish();else{
      spawn-=dt;if(spawn<=0){addLeaf();spawn=.42+Math.random()*.3}
      for(const l of leaves){l.phase+=dt*2;l.x+=(l.vx+Math.sin(l.phase)*20)*dt;l.y+=l.vy*dt;l.angle+=l.spin*dt}
      leaves=leaves.filter(l=>l.y<height+l.r*2);
    }
  }
  for(const l of leaves)drawLeaf(l);
  for(const p of particles){
    p.life-=dt*1.2;ctx.globalAlpha=Math.max(0,p.life);
    if(p.poly){p.vy+=200*dt;const x=p.vx*dt,y=p.vy*dt;p.leaf.x+=x;p.leaf.y+=y;p.poly=p.poly.map(q=>({x:q.x+x,y:q.y+y}));drawLeaf(p.leaf,p.poly)}
    else{p.y-=35*dt;ctx.fillStyle='#fff5d5';ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.fillText(p.text,p.x,p.y)}
  }
  ctx.globalAlpha=1;particles=particles.filter(p=>p.life>0);trail.forEach(p=>p.life-=dt*4);trail=trail.filter(p=>p.life>0);
  if(trail.length>1){ctx.beginPath();trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle='#fff4d4bb';ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke()}
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame);leaderboard();
