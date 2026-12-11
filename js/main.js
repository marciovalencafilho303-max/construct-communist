'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const scene=$('#scene'),paint=$('#paint'),pctx=paint.getContext('2d',{willReadFrequently:true});
const state={objects:[],selectedId:null,selectedIds:[],frames:[],frame:0,tool:'pen',drawing:false,behavior:'',running:false,keys:{},lastTime:0,sceneZoom:1,paintZoom:1,undo:[],redo:[],events:[],vy:0,mouse:{x:0,y:0},gamepad:{x:0,y:0}};
let activePlugin='Sprite',paintColor='#eeeeee',paintSize=4,previewWindow=null,lan=null;
const uid=()=>Math.random().toString(36).slice(2,10),selected=()=>state.objects.find(o=>o.id===state.selectedId),show=id=>{const el=$('#'+id);el.style.display='flex';const modal=el.querySelector('.modal');if(modal){modal.style.animation='none';void modal.offsetWidth;modal.style.animation=''}},hide=id=>$('#'+id).style.display='none';
function newCanvas(w=250,h=250){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function makeObject(type,name){const o={id:uid(),type,name:name||type,x:380,y:300,width:type==='Texto'?180:64,height:type==='Texto'?36:64,angle:0,visible:true,behaviors:[],text:type==='Texto'?'Texto':'',frames:[newCanvas()],frame:0,speed:190,vy:0,accel:0};return o}
function showObjectProps(){const o=selected();$('#spriteProps').style.display=o?'block':'none';$('#layoutProps').style.display=o?'none':'block';if(!o){$('#spriteTree').style.display='none';return;}$('#spriteName').value=o.name;$('#spritePos').value=Math.round(o.x)+', '+Math.round(o.y);$('#spriteSize').value=o.width+' x '+o.height;$('#spriteAngle').value=Math.round(o.angle||0);$('#objectText').value=o.text||'';$('#objectText').parentElement.style.display=o.type==='Texto'?'grid':'none';$('#behaviorChips').textContent=o.behaviors.length?'Ativos: '+o.behaviors.join(' · '):'Nenhum comportamento';$('#spriteTree').style.display='flex';$('#spriteTree').textContent=o.name;}
function renderObject(o){let el=document.getElementById('obj-'+o.id);if(!o.visible){if(el)el.remove();return}if(['Mouse','Teclado','Gamepad','Áudio','Armazenamento local','Navegador'].includes(o.type))return;if(!el){el=document.createElement(o.type==='Texto'?'div':'canvas');el.id='obj-'+o.id;el.className='sprite';el.dataset.id=o.id;el.style.touchAction='none';el.style.userSelect='none';scene.append(el);el.style.animation='itemIn .16s ease both';el.addEventListener('pointerdown',startDrag);el.addEventListener('contextmenu',e=>e.preventDefault())}el.style.position='absolute';el.style.left=(o.x-o.width/2)+'px';el.style.top=(o.y-o.height/2)+'px';el.style.width=o.width+'px';el.style.height=o.height+'px';el.style.transform=`rotate(${o.angle}deg)`;el.style.opacity=o.opacity??1;el.style.background='transparent';if(o.type==='Texto'){el.textContent=o.text;el.style.color='#fff';el.style.fontSize='20px';el.style.whiteSpace='pre-wrap';el.style.overflow='hidden';el.style.outline=o.id===state.selectedId?'1px dashed #00e0c0':'none'}else{el.width=250;el.height=250;el.style.imageRendering='pixelated';el.style.outline=(state.selectedIds||[state.selectedId]).includes(o.id)?'1px dashed #00b7c7':'none';const ctx=el.getContext('2d');ctx.clearRect(0,0,250,250);const frame=o.frames[o.frame||0]||o.frames[0];if(frame)ctx.drawImage(frame,0,0,250,250)}}
function syncTransformBox(){let box=scene.querySelector('.transform-box');const o=selected();if(!o||!o.visible||['Mouse','Teclado','Gamepad','Áudio','Armazenamento local','Navegador'].includes(o.type)){box?.remove();return}if(!box){box=document.createElement('div');box.className='transform-box';box.innerHTML='<button class="handle nw" data-dir="nw"></button><button class="handle n" data-dir="n"></button><button class="handle ne" data-dir="ne"></button><button class="handle e" data-dir="e"></button><button class="handle se" data-dir="se"></button><button class="handle s" data-dir="s"></button><button class="handle sw" data-dir="sw"></button><button class="handle w" data-dir="w"></button><button class="rotate-handle" title="Girar objeto"></button><span class="size-label"></span>';scene.append(box);box.querySelectorAll('.handle').forEach(h=>h.addEventListener('pointerdown',startResize));box.querySelector('.rotate-handle').addEventListener('pointerdown',startRotate)}box.style.left=(o.x-o.width/2)+'px';box.style.top=(o.y-o.height/2)+'px';box.style.width=o.width+'px';box.style.height=o.height+'px';box.style.transform=`rotate(${o.angle||0}deg)`;box.querySelector('.size-label').textContent=Math.round(o.width)+' × '+Math.round(o.height)}

function startRotate(e){
 const o=selected();if(!o||state.running)return;
 e.preventDefault();e.stopPropagation();
 const rect=scene.getBoundingClientRect();
 const cx=rect.left+(o.x/scene.clientWidth)*rect.width,cy=rect.top+(o.y/scene.clientHeight)*rect.height;
 let active=true;
 const move=ev=>{if(!active)return;const a=Math.atan2(ev.clientY-cy,ev.clientX-cx)*180/Math.PI+90;o.angle=((Math.round(a)%360)+360)%360;renderObject(o);syncTransformBox();$('#spriteAngle').value=Math.round(o.angle)};
 const finish=()=>{if(!active)return;active=false;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);syncTransformBox()};
 window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
}
function startResize(e){
 const o=selected();if(!o||state.running)return;
 e.preventDefault();e.stopPropagation();
 const dir=e.currentTarget.dataset.dir,sx=e.clientX,sy=e.clientY;
 const ox=o.x,oy=o.y,ow=o.width,oh=o.height,ratio=ow/oh;
 const rect=scene.getBoundingClientRect();
 const scaleX=rect.width/Math.max(1,scene.clientWidth),scaleY=rect.height/Math.max(1,scene.clientHeight);
 const horiz=dir.includes('e')?1:dir.includes('w')?-1:0;
 const vert=dir.includes('s')?1:dir.includes('n')?-1:0;
 let active=true;
 const move=ev=>{
  if(!active)return;
  const dx=(ev.clientX-sx)/Math.max(.001,scaleX),dy=(ev.clientY-sy)/Math.max(.001,scaleY);
  let dw=dx*horiz,dh=dy*vert,nw=Math.max(8,ow+dw),nh=Math.max(8,oh+dh);
  // Shift is a momentary aspect-ratio lock; releasing it immediately restores free resizing.
  if(ev.shiftKey){
   let factor;
   if(horiz&&vert) factor=Math.abs(nw/ow-1)>=Math.abs(nh/oh-1)?nw/ow:nh/oh;
   else if(horiz) factor=nw/ow;
   else if(vert) factor=nh/oh;
   else factor=1;
   factor=Math.max(8/ow,8/oh,factor);
   nw=ow*factor;nh=oh*factor;
   dw=nw-ow;dh=nh-oh;
  }
  // The opposite handle stays fixed; the dragged edge follows the pointer 1:1.
  o.width=nw;o.height=nh;
  o.x=ox+(horiz?dw/2*horiz:0);
  o.y=oy+(vert?dh/2*vert:0);
  renderObject(o);syncTransformBox();
  $('#spriteSize').value=Math.round(nw)+' x '+Math.round(nh);
  $('#spritePos').value=Math.round(o.x)+', '+Math.round(o.y);
 };
 const finish=()=>{
  if(!active)return;active=false;
  window.removeEventListener('pointermove',move);
  window.removeEventListener('pointerup',finish);
  window.removeEventListener('pointercancel',finish);
  syncTransformBox();
 };
 window.addEventListener('pointermove',move);
 window.addEventListener('pointerup',finish);
 window.addEventListener('pointercancel',finish);
}
function renderAll(){scene.querySelectorAll('.sprite').forEach(el=>{if(!state.objects.some(o=>'obj-'+o.id===el.id))el.remove()});state.objects.forEach(renderObject);syncTransformBox();$('#layerCount').textContent=state.objects.filter(o=>!['Mouse','Teclado','Gamepad','Áudio','Armazenamento local','Navegador'].includes(o.type)).length;showObjectProps();renderTreeObjects()}
function renderTreeObjects(){let host=$('#treeObjects');if(!host){host=document.createElement('div');host.id='treeObjects';$('#spriteTree').after(host)}host.innerHTML='';state.objects.forEach(o=>{const row=document.createElement('div');row.className='tree-row indent2'+((state.selectedIds||[state.selectedId]).includes(o.id)?' sel':'');row.innerHTML='<span style="color:#078da2;width:18px;display:inline-block">'+(o.type==='Sprite'?'▣':o.type==='Texto'?'T':'⌨')+'</span>'+o.name+' <span style="color:#888">('+o.type+')</span>';row.onclick=()=>selectObject(o.id);host.append(row)})}
function selectObject(id,additive=false){
 if(selected()?.type==='Sprite')saveFrame();
 const current=new Set(state.selectedIds?.length?state.selectedIds:(state.selectedId?[state.selectedId]:[]));
 if(additive){
  if(current.has(id))current.delete(id);else current.add(id);
 }else{
  // Clicking an already-selected member keeps the whole group selected for dragging.
  if(!current.has(id)) {current.clear();current.add(id);}
 }
 state.selectedIds=[...current];
 state.selectedId=state.selectedIds.at(-1)||null;
 const o=selected();
 if(o?.type==='Sprite'){state.frames=o.frames;state.frame=o.frame||0;loadFrame(state.frame,true)}
 renderAll();
}
function startDrag(e){
 const id=e.currentTarget.dataset.id,o=state.objects.find(x=>x.id===id);
 if(!o||state.running||e.button!==0)return;
 e.preventDefault();e.stopPropagation();
 if(e.ctrlKey||e.metaKey){selectObject(id,true);return}
 selectObject(id,false);
 const ids=(state.selectedIds?.length?state.selectedIds:[id]).slice();
 const moving=ids.map(oid=>state.objects.find(x=>x.id===oid)).filter(Boolean);
 const sx=e.clientX,sy=e.clientY;
 const rect=scene.getBoundingClientRect();
 const scaleX=rect.width/parseFloat(getComputedStyle(scene).width),scaleY=rect.height/parseFloat(getComputedStyle(scene).height);
 const origins=moving.map(item=>({item,x:item.x,y:item.y}));
 const move=ev=>{
  if(!(ev.buttons&1)){finish();return}
  const dx=(ev.clientX-sx)/Math.max(.001,scaleX),dy=(ev.clientY-sy)/Math.max(.001,scaleY);
  origins.forEach(({item,x,y})=>{item.x=x+dx;item.y=y+dy;renderObject(item)});
  syncTransformBox();
  if(moving.length===1)$('#spritePos').value=Math.round(o.x)+', '+Math.round(o.y);
 };
 const finish=()=>{
  window.removeEventListener('pointermove',move);
  window.removeEventListener('pointerup',finish);
  window.removeEventListener('pointercancel',finish);
  moving.forEach(renderObject);syncTransformBox();renderTreeObjects();
 };
 window.addEventListener('pointermove',move);
 window.addEventListener('pointerup',finish,{once:true});
 window.addEventListener('pointercancel',finish,{once:true});
}
function addObject(type,name){if(type==='Sólido'){alert('Sólido é um comportamento/atributo do Sprite, não um tipo de objeto.');return null}if(selected()?.type==='Sprite')saveFrame();const o=makeObject(type,name);o.x=scene.clientWidth/2;o.y=scene.clientHeight/2;state.objects.push(o);state.selectedId=o.id;state.selectedIds=[o.id];if(type==='Sprite'){state.frames=o.frames;state.frame=0;pctx.clearRect(0,0,250,250);loadFrame(0,true);show('spriteModal')}else{renderAll();if(type==='Texto')showObjectProps()}return o}
function initLAN(){if('BroadcastChannel'in window){if(!lan){lan=new BroadcastChannel('construct-communism-lan');lan.onmessage=e=>{const info=e.data;if(info?.kind==='peer')$('#mouse').textContent='LAN: outro jogador conectado ('+info.name+')';if(info?.kind==='position')$('#mouse').textContent='LAN: posição remota recebida ('+Math.round(info.x)+', '+Math.round(info.y)+')'}}lan.postMessage({kind:'peer',name:'Jogador local'})}}
function snapshot(){if(!selected()||selected().type!=='Sprite')return;state.undo.push(pctx.getImageData(0,0,250,250));if(state.undo.length>80)state.undo.shift();state.redo=[]}
function saveFrame(){const o=selected();if(!o||o.type!=='Sprite'||!state.frames[state.frame])return;const c=state.frames[state.frame];c.width=250;c.height=250;c.getContext('2d').clearRect(0,0,250,250);c.getContext('2d').drawImage(paint,0,0,250,250);o.frames=state.frames;o.frame=state.frame}
function loadFrame(i,skipSave=false){const o=selected();if(!o||o.type!=='Sprite')return;if(!skipSave)saveFrame();state.frame=Math.max(0,Math.min(i,state.frames.length-1));o.frame=state.frame;pctx.clearRect(0,0,250,250);if(state.frames[state.frame])pctx.drawImage(state.frames[state.frame],0,0,250,250);renderTimeline();renderObject(o)}
function renderTimeline(){const t=$('#timeline');t.innerHTML='';state.frames.forEach((f,i)=>{const d=document.createElement('button');d.className='frame'+(i===state.frame?' active':'');const cv=newCanvas(48,48);cv.getContext('2d').drawImage(f,0,0,48,48);const label=document.createElement('span');label.textContent=String(i);d.append(cv,label);d.onclick=()=>loadFrame(i);t.append(d)})}
function finishDrawing(){if(!state.drawing)return;if(['line','rect','ellipse'].includes(state.tool)&&state.lastPoint===state.startPoint){const p=state.startPoint;pctx.save();pctx.strokeStyle=paintColor;pctx.lineWidth=paintSize;pctx.beginPath();if(state.tool==='line'){pctx.moveTo(p.x,p.y);pctx.lineTo(p.x+1,p.y+1)}else if(state.tool==='rect')pctx.rect(p.x,p.y,1,1);else pctx.ellipse(p.x,p.y,1,1,0,0,Math.PI*2);pctx.stroke();pctx.restore()}state.drawing=false;saveFrame();const o=selected();if(o)renderObject(o)}
function canvasPoint(e){const r=paint.getBoundingClientRect();return{x:Math.max(0,Math.min(249,Math.floor((e.clientX-r.left)*250/r.width))),y:Math.max(0,Math.min(249,Math.floor((e.clientY-r.top)*250/r.height)))}}
function paintAt(pt){const s=Math.max(1,Math.min(64,paintSize));if(state.tool==='picker'){const d=pctx.getImageData(pt.x,pt.y,1,1).data;$('#color').value='#'+[...d.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('');paintColor=$('#color').value;return}if(state.tool==='fill'){floodFill(pt.x,pt.y,paintColor);return}pctx.save();pctx.globalCompositeOperation=state.tool==='eraser'?'destination-out':'source-over';pctx.globalAlpha=Math.max(.01,Math.min(1,+$('#opacityValue').value||1));pctx.fillStyle=paintColor;pctx.beginPath();pctx.arc(pt.x,pt.y,s/2,0,Math.PI*2);pctx.fill();pctx.restore()}
function drawLine(a,b){const d=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.max(1,Math.ceil(d/Math.max(1,paintSize/3)));for(let i=0;i<=steps;i++){const t=i/steps;paintAt({x:Math.round(a.x+(b.x-a.x)*t),y:Math.round(a.y+(b.y-a.y)*t)})}}
function floodFill(x,y,color){const img=pctx.getImageData(0,0,250,250),d=img.data,idx=(y*250+x)*4,target=[d[idx],d[idx+1],d[idx+2],d[idx+3]],hex=color.slice(1),rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));if(target[0]===rgb[0]&&target[1]===rgb[1]&&target[2]===rgb[2]&&target[3]===255)return;const stack=[[x,y]],seen=new Uint8Array(62500);while(stack.length){const [cx,cy]=stack.pop();if(cx<0||cy<0||cx>=250||cy>=250)continue;const p=cy*250+cx;if(seen[p])continue;seen[p]=1;const k=p*4;if(d[k]!==target[0]||d[k+1]!==target[1]||d[k+2]!==target[2]||d[k+3]!==target[3])continue;d[k]=rgb[0];d[k+1]=rgb[1];d[k+2]=rgb[2];d[k+3]=255;stack.push([cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1])}pctx.putImageData(img,0,0)}
paint.addEventListener('pointermove',e=>{const q=canvasPoint(e);$('#editorStatus').textContent='200%　Ponteiro: '+q.x+', '+q.y+'　 Tamanho: 250×250　 Formato de Exportação: Sem perdas'});paint.addEventListener('pointerdown',e=>{if(!selected()||selected().type!=='Sprite'||state.tool==='select')return;e.preventDefault();paint.setPointerCapture(e.pointerId);snapshot();state.drawing=true;state.startPoint=canvasPoint(e);state.lastPoint=state.startPoint;state.baseImage=pctx.getImageData(0,0,250,250);if(state.tool==='fill'||state.tool==='picker'||state.tool==='pen'||state.tool==='eraser'){paintAt(state.lastPoint);saveFrame()}});paint.addEventListener('pointermove',e=>{if(!state.drawing)return;const pt=canvasPoint(e);if(state.tool==='pen'||state.tool==='eraser'){drawLine(state.lastPoint,pt)}else if(['line','rect','ellipse'].includes(state.tool)){pctx.putImageData(state.baseImage,0,0);pctx.save();pctx.globalAlpha=Math.max(.01,Math.min(1,+$('#opacityValue').value||1));pctx.strokeStyle=paintColor;pctx.lineWidth=paintSize;pctx.beginPath();const a=state.startPoint;if(state.tool==='line'){pctx.moveTo(a.x,a.y);pctx.lineTo(pt.x,pt.y)}else if(state.tool==='rect'){pctx.rect(a.x,a.y,pt.x-a.x,pt.y-a.y)}else{const rx=Math.abs(pt.x-a.x)/2,ry=Math.abs(pt.y-a.y)/2;pctx.ellipse((a.x+pt.x)/2,(a.y+pt.y)/2,Math.max(1,rx),Math.max(1,ry),0,0,Math.PI*2)}pctx.stroke();pctx.restore()}state.lastPoint=pt;saveFrame()});paint.addEventListener('pointerup',finishDrawing);paint.addEventListener('pointercancel',finishDrawing);paint.addEventListener('lostpointercapture',finishDrawing);
$('#color').oninput=e=>{paintColor=e.target.value;$('#currentColor').style.background=paintColor;const n=parseInt(paintColor.slice(1),16);$('#redValue').value=(n>>16)&255;$('#greenValue').value=(n>>8)&255;$('#blueValue').value=n&255};$('#brushSize').onchange=e=>{paintSize=Math.max(1,Math.min(64,+e.target.value||1));$('#brushRange').value=paintSize};$('#brushRange').oninput=e=>{$('#brushSize').value=e.target.value;paintSize=+e.target.value};$('#opacityRange').oninput=e=>$('#opacityValue').value=(+e.target.value/100).toFixed(1);$('#opacityValue').onchange=e=>$('#opacityRange').value=Math.round((+e.target.value||1)*100);$('#colorSpectrum').onclick=e=>{const r=e.currentTarget.getBoundingClientRect(),h=(e.clientX-r.left)/r.width*360,v=1-(e.clientY-r.top)/r.height;paintColor='hsl('+h+',100%,'+(v*50)+'%)';const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d');cx.fillStyle=paintColor;cx.fillRect(0,0,1,1);const d=cx.getImageData(0,0,1,1).data;paintColor='#'+[...d.slice(0,3)].map(x=>x.toString(16).padStart(2,'0')).join('');$('#color').value=paintColor;$('#currentColor').style.background=paintColor};['redValue','greenValue','blueValue'].forEach(id=>$('#'+id).onchange=()=>{const vals=['redValue','greenValue','blueValue'].map(k=>Math.max(0,Math.min(255,+$('#'+k).value||0)));paintColor='#'+vals.map(x=>x.toString(16).padStart(2,'0')).join('');$('#color').value=paintColor;$('#currentColor').style.background=paintColor});$$('[data-tool]').forEach(b=>b.onclick=()=>{state.tool=b.dataset.tool;$$('[data-tool]').forEach(x=>x.classList.toggle('active',x===b))});$('#gridToggle').onclick=()=>{paint.classList.toggle('pixelgrid');$('#gridToggle').classList.toggle('active')};$('#clearFrame').onclick=()=>{snapshot();pctx.clearRect(0,0,250,250);saveFrame();renderAll()};
const colors=['#ffffff','#000000','#808080','#ff0000','#ff8000','#ffff00','#00c000','#00ffff','#0080ff','#0000ff','#8000ff','#ff00ff','#8b4513','#d2b48c','#e6e6e6'];colors.forEach(c=>{const b=document.createElement('button');b.className='swatch';b.style.background=c;b.title=c;b.onclick=()=>{paintColor=c;$('#color').value=c};$('#swatches').append(b)});
$('#addFrame').onclick=()=>{saveFrame();const c=newCanvas();state.frames.splice(state.frame+1,0,c);loadFrame(state.frame+1);$('#frameCount').value=state.frames.length};$('#addAnimation').onclick=()=>{saveFrame();const name='Animation '+($$('#animationList button').length+1),b=document.createElement('button');b.className='wide animframe';b.textContent=name;b.onclick=()=>{ $$('#animationList button').forEach(x=>x.classList.toggle('active',x===b));};$('#animationList').append(b);$('#animationName').value=name};$('#playAnimation').onclick=()=>{saveFrame();const o=selected();if(!o)return;let i=0;const run=()=>{if(!$('#spriteModal').style.display||$('#spriteModal').style.display==='none')return;loadFrame(i++%state.frames.length);state.animTimer=setTimeout(run,200)};clearTimeout(state.animTimer);run()};
$('#importSheet').onclick=()=>$('#sheetFile').click();$('#sheetFile').onchange=e=>{const file=e.target.files[0];if(!file)return;const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const rows=Math.max(1,parseInt(prompt('Quantas linhas tem o sprite sheet?','1'))||1),cols=Math.max(1,parseInt(prompt('Quantas colunas tem o sprite sheet?','1'))||1),w=Math.floor(img.width/cols),h=Math.floor(img.height/rows),o=selected();if(!o||o.type!=='Sprite'){alert('Selecione um objeto Sprite antes de importar.');URL.revokeObjectURL(url);return}state.frames=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const c=newCanvas();c.getContext('2d').drawImage(img,x*w,y*h,w,h,0,0,250,250);state.frames.push(c)}state.frame=0;o.frames=state.frames;o.width=w;o.height=h;pctx.clearRect(0,0,250,250);loadFrame(0,true);renderAll();URL.revokeObjectURL(url);e.target.value=''};img.src=url};
function behaviorDescription(name){return ({'8 Direções':'Controla o objeto em oito direções usando as teclas direcionais.','Canhão':'Dispara projéteis a partir do objeto.','Carro':'Aceleração, frenagem e direção estilo veículo.','Explorador de rotas':'Procura um caminho até uma posição de destino.','Física':'Aplica velocidade, gravidade e forças físicas básicas.','Girar':'Gira o objeto continuamente.','Mover Para':'Move o objeto até uma posição escolhida.','Movimento em grid':'Move em passos alinhados a uma grade.','Personalizado':'Comportamento configurável pelo usuário.','Plataforma':'Gravidade, salto, plataformas e movimento lateral.','Projétil':'Move o objeto continuamente no ângulo atual.','Seguir':'Segue outro objeto selecionado.','Senoide':'Oscila em um padrão senoidal.','Órbita':'Gira ao redor de um ponto.','Arrastar & Soltar':'Permite arrastar o objeto com o mouse.','Campo de visão':'Define um campo de visão ao redor do objeto.','Centrar em':'Mantém a câmera centralizada no objeto.','Cronômetro':'Executa um temporizador no objeto.','Dar a volta':'Reaparece na borda oposta ao sair do layout.','Destruir externamente':'Destrói o objeto quando sai da área do layout.','Esmaecer':'Controla o desaparecimento gradual.','Fixar':'Prende este objeto a outro objeto.','Interpolação':'Interpola posições e propriedades.','Piscar':'Faz o objeto piscar periodicamente.','Restrito ao layout':'Impede o objeto de sair dos limites do layout.','Âncora':'Mantém o objeto ancorado à tela.','Sólido':'Atributo de colisão: outros objetos com comportamentos de movimento não atravessam este Sprite.'})[name]||name}
function renderActiveBehaviors(){const o=selected(),body=$('#activeBehaviorRows');body.innerHTML='';if(!o)return;o.behaviors.forEach(name=>{const tr=document.createElement('tr'),a=document.createElement('td'),b=document.createElement('td');a.textContent=name;b.textContent=name==='Sólido'?'Atributo':'Comportamento';const rm=document.createElement('button');rm.className='behavior-remove';rm.textContent='×';rm.title='Remover';rm.onclick=e=>{e.stopPropagation();o.behaviors=o.behaviors.filter(x=>x!==name);renderActiveBehaviors();showObjectProps();renderAll()};a.append(rm);tr.append(a,b);body.append(tr)})}
$('#addBehavior').onclick=()=>{if(!selected()||selected().type!=='Sprite'){alert('Selecione um Sprite primeiro.');return}renderActiveBehaviors();show('behaviorModal')};$('#openBehaviorPicker').onclick=()=>{state.behavior='';$$('.behavior-tile').forEach(b=>b.classList.remove('selected'));$('#behaviorSearch').value='';$$('.behavior-tile').forEach(b=>b.style.display='flex');$('#behaviorDescription').textContent='Selecione um comportamento para ver sua descrição.';hide('behaviorModal');show('behaviorPicker')};$$('.behavior-tile').forEach(b=>b.onclick=()=>{state.behavior=b.dataset.behavior;$$('.behavior-tile').forEach(x=>x.classList.toggle('selected',x===b));$('#behaviorDescription').textContent=behaviorDescription(state.behavior)});$('#confirmBehavior').onclick=()=>{const o=selected();if(!o||!state.behavior)return;if(!o.behaviors.includes(state.behavior))o.behaviors.push(state.behavior);hide('behaviorPicker');renderActiveBehaviors();showObjectProps();renderAll()};$('#behaviorSearch').oninput=e=>$$('.behavior-tile').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'flex':'none');
const pluginSvg={
 'Sprite':'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8v8H8z"/>',
 'Texto':'<path d="M4 6h16M12 6v13M8 19h8"/>',
 'Mosaico':'<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
 'Mouse':'<rect x="7" y="2" width="10" height="20" rx="5"/><path d="M12 2v7"/>',
 'Teclado':'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M8 16h8"/>',
 'Gamepad':'<path d="M7 9h10a5 5 0 0 1 4 8l-2 3-5-4h-4l-5 4-2-3a5 5 0 0 1 4-8z"/><path d="M8 12v4m-2-2h4m6-1h.1m3 2h.1"/>',
 'Áudio':'<path d="M4 10v4h4l5 4V6l-5 4H4z"/><path d="M16 9q5 3 0 6m2-9q8 6 0 12"/>',
 'Armazenamento local':'<path d="M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-7h8v7"/>',
 'Navegador':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q6 9 0 18M12 3q-6 9 0 18"/>'
};
$$('.plugin').forEach(b=>{
 const type=b.dataset.type||b.textContent.trim(),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','30');svg.setAttribute('height','30');
 svg.style.cssText='fill:none;stroke:#078da2;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;margin-bottom:3px';
 svg.innerHTML=pluginSvg[type]||'<circle cx="12" cy="12" r="8"/>';
 b.prepend(svg);
});
$$('.plugin').forEach(b=>b.onclick=()=>{$$('.plugin').forEach(x=>x.classList.remove('chosen'));b.classList.add('chosen');activePlugin=b.dataset.type||b.textContent.trim();$('#newObjectName').value=activePlugin});$('#pluginSearch').oninput=e=>{$$('.plugin').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'flex':'none');$$('.plugin-category').forEach(h=>{const grid=h.nextElementSibling;h.style.display=grid&&[...grid.querySelectorAll('.plugin')].some(b=>b.style.display!=='none')?'block':'none'})};
$('#insertSprite').onclick=()=>{const name=$('#newObjectName').value.trim()||activePlugin;hide('objectModal');const o=addObject(activePlugin,name);if(activePlugin==='Texto'){o.text='Texto';renderAll()}else if(activePlugin!=='Sprite'){renderAll();if(['Mouse','Teclado','Gamepad','Áudio','Armazenamento local','Navegador'].includes(activePlugin))$('#mouse').textContent='Objeto de sistema criado: '+activePlugin}};
// O menu de contexto é aberto somente pelo handler compacto abaixo.
 // A janela de escolha de objeto será aberta apenas se o usuário selecionar
 // "Inserir novo objeto..." no menu de contexto.
