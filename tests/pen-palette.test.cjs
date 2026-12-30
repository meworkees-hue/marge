const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
const code=app.slice(app.indexOf('/* ---------- modes and tray ---------- */'),app.indexOf('/* ---------- selecting text ---------- */'));
function palette(){
  function el(tag,props={},...children){
    return {tag,...props,children,firstChild:children[0],hidden:false,dataset:{},style:{setProperty(k,v){this[k]=v}},attrs:{},classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v},replaceChildren(...c){this.children=c;this.firstChild=c[0]},addEventListener(k,fn){this[k]=fn}};
  }
  const dom=Object.fromEntries(['reader','tray','writeMode','hint','modes','finger','selbar','card','tools','cols','sizes'].map(id=>[id,el('div')]));
  dom.tray.hidden=true;
  const draw=el('button'),read=el('button'),box=el('button');
  draw.dataset.mode='draw';read.dataset.mode='read';box.dataset.mode='box';
  const doc={querySelectorAll:()=>[draw,read,box]};
  const api=new Function('$','el','document','getSelection',`
    let mode='read',chosen=null,previousTriple=null;
    const unselect=()=>{},closeMenus=()=>{},mem={set(){}},pens={tool:'pen',pen:{c:1,w:1},hl:{c:0,w:1}};
    const COLORS=[['Black','#15171c'],['Blue','#0a5fe0'],['Green','#2c9c40']],LIGHTS=[['Yellow','#ffd91f'],['Pink','#ff8fc2']];
    ${code}
    tray();
    return {get mode(){return mode},pens};
  `)(id=>dom[id],el,doc,()=>({removeAllRanges(){}}));
  const press=b=>dom.modes.click({target:{closest:()=>b}});
  return {dom,api,draw,read,box,press};
}
test('choosing a color collapses the tray but keeps writing enabled, then top pen icon reopens it',()=>{
  const r=palette();
  r.press(r.draw);assert.equal(r.api.mode,'draw');assert.equal(r.dom.tray.hidden,false);
  r.dom.cols.children[2].onclick();assert.equal(r.api.pens.pen.c,2);assert.equal(r.dom.tray.hidden,true);assert.equal(r.api.mode,'draw');
  assert.equal(r.draw.attrs['aria-pressed'],true);assert.equal(r.dom.writeMode.attrs['aria-expanded'],'false');
  r.press(r.draw);assert.equal(r.dom.tray.hidden,false);assert.equal(r.api.mode,'draw');
  r.dom.sizes.children[2].onclick();assert.equal(r.api.pens.pen.w,2);assert.equal(r.dom.tray.hidden,true);
});
test('selecting another tool collapses the tray; tapping top pen toggles it, read exits writing',()=>{
  const r=palette();r.press(r.draw);r.dom.tools.children[1].onclick();
  assert.equal(r.api.pens.tool,'hl');assert.equal(r.dom.tray.hidden,true);assert.equal(r.api.mode,'draw');
  r.press(r.draw);r.press(r.draw);assert.equal(r.dom.tray.hidden,true);assert.equal(r.api.mode,'draw');
  r.press(r.read);assert.equal(r.api.mode,'read');assert.equal(r.dom.tray.hidden,true);
});
