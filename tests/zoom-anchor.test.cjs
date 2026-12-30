// Regression tests for the actual reader gesture code with a deterministic
// model of a scroll container, variable-size pages and browser scroll clamping.
// Run: node --test tests/zoom-anchor.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
const zoomCode = app.slice(app.indexOf('/* ---------- zoom ---------- */'), app.indexOf('/* ---------- modes and tray ---------- */'));
const sizeCode = app.match(/const wide = .*?;\n/)[0] + app.match(/function size\(\) \{[^\n]+\}/)[0];

function reader() {
  let undos=0,now=0;
  const handlers = {}, frames = new Map(), buttons = { zin:{}, zout:{}, card:{hidden:true},undo:{click(){undos++}} };
  const saves=[];
  let sw = 820, sh = 1050, left = 0, top = 0, pageWidth = 804, serial = 0, resize;
  // Include landscape, portrait, and different sized imported note pages.
  const heights = Array.from({length:226}, (_,i) => [1414,1500,710,1300,1450,1600][i%6]);
  const contentHeight = () => 80 + 170 + heights.reduce((n,h)=> n + pageWidth*h/1000 + 12,0);
  const clamp = (n, max) => Math.max(0, Math.min(max,n));
  const scroll = {
    get clientWidth(){return sw}, get clientHeight(){return sh},
    get scrollLeft(){left=clamp(left,Math.max(0,pageWidth-sw));return left},
    set scrollLeft(x){left=clamp(x,Math.max(0,pageWidth-sw))},
    get scrollTop(){top=clamp(top,Math.max(0,contentHeight()-sh));return top},
    set scrollTop(y){top=clamp(y,Math.max(0,contentHeight()-sh))},
    getBoundingClientRect(){return {left:20,top:15,width:sw,height:sh,right:20+sw,bottom:15+sh}},
    addEventListener(name,fn){handlers[name]=fn}
  };
  const views = heights.map((h,i) => ({on:false,page:{id:'p'+i,h},box:{
    getBoundingClientRect(){
      const width=pageWidth,height=pageWidth*h/1000,
        x=20+Math.max(0,(sw-width)/2)-scroll.scrollLeft,
        y=15+80+heights.slice(0,i).reduce((n,j)=>n+pageWidth*j/1000+12,0)-scroll.scrollTop;
      return {left:x,top:y,width,height,right:x+width,bottom:y+height};
    }
  }}));
  const $ = id => id==='scroll'?scroll:id==='pages'?{style:{setProperty(key,value){if(key==='--page-width'){pageWidth=parseFloat(value);void scroll.scrollTop;void scroll.scrollLeft;}}}}:buttons[id];
  const api = new Function('$','scroll','views','ResizeObserver','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','saves',`
    let book={}, zoom=1,cur=0,act=null,activePen=false;
    const unselect=()=>{},counted=()=>{},fit=()=>{},resizePdf=()=>{},paint=()=>{},lift=()=>{},stylus=e=>e.changedTouches.some(t=>t.touchType==='stylus'),mark=()=>{};
    const change=(v,items)=>{v.items=items;saves.push(items)};
    ${sizeCode}
    ${zoomCode}
    lastW=scroll.clientWidth;size();
    return {zoomAnchor,applyZoom,zoomTo,resetZoom,near,get current(){return cur},get factor(){return zoom},get active(){return !!pinch},setCurrent(i){cur=i},setPen(b){activePen=b}};
  `)($,scroll,views,class{constructor(fn){resize=fn}observe(){}},fn=>{frames.set(++serial,fn);return serial},id=>frames.delete(id),()=>++serial,()=>{},saves);
  function dispatch(type,touches=[],extras={}){
    const e={type,touches,changedTouches:touches,timeStamp:now+=16,cancelable:true,preventDefault(){this.prevented=true},...extras};
    handlers[type](e);return e;
  }
  const touches=(x,y,d)=>[{identifier:1,clientX:x-d/2,clientY:y},{identifier:2,clientX:x+d/2,clientY:y}];
  const frame=()=>{const f=[...frames.values()];frames.clear();f.forEach(fn=>fn())};
  function locate(i,f=.4,screenY=500){
    const box=views[i].box.getBoundingClientRect(); scroll.scrollTop+=box.top+f*box.height-screenY;
    api.setCurrent(i);
  }
  function check(anchor,x=anchor.x,y=anchor.y){
    const b=anchor.v.box.getBoundingClientRect();
    assert.ok(Math.abs(b.top+anchor.fy*b.height-y)<.01,'vertical anchor must not shift');
    if (b.width>scroll.clientWidth && x>=b.left && x<=b.right)
      assert.ok(Math.abs(b.left+anchor.fx*b.width-x)<.01,'horizontal anchor must not shift');
    assert.equal(api.current,views.indexOf(anchor.v));
  }
  function noteAt(i,s){
    const v=views[i];v.on=true;v.items=[s];
    const get=(k,f)=>parseFloat(n.style[k]?.match(/\* ([0-9.]+)/)?.[1]||f);
    const unit=()=>v.box.getBoundingClientRect().width/1000;
    const n={noteStroke:s,isConnected:true,style:{},cancelNoteDrag(){},
      get offsetWidth(){return Math.min(480,get('fontSize',s.s)*5)*unit()},
      get offsetHeight(){return get('fontSize',s.s)*1.75*unit()},
      getBoundingClientRect(){const b=v.box.getBoundingClientRect(),u=unit(),x=b.left+get('left',s.x)*u,y=b.top+get('top',s.y)*u;return {left:x,top:y,right:x+this.offsetWidth,bottom:y+this.offsetHeight,width:this.offsetWidth,height:this.offsetHeight}}
    };
    v.box.querySelectorAll=()=>[n];
    v.win={whole:true};
    return n;
  }
  return {api,views,scroll,locate,check,dispatch,touches,frame,buttons,noteAt,saves,get undos(){return undos},wait(ms){now+=ms},resizeTo(w){sw=w;resize()}};
}