$('#scene').addEventListener('pointerdown',e=>{
 if(e.button===2&&e.target===scene){e.preventDefault();return}
 if(e.button===0&&(e.target===scene||e.target.classList.contains('ground'))){
  if(selected()?.type==='Sprite')saveFrame();
  state.selectedId=null;renderAll();
 }
});$('#editSprite').onclick=()=>{const o=selected();if(!o||o.type!=='Sprite')return alert('Selecione um Sprite.');state.frames=o.frames;state.frame=o.frame||0;loadFrame(state.frame);show('spriteModal')};$('#finishSprite').onclick=()=>{saveFrame();hide('spriteModal');renderAll()};$$('[data-close]').forEach(b=>b.onclick=()=>hide(b.dataset.close));
$('#spriteName').onchange=()=>{const o=selected();if(o){o.name=$('#spriteName').value;renderAll()}};$('#spritePos').onchange=()=>{const o=selected();if(o){const v=$('#spritePos').value.split(/[ ,x]+/).map(Number);if(v.length>=2){o.x=v[0];o.y=v[1];renderObject(o);syncTransformBox()}}};$('#spriteSize').onchange=()=>{const o=selected();if(o){const v=$('#spriteSize').value.split(/[ ,x]+/).map(Number);if(v[0]>0&&v[1]>0){o.width=v[0];o.height=v[1];renderObject(o);syncTransformBox()}}};$('#spriteAngle').onchange=()=>{const o=selected();if(o){o.angle=Number($('#spriteAngle').value)||0;renderObject(o);syncTransformBox()}};$('#objectText').oninput=()=>{const o=selected();if(o?.type==='Texto'){o.text=$('#objectText').value;renderObject(o)}};
$('#layoutGrid').onchange=e=>scene.classList.toggle('grid',e.target.checked);
function setWorkspace(mode){const ev=mode==='events';if(ev)renderEventRows();$('#eventWorkspace').style.display=ev?'block':'none';$('#scene').style.display=ev?'none':'block';$('#layoutToolbar').style.display=ev?'none':'flex';$('#layoutTab').classList.toggle('active',!ev);$('#eventsTab').classList.toggle('active',ev);$('#layoutTree').classList.toggle('sel',!ev);$('#eventTree').classList.toggle('sel',ev);$('#layersHead').textContent=ev?'FOLHA DE EVENTOS 1':'CAMADAS - LAYOUT 1';$('.layer').style.display=ev?'none':'flex';$('.bottom').style.display=ev?'none':'flex'}$('#eventTree').onclick=$('#eventsTab').onclick=()=>setWorkspace('events');$('#layoutTab').onclick=$('#layoutTree').onclick=()=>setWorkspace('layout');
function makeSelect(opts,cls=''){
 const s=document.createElement('select');if(cls)s.className=cls;
 opts.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;s.append(o)});
 return s;
}
const eventCatalog={
 'Sistema':[
  ['INÍCIO E TEMPO','Ao iniciar o layout','Executa uma vez quando o layout começa'],['INÍCIO E TEMPO','A cada tick','Executa continuamente a cada atualização'],['INÍCIO E TEMPO','A cada X segundos','Executa em intervalos definidos'],['TECLADO','Ao pressionar tecla','Quando uma tecla é pressionada'],['TECLADO','Enquanto tecla pressionada','Enquanto uma tecla permanecer pressionada'],['TECLADO','Ao soltar tecla','Quando uma tecla é solta'],['MOUSE','Ao clicar','Quando o usuário clica'],['MOUSE','Botão está pressionado','Enquanto um botão do mouse está pressionado']
 ],
 'Teclado':[['TECLADO','Ao pressionar tecla','Quando uma tecla é pressionada'],['TECLADO','Enquanto tecla pressionada','Enquanto uma tecla permanecer pressionada'],['TECLADO','Ao soltar tecla','Quando uma tecla é solta'],['TECLADO','Tecla está pressionada','Verifica o estado atual de uma tecla']],
 'Teclado':[['TECLADO','Ao pressionar tecla','Quando uma tecla é pressionada'],['TECLADO','Enquanto tecla pressionada','Enquanto uma tecla permanecer pressionada'],['TECLADO','Ao soltar tecla','Quando uma tecla é solta']],
 'Mouse':[['MOUSE','Ao clicar','Quando um botão do mouse é clicado'],['MOUSE','Botão está pressionado','Enquanto um botão estiver pressionado'],['MOUSE','Ao mover','Quando o ponteiro se move']],
 'Sprite':[['INSTÂNCIA','Está visível','Verifica se o objeto está visível'],['INSTÂNCIA','Está sobreposto a outro objeto','Verifica colisão/overlap'],['INSTÂNCIA','Ao clicar','Quando o Sprite é clicado'],['INSTÂNCIA','Comparar X','Compara a posição horizontal'],['INSTÂNCIA','Comparar Y','Compara a posição vertical']],
 'Texto':[['TEXTO','Comparar texto','Compara o conteúdo do texto'],['INSTÂNCIA','Está visível','Verifica se o objeto está visível'],['INSTÂNCIA','Ao clicar','Quando o texto é clicado']],
 'Plataforma':[['PLATAFORMA','Está no chão','Verifica se está apoiado'],['PLATAFORMA','Está caindo','Verifica se está caindo'],['PLATAFORMA','Está pulando','Verifica se está no ar após pular'],['PLATAFORMA','Está se movendo','Verifica se há movimento'],['PLATAFORMA','Comparar velocidade','Compara a velocidade atual']],
 '8 Direções':[['8 DIREÇÕES','Está se movendo','Verifica se o objeto está se movendo'],['8 DIREÇÕES','Está se movendo em ângulo','Verifica a direção do movimento'],['8 DIREÇÕES','Comparar velocidade','Compara a velocidade atual']],
 'Carro':[['CARRO','Está em movimento','Verifica se o carro está em movimento'],['CARRO','Comparar velocidade','Compara a velocidade atual'],['CARRO','Está virando','Verifica se está virando']]
};
const actionCatalog={
 'Sistema':[['LAYOUT','Reiniciar layout','Reinicia a cena atual'],['LAYOUT','Ir para layout','Abre outro layout'],['TEMPO','Aguardar','Aguarda um intervalo'],['CONTROLE','Definir variável global','Altera uma variável global']],
 'Sprite':[['INSTÂNCIA','Definir posição','Altera X e Y'],['INSTÂNCIA','Definir ângulo','Altera a rotação'],['INSTÂNCIA','Definir tamanho','Altera largura e altura'],['INSTÂNCIA','Mostrar','Torna o objeto visível'],['INSTÂNCIA','Ocultar','Oculta o objeto'],['INSTÂNCIA','Destruir','Remove o objeto'],['PLATAFORMA','Simular controle: esquerda','Simula o comando de esquerda'],['PLATAFORMA','Simular controle: direita','Simula o comando de direita'],['PLATAFORMA','Simular controle: pulo','Simula o comando de pulo']],
 'Texto':[['TEXTO','Definir texto','Altera o conteúdo exibido'],['INSTÂNCIA','Definir posição','Altera X e Y'],['INSTÂNCIA','Mostrar','Torna o texto visível'],['INSTÂNCIA','Ocultar','Oculta o texto'],['INSTÂNCIA','Destruir','Remove o objeto']],
 'Plataforma':[['PLATAFORMA','Simular controle: esquerda','Simula o movimento para esquerda'],['PLATAFORMA','Simular controle: direita','Simula o movimento para direita'],['PLATAFORMA','Simular controle: pulo','Simula o pulo'],['PLATAFORMA','Definir vetor X','Define a velocidade horizontal'],['PLATAFORMA','Definir vetor Y','Define a velocidade vertical']],
 '8 Direções':[
  ['8 DIREÇÕES','Simular comando','Escolha cima, baixo, esquerda ou direita em uma única ação'],
  ['8 DIREÇÕES','Parar movimento','Interrompe o movimento do objeto'],
  ['8 DIREÇÕES','Definir velocidade','Define a velocidade do movimento'],
  ['8 DIREÇÕES','Aumentar velocidade','Aumenta a velocidade atual'],
  ['8 DIREÇÕES','Reduzir velocidade','Diminui a velocidade atual'],
  ['8 DIREÇÕES','Definir ângulo','Define a direção do movimento'],
  ['INSTÂNCIA','Definir posição','Altera X e Y']
 ],
 'Carro':[['CARRO','Acelerar','Aumenta a velocidade'],['CARRO','Frear','Reduz a velocidade'],['CARRO','Definir velocidade','Define a velocidade atual']]
};
let chooser={mode:'condition',step:'object',selected:null,object:null,eventIndex:null};
function objectTypesForEvents(){return ['Sistema',...state.objects.filter(o=>!['Mouse','Gamepad','Áudio','Armazenamento local','Navegador'].includes(o.type)).map(o=>o.name)]}
function eventObjectNames(type){if(type==='Sistema')return ['Sistema'];return state.objects.filter(o=>o.type===type).map(o=>o.name)}
function objectBehaviorTypes(type){if(type==='Sistema')return ['Sistema'];const o=state.objects.find(x=>x.name===type)||state.objects.find(x=>x.type===type);return o?[o.type,...(o.behaviors||[])]:[type];}
function openEventChooser(mode='condition',eventIndex=null){chooser={mode,step:'object',selected:null,object:null,eventIndex,key:'',command:'Cima'};renderEventChooser();show('eventChooser');setTimeout(()=>{$('#eventChooserSearch').focus();$('#eventChooserSearch').select()},40)}
function renderEventChooser(){
 const title=$('#eventChooserTitle'),prompt=$('#eventChooserPrompt'),grid=$('#eventChooserGrid'),search=$('#eventChooserSearch');
 title.childNodes[0].textContent=chooser.mode==='condition'?'Adicionar condição':'Adicionar ação';
 const isObject=chooser.step==='object';$('#eventChooserStep').textContent=isObject?'Objeto':(chooser.mode==='condition'?'Condição':'Ação');
 prompt.textContent=isObject?(chooser.mode==='condition'?'Escolha um objeto para criar uma condição a partir dele:':'Escolha o objeto que receberá a ação:'):(chooser.mode==='condition'?'Escolha uma condição disponível para este objeto:':'Escolha uma ação disponível para este objeto:');
 $('#eventChooserBack').style.display=isObject?'none':'inline-block';$('#eventChooserNext').textContent=isObject?'Próximo':(chooser.mode==='condition'?'Adicionar condição':'Adicionar ação');$('#eventChooserNext').disabled=!chooser.selected;
 grid.innerHTML='';const q=search.value.trim().toLocaleLowerCase('pt-BR');let entries=[];
 if(isObject){entries=objectTypesForEvents().map(t=>{const o=state.objects.find(x=>x.name===t);return {group:'OBJETOS',name:t,desc:t==='Sistema'?'Eventos globais do projeto e entrada do usuário':`Instância ${o?.type||t} · comportamentos: ${(o?.behaviors||[]).join(', ')||'nenhum'}`}});}
 else {const catalog=chooser.mode==='condition'?eventCatalog:actionCatalog;const types=objectBehaviorTypes(chooser.object);const selectedInstance=state.objects.find(x=>x.name===chooser.object);const instanceTypes=['Sprite','Texto','Mosaico'];for(const t of types){for(const [group,name,desc] of (catalog[t]||[])){const behaviorOnly=['PLATAFORMA','8 DIREÇÕES','CARRO','CANHÃO','FÍSICA','PROJÉTIL','SENOIDE','GIRAR','MOVER PARA','SEGUIR','ÓRBITA','ARRASTAR & SOLTAR'];if(instanceTypes.includes(selectedInstance?.type||chooser.object)&&behaviorOnly.includes(group)&&!types.some(bt=>bt.toLocaleUpperCase('pt-BR')===group))continue;entries.push({group,name,desc,source:t})}}if(!entries.length)entries=[{group:'INSTÂNCIA',name:'Está visível',desc:'Verifica se o objeto está visível',source:chooser.object}];}
 entries=entries.filter(x=>(x.name+' '+x.group+' '+x.desc).toLocaleLowerCase('pt-BR').includes(q));
 let last='';for(const item of entries){if(item.group!==last){const h=document.createElement('div');h.style.cssText='grid-column:1/-1;border-bottom:1px solid #555;color:#aaa;padding:9px 3px 4px';h.textContent=item.group;grid.append(h);last=item.group}const b=document.createElement('button');b.className='chooser-tile'+(chooser.selected===item.name?' selected':'');b.innerHTML=`<span class="tile-icon">${isObject?(item.name==='Sistema'?'⚙':item.name==='Sprite'?'▧':item.name==='Texto'?'T':'▣'):(chooser.mode==='condition'?'→':'◆')}</span><span>${item.name}</span>`;b.onclick=()=>{chooser.selected=item.name;chooser.selectedEntry=item;chooser.key='';chooser.command='Cima';renderEventChooser()};grid.append(b)}
 const desc=$('#eventChooserDesc');
 desc.textContent=chooser.selectedEntry?.desc||'Selecione uma opção para ver sua descrição.';
 if(!isObject&&chooser.mode==='condition'&&/tecla/i.test(chooser.selected||'')){
  const wrap=document.createElement('div');wrap.style.cssText='display:flex;gap:8px;align-items:center;margin-top:8px';
  const lab=document.createElement('label');lab.textContent='Tecla:';lab.style.color='#bbb';
  const field=document.createElement('input');field.className='field';field.style.maxWidth='220px';field.placeholder='Clique aqui e pressione uma tecla';field.value=chooser.key||'';field.autocomplete='off';
  field.addEventListener('keydown',e=>{e.preventDefault();e.stopPropagation();chooser.key=e.key===' '?'Espaço':e.key;field.value=chooser.key});
  wrap.append(lab,field);desc.append(wrap);setTimeout(()=>field.focus(),20);
 }
 if(!isObject&&chooser.mode==='action'&&chooser.selected==='Simular comando'){
  const wrap=document.createElement('div');wrap.style.cssText='display:flex;gap:8px;align-items:center;margin-top:8px';
  const lab=document.createElement('label');lab.textContent='Direção:';lab.style.color='#bbb';
  const sel=document.createElement('select');sel.className='field';sel.style.maxWidth='180px';
  ['Cima','Baixo','Esquerda','Direita'].forEach(v=>{const op=document.createElement('option');op.value=v;op.textContent=v;sel.append(op)});
  sel.value=chooser.command||'Cima';sel.onchange=()=>chooser.command=sel.value;wrap.append(lab,sel);desc.append(wrap);
 }
}
$('#eventChooserSearch').oninput=renderEventChooser;
$('#eventChooserCancel').onclick=$('#closeEventChooser').onclick=()=>hide('eventChooser');
$('#eventChooserBack').onclick=()=>{chooser.step='object';chooser.selected=null;chooser.selectedEntry=null;$('#eventChooserSearch').value='';renderEventChooser()};
function addEventChip(host,text,detail=''){const b=document.createElement('button');b.className='event-chip';b.innerHTML=`<span>${text}</span>${detail?`<small>${detail}</small>`:''}`;host.append(b);return b}
function renderEventRows(){const host=$('#eventRows');host.innerHTML='';if(!state.events.length){host.innerHTML='<div class="event-empty">Esta folha de eventos está vazia. Clique em Adicionar evento para começar.</div>';return}state.events.forEach((ev,i)=>{
 const row=document.createElement('div');row.className='event-row';const margin=document.createElement('div');margin.innerHTML=`<span style="color:#888">${i+1}</span>`;const rm=document.createElement('button');rm.className='event-remove';rm.textContent='×';rm.title='Remover evento';rm.onclick=()=>{state.events.splice(i,1);renderEventRows()};margin.append(rm);
 const conditions=document.createElement('div');conditions.className='event-condition-cell';addEventChip(conditions,ev.object||'Sistema',ev.condition);if(ev.key)addEventChip(conditions,'Tecla',ev.key);(ev.extraConditions||[]).forEach(c=>{addEventChip(conditions,c.object,c.condition);if(c.key)addEventChip(conditions,'Tecla',c.key)});const ctools=document.createElement('div');ctools.className='event-controls';const addC=document.createElement('button');addC.textContent='+ Adicionar condição';addC.onclick=()=>openEventChooser('condition',i);ctools.append(addC);conditions.append(ctools);
 const actions=document.createElement('div');actions.className='event-action-cell';if(ev.actions?.length){ev.actions.forEach(a=>addEventChip(actions,a.object,a.action+(a.command?' · '+a.command:'')));}else{const none=document.createElement('span');none.style.color='#777';none.textContent='Nenhuma ação';actions.append(none)}const atools=document.createElement('div');atools.className='event-controls';const addA=document.createElement('button');addA.textContent='+ Adicionar ação';addA.onclick=()=>openEventChooser('action',i);atools.append(addA);actions.append(atools);
 row.append(margin,conditions,actions);host.append(row);
 });
}
let eventConfigPending=null,eventClipboard=null,selectedEventIndex=null;
function configField(label,id,type='text',value=''){
 const wrap=document.createElement('label');wrap.className='config-field';wrap.textContent=label;
 const input=document.createElement(type==='select'?'select':'input');input.id=id;
 if(type!=='select')input.type=type;
 input.value=value;
 wrap.append(input);$('#eventConfigBody').append(wrap);return input;
}
function openEventConfig(mode,data){
 eventConfigPending={mode,data};
 const body=$('#eventConfigBody');body.innerHTML='';
 $('#eventConfigTitle').childNodes[0].textContent=mode==='condition'?'Configurar condição':'Configurar ação';
 if(mode==='condition'){
  const field=configField('Pressione a tecla desejada','eventConfigKey','text',data.key||'');
  field.placeholder='Clique aqui e pressione uma tecla';field.readOnly=true;
  field.addEventListener('keydown',e=>{e.preventDefault();e.stopPropagation();field.value=e.key===' '?'Espaço':e.key;});
  field.addEventListener('click',()=>field.focus());
  setTimeout(()=>field.focus(),40);
 }else{
  const name=data.action;
  if(name==='Simular comando'){
   const sel=configField('Comando / direção','eventConfigCommand','select',data.command||'Cima');
   ['Cima','Baixo','Esquerda','Direita'].forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;sel.append(o)});sel.value=data.command||'Cima';
  }else if(name==='Definir posição'){
   configField('Posição X','eventConfigX','number',data.x??380);
   configField('Posição Y','eventConfigY','number',data.y??215);
  }else if(name==='Definir texto'){
   const f=configField('Texto','eventConfigValue','text',data.value??'Olá!');
  }else if(['Definir velocidade','Aumentar velocidade','Reduzir velocidade','Definir ângulo','Definir vetor X','Definir vetor Y'].includes(name)){
   configField(name==='Definir ângulo'?'Ângulo em graus':'Valor','eventConfigValue','number',data.value??(name==='Definir ângulo'?0:190));
  }else{
   const info=document.createElement('div');info.style.color='#bbb';info.textContent='Esta ação não precisa de parâmetros adicionais.';body.append(info);
  }
 }
 show('eventConfig');
}
function finishEventConfig(){
 if(!eventConfigPending)return;
 const {mode,data}=eventConfigPending;
 if(mode==='condition'){
  const key=$('#eventConfigKey')?.value;if(!key)return alert('Pressione uma tecla no campo antes de confirmar.');
  data.key=key==='ArrowUp'?'↑':key==='ArrowDown'?'↓':key==='ArrowLeft'?'←':key==='ArrowRight'?'→':key;
  commitCondition(data);
 }else{
  if(data.action==='Simular comando')data.command=$('#eventConfigCommand').value;
  if(data.action==='Definir posição'){data.x=Number($('#eventConfigX').value)||0;data.y=Number($('#eventConfigY').value)||0}
  if(['Definir texto','Definir velocidade','Aumentar velocidade','Reduzir velocidade','Definir ângulo','Definir vetor X','Definir vetor Y'].includes(data.action)){
   const v=$('#eventConfigValue').value;data.value=data.action==='Definir texto'?v:(Number(v)||0);
  }
  const ev=state.events[data.eventIndex];if(ev){ev.actions=ev.actions||[];delete data.eventIndex;ev.actions.push(data)}
  renderEventRows();
 }
 const shouldAddAction=mode==='condition'&&data.eventIndex===null;
 const createdIndex=state.events.length-1;
 eventConfigPending=null;hide('eventConfig');hide('eventChooser');
 if(shouldAddAction)openEventChooser('action',createdIndex);
}
function commitCondition(data){
 const idx=data.eventIndex;
 const ev={object:data.object,condition:data.condition,key:data.key||null,actions:[]};
 if(idx===null){state.events.push(ev);chooser.eventIndex=state.events.length-1}
 else{const old=state.events[idx];old.extraConditions=old.extraConditions||[];old.extraConditions.push({object:data.object,condition:data.condition,key:ev.key})}
 renderEventRows();
 if(idx===null){hide('eventConfig');hide('eventChooser');openEventChooser('action',state.events.length-1)}
}
$('#eventConfigApply').onclick=finishEventConfig;
$('#eventConfigCancel').onclick=$('#eventConfigClose').onclick=()=>{eventConfigPending=null;hide('eventConfig')};
$('#eventChooserNext').onclick=()=>{
 if(!chooser.selected)return;
 if(chooser.step==='object'){chooser.object=chooser.selected;chooser.step='choice';chooser.selected=null;chooser.selectedEntry=null;$('#eventChooserSearch').value='';renderEventChooser();return}
 const name=chooser.selected,evIndex=chooser.eventIndex;
 if(chooser.mode==='condition'){
  const data={object:chooser.object,condition:name,eventIndex:evIndex,key:null};
  if(/tecla/i.test(name))openEventConfig('condition',data);
  else{commitCondition(data);hide('eventChooser');if(evIndex===null)openEventChooser('action',state.events.length-1)}
 }else{
  const data={object:chooser.object,action:name,eventIndex:evIndex,command:'Cima'};
  openEventConfig('action',data);
 }
};
$('#addEvent').onclick=()=>openEventChooser('condition',null);
$('#eventRows').addEventListener('keydown',e=>{});
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||!e.target.closest('#eventRows'))return;
 if(e.key.toLowerCase()==='c'&&selectedEventIndex!==null){eventClipboard=JSON.parse(JSON.stringify(state.events[selectedEventIndex]));e.preventDefault()}
 if(e.key.toLowerCase()==='v'&&eventClipboard){const at=selectedEventIndex??state.events.length-1;state.events.splice(at+1,0,JSON.parse(JSON.stringify(eventClipboard)));selectedEventIndex=at+1;renderEventRows();e.preventDefault()}
});

