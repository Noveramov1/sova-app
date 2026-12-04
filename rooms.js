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
 const floorColor=isKitchen?"#c8c6bd":isBathroom?"#c5d0cd":isStore?"#858b89":isStudy?"#9b826a":isPantry?"#c6ad8c":"#b99f84";
 const wallColor=isKitchen?"#e5e2d9":isBathroom?"#dce7e4":isStore?"#b9c0be":isStudy?"#e8dfd1":isPantry?"#eee3d0":"#f1ece3";
 const trimColor=isBathroom?"#a9bfba":isKitchen?"#aaa99f":"#b9a58d";
 const floorMat=mat(floorColor,.88),wallMat=mat(wallColor,.94),trimMat=mat(trimColor,.72),dark=mat("#766858");
 const glass=new THREE.MeshPhysicalMaterial({color:"#b9d3d7",roughness:.12,metalness:.05,transparent:true,opacity:.48,transmission:.12});
 const brass=mat("#b99a62",.32,.65);
 // Full room shell, floor boards or tile grout, skirting and wall moulding.
 box(group,8,.2,7,floorMat,0,-.12,0);
 if(isBathroom||isKitchen){
   const grout=mat(isBathroom?"#9fb4b0":"#b0afa8");
   for(let x=-3.5;x<4;x+=.65)box(group,.014,.012,6.85,grout,x,-.012,0,{cast:false});
   for(let z=-3;z<3.5;z+=.65)box(group,7.85,.012,.014,grout,0,-.012,z,{cast:false});
 }else{
   const plank=mat(isStore?"#777f7d":isBedroom?"#aa896c":"#b79c7e");
   for(let z=-3.05;z<3.4;z+=.48){
     box(group,7.92,.014,.012,plank,0,-.012,z,{cast:false});
     for(let x=-3.2;x<3.5;x+=1.65)box(group,.012,.014,.47,plank,x,-.011,z+.23,{cast:false});
   }
 }
 box(group,8,3.5,.14,wallMat,0,1.62,-3.5,{cast:false});
 box(group,.14,3.5,7,wallMat,-4,1.62,0,{cast:false});
 box(group,8,.16,.2,trimMat,0,.08,-3.39,{cast:false});
 box(group,.2,.16,7,trimMat,-3.89,.08,0,{cast:false});
 // Subtle wall panelling and crown trim give the room scale and finish.
 box(group,8,.09,.19,trimMat,0,3.28,-3.39,{cast:false});
 box(group,.09,2.35,.025,trimMat,-3.72,1.45,-3.405,{cast:false});
 box(group,.09,2.35,.025,trimMat,3.72,1.45,-3.405,{cast:false});
 if(isBedroom){
   const rug=mat("#a98b78"),rugEdge=mat("#d8c7b4");
   box(group,3.15,.035,2.75,rug,.1,.005,.95,{cast:false});
   box(group,3.22,.018,2.82,rugEdge,.1,.026,.95,{cast:false});
   // Soft upholstered wall panel behind the head of the bed.
   box(group,2.65,1.35,.1,mat("#b8a18e"),0,1.05,-3.24,{cast:false});
   for(let x=-1.1;x<=1.1;x+=.55)box(group,.018,1.2,.012,mat("#d2c0ae"),x,1.05,-3.18,{cast:false});
 }else if(isKitchen){
   const counter=mat("#aaa99f",.48),top=mat("#e7e4dc",.3),steel=mat("#9ba8aa",.22,.65),backsplash=mat("#d2d4cf");
   box(group,3.35,1.0,.72,counter,-1.65,.5,-2.72,{cast:false});
   box(group,3.42,.09,.8,top,-1.65,1.045,-2.72,{cast:false});
   box(group,3.35,.72,.035,backsplash,-1.65,1.48,-3.39,{cast:false});
   // Recessed sink and curved-looking faucet made from low-poly metal parts.
   box(group,.78,.025,.48,steel,-1.75,1.095,-2.72,{cast:false});
   cyl(group,.035,.035,.3,steel,-1.35,1.24,-2.94,{cast:false});
   cyl(group,.035,.035,.28,steel,-1.48,1.36,-2.94,{cast:false}).rotation.z=Math.PI/2;
   box(group,1.15,.92,.72,counter,1.65,.46,-2.72,{cast:false});
   box(group,1.22,.09,.8,top,1.65,.965,-2.72,{cast:false});
   // Hob with four subtle burner rings.
   for(const x of [1.38,1.9])for(const z of [-2.9,-2.55])cyl(group,.105,.105,.018,dark,x,1.02,z,{cast:false});
 }else if(isPantry){
   const base=mat("#c6ad8c"),edge=mat("#8c7358");
   box(group,3.2,.08,.55,base,0,.18,-3.02,{cast:false});
   box(group,3.2,.08,.55,base,0,2.55,-3.02,{cast:false});
   for(const x of [-1.55,1.55])box(group,.07,2.4,.55,edge,x,1.35,-3.02,{cast:false});
 }else if(isStore){
   const frame=mat("#697579",.42,.45),floorMark=mat("#d9dfdc");
   // Clear central aisle and safety-yellow end markers.
   box(group,.035,.018,5.6,floorMark,0,-.005,.05,{cast:false});
   box(group,.08,2.45,.08,brass,-3.72,1.22,-2.7,{cast:false});
   box(group,.08,2.45,.08,brass,3.72,1.22,-2.7,{cast:false});
 }else if(isBathroom){
   const porcelain=mat("#f4f5f1",.2),chrome=mat("#aeb9ba",.2,.78),tile=mat("#c6d8d4");
   // Shower zone with glass screen on the left; vanity remains user-editable furniture.
   box(group,1.65,.07,1.75,tile,-2.85,.08,-2.15,{cast:false});
   box(group,.045,2.1,1.72,glass,-2.0,1.1,-2.15,{cast:false});
   cyl(group,.045,.045,.35,chrome,-3.25,2.55,-2.85,{cast:false});
   cyl(group,.035,.035,.5,chrome,-3.25,2.35,-2.85,{cast:false}).rotation.x=Math.PI/2;
   // Toilet silhouette: cistern, bowl and chrome flush detail.
   box(group,.58,.72,.2,porcelain,-.25,.43,-2.75,{cast:false});
   cyl(group,.32,.32,.48,porcelain,-.25,.27,-2.48,{cast:false});
   box(group,.66,.09,.72,mat("#e8ebe7"),-.25,.55,-2.4,{cast:false});
   box(group,.12,.08,.025,chrome,-.25,.82,-2.85,{cast:false});
   // Mirror above the vanity zone.
   box(group,1.35,1.15,.045,mat("#9db2b4",.12,.45),2.55,2.05,-3.39,{cast:false});
   box(group,1.48,1.28,.06,chrome,2.55,2.05,-3.43,{cast:false});
 }else if(isStudy){
   const trim=mat("#806b55"),lamp=mat("#b99a62",.32,.6);
   // Built-in wall shelves leave the desk and storage pieces movable.
   for(let y of [1.15,1.85,2.55]){
     box(group,1.75,.065,.42,trim,-2.75,y,-3.02,{cast:false});
     box(group,.055,.65,.42,trim,-3.55,y+.32,-3.02,{cast:false});
   }
   box(group,2.2,.025,.8,mat("#b99b7b"),1.2,.008,1.55,{cast:false});
 }else{
   // Neutral custom-room finish with a simple wall feature.
   box(group,2.4,.025,.025,trimColor?trimMat:dark,0,2.4,-3.39,{cast:false});
 }
 // Window with frame, sill and curtains, except in utility storage rooms.
 if(!isStore&&!isBathroom){
   const frame=mat("#776958"),curtain=mat(isBedroom?"#b7a08e":"#d4d0c7");
   box(group,2.05,1.45,.07,frame,-1.7,2.15,-3.37,{cast:false});
   box(group,1.82,1.22,.035,glass,-1.7,2.15,-3.315,{cast:false});
   box(group,.055,1.32,.05,trimMat,-1.7,2.15,-3.27,{cast:false});
   box(group,1.95,.055,.05,trimMat,-1.7,2.15,-3.27,{cast:false});
   for(const x of [-2.78,-.62]){
     box(group,.28,1.55,.09,curtain,x,2.15,-3.22,{cast:false});
     for(let k=0;k<3;k++)box(group,.035,1.48,.1,mat("#e3d8ca"),x-.09+k*.09,2.15,-3.16,{cast:false});
   }
   box(group,2.35,.09,.25,frame,-1.7,1.39,-3.2,{cast:false});
 }
 // Soft area fill plus room-type-specific warm/cool accents.
 const glow=new THREE.PointLight(isBathroom?0xdceeff:0xffe6c7,isBedroom?1.1:.7,9);
 glow.position.set(0,2.8,.4);group.add(glow);
 furnitureList(r).forEach((f,i)=>addFurniture3d(f,i));
 camera.position.set(8,6.2,10);camera.lookAt(0,1,0);
 $("#roomTitle").textContent=roomName(r);
}

