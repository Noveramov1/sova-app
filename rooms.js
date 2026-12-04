import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const KEY="sova-data-v1";
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"{}")}catch{return{}}};
let data=read(),rooms=Array.isArray(data.rooms)?data.rooms:[],active=rooms[0]||null,selected=null,mode="2d";
let scene,camera,renderer,raycaster,pointer,group,resizeObserver;
const $=s=>document.querySelector(s);
const host=$("#roomCanvas"),flat=$("#room2dCanvas"),picker=$("#roomPicker");
const contents=$("#furnitureContents"),message=$("#roomMessage"),templateDialog=$("#templateDialog");
const templates={
 Bedroom:["Bed","Wardrobe","Drawer unit","Bedside table","Shoe rack"],
 Kitchen:["Kitchen cabinets","Open shelves","Cupboard","Kitchen drawers"],
 Pantry:["Food shelves","Storage cabinet","Canister shelf","Pantry drawers"],
 Store:["Storage rack","Storage boxes","Tool cabinet","Cleaning supplies cabinet"],
 Bathroom:["Vanity cabinet","Wall cabinet","Drawer unit"],
 Study:["Desk drawers","Bookshelf","Stationery organiser","Electronics shelf"],
 Custom:[]
};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function latest(){data=read();if(!Array.isArray(data.items))data.items=[];return data}
function write(){const d=latest();d.rooms=rooms;localStorage.setItem(KEY,JSON.stringify(d));window.dispatchEvent(new Event("sova-data-updated"))}
function say(t){if(message)message.textContent=t}
function roomName(r){return r?.name||"My space"}
function furnitureList(r){return Array.isArray(r?.furniture)?r.furniture:[]}
function ensureItemIds(f){if(!Array.isArray(f.itemIds))f.itemIds=[];return f.itemIds}
function migrate(){let changed=false;const d=latest();rooms.forEach(r=>furnitureList(r).forEach(f=>{if(!Array.isArray(f.itemIds)){f.itemIds=[];(Array.isArray(f.items)?f.items:[]).forEach(old=>{const item={id:old.id||uid(),name:old.name||"Stored item",cat:"Other",qty:1,space:roomName(r)+" / "+f.name,status:"Available",expiry:""};d.items.push(item);f.itemIds.push(item.id)});changed=true}}));if(changed){d.rooms=rooms;localStorage.setItem(KEY,JSON.stringify(d))}}
function setMode(next){mode=next;document.querySelectorAll("[data-room-mode]").forEach(b=>b.classList.toggle("active",b.dataset.roomMode===mode));if(flat)flat.style.display=mode==="2d"?"block":"none";if(host)host.style.display=mode==="3d"?"block":"none";$("#roomStageLabel").textContent=mode==="2d"?"2D layout":"3D room";$("#roomHint").textContent=mode==="2d"?"Tap a furniture item to open it and view its contents.":"Rotate the view · Select furniture to open it and inspect what is stored inside";if(mode==="3d"&&active){setup3d();build3d(active)}else render2d()}
function renderPicker(){if(!picker)return;picker.innerHTML=rooms.map(r=>'<option value="'+esc(r.id)+'">'+esc(roomName(r))+'</option>').join("");if(active)picker.value=active.id}
function renderSpaceCards(){const box=$("#spaceCards");if(!box)return;box.innerHTML=rooms.length?rooms.map(r=>'<button type="button" class="card space-open-card" data-open-room="'+esc(r.id)+'"><span class="space-card-icon">⌂</span><h2>'+esc(roomName(r))+'</h2><p>'+furnitureList(r).length+' storage and furniture pieces · '+furnitureList(r).reduce((n,f)=>n+ensureItemIds(f).length,0)+' stored items</p><span class="space-card-open">Open space ↗</span></button>').join(""):'<div class="empty">Your spaces will appear here. Choose a ready-made template to get started.</div>';box.querySelectorAll("[data-open-room]").forEach(b=>b.onclick=()=>selectRoom(b.dataset.openRoom))}
function selectRoom(id){active=rooms.find(r=>r.id===id)||null;selected=null;renderPicker();if(active){$("#roomTitle").textContent=roomName(active);if(mode==="3d")build3d(active);else render2d();renderContents();say(roomName(active)+" is ready.")}}
function defaultLayout(type){
 const layouts={
  Bedroom:[["Bed",0,.25],["Wardrobe",2.75,-2.25],["Drawer unit",-2.7,-2.25],["Bedside table",-1.55,-.85],["Shoe rack",2.75,1.35]],
  Kitchen:[["Kitchen cabinets",-2.75,.35],["Open shelves",2.75,-1.85],["Cupboard",2.75,.45],["Kitchen drawers",-2.75,-2.25]],
  Pantry:[["Food shelves",-2.65,-2.35],["Storage cabinet",-2.65,.1],["Canister shelf",.1,-2.35],["Pantry drawers",2.65,.2]],
  Store:[["Storage rack",-2.65,-2.3],["Storage boxes",0,.25],["Tool cabinet",2.65,-2.3],["Cleaning supplies cabinet",2.65,1.15]],
  Bathroom:[["Vanity cabinet",2.55,-2.25],["Wall cabinet",-2.65,-2.25],["Drawer unit",2.55,.25]],
  Study:[["Desk drawers",1.35,-2.15],["Bookshelf",-2.65,-2.25],["Stationery organiser",1.35,-.9],["Electronics shelf",-2.65,.25]],
  Custom:[]
 };
 return layouts[type]||[];
}
function arrangeLegacyRooms(){
 let changed=false;
 rooms.forEach(r=>{
  if(r.layoutVersion>=2)return;
  const fs=furnitureList(r),layout=defaultLayout(r.template||r.name);
  if(!layout.length)return;
  // Only migrate untouched template defaults; preserve furniture a user has already moved.
  const untouched=fs.every((f,i)=>Math.abs(Number(f.x??(-2+(i%3)*2))-(-2+(i%3)*2))<.02&&Math.abs(Number(f.z??(-1+Math.floor(i/3)*1.7))-(-1+Math.floor(i/3)*1.7))<.02);
  if(untouched)fs.forEach(f=>{const p=layout.find(v=>v[0].toLowerCase()===String(f.name).toLowerCase());if(p){f.x=p[1];f.z=p[2]}});
  r.layoutVersion=2;changed=true;
 });
 if(changed)write();
}
function createRoom(type){const name=type==="Custom"?(prompt("Name your custom space:")||"").trim():type;if(!name)return;const layout=defaultLayout(type);const furniture=(templates[type]||[]).map((n,i)=>{const p=layout.find(v=>v[0]===n)||[n,-2+(i%3)*2,-1+Math.floor(i/3)*1.7];return{id:uid(),name:n,x:p[1],z:p[2],open:false,itemIds:[]}});active={id:uid(),name,furniture,template:type,layoutVersion:2,createdAt:new Date().toISOString()};rooms.push(active);selected=null;write();renderPicker();renderSpaceCards();$("#roomTitle").textContent=name;if(mode==="3d")build3d(active);else render2d();renderContents();say(name+" created with empty storage.");if(templateDialog?.open)templateDialog.close()}
function addFurniture(){if(!active){say("Create a space first.");templateDialog?.showModal();return}const name=(prompt("What storage or furniture would you like to add?")||"").trim();if(!name)return;const i=active.furniture.length;active.furniture.push({id:uid(),name,x:-2+(i%3)*2,z:-1+Math.floor(i/3)*1.7,open:false,itemIds:[]});write();if(mode==="3d")build3d(active);else render2d();renderSpaceCards();say(name+" added.")}
function itemById(id){return latest().items.find(x=>x.id===id)}
function renderContents(){if(!contents)return;if(!selected){contents.innerHTML='<p class="sub">Select a cabinet, drawer or other furniture to inspect it.</p>';return}const f=selected;const open=f.open;const ids=ensureItemIds(f);const stored=ids.map(itemById).filter(Boolean);contents.innerHTML='<div class="room-content-head"><strong>'+esc(f.name)+'</strong><span class="room-open-state">'+(open?"OPEN":"CLOSED")+'</span></div>'+(open?'<p class="sub">Stored here · '+stored.length+' items</p>'+(stored.length?stored.map(x=>'<div class="room-item">'+esc(x.name)+' <small style="color:#8a9297">× '+esc(x.qty??1)+'</small></div>').join(""):'<p class="sub">This storage is empty. Add something you own.</p>')+'<form id="roomItemForm" class="room-item-form"><input name="item" required placeholder="Add an inventory item"><button class="btn">Add</button></form>':'<p class="sub">Select this furniture again to open it.</p>');const form=$("#roomItemForm");if(form)form.onsubmit=e=>{e.preventDefault();const name=new FormData(form).get("item").trim();if(!name)return;const d=latest();const item={id:uid(),name,cat:"Other",qty:1,space:roomName(active)+" / "+f.name,status:"Available",expiry:""};d.items.unshift(item);ensureItemIds(f).push(item.id);d.rooms=rooms;localStorage.setItem(KEY,JSON.stringify(d));window.dispatchEvent(new Event("sova-data-updated"));renderContents();render2d();renderSpaceCards();say(name+" added to your inventory and "+f.name+".")}}
function toggleFurniture(f){f.open=!f.open;selected=f;write();renderContents();if(mode==="2d")render2d();else build3d(active);say(f.open?f.name+" opened.":"Furniture closed.")}
function render2d(){
 if(!flat)return;
 if(!active){flat.innerHTML='<div class="room2d-floor"><div class="room2d-empty">Choose a template with <b>＋ Add a space</b> to create your first room.</div></div>';$("#roomTitle").textContent="Choose a space";return}
 $("#roomTitle").textContent=roomName(active);
 const type=String(active.template||active.name||"custom").toLowerCase().replace(/[^a-z]/g,"");
 const fs=furnitureList(active);
 const buttons=fs.map(f=>{
   const left=8+((Number(f.x??0)+3.2)/6.4)*76;
   const top=8+((Number(f.z??0)+2.7)/5.4)*76;
   const count=ensureItemIds(f).length;
   const name=String(f.name).toLowerCase();
   const shape=/^bed$/.test(name)?"bed":/wardrobe|cabinet|cupboard/.test(name)?"tall":/desk|table|vanity/.test(name)?"table":/shelf|rack|bookcase/.test(name)?"shelf":"storage";
   return '<button type="button" class="room2d-furniture '+shape+' '+(selected?.id===f.id?"selected":"")+'" data-furniture="'+esc(f.id)+'" style="left:'+Math.max(2,Math.min(84,left))+'%;top:'+Math.max(2,Math.min(84,top))+'%;touch-action:none">'+(shape==="bed"?' <span class="furniture-icon">▰</span>':'')+esc(f.name)+'<small>'+(f.open?"OPEN · ":"")+count+' stored · drag to move</small></button>'
 }).join("");
 const decor=({bedroom:"<div class='plan-rug'></div><div class='plan-window'></div><div class='plan-label'>SLEEPING AREA</div>",kitchen:"<div class='plan-counter'></div><div class='plan-label'>PREP AREA</div>",pantry:"<div class='plan-counter pantry-counter'></div><div class='plan-label'>FOOD STORAGE</div>",store:"<div class='plan-aisle'></div><div class='plan-label'>UTILITY STORAGE</div>",bathroom:"<div class='plan-bath'></div><div class='plan-label'>WASH AREA</div>",study:"<div class='plan-rug study-rug'></div><div class='plan-label'>WORK ZONE</div>"})[type]||"";
 flat.innerHTML='<div class="room2d-floor room2d-'+type+'"><div class="room2d-wall"></div>'+decor+(!fs.length?'<div class="room2d-empty">This custom space is empty.<br>Use <b>＋ Add storage</b> to add furniture.</div>':buttons)+'</div>';
 flat.querySelectorAll("[data-furniture]").forEach(b=>{
   const f=fs.find(x=>x.id===b.dataset.furniture);let startX=0,startY=0,dragged=false;
   b.addEventListener("pointerdown",e=>{startX=e.clientX;startY=e.clientY;dragged=false;b.setPointerCapture(e.pointerId)});
   b.addEventListener("pointermove",e=>{
     if(!b.hasPointerCapture(e.pointerId))return;
     const dx=e.clientX-startX,dy=e.clientY-startY;
     if(Math.abs(dx)+Math.abs(dy)>8)dragged=true;
     if(!dragged)return;
     const floor=flat.querySelector(".room2d-floor");const rect=floor.getBoundingClientRect();
     const left=Math.max(2,Math.min(84,(e.clientX-rect.left)/rect.width*100-8));
     const top=Math.max(2,Math.min(84,(e.clientY-rect.top)/rect.height*100-5));
     b.style.left=left+"%";b.style.top=top+"%";
     f.x=-3.2+(left-8)/76*6.4;f.z=-2.7+(top-8)/76*5.4;
   });
   b.addEventListener("pointerup",e=>{
     if(dragged){write();if(mode==="3d")build3d(active);renderSpaceCards();say(f.name+" moved to a new position.");}
     else toggleFurniture(f);
   });
   b.addEventListener("click",e=>e.preventDefault());
 });
}
function setup3d(){if(renderer||!host)return;try{scene=new THREE.Scene();scene.background=new THREE.Color("#e9eceb");camera=new THREE.PerspectiveCamera(42,1,.1,100);camera.position.set(7,6,9);camera.lookAt(0,1,0);renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.replaceChildren(renderer.domElement);renderer.domElement.style.cssText="width:100%;height:100%;display:block;border-radius:16px;touch-action:none";scene.add(new THREE.HemisphereLight(0xffffff,0x87939b,2));const light=new THREE.DirectionalLight(0xfff3df,2.4);light.position.set(4,8,5);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.left=-8;light.shadow.camera.right=8;light.shadow.camera.top=8;light.shadow.camera.bottom=-8;scene.add(light);const fill=new THREE.DirectionalLight(0xdce8f2,.65);fill.position.set(-5,4,-3);scene.add(fill);raycaster=new THREE.Raycaster();pointer=new THREE.Vector2();let dragging=false,moved=false,lx=0,ly=0,sx=0,sy=0;renderer.domElement.addEventListener("pointerdown",e=>{dragging=true;moved=false;lx=sx=e.clientX;ly=sy=e.clientY});renderer.domElement.addEventListener("pointermove",e=>{if(!dragging||!group)return;const dx=e.clientX-lx,dy=e.clientY-ly;if(Math.abs(e.clientX-sx)+Math.abs(e.clientY-sy)>6)moved=true;group.rotation.y+=dx*.008;camera.position.y=THREE.MathUtils.clamp(camera.position.y-dy*.01,3.5,9);lx=e.clientX;ly=e.clientY});window.addEventListener("pointerup",e=>{if(!dragging)return;dragging=false;if(!moved&&renderer.domElement.contains(e.target))pick3d(e)});resizeObserver=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()});resizeObserver.observe(host);(function loop(){if(renderer){requestAnimationFrame(loop);renderer.render(scene,camera)}})()}catch(e){host.innerHTML='<div class="room2d-empty">3D view is not available on this browser or device. You can still use the 2D layout.</div>';say("3D could not start. 2D view is still available.")}}
function mat(color,roughness=.78,metalness=0){return new THREE.MeshStandardMaterial({color,roughness,metalness})}
function box(parent,w,h,d,material,x,y,z,opts={}){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=opts.cast!==false;mesh.receiveShadow=true;if(opts.fid)mesh.userData.fid=opts.fid;if(opts.door)mesh.userData.door=true;if(opts.drawer)mesh.userData.drawer=true;parent.add(mesh);return mesh}
function build3d(r){
 if(!r||!host)return;setup3d();if(!renderer)return;
 if(group)scene.remove(group);group=new THREE.Group();scene.add(group);
 const kind=String(r.template||r.name||"Custom").toLowerCase();
 const isBedroom=/bedroom/.test(kind),isKitchen=/kitchen/.test(kind),isPantry=/pantry/.test(kind),isStore=/store/.test(kind),isBathroom=/bathroom/.test(kind),isStudy=/study|office/.test(kind);
 const floorColor=isKitchen?"#c9c8c1":isBathroom?"#c8d0ce":isStore?"#9da09e":isStudy?"#ad987d":isPantry?"#cbb99e":"#d8cfc0";
 const wallColor=isKitchen?"#e5e4de":isBathroom?"#dce6e4":isStore?"#c7ccca":isStudy?"#e8dfd1":isPantry?"#eee4d2":"#f4f0e8";
 const trimColor=isBathroom?"#aabdb9":isKitchen?"#b8b8b1":"#d4c6b2";
 const floorMat=mat(floorColor),wallMat=mat(wallColor),trimMat=mat(trimColor),dark=mat("#81705d");
 const glass=new THREE.MeshStandardMaterial({color:"#c6dce0",roughness:.22,metalness:.08,transparent:true,opacity:.72});
 box(group,8,.2,7,floorMat,0,-.12,0);
 if(isBathroom||isKitchen){
   const grout=mat(isBathroom?"#aebdb9":"#b9b9b2");
   for(let x=-3.5;x<4;x+=.65)box(group,.012,.012,6.85,grout,x,-.012,0,{cast:false});
   for(let z=-3;z<3.5;z+=.65)box(group,7.85,.012,.012,grout,0,-.012,z,{cast:false});
 }else{
   const plankMat=mat(isStore?"#858b89":"#c8bba8");
   for(let z=-3.05;z<3.4;z+=.48)box(group,7.92,.012,.012,plankMat,0,-.012,z,{cast:false});
 }
 box(group,8,3.5,.14,wallMat,0,1.62,-3.5,{cast:false});
 box(group,.14,3.5,7,wallMat,-4,1.62,0,{cast:false});
 box(group,8,.16,.2,trimMat,0,.08,-3.39,{cast:false});
 box(group,.2,.16,7,trimMat,-3.89,.08,0,{cast:false});
 // Room-specific architectural features make each template read as a different place.
 if(isBedroom){
   box(group,3.3,.025,2.25,mat("#b6a18b"),.15,.005,.8,{cast:false});
 }else if(isKitchen){
   const counter=mat("#b9b8b0"),top=mat("#e7e4dc"),steel=mat("#9ca7a8",.3,.55);
   box(group,2.9,.92,.72,counter,-1.8,.46,-2.35,{cast:false});
   box(group,2.98,.08,.78,top,-1.8,.96,-2.35,{cast:false});
   box(group,.72,.035,.42,steel,-1.75,1.015,-2.35,{cast:false});
   box(group,.95,.9,.72,counter,1.65,.45,-2.35,{cast:false});
   box(group,1,.08,.78,top,1.65,.92,-2.35,{cast:false});
 }else if(isPantry){
   const rack=mat("#8d765e"),shelf=mat("#c9b394");
   for(let y=.45;y<2.15;y+=.52){
     box(group,2.8,.07,.48,rack,1.45,y,-2.9,{cast:false});
     for(let x=.45;x<2.65;x+=.62)box(group,.2,.25,.2,shelf,x,y+.16,-2.85,{cast:false});
   }
 }else if(isStore){
   const frame=mat("#697579",.5,.35),shelf=mat("#aeb5b3");
   for(let x of [-2.4,0,2.4]){
     for(let z of [-2.65,-2.2])box(group,.07,2.25,.07,frame,x,1.1,z,{cast:false});
     for(let y of [.25,.85,1.45,2.05])box(group,2.35,.07,.62,shelf,x,y,-2.4,{cast:false});
   }
 }else if(isBathroom){
   const tile=mat("#b7cbc7"),porcelain=mat("#f1f2ee"),chrome=mat("#aab5b6",.25,.7);
   for(let x=-3.5;x<3.8;x+=.7)box(group,.012,2.15,.012,trimMat,x,1.2,-3.405,{cast:false});
   for(let y=.25;y<2.8;y+=.55)box(group,7.85,.012,.012,trimMat,0,y,-3.405,{cast:false});
   box(group,1.5,.12,.85,porcelain,1.65,.85,-2.25,{cast:false});
   box(group,1.42,.08,.78,tile,1.65,.96,-2.25,{cast:false});
   box(group,.07,.25,.07,chrome,1.65,1.12,-2.25,{cast:false});
 }else if(isStudy){
   const desk=mat("#806b55"),paper=mat("#e8e3d8"),lamp=mat("#b9a16f",.35,.55);
   box(group,2.25,.12,.9,desk,1.35,.9,-2.25,{cast:false});
   for(let x of [.45,2.25])box(group,.09,.85,.09,desk,x,.43,-2.25,{cast:false});
   box(group,.62,.025,.42,paper,.95,.98,-2.3,{cast:false});
   box(group,.07,.42,.07,lamp,2.05,1.18,-2.35,{cast:false});
   box(group,.42,.06,.42,lamp,2.05,1.4,-2.35,{cast:false});
 }
 // A window is retained in rooms where it makes sense; bathrooms use a frosted pane.
 if(!isStore){
   const frame=mat("#81705d");
   box(group,1.8,1.25,.045,frame,-1.75,2.15,-3.39,{cast:false});
   box(group,1.62,1.08,.035,glass,-1.75,2.15,-3.355,{cast:false});
   box(group,.045,1.15,.05,trimMat,-1.75,2.15,-3.31,{cast:false});
   box(group,1.72,.045,.05,trimMat,-1.75,2.15,-3.31,{cast:false});
 }
 furnitureList(r).forEach((f,i)=>addFurniture3d(f,i));
 camera.position.set(8,6.2,10);camera.lookAt(0,1,0);
 $("#roomTitle").textContent=roomName(r);
}
function addFurniture3d(f,i){
 const g=new THREE.Group();g.userData.fid=f.id;
 g.position.set(f.x??(-2+(i%3)*2),0,f.z??(-1+Math.floor(i/3)*1.7));
 const palette={
   Bedroom:["#9b8066","#d0b99b"],Kitchen:["#9a9b98","#d8d5cc"],Pantry:["#a88f70","#d7c4a5"],
   Store:["#777f82","#b6b9b5"],Bathroom:["#b8b8b0","#e0ded5"],Study:["#806c58","#bca58a"]
 };
 const finish=palette[active?.template]||palette[roomName(active)]||["#aa9278","#c5ad91"];
 const wood=mat(finish[0]),woodLight=mat(finish[1]),inside=mat("#786958"),metal=mat("#c6ad7d",.32,.65),dark=mat("#675746");
 const name=String(f.name||"").toLowerCase();
 const isBed=/^bed$|double bed|single bed|queen bed/.test(name);
 const isShelf=/shelf|bookcase|rack|organis|shoe/.test(name);
 const isDrawer=/drawer|vanity/.test(name);
 const isBedside=/bedside/.test(name);
 const isDesk=/desk/.test(name);
 const width=isBed?2.05:isBedside?.95:isDesk?1.55:1.35, height=isBed?.72:isShelf?1.85:isBedside?.72:1.65, depth=isBed?2.65:isShelf?.48:.72;
 if(isBed){
   const frame=mat("#806b59"),mattress=mat("#eee8df"),duvet=mat("#b9a7a0"),pillow=mat("#f8f4ed"),leg=mat("#665344");
   for(const x of [-.88,.88])for(const z of [-1.18,1.18])box(g,.13,.28,.13,leg,x,.14,z,{fid:f.id});
   box(g,2.05,.38,2.62,frame,0,.42,0,{fid:f.id});
   box(g,1.98,.2,2.5,mattress,0,.69,.02,{fid:f.id});
   box(g,2.0,.13,1.65,duvet,0,.83,.42,{fid:f.id});
   box(g,.82,.13,.48,pillow,-.53,.86,-.88,{fid:f.id});
   box(g,.82,.13,.48,pillow,.53,.86,-.88,{fid:f.id});
   box(g,2.15,1.0,.14,frame,0,.7,-1.34,{fid:f.id});
   for(let side=0;side<2;side++){
     const front=box(g,.72,.24,.055,woodLight,side?.48:-.48,.31,1.34,{fid:f.id,drawer:true});
     front.userData.drawerIndex=side;front.userData.closedZ=front.position.z;
   }
 }else{
 for(const x of [-width*.39,width*.39])for(const z of [-depth*.37,depth*.37])box(g,.075,.16,.075,dark,x,.08,z,{fid:f.id});
 box(g,width,height-.16,depth,wood,0,.16+(height-.16)/2,0,{fid:f.id});
 box(g,width+.07,.075,depth+.07,woodLight,0,height-.02,0,{fid:f.id});
 box(g,width-.12,height-.26,.025,inside,0,height/2,-depth/2+.018,{fid:f.id});
 if(isShelf){
   const levels=4;
   for(let j=1;j<=levels;j++)box(g,width-.08,.055,depth-.08,woodLight,0,.18+j*(height-.3)/(levels+1),0,{fid:f.id});
   if(/shoe/.test(name))for(let j=0;j<3;j++)box(g,width-.13,.035,depth-.13,inside,0,.25+j*.43,0,{fid:f.id});
   // Open shelves stay visibly empty until the user stores something.
 }else if(isDrawer){
   const count=3, drawerH=(height-.28)/count;
   for(let j=0;j<count;j++){
     const y=.2+drawerH*(j+.5),front=box(g,width-.13,drawerH-.045,.055,woodLight,0,y,depth/2+.025,{fid:f.id,drawer:true});
     const handle=box(g,.23,.035,.045,metal,0,y,depth/2+.067,{fid:f.id,drawer:true});
     front.userData.drawerIndex=j;handle.userData.drawerIndex=j;front.userData.closedZ=front.position.z;handle.userData.closedZ=handle.position.z;
   }
 }else{
   // Cabinet interior shelves plus two hinged front doors.
   for(let j=1;j<=2;j++)box(g,width-.16,.045,depth-.1,woodLight,0,.18+j*(height-.35)/3,0,{fid:f.id});
   const doorW=(width-.1)/2;
   for(let side=0;side<2;side++){
     // Each door rotates around its own hinge instead of sliding through the cabinet.
     const hinge=new THREE.Group();
     hinge.position.set(side?width/2-.025:-width/2+.025,height/2,depth/2+.025);
     hinge.userData.fid=f.id;
     const direction=side?-1:1;
     const door=box(hinge,doorW-.018,height-.24,.055,woodLight,direction*(doorW-.018)/2,0,0,{fid:f.id});
     door.userData.doorLeaf=true;
     box(hinge,.055,.055,.045,metal,direction*(doorW-.15),0,.04,{fid:f.id});
     hinge.userData.doorHinge=true;
     hinge.userData.side=side;
     g.add(hinge);
   }
 }
 // Small toe-kick gives cabinets a built-in furniture finish.
 if(!isShelf&&!isBed)box(g,width-.1,.12,.06,dark,0,.19,depth/2+.015,{fid:f.id});
 }
 group.add(g);g.userData.fid=f.id;
 if(f.open)moveDoor(g,true);
}
function moveDoor(g,open){
 g.children.forEach(part=>{
   if(part.userData.doorHinge){
     const side=part.userData.side||0;
     part.rotation.y=open?(side?1.05:-1.05):0;
   }
   if(part.userData.drawer){
     const idx=part.userData.drawerIndex||0;
     const base=part.userData.closedZ??(part.position.z);
     part.position.z=open?base+.32+idx*.025:base;
   }
 });
}
function pick3d(e){if(!renderer||!group||!active)return;const rect=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-rect.left)/rect.width*2-1;pointer.y=-(e.clientY-rect.top)/rect.height*2+1;raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(group.children,true).find(h=>h.object.userData.fid);if(!hit)return;const f=furnitureList(active).find(x=>x.id===hit.object.userData.fid);if(f)toggleFurniture(f)}
$("#createRoomBtn")?.addEventListener("click",()=>templateDialog?.showModal());
$("#closeTemplateDialog")?.addEventListener("click",()=>templateDialog?.close());
document.querySelectorAll("[data-template]").forEach(b=>b.addEventListener("click",()=>createRoom(b.dataset.template)));
$("#addFurnitureBtn")?.addEventListener("click",addFurniture);
document.querySelectorAll("[data-room-mode]").forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.roomMode)));
picker?.addEventListener("change",()=>selectRoom(picker.value));
$("#roomPhotoInput")?.addEventListener("change",e=>{const files=[...e.target.files];if(files.length)$("#roomPhotoStatus").textContent=files.length+" photo(s) selected. AI room reconstruction will be added in a later stage; photos are not uploaded or analysed yet."});
migrate();arrangeLegacyRooms();renderPicker();renderSpaceCards();if(active){$("#roomTitle").textContent=roomName(active);render2d();renderContents()}else{render2d();renderContents()}setMode("2d");