test('repeated large zooms retain the exact page and vertical location, including page 200',()=>{
  const r=reader();
  for(const i of [1,32,115,199,225]){
    r.api.zoomTo(1);r.locate(i,.38); const a=r.api.zoomAnchor(430,500,i);
    for(const z of [2.4,4,1.8,.65,1,3.2,1.2]){
      r.api.applyZoom(z,a);r.check(a);r.dispatch('scroll');assert.equal(r.api.current,i);
    }
  }
});
test('pinch start captures one page; intermediate frames and release use that same point',()=>{
  const r=reader();r.locate(162,.6);
  const a=r.api.zoomAnchor(430,500);
  assert.ok(r.dispatch('touchstart',r.touches(430,500,140)).prevented);
  r.dispatch('touchmove',r.touches(465,530,350));r.frame();
  r.check(a,a.x+35,a.y+30);
  r.dispatch('touchmove',r.touches(425,490,260));
  // Release before next animation frame; final gesture still commits.
  r.dispatch('touchend',[{clientX:425,clientY:490}]);
  r.check(a,a.x-5,a.y-10);assert.ok(r.api.active);
  assert.ok(r.dispatch('touchmove',[{clientX:425,clientY:900}]).prevented);
  r.dispatch('touchend',[]);assert.ok(!r.api.active);
  r.dispatch('scroll');assert.equal(r.api.current,162);
});
test('zoom out at end of book does not reselect after browser clamps old scrollTop',()=>{
  const r=reader();r.api.zoomTo(4);r.locate(225,.8,650);
  const a=r.api.zoomAnchor(430,650,225);
  r.dispatch('touchstart',r.touches(430,650,400));
  r.dispatch('touchmove',r.touches(430,650,60));r.frame();
  r.dispatch('touchend',[]);r.dispatch('scroll');
  assert.equal(r.api.current,225);assert.equal(r.api.factor,.6);
  const rect=a.v.box.getBoundingClientRect();assert.ok(rect.top<1065 && rect.bottom>15);
});
test('buttons retain current page, wheel retains the page under pointer, normal scrolling resumes',()=>{
  const r=reader();r.locate(120,.5);
  r.buttons.zin.onclick();r.dispatch('scroll');assert.equal(r.api.current,120);
  r.buttons.zout.onclick();r.dispatch('scroll');assert.equal(r.api.current,120);
  const a=r.api.zoomAnchor(430,500);
  r.dispatch('wheel',[],{ctrlKey:true,deltaY:-150,clientX:430,clientY:500});r.check(a);
  r.scroll.scrollTop+=r.scroll.clientHeight*3;r.dispatch('scroll');
  assert.notEqual(r.api.current,120);assert.equal(r.api.current,r.api.near(r.scroll.clientHeight*.4));
});
test('viewport resizing preserves the selected page',()=>{
  const r=reader();r.locate(82,.7);r.resizeTo(1040);r.dispatch('scroll');assert.equal(r.api.current,82);
});