function cyl(parent,rt,rb,h,material,x,y,z,opts={}){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,16),material);mesh.position.set(x,y,z);mesh.castShadow=opts.cast!==false;mesh.receiveShadow=true;if(opts.fid)mesh.userData.fid=opts.fid;parent.add(mesh);return mesh}
function addFurniture3d(f,i){
 const g=new THREE.Group();g.userData.fid=f.id;
 g.position.set(f.x??(-2+(i%3)*2),0,f.z??(-1+Math.floor(i/3)*1.7));
 const palette={
   Bedroom:["#80634f","#c5aa8e"],Kitchen:["#777e7b","#d8d5cc"],Pantry:["#987b5b","#d4bd9b"],
   Store:["#687478","#aeb6b4"],Bathroom:["#9daaa7","#e0ded5"],Study:["#725b47","#b99b7b"]
 };
 const finish=palette[active?.template]||palette[roomName(active)]||["#927a62","#c5ad91"];
 const wood=mat(finish[0],.58),woodLight=mat(finish[1],.5),inside=mat("#62574c"),metal=mat("#bba06c",.28,.72),dark=mat("#594b3d");
 const name=String(f.name||"").toLowerCase();
 const isBed=/^bed$|double bed|single bed|queen bed/.test(name);
 const isWardrobe=/wardrobe|closet/.test(name);
 const isShelf=/shelf|bookcase|rack|organis|shoe/.test(name);
 const isDrawer=/drawer|vanity/.test(name);
 const isBedside=/bedside/.test(name);
 const isDesk=/desk/.test(name);
 const isKitchenUnit=/kitchen|cupboard/.test(name);
 const isBathroomUnit=/vanity|wall cabinet/.test(name);
 const width=isBed?2.05:isBedside?.95:isDesk?1.55:isKitchenUnit?1.65:1.35;
 const height=isBed?.72:isShelf?1.85:isBedside?.72:isKitchenUnit?.98:1.65;
 const depth=isBed?2.65:isShelf?.48:isKitchenUnit?.72:.72;
 if(isBed){
   const frame=mat("#6f5543"),mattress=mat("#f0ece5",.92),duvet=mat("#b7a394",.94),pillow=mat("#fbf8f1",.95),leg=mat("#594638");
   for(const x of [-.88,.88])for(const z of [-1.18,1.18])box(g,.13,.28,.13,leg,x,.14,z,{fid:f.id});
   box(g,2.05,.38,2.62,frame,0,.42,0,{fid:f.id});
   box(g,1.98,.2,2.5,mattress,0,.69,.02,{fid:f.id});
   box(g,2.0,.13,1.65,duvet,0,.83,.42,{fid:f.id});
   box(g,2.0,.035,1.05,mat("#d8c9bd"),0,.91,.68,{fid:f.id});
   for(const x of [-.53,.53]){
     box(g,.82,.13,.48,pillow,x,.86,-.88,{fid:f.id});
     box(g,.72,.035,.39,mat("#e5ddd2"),x,.94,-.88,{fid:f.id});
   }
   box(g,2.15,1.0,.14,frame,0,.7,-1.34,{fid:f.id});
   box(g,2.0,.08,.06,mat("#9c8068"),0,1.22,-1.29,{fid:f.id});
   for(let side=0;side<2;side++){
     const front=box(g,.72,.24,.055,woodLight,side?.48:-.48,.31,1.34,{fid:f.id,drawer:true});
     front.userData.drawerIndex=side;front.userData.closedZ=front.position.z;
     box(g,.16,.035,.035,metal,side?.48:-.48,.31,1.38,{fid:f.id});
   }
 }else if(isBedside){
   const w=.95,h=.72,d=.68;
   box(g,w,h-.08,d,wood,0,h/2,0,{fid:f.id});
   box(g,w+.05,.07,d+.05,woodLight,0,h-.02,0,{fid:f.id});
   for(let j=0;j<2;j++){
     const y=.23+j*.25,front=box(g,w-.1,.2,.055,woodLight,0,y,d/2+.025,{fid:f.id,drawer:true});
     const handle=box(g,.14,.025,.035,metal,0,y,d/2+.06,{fid:f.id,drawer:true});
     front.userData.drawerIndex=j;handle.userData.drawerIndex=j;front.userData.closedZ=front.position.z;handle.userData.closedZ=handle.position.z;
   }
   box(g,.34,.035,.3,mat("#e8e2d8"),0,h+.035,0,{fid:f.id});
   cyl(g,.035,.035,.25,metal,0,h+.17,0,{fid:f.id});
   cyl(g,.14,.14,.035,mat("#e4d5bd"),0,h+.31,0,{fid:f.id});
 }else if(isDesk){
   const top=mat("#b58e67"),leg=mat("#634c3a"),screen=mat("#202a30",.25,.25),display=mat("#91aeb2",.25,.12);
   for(const x of [-.66,.66])for(const z of [-.27,.27])box(g,.075,.74,.075,leg,x,.37,z,{fid:f.id});
   box(g,1.62,.12,.82,top,0,.78,0,{fid:f.id});
   box(g,.88,.54,.065,dark,0,1.12,-.25,{fid:f.id});
   box(g,.78,.43,.025,screen,0,1.12,-.205,{fid:f.id});
   box(g,.7,.35,.012,display,0,1.12,-.185,{fid:f.id});
   box(g,.12,.16,.12,metal,0,.91,-.25,{fid:f.id});
   box(g,.58,.035,.22,mat("#ddd8cf"),0,.87,.22,{fid:f.id});
   for(let k=0;k<5;k++)box(g,.035,.012,.13,metal,-.22+k*.11,.895,.22,{fid:f.id});
   // Simple upholstered desk chair, tucked under the front edge.
   const chair=mat("#777d7c");
   box(g,.58,.12,.55,dark,0,.43,.95,{fid:f.id});
   box(g,.58,.62,.12,chair,0,.78,1.18,{fid:f.id});
   cyl(g,.055,.055,.42,metal,0,.22,.95,{fid:f.id});
   for(let a=0;a<4;a++){const angle=a*Math.PI/2;box(g,.48,.045,.055,dark,Math.cos(angle)*.22,.035,.95+Math.sin(angle)*.22,{fid:f.id})}
 }else if(isWardrobe){
   const w=1.5,h=2.05,d=.72;
   box(g,w,h,d,wood,0,h/2,0,{fid:f.id});
   box(g,w-.1,h-.12,.035,inside,0,h/2,-d/2+.025,{fid:f.id});
   box(g,w-.16,.06,d-.12,woodLight,0,1.02,0,{fid:f.id});
   cyl(g,.035,.035,w-.22,metal,0,1.72,-.02,{fid:f.id}).rotation.z=Math.PI/2;
   // Empty hangers and folded-shelf divisions make the wardrobe legible without inventing belongings.
   for(let x of [-.42,-.14,.14,.42]){
     const hanger=mat("#c4b28e",.35,.55);
     box(g,.018,.34,.018,hanger,x,1.45,0,{fid:f.id});
     box(g,.22,.018,.018,hanger,x,1.28,0,{fid:f.id});
   }
   const doorW=.72;
   for(let side=0;side<2;side++){
     const hinge=new THREE.Group();hinge.position.set(side?.73:-.73,1.04,d/2+.025);hinge.userData.fid=f.id;hinge.userData.doorHinge=true;hinge.userData.side=side;
     const dir=side?-1:1;
     box(hinge,doorW-.02,1.98,.055,woodLight,dir*(doorW-.02)/2,0,0,{fid:f.id});
     box(hinge,.035,.16,.05,metal,dir*(doorW-.13),0,.045,{fid:f.id});
     g.add(hinge);
   }
 }else if(isBedside){
   const w=.95,h=.72,d=.68;
   box(g,w,h-.08,d,wood,0,h/2,0,{fid:f.id});
   box(g,w+.05,.07,d+.05,woodLight,0,h-.02,0,{fid:f.id});
   for(let j=0;j<2;j++){
     const y=.23+j*.25,front=box(g,w-.1,.2,.055,woodLight,0,y,d/2+.025,{fid:f.id,drawer:true});
     const handle=box(g,.14,.025,.035,metal,0,y,d/2+.06,{fid:f.id,drawer:true});
     front.userData.drawerIndex=j;handle.userData.drawerIndex=j;front.userData.closedZ=front.position.z;handle.userData.closedZ=handle.position.z;
   }
   box(g,.34,.035,.3,mat("#e8e2d8"),0,h+.035,0,{fid:f.id});
   cyl(g,.035,.035,.25,metal,0,h+.17,0,{fid:f.id});
   cyl(g,.14,.14,.035,mat("#e4d5bd"),0,h+.31,0,{fid:f.id});
 }else if(isDesk===false&&isShelf){
   const levels=/shoe/.test(name)?3:4;
   const uprights=mat(finish[0]),board=mat(finish[1]);
   for(const x of [-.62,.62])box(g,.065,1.84,.42,uprights,x,.94,0,{fid:f.id});
   for(let j=0;j<=levels;j++){
     const y=.12+j*(1.72/levels);
     box(g,1.3,.065,.48,board,0,y,0,{fid:f.id});
     box(g,1.31,.025,.49,mat("#e0d1bd"),0,y+.04,0,{fid:f.id});
   }
   // Small brass shelf brackets and a finished top cap.
   for(const x of [-.55,.55])for(let j=1;j<levels;j++)box(g,.035,.11,.035,metal,x,.12+j*(1.72/levels),.22,{fid:f.id});
 }else if(isKitchenUnit||isBathroomUnit||isDrawer){
   const w=width,h=height,d=depth;
   box(g,w,h-.12,d,wood,0,(h-.12)/2+.04,0,{fid:f.id});
   box(g,w+.06,.09,d+.06,woodLight,0,h-.015,0,{fid:f.id});
   if(isKitchenUnit&&!isDrawer){
     box(g,w-.12,.045,d-.1,mat("#e7e4dc",.28),0,h+.04,0,{fid:f.id});
     // Cabinet doors and inset panels.
     for(let side=0;side<2;side++){
       const x=side?(w*.25):-(w*.25);
       box(g,w*.46,h*.78,.045,woodLight,x,h*.48,d/2+.035,{fid:f.id});
       box(g,.035,.12,.045,metal,side?w*.42:-w*.42,h*.48,d/2+.07,{fid:f.id});
     }
   }else{
     const count=isDrawer?3:2,drawerH=(h-.2)/count;
     for(let j=0;j<count;j++){
       const y=.14+drawerH*(j+.5),front=box(g,w-.12,drawerH-.035,.055,woodLight,0,y,d/2+.025,{fid:f.id,drawer:true});
       const handle=box(g,.2,.03,.045,metal,0,y,d/2+.065,{fid:f.id,drawer:true});
       front.userData.drawerIndex=j;handle.userData.drawerIndex=j;front.userData.closedZ=front.position.z;handle.userData.closedZ=handle.position.z;
     }
     if(isBathroomUnit){
       cyl(g,.22,.22,.12,mat("#f2f2ec",.18),0,h+.07,0,{fid:f.id});
       cyl(g,.025,.025,.24,metal,0,h+.2,-.1,{fid:f.id});
       box(g,1.25,.8,.045,mat("#9fb3b4",.15,.4),0,h+.58,-.38,{fid:f.id});
     }
   }
 }else{
   const w=width,h=height,d=depth;
   box(g,w,h-.16,d,wood,0,.16+(h-.16)/2,0,{fid:f.id});
   box(g,w+.07,.075,d+.07,woodLight,0,h-.02,0,{fid:f.id});
   box(g,w-.12,h-.26,.025,inside,0,h/2,-d/2+.018,{fid:f.id});
   for(let j=1;j<=2;j++)box(g,w-.16,.045,d-.1,woodLight,0,.18+j*(h-.35)/3,0,{fid:f.id});
   const doorW=(w-.1)/2;
   for(let side=0;side<2;side++){
     const hinge=new THREE.Group();hinge.position.set(side?w/2-.025:-w/2+.025,h/2,d/2+.025);hinge.userData.fid=f.id;hinge.userData.doorHinge=true;hinge.userData.side=side;
     const dir=side?-1:1;
     box(hinge,doorW-.018,h-.24,.055,woodLight,dir*(doorW-.018)/2,0,0,{fid:f.id});
     box(hinge,.045,.13,.045,metal,dir*(doorW-.14),0,.045,{fid:f.id});
     g.add(hinge);
   }
 }
 // Finished plinth and subtle side trim.
 if(!isBed&&!isDesk&&!isWardrobe&&!isShelf)box(g,width-.1,.1,.06,dark,0,.12,depth/2+.015,{fid:f.id});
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