function clamp(o){if(o.behaviors.includes('Não permitir sair da cena')||o.behaviors.includes('Restrito ao layout')){o.x=Math.max(o.width/2,Math.min(scene.clientWidth-o.width/2,o.x));o.y=Math.max(o.height/2,Math.min(scene.clientHeight-o.height/2,o.y))}else if(o.behaviors.includes('Dar a volta')||o.behaviors.includes('Voltar ao sair da cena')){if(o.x<-o.width/2)o.x=scene.clientWidth+o.width/2;if(o.x>scene.clientWidth+o.width/2)o.x=-o.width/2;if(o.y<-o.height/2)o.y=scene.clientHeight+o.height/2;if(o.y>scene.clientHeight+o.height/2)o.y=-o.height/2}}
function moveObjects(dt){
 const pads=navigator.getGamepads?.()||[],pad=pads[0];
 const keys={...state.keys};
 for(const obj of state.objects){obj._eventControls={left:false,right:false,up:false,down:false};obj._stopByEvent=false;}
 for(const ev of state.events){
  if(!ev)continue;
  const keyMap={'↑':'ArrowUp','↓':'ArrowDown','←':'ArrowLeft','→':'ArrowRight','Espaço':' '};
  const key=keyMap[ev.key]||ev.key;
  const active=ev.object==='Sistema'||ev.object==='Teclado';
  const triggered=active&&(!ev.key||!!state.keys[key]);
  if(triggered){
   for(const a of (ev.actions||[])){
    const target=state.objects.find(o=>o.name===a.object);if(!target)continue;
    if(a.action==='Mostrar')target.visible=true;else if(a.action==='Ocultar')target.visible=false;else if(a.action==='Destruir')target._destroy=true;
    else if(a.action==='Simular controle: pulo'&&target.behaviors?.includes('Plataforma')&&target.grounded){target.vy=-440;target.grounded=false}
    else if(a.action==='Simular comando'){const map={Cima:'up',Baixo:'down',Esquerda:'left',Direita:'right'};if(map[a.command])target._eventControls[map[a.command]]=true;}
    else if(a.action==='Simular controle: esquerda')target._eventControls.left=true;
    else if(a.action==='Simular controle: direita')target._eventControls.right=true;
    else if(a.action==='Simular controle: cima')target._eventControls.up=true;
    else if(a.action==='Simular controle: baixo')target._eventControls.down=true;
    else if(a.action==='Parar movimento'){target._stopByEvent=true;target.vx=0;target.vy=0;}
    else if(a.action==='Definir velocidade')target.speed=Math.max(0,Number(a.value)||0);
    else if(a.action==='Aumentar velocidade')target.speed=Math.max(0,(target.speed??220)+(Number(a.value)||0));
    else if(a.action==='Reduzir velocidade')target.speed=Math.max(0,(target.speed??220)-(Number(a.value)||0));
    else if(a.action==='Definir ângulo')target.angle=Number(a.value)||0;
    else if(a.action==='Definir posição'){target.x=a.x??scene.clientWidth/2;target.y=a.y??scene.clientHeight/2}else if(a.action==='Definir texto'&&target.type==='Texto'){target.text=a.value||''}
   }
  }
 }
 state.objects=state.objects.filter(o=>!o._destroy);
 if(pad){
  const ax=pad.axes[0]||0,ay=pad.axes[1]||0;
  keys.ArrowLeft ||= ax<-.18; keys.ArrowRight ||= ax>.18;
  keys.ArrowUp ||= ay<-.18; keys.ArrowDown ||= ay>.18;
  if(pad.buttons[0]?.pressed)keys.ArrowUp=true;
 }
 const solids=state.objects.filter(w=>w.visible&&w.behaviors.includes('Sólido'));
 for(const o of state.objects){
  if(!o.visible||!['Sprite','Texto'].includes(o.type))continue;
  const b=o.behaviors;let dx=0,dy=0;const speed=o.speed??220;
  const left=!!keys.ArrowLeft,right=!!keys.ArrowRight,up=!!keys.ArrowUp,down=!!keys.ArrowDown;
  if(b.includes('Plataforma')){
   dx=(right?1:0)-(left?1:0);
   const halfW=o.width/2, halfH=o.height/2;
   const oldX=o.x, oldY=o.y;
   // Resolve o eixo X separadamente: paredes sólidas bloqueiam aproximação lateral.
   let nextX=o.x+dx*speed*dt;
   for(const wall of solids){
    if(wall.id===o.id)continue;
    const wallL=wall.x-wall.width/2, wallR=wall.x+wall.width/2;
    const verticalOverlap=oldY+halfH>wall.y-wall.height/2+0.001 && oldY-halfH<wall.y+wall.height/2-0.001;
    if(verticalOverlap && nextX+halfW>wallL && nextX-halfW<wallR){
     if(dx>0 && oldX+halfW<=wallL+1) nextX=wallL-halfW;
     else if(dx<0 && oldX-halfW>=wallR-1) nextX=wallR+halfW;
     else if(dx!==0) nextX=oldX;
    }
   }
   o.x=nextX;
   const wasGrounded=o.grounded||false;
   if(up&&wasGrounded){o.vy=-440;o.grounded=false}
   o.vy=(o.vy||0)+1100*dt;
   const beforeY=o.y, nextY=o.y+o.vy*dt;
   o.y=nextY;o.grounded=false;
   const floor=scene.clientHeight-halfH;
   if(o.y>=floor){o.y=floor;o.vy=0;o.grounded=true}
   // Colisão vertical bidirecional: pousar no topo e bater a cabeça na parte inferior.
   for(const wall of solids){
    if(wall.id===o.id)continue;
    const wallTop=wall.y-wall.height/2, wallBottom=wall.y+wall.height/2;
    const horizontal=o.x+halfW>wall.x-wall.width/2+0.001 && o.x-halfW<wall.x+wall.width/2-0.001;
    if(!horizontal)continue;
    const oldBottom=beforeY+halfH, newBottom=o.y+halfH;
    const oldTop=beforeY-halfH, newTop=o.y-halfH;
    if(o.vy>=0 && oldBottom<=wallTop+1 && newBottom>=wallTop){
     o.y=wallTop-halfH;o.vy=0;o.grounded=true;
    }else if(o.vy<0 && oldTop>=wallBottom-1 && newTop<=wallBottom){
     o.y=wallBottom+halfH;o.vy=0;
    }
   }
  }else if(b.includes('8 Direções')){
   const ec=o._eventControls||{};
   dx=((right||ec.right)?1:0)-((left||ec.left)?1:0);
   dy=((down||ec.down)?1:0)-((up||ec.up)?1:0);
   if(!o._stopByEvent){const n=Math.hypot(dx,dy)||1;o.x+=dx/n*speed*dt;o.y+=dy/n*speed*dt;}
  }else if(b.includes('Carro')){
   if(up)o.accel=Math.min(360,(o.accel||0)+300*dt);
   else if(down)o.accel=Math.max(-160,(o.accel||0)-300*dt);
   else o.accel=(o.accel||0)*Math.pow(.94,dt*60);
   if(left)o.angle-=125*dt*(Math.abs(o.accel)/180+.3);
   if(right)o.angle+=125*dt*(Math.abs(o.accel)/180+.3);
   const rad=o.angle*Math.PI/180;o.x+=Math.sin(rad)*o.accel*dt;o.y-=Math.cos(rad)*o.accel*dt;
  }else if(b.includes('Mover para')){
   dx=(right?1:0)-(left?1:0);dy=(down?1:0)-(up?1:0);
   const n=Math.hypot(dx,dy)||1;o.x+=dx/n*speed*dt;o.y+=dy/n*speed*dt;
  }else if(b.includes('Projétil')){
   const rad=o.angle*Math.PI/180;o.x+=Math.sin(rad)*speed*dt;o.y-=Math.cos(rad)*speed*dt;
  }
  if(b.includes('Física')&&!b.includes('Plataforma')){o.vy=(o.vy||0)+600*dt;o.y+=o.vy*dt}
  if(b.includes('Senoide')){o.sineT=(o.sineT||0)+dt;o.y=(o.baseY??(o.baseY=o.y))+Math.sin(o.sineT*3)*18}
  clamp(o);
  // Para os demais movimentos, desfaz a penetração pelo menor eixo.
  if(!b.includes('Plataforma')){
   for(const wall of solids){
    if(wall.id===o.id)continue;
    const halfW=o.width/2,halfH=o.height/2,wallHalfW=wall.width/2,wallHalfH=wall.height/2;
    const overlapX=(halfW+wallHalfW)-Math.abs(o.x-wall.x);
    const overlapY=(halfH+wallHalfH)-Math.abs(o.y-wall.y);
    if(overlapX>0&&overlapY>0){
     if(overlapX<overlapY)o.x+=(o.x<wall.x?-overlapX:overlapX);
     else o.y+=(o.y<wall.y?-overlapY:overlapY);
    }
   }
  }
  renderObject(o);
 }
}