test('pinching a page note previews only its size and commits one undoable save',()=>{
  const r=reader();r.locate(42,.4);
  const old={t:'txt',x:450,y:560,s:17,v:'heureux',c:'#00f',z:'stale'};
  const n=r.noteAt(42,old), rect=n.getBoundingClientRect(), x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  const top=r.scroll.scrollTop,left=r.scroll.scrollLeft;
  r.dispatch('touchstart',r.touches(x,y,45));
  r.dispatch('touchmove',r.touches(x,y,90));r.frame();
  assert.equal(r.api.factor,1);assert.equal(r.scroll.scrollTop,top);assert.equal(r.scroll.scrollLeft,left);
  assert.match(n.style.fontSize,/34\)$/);assert.equal(r.saves.length,0);
  r.dispatch('touchend',[{clientX:x,clientY:y}]);r.dispatch('touchend',[]);
  assert.equal(r.saves.length,1);assert.equal(r.views[42].items[0].s,34);assert.equal(r.views[42].items[0].z,null);
  assert.equal(old.s,17);assert.equal(r.api.current,42);
});
test('a cancelled resize leaves the old editable note unchanged',()=>{
  const r=reader();r.locate(42,.4);const s={t:'txt',s:17,x:450,y:560,v:'content'};
  const n=r.noteAt(42,s),b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
  r.dispatch('touchstart',r.touches(x,y,40));r.dispatch('touchmove',r.touches(x,y,80));r.frame();r.dispatch('touchcancel',[]);
  assert.match(n.style.fontSize,/17\)$/);assert.equal(r.views[42].items[0],s);assert.equal(r.saves.length,0);assert.equal(r.api.factor,1);
});
test('a wide page pinch near a note still zooms the PDF, not the note',()=>{
  const r=reader();r.locate(42,.4);const s={t:'txt',s:17,x:450,y:560,v:'content'};
  const n=r.noteAt(42,s),b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
  r.dispatch('touchstart',r.touches(x,y,220));r.dispatch('touchmove',r.touches(x,y,330));r.frame();r.dispatch('touchend',[]);
  assert.equal(r.api.factor,1.5);assert.equal(r.saves.length,0);assert.equal(r.views[42].items[0],s);assert.equal(r.api.current,42);
});