function tick(t){if(!state.running)return;const dt=Math.min(.04,(t-(state.lastTime||t))/1000||.016);state.lastTime=t;moveObjects(dt);requestAnimationFrame(tick)}
function buildPreviewHTML(){
 const objects=state.objects.filter(o=>!['Mouse','Teclado','Gamepad','Áudio','Armazenamento local','Navegador'].includes(o.type)).map(o=>({id:o.id,name:o.name,type:o.type,x:o.x,y:o.y,w:o.width,h:o.height,angle:o.angle,text:o.text,behaviors:o.behaviors||[],frames:(o.frames||[]).map(c=>c.toDataURL()),speed:o.speed||190,visible:o.visible!==false,opacity:o.opacity??1,vy:o.vy||0,grounded:!!o.grounded}));
 const events=state.events||[];
 return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Jogo</title><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#606060}body{display:grid;place-items:center}canvas{display:block;background:#606060;image-rendering:pixelated;max-width:100vw;max-height:100vh;outline:none}canvas:focus{outline:none}</style><canvas id="game" width="760" height="430" tabindex="0" aria-label="Janela do jogo"></canvas><script>
 const data=${JSON.stringify(objects)},events=${JSON.stringify(events)},c=document.querySelector('#game'),ctx=c.getContext('2d'),keys=Object.create(null),pressed=new Set(),released=new Set(),imgs=data.map(o=>(o.frames||[]).map(src=>{const im=new Image();im.src=src;return im}));
 let last=0,started=false;
 const keyAliases={'ArrowUp':'ArrowUp','ArrowDown':'ArrowDown','ArrowLeft':'ArrowLeft','ArrowRight':'ArrowRight','↑':'ArrowUp','↓':'ArrowDown','←':'ArrowLeft','→':'ArrowRight','Espaço':' ','Space':' ','Spacebar':' '};
 function normKey(k){const v=keyAliases[k]??k;return typeof v==='string'&&v.length===1?v.toLowerCase():v}
 function onKeyDown(e){const k=normKey(e.key);if(!keys[k])pressed.add(k);keys[k]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault()}
 function onKeyUp(e){const k=normKey(e.key);keys[k]=false;released.add(k);if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault()}
 window.addEventListener('keydown',onKeyDown,{passive:false});window.addEventListener('keyup',onKeyUp,{passive:false});window.addEventListener('blur',()=>{for(const k of Object.keys(keys))keys[k]=false;pressed.clear();released.clear()});
 c.addEventListener('pointerdown',()=>c.focus());window.addEventListener('load',()=>{c.focus();started=true});
 const down=(...names)=>names.some(n=>!!keys[n]);
 function targetFor(ref){return data.find(o=>o.id===ref||o.name===ref)||data.find(o=>o.type===ref)}
 function conditionIsTrue(ev){const cond=ev.condition||'',k=normKey(ev.key||'');const keyboard=ev.object==='Sistema'||ev.object==='Teclado';let result=false;
  if(keyboard){if(cond==='Ao pressionar tecla')result=!!k&&pressed.has(k);else if(cond==='Ao soltar tecla')result=!!k&&released.has(k);else if(cond==='Enquanto tecla pressionada'||cond==='Tecla está pressionada')result=!!k&&!!keys[k];else if(cond==='A cada tick'||cond==='Ao iniciar o layout')result=true;else if(cond==='A cada X segundos')result=false;}
  else if(cond==='Está visível'){const o=targetFor(ev.object);result=!!o&&o.visible!==false}
  else if(cond==='Está no chão'){const o=targetFor(ev.object);result=!!o&&!!o.grounded}
  else if(cond==='Está caindo'){const o=targetFor(ev.object);result=!!o&&(o.vy||0)>0}
  else if(cond==='Está pulando'){const o=targetFor(ev.object);result=!!o&&(o.vy||0)<0}
  else if(cond==='Está se movendo'||cond==='Está em movimento'){const o=targetFor(ev.object);result=!!o&&!!o._moving}
  const extras=ev.extraConditions||[];if(result&&extras.length){result=extras.every(x=>{const kk=normKey(x.key||'');if(x.object==='Sistema'||x.object==='Teclado'){if(x.condition==='Ao pressionar tecla')return !!kk&&pressed.has(kk);if(x.condition==='Ao soltar tecla')return !!kk&&released.has(kk);if(x.condition==='Enquanto tecla pressionada'||x.condition==='Tecla está pressionada')return !!kk&&!!keys[kk];return false}if(x.condition==='Está visível'){const o=targetFor(x.object);return !!o&&o.visible!==false}return false})}
  return result;
 }
 function applyActions(ev,dt){for(const a of (ev.actions||[])){const o=targetFor(a.object);if(!o)continue;const action=a.action||'';
   if(action==='Mostrar')o.visible=true;else if(action==='Ocultar')o.visible=false;else if(action==='Destruir')o._destroy=true;
   else if(action==='Definir posição'){o.x=Number(a.x??c.width/2);o.y=Number(a.y??c.height/2)}
   else if(action==='Definir texto')o.text=a.value||'';else if(action==='Definir ângulo')o.angle=Number(a.value)||0;else if(action==='Definir velocidade')o.speed=Math.max(0,Number(a.value)||0);
   else if(action==='Simular comando'){const map={Cima:'up',Baixo:'down',Esquerda:'left',Direita:'right'};if(map[a.command])o._controls[map[a.command]]=true;}
   else if(action==='Simular controle: esquerda')o._controls.left=true;else if(action==='Simular controle: direita')o._controls.right=true;
   else if(action==='Simular controle: cima')o._controls.up=true;else if(action==='Simular controle: baixo')o._controls.down=true;
   else if(action==='Simular controle: pulo')o._controls.jump=true;
   else if(action==='Parar movimento'){o._stopByEvent=true;o.vy=0}
   else if(action==='Definir velocidade')o.speed=Math.max(0,Number(a.value)||0);
   else if(action==='Aumentar velocidade')o.speed=Math.max(0,(o.speed??190)+(Number(a.value)||0));
   else if(action==='Reduzir velocidade')o.speed=Math.max(0,(o.speed??190)-(Number(a.value)||0));
   else if(action==='Definir ângulo')o.angle=Number(a.value)||0;
   else if(action==='Definir vetor X')o.vx=Number(a.value)||0;else if(action==='Definir vetor Y')o.vy=Number(a.value)||0;
  }}
 function frame(t){const dt=Math.min(.033,Math.max(.001,(t-(last||t-16.67))/1000));last=t;
  data.forEach(o=>o._controls={left:false,right:false,jump:false});
  data.forEach(o=>{o._controls={left:false,right:false,up:false,down:false};o._stopByEvent=false});
  for(const ev of events){if(conditionIsTrue(ev))applyActions(ev,dt)}
  ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#777';ctx.fillRect(0,c.height-8,c.width,8);
  const solids=data.filter(o=>o.visible!==false&&!o._destroy&&(o.behaviors||[]).includes('Sólido'));
  data.forEach((o,i)=>{if(o._destroy||o.visible===false)return;const b=o.behaviors||[],speed=Math.max(0,o.speed??190);const left=down('ArrowLeft','a')||o._controls.left,right=down('ArrowRight','d')||o._controls.right,up=down('ArrowUp','w',' ')||o._controls.jump,downKey=down('ArrowDown','s');let dx=0,dy=0;
   if(b.includes('8 Direções')){const ec=o._controls||{};dx=((right||ec.right)?1:0)-((left||ec.left)?1:0);dy=((downKey||ec.down)?1:0)-((up||ec.up)?1:0);const n=Math.hypot(dx,dy)||1;if(!o._stopByEvent){o.x+=dx/n*speed*dt;o.y+=dy/n*speed*dt}o._moving=!!(dx||dy)&&!o._stopByEvent}
   else if(b.includes('Plataforma')){
    dx=(right?1:0)-(left?1:0);
    const hw=o.w/2,hh=o.h/2,oldX=o.x,oldY=o.y;
    let nextX=o.x+dx*speed*dt;
    // Bloqueio lateral: o personagem não atravessa a face vertical do sólido.
    for(const wall of solids){
     if(wall.id===o.id)continue;
     const wl=wall.x-wall.w/2,wr=wall.x+wall.w/2;
     const vertical=oldY+hh>wall.y-wall.h/2+.001&&oldY-hh<wall.y+wall.h/2-.001;
     if(vertical&&nextX+hw>wl&&nextX-hw<wr){
      if(dx>0&&oldX+hw<=wl+1)nextX=wl-hw;
      else if(dx<0&&oldX-hw>=wr-1)nextX=wr+hw;
      else if(dx!==0)nextX=oldX;
     }
    }
    o.x=nextX;
    if(up&&o.grounded){o.vy=-440;o.grounded=false}
    o.vy=(o.vy||0)+1100*dt;
    const beforeY=o.y;o.y+=o.vy*dt;o.grounded=false;
    const floor=c.height-hh-8;if(o.y>=floor){o.y=floor;o.vy=0;o.grounded=true}
    // Topo e underside do sólido são plataformas de colisão, conforme a direção vertical.
    for(const wall of solids){
     if(wall.id===o.id)continue;
     const top=wall.y-wall.h/2,bottom=wall.y+wall.h/2;
     const horizontal=o.x+hw>wall.x-wall.w/2+.001&&o.x-hw<wall.x+wall.w/2-.001;
     if(!horizontal)continue;
     const oldBottom=beforeY+hh,newBottom=o.y+hh,oldTop=beforeY-hh,newTop=o.y-hh;
     if(o.vy>=0&&oldBottom<=top+1&&newBottom>=top){o.y=top-hh;o.vy=0;o.grounded=true}
     else if(o.vy<0&&oldTop>=bottom-1&&newTop<=bottom){o.y=bottom+hh;o.vy=0}
    }
    o._moving=!!dx||Math.abs(o.vy)>1;
   }
   else if(b.includes('Carro')){if(up)o.accel=Math.min(360,(o.accel||0)+300*dt);else if(downKey)o.accel=Math.max(-160,(o.accel||0)-300*dt);else o.accel=(o.accel||0)*Math.pow(.94,dt*60);if(left)o.angle-=125*dt*(Math.abs(o.accel)/180+.3);if(right)o.angle+=125*dt*(Math.abs(o.accel)/180+.3);const rad=(o.angle||0)*Math.PI/180;o.x+=Math.sin(rad)*(o.accel||0)*dt;o.y-=Math.cos(rad)*(o.accel||0)*dt;o._moving=Math.abs(o.accel||0)>1}
   else if(b.includes('Mover para')){dx=(right?1:0)-(left?1:0);dy=(downKey?1:0)-(up?1:0);const n=Math.hypot(dx,dy)||1;o.x+=dx/n*speed*dt;o.y+=dy/n*speed*dt;o._moving=!!(dx||dy)}
   else if(b.includes('Projétil')){const rad=(o.angle||0)*Math.PI/180;o.x+=Math.sin(rad)*speed*dt;o.y-=Math.cos(rad)*speed*dt;o._moving=true}
   else{o._moving=false}
   if(b.includes('Dar a volta')||b.includes('Voltar ao sair da cena')){if(o.x<-o.w/2)o.x=c.width+o.w/2;if(o.x>c.width+o.w/2)o.x=-o.w/2;if(o.y<-o.h/2)o.y=c.height+o.h/2;if(o.y>c.height+o.h/2)o.y=-o.h/2}
   else if(b.includes('Restrito ao layout')||b.includes('Não permitir sair da cena')){o.x=Math.max(o.w/2,Math.min(c.width-o.w/2,o.x));o.y=Math.max(o.h/2,Math.min(c.height-o.h/2,o.y))}
   if(!b.includes('Plataforma'))for(const wall of solids){
    if(wall.id===o.id)continue;
    const ox=(o.w+wall.w)/2-Math.abs(o.x-wall.x),oy=(o.h+wall.h)/2-Math.abs(o.y-wall.y);
    if(ox>0&&oy>0){if(ox<oy)o.x+=(o.x<wall.x?-ox:ox);else o.y+=(o.y<wall.y?-oy:oy)}
   }
   ctx.save();ctx.globalAlpha=o.opacity??1;ctx.translate(o.x,o.y);ctx.rotate((o.angle||0)*Math.PI/180);if(o.type==='Texto'){ctx.fillStyle='#fff';ctx.font='20px Arial';ctx.textBaseline='middle';ctx.fillText(o.text||'',-o.w/2,0)}else{const im=imgs[i]?.[0];if(im?.complete&&im.naturalWidth)ctx.drawImage(im,-o.w/2,-o.h/2,o.w,o.h)}ctx.restore();
  });
  for(let i=data.length-1;i>=0;i--)if(data[i]._destroy)data.splice(i,1);
  pressed.clear();released.clear();requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame);
 <\/script></html>`
}
function closeGame(){
 state.running=false;
 if(previewWindow&&!previewWindow.closed)previewWindow.close();
 previewWindow=null;
 $('#gamePopup').style.display='none';$('#gameFrame').srcdoc='';
 $('#play').textContent='Executar';$('#runPreview').textContent='Prévia';
}
function toggleRun(){
 if(state.running){closeGame();return}
 if(!state.objects.some(o=>o.type==='Sprite'||o.type==='Texto')){alert('Crie um objeto visual antes de executar.');return}
 if(selected()?.type==='Sprite')saveFrame();
 const gameHTML=buildPreviewHTML();
 // Open a separate, ordinary window containing only the game.
 previewWindow=window.open('', 'constructCommunismGame', 'popup=yes,width=760,height=430,resizable=yes');
 if(previewWindow){
  previewWindow.document.open();previewWindow.document.write(gameHTML);previewWindow.document.close();previewWindow.focus();
  previewWindow.addEventListener('beforeunload',()=>{if(state.running){state.running=false;$('#play').textContent='Executar';$('#runPreview').textContent='Prévia';previewWindow=null}});
 }else{
  // Browser popup blocker fallback: keep the existing in-app game surface.
  $('#gameFrame').srcdoc=gameHTML;$('#gamePopup').style.display='flex';setTimeout(()=>$('#gameFrame').contentWindow?.focus(),80);
 }
 state.running=true;$('#play').textContent='Parar';$('#runPreview').textContent='Parar';
}
$('#closeGame').onclick=closeGame;
$('#runPreview').onclick=$('#play').onclick=toggleRun;
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)){state.keys[e.key]=true;if(e.key.startsWith('Arrow'))e.preventDefault()}if(e.key==='Escape'){$$('.modalback').forEach(m=>m.style.display='none')}});window.addEventListener('keyup',e=>state.keys[e.key]=false);window.addEventListener('blur',()=>{state.keys={}});scene.addEventListener('pointermove',e=>{const r=scene.getBoundingClientRect();state.mouse={x:e.clientX-r.left,y:e.clientY-r.top};$('#mouse').textContent=`Mouse: (${Math.round(state.mouse.x)}, ${Math.round(state.mouse.y)})`});

let objectClipboard=[];
function cloneCanvasFrame(frame){
 const c=newCanvas(frame?.width||250,frame?.height||250);
 if(frame)try{c.getContext('2d').drawImage(frame,0,0)}catch(e){}
 return c;
}
function cloneObjectIndependent(source){
 const copy={...source,id:uid(),name:(source.name||source.type)+' copy',x:source.x+24,y:source.y+24,
  behaviors:[...(source.behaviors||[])],frames:(source.frames||[]).map(cloneCanvasFrame)};
 if(!copy.frames.length)copy.frames=[newCanvas()];
 delete copy._eventControls;delete copy._stopByEvent;
 return copy;
}
window.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey))return;
 const tag=document.activeElement?.tagName;
 if(['INPUT','TEXTAREA','SELECT'].includes(tag)||document.activeElement?.isContentEditable)return;
 if(e.key.toLowerCase()==='c'){
  const ids=state.selectedIds?.length?state.selectedIds:(state.selectedId?[state.selectedId]:[]);
  const chosen=ids.map(id=>state.objects.find(o=>o.id===id)).filter(Boolean);
  if(!chosen.length)return;
  if(chosen.some(o=>o.type==='Sprite')&&selected()?.type==='Sprite')saveFrame();
  objectClipboard=chosen.map(cloneObjectIndependent);
  e.preventDefault();
 }else if(e.key.toLowerCase()==='v'){
  if(!objectClipboard.length)return;
  e.preventDefault();
  if(selected()?.type==='Sprite')saveFrame();
  const pasted=objectClipboard.map((source,index)=>{
   const copy=cloneObjectIndependent(source);
   // Offset each pasted instance while preserving relative positions within a group.
   copy.x+=index*8;copy.y+=index*8;
   return copy;
  });
  state.objects.push(...pasted);
  state.selectedIds=pasted.map(o=>o.id);
  state.selectedId=pasted.at(-1)?.id||null;
  if(state.selectedIds.length===1&&pasted[0].type==='Sprite'){
   state.frames=pasted[0].frames;state.frame=pasted[0].frame||0;loadFrame(state.frame,true);
  }
  renderAll();
 }
});
function applySceneZoom(){scene.style.width='760px';scene.style.height='430px';scene.style.transform='translate(-50%,-50%) scale('+state.sceneZoom+')';$('.status .push').textContent='Camada ativa: Camada 0　 Zoom: '+Math.round(state.sceneZoom*100)+'%'}function applyPaintZoom(){const n=Math.round(300*state.paintZoom);paint.style.width=n+'px';paint.style.height=n+'px';$('#editorStatus').textContent='250 × 250　Zoom: '+Math.round(state.paintZoom*100)+'%　Formato de exportação: PNG'}document.addEventListener('wheel',e=>{if(!e.ctrlKey)return;const a=!!e.target.closest('.paintarea'),b=!!e.target.closest('#stage');if(!a&&!b)return;e.preventDefault();const f=e.deltaY<0?1.12:1/1.12;if(a){state.paintZoom=Math.max(.5,Math.min(5,state.paintZoom*f));applyPaintZoom()}else{state.sceneZoom=Math.max(.5,Math.min(2.5,state.sceneZoom*f));applySceneZoom()}},{passive:false});
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}function saveProject(){state.objects.forEach(o=>{if(o.type==='Sprite'&&o.id===state.selectedId)saveFrame()});const data={format:'ConstructCommunism',version:2,objects:state.objects.map(o=>({...o,frames:o.frames.map(c=>c.toDataURL())})),events:state.events};download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'construct-communism-project.json')}$('#save').onclick=saveProject;$('#menu').onclick=()=>{const v=prompt('MENU\n1 - Salvar projeto\n2 - Exportar Sprite PNG\n3 - Abrir projeto JSON','1');if(v==='1')saveProject();if(v==='2'){const o=selected();if(o?.type==='Sprite'){saveFrame();o.frames[o.frame].toBlob(b=>download(b,o.name+'.png'))}}if(v==='3')$('#loadProject').click()};
$('#undo').onclick=()=>{if(!state.undo.length)return;state.redo.push(pctx.getImageData(0,0,250,250));pctx.putImageData(state.undo.pop(),0,0);saveFrame();renderTimeline();renderAll()};$('#redo').onclick=()=>{if(!state.redo.length)return;state.undo.push(pctx.getImageData(0,0,250,250));pctx.putImageData(state.redo.pop(),0,0);saveFrame();renderTimeline();renderAll()};
const loader=document.createElement('input');loader.type='file';loader.accept='.json,.ccproj,application/json';loader.id='loadProject';loader.hidden=true;document.body.append(loader);loader.onchange=()=>{const f=loader.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{try{const d=JSON.parse(r.result);if(d.format!=='ConstructCommunism')throw Error('Formato inválido');state.objects=[];for(const raw of (d.objects||[])){const o={...raw,frames:[]};for(const src of (raw.frames||[])){const im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=rej;im.src=src});const c=newCanvas();c.getContext('2d').drawImage(im,0,0,250,250);o.frames.push(c)}if(!o.frames.length)o.frames=[newCanvas()];state.objects.push(o)}state.events=d.events||[];if(d.project?.name){$('#projectName').value=d.project.name;$('#projectRootName').textContent=d.project.name;document.title=d.project.name+' — Construct Communist'}renderEventRows();state.selectedId=state.objects.find(o=>o.type==='Sprite')?.id||state.objects[0]?.id||null;renderAll();if(selected()?.type==='Sprite'){state.frames=selected().frames;loadFrame(0)}alert('Projeto carregado.')}catch(err){alert('Falha ao abrir: '+err.message)}};r.readAsText(f)};
$('#search').oninput=e=>$$('.tree-row').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'flex':'none');$('#spriteTree').onclick=()=>{const o=state.objects.find(x=>x.type==='Sprite');if(o)selectObject(o.id)};

// Project-level commands and context actions
const mainMenu=$('#mainMenu'),stageContext=$('#stageContext');
function closeMenus(){mainMenu.classList.remove('open');stageContext.classList.remove('open')}
function openContext(menu,x,y){closeMenus();menu.style.left=Math.min(x,innerWidth-205)+'px';menu.style.top=Math.min(y,innerHeight-175)+'px';menu.classList.add('open')}
$('#menu').onclick=e=>{e.stopPropagation();stageContext.classList.remove('open');mainMenu.classList.toggle('open')};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mainMenu')&&!e.target.closest('#menu')&&!e.target.closest('#stageContext'))closeMenus()});
function command(cmd){closeMenus();if(cmd==='new'){if(state.objects.length&&!confirm('Criar um projeto novo? As alterações não salvas serão perdidas.'))return;state.objects=[];state.events=[];state.selectedId=null;state.selectedIds=[];$('#projectName').value='Novo projeto';$('#projectRootName').textContent='Novo projeto';renderAll();renderEventRows();setWorkspace('layout')}
 if(cmd==='open')$('#loadProject').click();if(cmd==='save')saveProject();if(cmd==='insert')show('objectModal');if(cmd==='layout')setWorkspace('layout');if(cmd==='events')setWorkspace('events');
 if(cmd==='export'){const o=selected();if(!o)return alert('Selecione um Sprite primeiro.');if(o.type==='Sprite'){saveFrame();o.frames[o.frame||0].toBlob(b=>download(b,(o.name||'sprite')+'.png'))}else alert('A exportação PNG está disponível para objetos Sprite.')}
 if(cmd==='about')alert('Construct Communist\nEditor 2D independente inspirado no Construct 3.\nCriado por 01CR4M com ChatGPT.');
 if(cmd==='deselect'){state.selectedId=null;state.selectedIds=[];renderAll()}if(cmd==='paste'){document.dispatchEvent(new KeyboardEvent('keydown',{key:'v',ctrlKey:true,bubbles:true}))}if(cmd==='grid'){$('#layoutGrid').checked=!$('#layoutGrid').checked;scene.classList.toggle('show-grid',$('#layoutGrid').checked)}
}
mainMenu.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>command(b.dataset.cmd));stageContext.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>command(b.dataset.cmd));
scene.addEventListener('contextmenu',e=>{e.preventDefault();openContext(stageContext,e.clientX,e.clientY)});
$('#projectName').addEventListener('input',e=>{$('#projectRootName').textContent=e.target.value||'Novo projeto';document.title=(e.target.value||'Novo projeto')+' — Construct Communist'});
$('#layoutGrid').addEventListener('change',e=>scene.classList.toggle('show-grid',e.target.checked));
// Project file format includes metadata and can be reopened in this editor.
const originalSaveProject=saveProject;
saveProject=function(){state.objects.forEach(o=>{if(o.type==='Sprite'&&o.id===state.selectedId)saveFrame()});const data={format:'ConstructCommunism',version:3,project:{name:$('#projectName').value||'Novo projeto',createdWith:'Construct Communist'},layouts:[{name:'Layout 1',width:760,height:430}],eventSheets:[{name:'Folha de eventos 1'}],objects:state.objects.map(o=>({...o,frames:(o.frames||[]).map(c=>c.toDataURL())})),events:state.events};download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),(($('#projectName').value||'construct-communist').replace(/[^a-z0-9-_]+/gi,'-'))+'.ccproj')};
$('#save').onclick=saveProject;
// Project shortcuts; text inputs retain their normal editing shortcuts.
window.addEventListener('keydown',e=>{if(e.altKey||e.shiftKey)return;const tag=document.activeElement?.tagName;if(['INPUT','TEXTAREA','SELECT'].includes(tag)||document.activeElement?.isContentEditable)return;if(e.ctrlKey||e.metaKey){const k=e.key.toLowerCase();if(k==='s'){e.preventDefault();saveProject()}if(k==='o'){e.preventDefault();$('#loadProject').click()}if(k==='n'){e.preventDefault();command('new')}}if(e.key==='Delete'&&selected()){const ids=new Set(state.selectedIds?.length?state.selectedIds:[state.selectedId]);state.objects=state.objects.filter(x=>!ids.has(x.id));state.selectedId=null;state.selectedIds=[];renderAll()}if(e.key==='F2'&&selected()){const n=prompt('Novo nome do objeto:',selected().name);if(n){selected().name=n;showObjectProps();renderAll()}}});
// Make project tree selection and search work with the extended hierarchy.
$('#projectRoot').onclick=()=>{$('#projectName').focus();$('#projectName').select()};
// Add a status update for zoom and active tool without changing logical object dimensions.
const oldApplySceneZoom=applySceneZoom;applySceneZoom=function(){oldApplySceneZoom();const p=$('.status .push');if(p)p.textContent='Camada ativa: Camada 0　 Ferramenta: Selecionar　 Zoom: '+Math.round(state.sceneZoom*100)+'%'};
applySceneZoom();renderTimeline();renderAll();


/* V5.3 palette: identify the existing Families tree entry */
document.querySelectorAll('.tree-row').forEach((row) => {
  if ((row.textContent || '').trim() === 'Famílias') row.classList.add('cc-family-tree-item');
});