function threeAt(x=430,y=500){return [0,1,2].map((i)=>({identifier:i+1,clientX:x+(i-1)*32,clientY:y}));}
function tripleTap(r,pts=threeAt()){
  // Real touch devices often deliver the three touches one at a time.
  r.dispatch('touchstart',pts.slice(0,1));
  r.dispatch('touchstart',pts.slice(0,2));
  assert.ok(r.dispatch('touchstart',pts).prevented);
  r.dispatch('touchend',pts.slice(0,2),{changedTouches:[pts[2]]});
  r.dispatch('touchend',pts.slice(0,1),{changedTouches:[pts[1]]});
  r.dispatch('touchend',[],{changedTouches:[pts[0]]});
}
test('three-finger double tap undoes once, without changing zoom, page or scroll',()=>{
  const r=reader();r.locate(88,.5);
  const a=r.scroll.scrollTop;
  tripleTap(r);assert.equal(r.undos,0);
  r.wait(100);tripleTap(r);
  assert.equal(r.undos,1);assert.equal(r.api.factor,1);assert.equal(r.scroll.scrollTop,a);assert.equal(r.api.current,88);assert.equal(r.api.active,false);
  r.wait(100);tripleTap(r);assert.equal(r.undos,1);
});
test('a third finger cancels a preview resize without committing a note edit',()=>{
  const r=reader();r.locate(42,.4);
  const s={t:'txt',s:17,x:450,y:560,v:'content'};
  const n=r.noteAt(42,s),b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
  const pts=threeAt(x,y);
  r.dispatch('touchstart',pts.slice(0,2));
  const shifted=pts.slice(0,2).map((p,i)=>({...p,clientX:p.clientX+(i?5:-5)}));
  r.dispatch('touchmove',shifted);r.frame();
  r.dispatch('touchstart',[...shifted,pts[2]]);
  r.dispatch('touchend',[],{changedTouches:pts});
  r.wait(80);tripleTap(r,pts);
  assert.equal(r.saves.length,0);assert.equal(r.views[42].items[0],s);assert.equal(r.undos,1);assert.match(n.style.fontSize,/17\)$/);
});
test('a third finger cancels a tiny in-progress page pinch and restores its exact position',()=>{
  const r=reader();r.locate(162,.6);const top=r.scroll.scrollTop,pts=threeAt();
  r.dispatch('touchstart',pts.slice(0,2));
  const shifted=pts.slice(0,2).map((p,i)=>({...p,clientX:p.clientX+(i?5:-5)}));
  r.dispatch('touchmove',shifted);r.frame();assert.ok(r.api.factor>1);
  r.dispatch('touchstart',[...shifted,pts[2]]);r.dispatch('touchend',[],{changedTouches:pts});
  assert.equal(r.api.factor,1);assert.equal(r.scroll.scrollTop,top);assert.equal(r.api.current,162);assert.equal(r.undos,0);
});
test('slow, moving, cancelled, and four-finger touches do not trigger undo',()=>{
  const r=reader();r.locate(8,.4);const pts=threeAt();
  tripleTap(r);r.wait(700);tripleTap(r);assert.equal(r.undos,0);
  r.dispatch('touchstart',pts);r.wait(400);r.dispatch('touchend',[],{changedTouches:pts});
  tripleTap(r);assert.equal(r.undos,0);
  r.dispatch('touchstart',pts);r.dispatch('touchmove',pts.map(p=>({...p,clientY:p.clientY+60})));r.dispatch('touchend',[],{changedTouches:pts});
  tripleTap(r);assert.equal(r.undos,0);
  r.dispatch('touchstart',pts);r.dispatch('touchcancel',[],{changedTouches:pts});tripleTap(r);assert.equal(r.undos,0);
  const four=[...pts,{identifier:4,clientX:550,clientY:500}];r.dispatch('touchstart',four);r.dispatch('touchend',[],{changedTouches:four});tripleTap(r);assert.equal(r.undos,0);
});
test('a Pencil contact or an ordinary finger tap between taps cannot trigger undo',()=>{
  const r=reader();r.locate(8,.4);const pts=threeAt();
  tripleTap(r);r.api.setPen(true);r.dispatch('touchstart',pts);r.dispatch('touchend',[],{changedTouches:pts});r.api.setPen(false);
  tripleTap(r);assert.equal(r.undos,0);
  r.dispatch('touchstart',[pts[0]]);r.dispatch('touchend',[],{changedTouches:[pts[0]]});
  tripleTap(r);assert.equal(r.undos,0);
  const pen={...pts[0],touchType:'stylus'};
  r.dispatch('touchstart',[pen]);r.dispatch('touchend',[],{changedTouches:[pen]});
  tripleTap(r);assert.equal(r.undos,0);
});
