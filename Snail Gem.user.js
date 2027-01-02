// ==UserScript==
// @name         Snail Gem
// @namespace    Snail Gem
// @author       0_"
// @version      1.6.0
// @description  샤드·크리스탈 자동 보충, 변이별 3×3 모으기와 원상복구, 작물 심기·화분 담기·옮겨심기·파괴, Anti-AFK
// @match        https://1227719606223765687.discordsays.com/*
// @match        https://magiccircle.gg/r/*
// @match        https://magicgarden.gg/r/*
// @match        https://starweaver.org/r/*
// @run-at       document-start
// @inject-into  page
// @grant        unsafeWindow
// @grant        GM_info
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @updateURL    https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Gem.user.js
// @downloadURL  https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Gem.user.js
// ==/UserScript==

(function () {
  'use strict';
  const VERSION=(typeof GM_info!=='undefined' && GM_info?.script?.version) || '1.6.0';
  const clone = value => JSON.parse(JSON.stringify(value));
  const finite = Number.isFinite;
  const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const FIELDS = {Seed:'species', Egg:'eggId', Tool:'toolId', Decor:'decorId'};
  const itemId = i => i[FIELDS[i.itemType]];
  const TYPES = ['RainWard','SnowWard','ThunderWard','Hunger','XP','Strength'];
  const limit = kind => kind.endsWith('Ward') ? 4 : 1;
  const name = kind => kind.replace('Ward',' Ward');
  const FRESH = 14400, REFILL_AT = 60, MANUAL_BELOW = 8*3600, MAX_ACTIVE = 43200;
  const API = 'https://mg-api.ariedam.fr/assets/sprites/';
  const sprite = (group,id) => API+group+'/'+encodeURIComponent(id)+'.png?v=2531';
  const shardSprite = kind => sprite('items',kind+(limit(kind)===1?'CrystalShard':'Shard'));
  const seedNames = {
    PurpleDaisy:'Daisy',FourLeafClover:'Clover',SnowdropDouble:'Snowdrop',OrangeTulip:'Tulip',
    VariegatedCattail:'Cattail',PineTree:'Pinecone',Embercrown:'Emberbloom',
    ThunderCelestialShroomPlant:'ThunderCelestial',Witchfire:'Mushroom',ScrubFirDecorated:'ScrubFir',VelvetEnoki:'Enoki'
  };

  // Gardens layer (map-data-C7N7P73U), in userSlot order. a/b/c = Dirt A/B/C,
  // d/e/f = WoodPlatform A/B/mirrored A. Separate local indices for both layers.
  const SURFACES = [
    "edefedeedeeedefedeedeeeebcbccabcacebbcccbcbabedcabbacbaabdcbcbbaaccadecaaaaccbcafaaabccbacbeeabcaaaabccecaabbbabcbedcbaaabcbabebcaaacabacdeaccabcabaaebcbbcaabbcfeaabaccbaaadaabcccacaceebaaacbcaccecccbcaacabedbccabaabaafbccaccbbbbdfaaabcccccbdcacccbbbaceeedefededeeeedefedeedee",
    "eeedefedeefeeedeeededefebcaacaaabbdabbbcbabbbedcabbcbabcceacbaabbaacdeacccaaaacaeaacaccaacbedccabcbcbaafaacacbbbcbdeccabcbabbbdbaabcaabacfeaaababaaccecccbaaacbaedbaacccbacbebcaaaaccacdecbcbcaccbcdacabbbcbbbedacacbaacbaecabcabbbcbffccbcbacabaeabbcbaabbceeeedefedeeeedeefedeedde",
    "edeedefedeeeedefedeedeeeccacbaccacdbcabbbabbbfeaaaaabbabcfaccbacbbbcddaaccaccaabebbcbcaacbbeeaabbcbcccbeccaccbbbabeecaacacbacbdbccccbbccbddacbbbcbaaceabaaacaabaefaacbbccccbdacbacacacbeeaaaabbacabecaaccacccbeeabacaacbcafbcbcababcaddcaacbbbcabdbccbabbacafefeedeeededeeedefedeede",
    "eedefedeedeeedeeefedeedfcbcbaacaacdbbaabacacaeeabcacbabacfcaabccbacbedcacabbbacaebccbaabbbcfeabbbcaaaaaecccbaacbaaedbbacabcccbecaaccabcbcdebbcaccbabadcaaaacccccfeaccccbcaacebacccccaaceecabaabacaaecccbccbccbedbbbbcacbaadbbaccccbcbdfaaabacacbceacbaccbbaaeeedeedefedeeedeeeededee",
    "eeeeededeefeeefededeefedabbacabcaadbbbcbabbaceecbccbaaacbfababaababadeacabaaaccaecbccaacbcaedcbabbbbabaebcaababcaaefacccacccabebaacaabcbafebabcacabbbdbbacbaaacbdeaaabccbaaaebcccaaaaacedabbcaacbacebacbbbcacceeabcaaaacabdbbbabbccaadebbaacaacccebabaaaaaaaefeedefedeedeedeedeedeef",
    "efedeeededeeedeefededefecbbbcabcbaeabaaccbcbbedbacbabaaaadcaaabbababdebccaacbcbbebaaacbbacceecbacbaacbcebaaabababbdecacccabacaebabbabcaaaedaacabbbacbdbbcaabcbabeebbbcbacaabeaabcabbcacdfabcbacbbacebbbccbaabcfdbaabacbaaadaaacbbbcbceebccacacaaafbcbaaccbbbeeeefedeedefeedeeedefede"
];
  const cells = new Map();
  for(let y=0,d=0,w=0; y<12; y++) for(let x=0;x<23;x++){
    const walk = y===0 || y===11 || x%11===0;
    const index = walk?w++:d++, key = (walk?'W':'D')+index;
    cells.set(key,{key,x,y,index,offset:y*23+x,walk,
      label:walk?'발판 '+(index+1):(x<11?'왼쪽 ':'오른쪽 ')+y+'행 '+(x%11)+'열',
      field:walk?'boardwalkTileObjects':'tileObjects',
      tileType:walk?'Boardwalk':'Dirt'});
  }
  // Standalone copies of the state, identity and bag helpers from Original Snail.
  function applyPatches(root, patches) {
    const parts = path => {
      if (path === '') return [];
      if (typeof path !== 'string' || !path.startsWith('/')) throw Error('상태 경로 오류');
      const keys = path.slice(1).split('/').map(s => s.replace(/~1/g,'/').replace(/~0/g,'~'));
      if (keys.some(k => ['__proto__','constructor','prototype'].includes(k))) throw Error('상태 경로 오류');
      return keys;
    };
    const get = path => parts(path).reduce((v,k) => v?.[k], root);
    const put = (path, value, op) => {
      const keys = parts(path);
      if (!keys.length) { root = op === 'remove' ? null : value; return; }
      const key = keys.pop(), parent = keys.reduce((v,k) => v?.[k], root);
      if (!parent || typeof parent !== 'object') throw Error('상태 동기화 경로가 없습니다.');
      if (Array.isArray(parent)) {
        const index = key === '-' ? parent.length : Number(key);
        if (!Number.isInteger(index) || index < 0 || index > parent.length || (op !== 'add' && index === parent.length)) throw Error('상태 배열 범위 오류');
        if (op === 'add') parent.splice(index,0,value);
        else if (op === 'remove') parent.splice(index,1);
        else parent[index] = value;
      } else if (op === 'remove') delete parent[key];
      else parent[key] = value;
    };
    for (const p of patches) {
      if (p.op === 'test') { if (JSON.stringify(get(p.path)) !== JSON.stringify(p.value)) throw Error('상태 검증 실패'); }
      else if (p.op === 'copy' || p.op === 'move') {
        const value = clone(get(p.from));
        if (p.op === 'move') put(p.from,null,'remove');
        put(p.path,value,'add');
      } else if (['add','replace','remove'].includes(p.op)) put(p.path,p.value,p.op);
      else throw Error('지원하지 않는 상태 변경입니다.');
    }
    return root;
  }
  function mySlot(root, selfId) {
    const slots = root?.child?.data?.userSlots;
    if (!selfId || !Array.isArray(slots)) return null;
    const ids=source=>[source,source?.data].filter(Boolean).flatMap(o=>['userId','id','discordUserId','databaseUserId','playerId']
      .map(key=>o[key]).filter(v=>typeof v==='string'&&v.trim() || finite(v)).map(String));
    const direct=slots.filter(s=>s && ids(s).includes(String(selfId)));
    if(direct.length)return direct.length===1?direct[0]:null;
    const player=root.data?.players?.find(p=>String(p?.id)===String(selfId));
    const accounts=new Set(ids(player).filter(id=>id!==String(selfId) && !id.startsWith('p_')));
    const matches=slots.filter(s=>s && ids(s).some(id=>accounts.has(id)));
    return matches.length===1?matches[0]:null;
  }
  function accountKey(root,selfId) {
    const player=root?.data?.players?.find(p=>String(p?.id)===String(selfId)),slot=mySlot(root,selfId);
    for(const key of ['databaseUserId','discordUserId','userId'])for(const obj of [player,player?.data,slot,slot?.data]) {
      const id=obj?.[key];if((typeof id==='string' && id || finite(id)) && !String(id).startsWith('p_'))return String(id);
    }
    return '';
  }
  function inventoryPins(inventory) {
    const seen=new Set(),items=inventory?.items || [];
    return (Array.isArray(inventory?.toolRing)?inventory.toolRing:[]).filter(pin=>{
      if(!pin || typeof pin.id!=='string' || !['Seed','Egg','Tool','Decor','Produce','Plant','Pet'].includes(pin.itemType))return false;
      const key=`${pin.itemType}:${pin.id}`;
      if(seen.has(key))return false;
      if(!FIELDS[pin.itemType] && !items.some(i=>i?.id===pin.id && i.itemType===pin.itemType))return false;
      seen.add(key);return true;
    }).slice(0,5);
  }
  const inventoryBagCount=inventory=>{
    const pins=new Set(inventoryPins(inventory).map(pin=>`${pin.itemType}:${pin.id}`));
    return (inventory?.items || []).filter(i=>i && !pins.has(`${i.itemType}:${FIELDS[i.itemType]?itemId(i):i.id}`)).length;
  };

  function settings(raw) {
    const plan={};
    for(const [key,kind] of Object.entries(raw?.plan||{}))
      if(cells.has(key)&&TYPES.includes(kind))plan[key]=kind;
    return {auto:raw?.auto!==false,storage:raw?.storage!==false,locked:raw?.locked===true,
      collectOnRemove:raw?.collectOnRemove===true,antiAfk:raw?.antiAfk===true,plan};
  }
  const tileAt=(data,c)=>data?.garden?.[c.field]?.[c.index];
  function activeCounts(data) {
    const counts = Object.fromEntries(TYPES.map(t=>[t,0]));
    for(const map of [data.garden.tileObjects,data.garden.boardwalkTileObjects])
      for(const t of Object.values(map||{}))
        if(t?.objectType==='crystal' && TYPES.includes(t.crystalType) && t.remainingActiveSeconds!==0)
          counts[t.crystalType]++;
    return counts;
  }
  const refillWindow=s=>Number.isInteger(s) && s>=0 && s<=REFILL_AT;
  // A recovered shard may have only a few seconds. Do not spend another on
  // the same countdown just because the first refill still ended below a minute.
  const shortRefills=new Map();
  function due(c,t,kind,manual=false){
    if(t?.objectType!=='crystal'||t.crystalType!==kind)return false;
    const seconds=t.remainingActiveSeconds;
    if(manual)return Number.isInteger(seconds) && seconds>=0 && seconds<MANUAL_BELOW;
    return refillWindow(seconds) && (seconds===0 || shortRefills.get(c.key)!==kind);
  }
  function target(data,c,kind,counts=activeCounts(data),manual=false) {
    if(!data.garden[c.field])return '동기화 대기';
    const t=tileAt(data,c);
    if(t!=null) {
      if(t.objectType!=='crystal')return '사용 중인 칸';
      if(t.crystalType!==kind)return '다른 크리스탈';
      if(!due(c,t,kind,manual))return '설치됨';
      // Adding time to an active crystal uses no additional garden slot.
      if(t.remainingActiveSeconds>0)return '';
    }
    return counts[kind]>=limit(kind)?'설치 한도':'';
  }
  const shack=inv=>inv.storages?.find(s=>(s?.decorId||s?.id)==='ToolShack')?.items||[];
  function sources(inv,kind) {
    const all=[];
    for(const stored of [false,true]){
      const seen=new Set();
      for(const item of stored?shack(inv):inv.items){
        if(!item || (item.itemType!=='Tool' && (!stored || item.itemType)) || item.toolId!==kind+'Shard')continue;
        const used=own(item,'remainingActiveSeconds'), key=used?item.id:item.toolId;
        const seconds=used?item.remainingActiveSeconds:FRESH, quantity=used?1:item.quantity??1;
        if(typeof key!=='string'||!key||seen.has(key))continue;
        seen.add(key); // The game addresses the first fresh stack by toolId.
        if(!Number.isInteger(seconds)||seconds<=0||seconds>MAX_ACTIVE||!Number.isInteger(quantity)||quantity<=0)continue;
        const lock=[key,item.id].find(id=>id && inv.favoritedItemIds?.includes(id));
        const unknown=!Array.isArray(inv.favoritedItemIds)||(!lock && !!(item.locked||item.isLocked||item.favorited));
        all.push({stored,used,key,seconds,quantity,lock,unknown,
          ref:used?{itemType:'Tool',itemId:key}:{itemType:'Tool',toolId:key}});
      }
    }
    return all;
  }
  function choose(inv,kind,opt) {
    const stock=sources(inv,kind).filter(s=>!s.stored||opt.storage);
    const free=inventoryBagCount(inv)<100;
    const allowed=stock.filter(s=>!s.unknown && (!s.lock||opt.locked));
    const usable=allowed.filter(s=>!s.stored||free||stock.some(i=>!i.stored && i.key===s.key));
    // Prefer unlocked stock, then new 4h shards, then inventory over storage.
    usable.sort((a,b)=>!!a.lock-!!b.lock || a.used-b.used || a.stored-b.stored || b.seconds-a.seconds);
    if(usable.length)return {source:usable[0]};
    return {reason:allowed.length?'가방 가득 참':stock.some(i=>i.unknown)?'잠금 확인 대기':
      stock.length?'잠긴 도구':!opt.storage && sources(inv,kind).some(s=>s.stored)?'보관함 사용 꺼짐':'재고 없음'};
  }
  function placement(c,kind,source,data,manual=false) {
    if(target(data,c,kind,undefined,manual))throw Error('설치할 칸이 바뀌었습니다.');
    const t=tileAt(data,c);
    return {type:'PlaceCrystal',tileType:c.tileType,localTileIndex:c.index,item:source.ref,
      intent:t?{type:'merge',mergeGainSeconds:Math.min(source.seconds,MAX_ACTIVE-t.remainingActiveSeconds)}:{type:'place'}};
  }
  // Both beds use local 20-column dirt indices, even after a room change.
  const dirt=i=>cells.get('D'+i);
  const plantStamp=t=>t && (t.objectType==='plant'||t.itemType==='Plant') &&
    typeof t.species==='string' && finite(t.plantedAt) && Array.isArray(t.slots)?
    JSON.stringify([t.species,t.plantedAt]):'';
  const mutationsOf=t=>[...new Set((Array.isArray(t?.slots)?t.slots:[]).flatMap(s=>
    Array.isArray(s?.mutations)?s.mutations.filter(id=>typeof id==='string'&&id):[]))];
  // Weather colors from the game's mutation catalog. Gold and Rainbow are growth mutations.
  const weatherColors=new Map(Object.entries({
    Wet:'#5fffff',Chilled:'#b4e6ff',Frozen:'#b9c8ff',Thunderstruck:'#fff700',
    Dawnlit:'#f59be1',Ambershine:'#ffb478',Dawncharged:'#c896ff',
    Ambercharged:'#fa8c4b',Thundercharged:'#70f6cb',
    Amberlit:'#ffb478',Dawnbound:'#c896ff',Amberbound:'#fa8c4b'
  }));
  function weatherFill(ids,selected){
    const id=weatherColors.has(selected)&&ids.includes(selected)?selected:ids.find(id=>weatherColors.has(id));
    return weatherColors.get(id)||'';
  }
  const quantity=i=>i?Math.max(0,Number.isInteger(i.quantity)?i.quantity:1):0;
  const isPot=i=>i?.itemType==='Tool'&&i.toolId==='PlanterPot';
  const pots=inv=>inv.items.reduce((n,i)=>n+(isPot(i)?quantity(i):0),0);
  const lockedItem=(inv,item)=>!Array.isArray(inv.favoritedItemIds)||item.locked||item.isLocked||item.favorited||
    [item.id,itemId(item)].some(id=>id&&inv.favoritedItemIds.includes(id));
  function usablePots(inv){
    // The game consumes stacks in order. Never count past a locked stack.
    let available=0;
    for(const item of inv.items){
      if(!isPot(item)||!quantity(item))continue;
      if(lockedItem(inv,item)){
        if(!available)throw Error('가방에서 화분 잠금을 확인하세요.');
        break;
      }
      available+=quantity(item);
    }
    if(!available)throw Error('가방에 화분(Planter Pot)이 필요합니다.');
    const capacity=Number(inv.capacitySlots??inv.maxSlots??100);
    if(!Number.isSafeInteger(capacity)||inventoryBagCount(inv)>=capacity)throw Error('가방에 빈칸 한 칸이 필요합니다.');
    return available;
  }

  // JH_Manager wolfLayout: clamp the centre within each bed, then fill
  // non-overlapping squares in order, starting at the selected location.
  function centreOf(i){
    const inner=n=>Math.max(1,Math.min(8,n));
    return inner(Math.floor(i/20))*20+(i%20>=10?10:0)+inner(i%10);
  }
  const includesCrop=(selection,t)=>!selection?.size||selection.has(t?.species);
  function layout(tiles,plan,mutation,anchor,selection){
    const targets=new Map(),zones=[],covered=new Set(),open=[],candidates=[];
    const first=centreOf(anchor),origin=dirt(first);
    const rank=i=>(dirt(i).x-origin.x)**2+(dirt(i).y-origin.y)**2;
    for(let i=0;i<200;i++){
      const t=tiles[i],stamp=plantStamp(t);
      if(stamp&&!plan['D'+i]&&includesCrop(selection,t)&&mutationsOf(t).includes(mutation))
        targets.set(i,{slot:i,stamp});
    }
    if(targets.size)for(let i=0;i<200;i++){
      if(centreOf(i)!==i)continue;
      const square=[-21,-20,-19,-1,0,1,19,20,21].map(d=>i+d);
      const free=square.filter(k=>tiles[k]==null&&!plan['D'+k]);
      const existing=square.filter(k=>targets.has(k));
      const capacity=free.length+existing.length;
      if(capacity)candidates.push({i,square,free,existing,capacity});
    }
    candidates.sort((a,b)=>Number(b.i===first)-Number(a.i===first)||b.capacity-a.capacity||rank(a.i)-rank(b.i)||a.i-b.i);
    const staying=new Set();
    let remaining=targets.size;
    for(const z of candidates){
      if(!remaining)break;
      if(z.square.some(i=>covered.has(i)))continue;
      zones.push(z.i);
      z.square.forEach(i=>covered.add(i));
      const distance=i=>Math.abs(dirt(i).x-dirt(z.i).x)+Math.abs(dirt(i).y-dirt(z.i).y);
      const nearest=(a,b)=>distance(a)-distance(b)||a-b;
      // Only keep as many existing plants as this square needs. Surplus plants
      // in the last square can fill earlier holes without reusing any source tile.
      const needed=Math.min(remaining,z.capacity);
      const keep=z.existing.sort(nearest).slice(0,needed);
      keep.forEach(i=>staying.add(i));
      open.push(...z.free.sort(nearest).slice(0,needed-keep.length));
      remaining-=needed;
    }
    const sources=[...targets.values()].filter(t=>!staying.has(t.slot))
      .sort((a,b)=>rank(b.slot)-rank(a.slot)||a.slot-b.slot);
    const moves=sources.slice(0,open.length).map((t,i)=>({...t,dest:open[i]}));
    return {moves,zones,covered,count:targets.size,unplaced:remaining};
  }

  if(typeof module!=='undefined' && module.exports && typeof window==='undefined'){
    module.exports={cells,SURFACES,choose,placement,settings,target,sources,activeCounts,mySlot,layout,mutationsOf,usablePots};return;
  }

  const page=typeof unsafeWindow==='undefined'?window:unsafeWindow;
  if(page.__snailGemInstalled)return;
  page.__snailGemInstalled=true;
  const PREFIX='snail-gem.v1.';
  const read=(key,defaultValue=null)=>GM_getValue(PREFIX+key,defaultValue);
  const write=(key,value)=>GM_setValue(PREFIX+key,value);
  let config=settings(), account='', slot=-1, data=null, epoch=0, changes=0;
  let root=null, self='', socket=null, pending=null, busy=false, paused=false;
  let status='게임 연결 대기 · 설치 후 게임 페이지를 새로고침하세요.';
  const sessions=new WeakMap();
  const connected=()=>data && socket?.readyState===1 && account;
  const profile=()=> 'account.'+account;
  const watched=new Set();
  let needsRestore=false, mapDirty=true;

  // Based on Arie's Mod 4.0.3 Anti-AFK. Catch minimize/restore at window
  // capture before the game registers its document-level session recovery.
  function backgroundController(){
    const doc=page.document;
    let active=false, away=false, leaving=false, heartbeat=null, ping=null;
    let current, sequence=-1, audio=null, oscillator=null, sending=false;
    const properties=[];
    const point=p=>Number.isInteger(p?.x)&&Number.isInteger(p?.y)?{x:p.x,y:p.y}:null;
    function forget(){current=undefined;sequence=-1;}
    function movement(m){
      if(m.type==='QuinoaMovementSnapshot'){
        const player=m.players?.[self];
        current=point(player?.tile);sequence=Number(player?.lastSeq)||0;
      }else if(m.type==='QuinoaMovementBatch'){
        if(Array.isArray(m.segments))for(const step of m.segments){
          if(step?.playerId!==self || !Number.isInteger(step.seq) || step.seq<=sequence)continue;
          current=point(step.to);sequence=step.seq;
        }
        if(Array.isArray(m.removedPlayers) && m.removedPlayers.some(p=>p?.playerId===self))current=null;
      }
    }
    function sent(m){
      // Our own fallback ping must not pin the last server slot coordinates.
      if(sending || m?.scopePath?.at?.(-1)!=='Quinoa')return;
      if(m.type==='PlayerPosition')current=point(m.position);
      else if(m.type==='Teleport')current=null; // Wait for the new server position.
    }
    function liveRoom(){
      const live=page.MagicCircle_RoomConnection?.currentWebSocket;
      return active && connected() && (!live || live===socket);
    }
    const canPing=()=>away && liveRoom();
    function sendPosition(){
      if(!canPing())return;
      const mine=mySlot(root,self);
      if(!mine || mine.data!==data)return;
      const position=current===undefined?point(mine.position??data.position):current;
      if(!position)return;
      // Flat game message only. No local position write or command sequence.
      try{
        sending=true;
        socket.send(JSON.stringify({scopePath:['Room','Quinoa'],type:'PlayerPosition',position}));
      }catch{/* Connection changes are handled by the room listener. */}
      finally{sending=false;}
    }
    function pulse(){
      if(!canPing())return;
      const canvas=doc.querySelector('canvas')||doc.body;
      canvas?.dispatchEvent(new page.MouseEvent('mousemove',{bubbles:true,clientX:1,clientY:1}));
    }
    function closeAudio(){
      try{oscillator?.stop();}catch{}
      try{audio?.close()?.catch(()=>{});}catch{}
      oscillator=audio=null;
    }
    function audioState(){
      if(!active || audio?.state==='running')return;
      try{
        if(!audio || audio.state==='closed'){
          const Context=page.AudioContext||page.webkitAudioContext;
          if(!Context)return;
          audio=new Context({latencyHint:'interactive'});
          const gain=audio.createGain();
          gain.gain.value=0.00001;
          oscillator=audio.createOscillator();oscillator.frequency.value=1;
          oscillator.connect(gain).connect(audio.destination);oscillator.start();
        }
        // Start while the game is still visible. A minimized browser may
        // refuse to start a suspended context until the next user gesture.
        if(audio.state!=='running')audio.resume().catch(()=>{});
      }catch{closeAudio();}
    }
    function setAway(value){
      if(value===away)return;
      away=value;
      if(away){
        heartbeat=page.setInterval(pulse,25000);
        ping=page.setInterval(sendPosition,60000);
      }else{
        page.clearInterval(heartbeat);page.clearInterval(ping);
        heartbeat=ping=null;
      }
    }
    // Shadow only this document's properties, and restore only our own
    // descriptors. Do not modify Document.prototype or block form blur.
    let realHidden,realFocus;
    function observe(event){
      if(!liveRoom())return;
      // Leave input, chat, popup and other element-level focus events alone.
      if(event && event.target!==page && event.target!==window && event.target!==doc && event.target!==document)return;
      if(event)event.stopImmediatePropagation();
      const wasAway=away;
      setAway(event?.type==='blur'||event?.type==='freeze'||realHidden()||!realFocus());
      if(!away && wasAway){refresh();schedule();}
      if(event)audioState();
    }
    // Register at document-start, even if the saved account is loaded later.
    // Real pagehide/pageshow, socket loss and explicit navigation must pass.
    for(const type of ['visibilitychange','blur','focus','focusout','freeze','resume'])
      page.addEventListener(type,observe,true);
    function override(key,value){
      const old=Object.getOwnPropertyDescriptor(doc,key);
      const get=()=>value;
      try{
        Object.defineProperty(doc,key,{configurable:true,get});
        properties.push({key,old,get});
      }catch{/* The browser may disallow overriding a visibility property. */}
    }
    function sync(){
      const enabled=!!(config.antiAfk && connected() && !leaving);
      if(enabled===active)return;
      active=enabled;
      if(active){
        realFocus=doc.hasFocus.bind(doc);
        const getter=(Object.getOwnPropertyDescriptor(doc,'hidden')||
          Object.getOwnPropertyDescriptor(page.Document.prototype,'hidden'))?.get;
        realHidden=getter?getter.bind(doc):()=>false;
        override('hidden',false);override('visibilityState','visible');override('hasFocus',()=>true);
        page.addEventListener('pointerdown',audioState,true);
        page.addEventListener('keydown',audioState,true);
        observe();
        audioState();
      }else{
        page.removeEventListener('pointerdown',audioState,true);
        page.removeEventListener('keydown',audioState,true);
        setAway(false);closeAudio();
        for(const {key,old,get} of properties.splice(0)){
          if(Object.getOwnPropertyDescriptor(doc,key)?.get!==get)continue;
          if(old)Object.defineProperty(doc,key,old);else delete doc[key];
        }
      }
    }
    page.addEventListener('pagehide',()=>{leaving=true;sync();});
    page.addEventListener('pageshow',()=>{leaving=false;sync();});
    return {sync,forget,movement,sent};
  }
  const background=backgroundController();
  function identify(){
    const mine=mySlot(root,self);
    const next=mine?.data?.garden?.tileObjects && Array.isArray(mine.data.inventory?.items)?mine.data:null;
    const id=next?(accountKey(root,self)||String(self)):'';
    slot=next?root.child.data.userSlots.indexOf(mine):-1;
    data=next;
    mapDirty=true;
    if(id!==account){
      background.forget();
      shortRefills.clear();
      epoch++;
      pending?.fail('계정 연결이 변경되었습니다.');
      account=id;
      anchor=null;mutation='';selectedCrops.clear();dragCrop=null;
      destroySelection.clear();destroyable.clear();
      const scale=id?read('zoom.'+id,100):100;
      zoom=finite(scale)&&scale>=75&&scale<=180?scale:100;
      paused=false;
      closeDetail();
      config=id?settings(read(profile())):settings();
      background.sync();
      needsRestore=!!(id && read(journal()));
      status=id?'':'내 밭 동기화 대기';
      if(typeof GM_addValueChangeListener==='function' && id && !watched.has(id)){
        watched.add(id);
        GM_addValueChangeListener(PREFIX+profile(),(_key,_old,value,remote)=>{
          if(remote && account===id){config=settings(value);background.sync();changes++;mapDirty=true;closeDetail();refresh();schedule();}
        });
        GM_addValueChangeListener(PREFIX+journalKey(),(_key,_old,_value,remote)=>{
          if(remote&&account===id){mapDirty=true;refresh();}
        });
      }
    }
  }
  function reset(reason){
    epoch++;pending?.fail(reason);
    data=null;root=null;slot=-1;account='';socket=null;
    config=settings();background.forget();background.sync();status=reason;closeDetail();refresh();
  }
  function receive(ws,m,session){
    if(m.type==='Welcome' && Array.isArray(m.fullState?.child?.data?.userSlots) && m.selfPlayerId){
      reset('게임 연결 확인 중');
      socket=ws;root=m.fullState;self=m.selfPlayerId;
      session.next=Math.max(1,Number(m.executedCommandSequence||0)+1);
      session.sent.clear();
      identify();refresh();schedule();return;
    }
    if(ws!==socket||!root)return;
    if(m.type==='QuinoaMovementSnapshot'||m.type==='QuinoaMovementBatch'){
      background.movement(m);return;
    }
    if(m.type==='QuinoaCommandResult' && pending && pending.id===m.requestId){
      if(m.ok!==true)pending.fail('서버 거절 · '+String(m.code||m.message||m.reason||'설치 조건 확인').slice(0,90));
      else {pending.ack=true;pending.check();}
    }
    const patches=m.type==='RoomFrame'?m.state?.patches:m.type==='PartialState'?m.patches:null;
    if(!Array.isArray(patches)||!patches.length)return;
    let identity=false, dirty=false, tick=false;
    const prefix='/child/data/userSlots/'+slot+'/data/';
    function inspect(path,value){
      if(!path || /^\/data(?:\/players(?:\/|$)|$)|^\/child(?:\/data(?:\/userSlots(?:\/\d+(?:\/data)?)?)?)?$|^\/child\/data\/userSlots\/\d+\/(?:data\/)?(?:userId|id|databaseUserId|discordUserId|playerId)$/.test(path)){
        identity=true;return;
      }
      if(!path.startsWith(prefix))return;
      const field=path.slice(prefix.length);
      if(/^inventory(?:\/(?:items|storages|favoritedItemIds|toolRing)(?:\/|$)|$)/.test(field)){
        dirty=true;if(view!=='edit')mapDirty=true;
      }
      else if(/^garden(?:\/(?:boardwalkTileObjects|tileObjects)(?:\/\d+(?:\/(?:objectType|species|crystalType|decorId|eggId))?)?)?$/.test(field))
        mapDirty=dirty=true;
      else if((view!=='edit'||busy==='plant')&&/^garden\/tileObjects\/\d+\/(?:plantedAt|slots(?:\/\d+(?:\/(?:locked|preserved|mutations(?:\/.*)?))?)?)$/.test(field))
        mapDirty=dirty=true;
      else if(field.endsWith('/remainingActiveSeconds')){
        tick=true;
        const [,list,index]=field.split('/');
        const previous=data?.garden?.[list]?.[index]?.remainingActiveSeconds;
        if(!value || previous===0)mapDirty=dirty=true;
        else if(refillWindow(value)!==refillWindow(previous))dirty=true;
      }
    }
    for(const p of patches){inspect(p.path,p.value);if(p.op==='move')inspect(p.from);}
    root=applyPatches(root,patches);
    if(identity)identify();
    if(data && (identity||dirty))for(const [key,kind] of shortRefills){
      const t=tileAt(data,cells.get(key));
      if(t?.crystalType!==kind || !refillWindow(t.remainingActiveSeconds) || !t.remainingActiveSeconds)
        shortRefills.delete(key);
    }
    if(identity||dirty||tick){
      pending?.check();
      if(identity||dirty){refresh();schedule();}
      else if(detailOpen())refresh();
    }
  }

  // Keep a single connection. Native and Original Snail commands share the
  // sequence, and retransmits keep their original request sequence.
  function track(ws){
    if(sessions.has(ws))return sessions.get(ws);
    const session={next:1,sent:new Map(),chain:Promise.resolve()};
    sessions.set(ws,session);
    ws.addEventListener('message',event=>{
      session.chain=session.chain.then(async()=>{
        let frame=event.data;
        if(typeof frame!=='string'){
          if(typeof frame?.text==='function')frame=await frame.text();
          else if(frame instanceof ArrayBuffer)frame=new TextDecoder().decode(frame);
          else return;
        }
        if(ws.readyState!==1)return;
        let msg;
        try{msg=JSON.parse(frame);}catch{return;}
        if(msg)receive(ws,msg,session);
      }).catch(()=>{if(ws===socket)reset('상태 동기화 실패 · 게임을 새로고침하세요.');});
    });
    ws.addEventListener('close',()=>{if(ws===socket)reset('연결 끊김 · 재접속 대기');});
    return session;
  }
  function connect(){
    const Native=page.WebSocket, send=Native.prototype.send;
    Native.prototype.send=function(payload){
      const session=track(this);
      if(this===socket && typeof payload==='string' &&
         (payload.includes('"PlayerPosition"')||payload.includes('"Teleport"'))){
        try{background.sent(JSON.parse(payload));}catch{}
      }
      if(this===socket && typeof payload==='string' && payload.includes('"QuinoaCommand"')){
        let m;
        try{m=JSON.parse(payload);}catch{}
        if(m?.type==='QuinoaCommand' && m.requestId){
          let seq=session.sent.get(m.requestId);
          if(!seq){
            seq=Math.max(session.next,Number(m.commandSequence)||1);
            session.next=seq+1;session.sent.set(m.requestId,seq);
            if(session.sent.size>512)session.sent.delete(session.sent.keys().next().value);
          }
          if(seq!==m.commandSequence){m.commandSequence=seq;payload=JSON.stringify(m);}
        }
      }
      return send.call(this,payload);
    };
    page.WebSocket=new Proxy(Native,{construct(target,args,newTarget){
      const ws=Reflect.construct(target,args,newTarget);track(ws);return ws;
    }});
    const existing=page.MagicCircle_RoomConnection?.currentWebSocket;
    if(existing)track(existing);
  }
  function command(command,confirmed){
    return new Promise((resolve,reject)=>{
      if(pending||!connected())return reject(Error('게임 연결 확인 대기'));
      const id=page.crypto.randomUUID();
      const finish=err=>{
        clearTimeout(timer);pending=null;
        if(err)reject(Error(err));else resolve();
      };
      const timer=setTimeout(()=>{
        paused=true;finish('응답 지연 · 중복 방지로 자동 설치 중지. 상태 확인 후 ➕로 재개하세요.');
      },12000);
      pending={id,ack:false,fail:finish,check(){
        if(this.ack && confirmed(data))finish();
      }};
      try{
        socket.send(JSON.stringify({scopePath:['Room','Quinoa'],type:'QuinoaCommand',requestId:id,
          commandSequence:sessions.get(socket).next,command}));
      }catch{finish('게임 연결을 확인하세요.');}
    });
  }


  // Keep a recovery record across reloads until any remaining stock is locked.
  const journal=()=> 'relock.'+account;
  async function restore(){
    const record=read(journal());
    if(!record){needsRestore=false;return;}
    const {kind,key,lock}=record, inv=data.inventory;
    if(!Array.isArray(inv.favoritedItemIds))throw Error('잠금 상태 동기화 대기');
    if(!inv.favoritedItemIds.includes(lock) && sources(inv,kind).some(s=>s.key===key)){
      await command({type:'ToggleLockItem',itemId:lock},d=>d.inventory.favoritedItemIds.includes(lock));
    }
    write(journal(),null);needsRestore=false;
  }
  async function install(c,kind,source,valid,manual){
    const start=epoch;
    const find=stored=>sources(data.inventory,kind).find(s=>s.stored===stored&&s.key===source.key);
    function check(stored){
      if(!valid() || target(data,c,kind,undefined,manual))return null;
      const item=find(stored);
      if(!item || item.lock || item.unknown || item.seconds!==source.seconds)
        throw Error('도구 수량 또는 잠금이 바뀌었습니다.');
      return item;
    }
    if(source.lock){
      if(!config.locked)throw Error('잠긴 도구');
      write(journal(),{kind,key:source.key,lock:source.lock});
      needsRestore=true;
    }
    try{
      if(source.lock)await command({type:'ToggleLockItem',itemId:source.lock},
        d=>Array.isArray(d.inventory.favoritedItemIds)&&!d.inventory.favoritedItemIds.includes(source.lock));
      if(source.stored){
        const stored=check(true);
        if(!stored)return false;
        const before=stored.quantity, held=find(false)?.quantity||0;
        await command({type:'MoveItem',from:'ToolShack',to:'inventory',itemId:source.key,quantity:1},
          ()=>(find(false)?.quantity||0)>held && (find(true)?.quantity||0)<before);
      }
      const ready=check(false);
      if(!ready)return false;
      const beforeSeconds=tileAt(data,c)?.remainingActiveSeconds??0;
      await command(placement(c,kind,ready,data,manual),d=>{
        const tile=tileAt(d,c);
        return tile?.objectType==='crystal' && tile.crystalType===kind && tile.remainingActiveSeconds>beforeSeconds
          && (find(false)?.quantity||0)<ready.quantity;
      });
      if(start===epoch && refillWindow(tileAt(data,c)?.remainingActiveSeconds))shortRefills.set(c.key,kind);
      return true;
    }finally{
      if(source.lock && start===epoch && connected()){
        try{await restore();}catch{paused=true;throw Error('잠금 복원 확인 필요 · 가방과 도구 보관함을 확인하세요.');}
      }
    }
  }
  let timer,dirtyRun=false;
  function schedule(){
    if(!connected() || paused)return;
    if(busy){dirtyRun=true;return;}
    if(timer || (!config.auto||!Object.keys(config.plan).length) && !needsRestore)return;
    timer=setTimeout(()=>{timer=null;run(false);},350);
  }
  function report(message,notify=false){
    status=message;refresh();if(notify)toast(message);
  }
  async function run(manual){
    if(!connected()){if(manual)toast(status);return;}
    if(busy){if(manual)toast(busy==='pickup'?'회수 중입니다.':busy==='plant'?'작물 작업 중입니다.':'이미 설치 중입니다.');return;}
    if(!manual && paused)return;
    clearTimeout(timer);timer=null;
    if(!manual && !needsRestore){
      if(!config.auto)return;
      // Inventory churn while every planned crystal is running costs no lock,
      // no storage I/O and no scan of the rest of the map.
      const needed=Object.entries(config.plan).some(([key,kind])=>{
        const c=cells.get(key),t=tileAt(data,c);
        return !t || due(c,t,kind);
      });
      if(!needed)return;
    }
    const start=epoch, version=changes;
    const valid=()=>start===epoch && version===changes && connected() && (manual||config.auto);
    busy=true;dirtyRun=false;refresh();
    let failed=false;
    async function batch(){
      if(start!==epoch||!connected())return;
      await restore();
      if(manual)paused=false;
      if(!valid())return;
      const plans=Object.entries(config.plan);
      if(!plans.length){if(manual)report('💎에서 설치할 칸을 먼저 선택하세요.',true);return;}
      let installed=0;
      const skipped=new Map();
      const reservedTiles=new Set(readBook().entries.flatMap(e=>['D'+e.slot,'D'+e.dest]));
      let counts=activeCounts(data);
      for(const [key,kind] of plans){
        if(!valid())break;
        const cell=cells.get(key);
        let reason=reservedTiles.has(key)?'원상복구 예약':target(data,cell,kind,counts,manual), source;
        if(!reason)({reason,source}=choose(data.inventory,kind,config));
        if(reason){skipped.set(reason,(skipped.get(reason)||0)+1);continue;}
        report(cell.label+' · '+name(kind)+' 설치 중…');
        if(await install(cell,kind,source,valid,manual))installed++;
        else skipped.set('상태 변경',(skipped.get('상태 변경')||0)+1);
        if(!valid())break;
        counts=activeCounts(data);
      }
      if(!valid())return;
      const summary=[...skipped].map(([r,n])=>r+' '+n+'칸');
      if(manual||installed)summary.unshift('설치·보충 '+installed+'개');
      if(manual || installed || skipped.size>1 || !skipped.has('설치됨'))
        report(summary.join(' · '),manual);
    }
    try{
      // Avoid two tabs withdrawing the same stock at the same time.
      if(navigator.locks?.request)
        await navigator.locks.request(PREFIX+account,{ifAvailable:true},lock=>{
          if(lock)return batch();
          if(manual)toast('다른 창에서 설치 중입니다.');
          if(start===epoch && !timer)timer=setTimeout(()=>{timer=null;schedule();},5000);
        });
      else await batch();
    }catch(e){
      failed=true;
      if(start===epoch){
        paused=true;report(e.message+(e.message.includes('➕')?'':' · 확인 후 ➕로 재개'),true);
      }
    }finally{
      busy=false;refresh();
      if(start!==epoch||(!failed && dirtyRun))schedule();
    }
  }
  function update(change,backgroundOnly=false){
    if(!connected())return;
    const next=settings(config);
    change(next);
    write(profile(),next);config=next;
    if(backgroundOnly){
      background.sync();
      toast('Anti-AFK · 백그라운드 접속 유지 '+(next.antiAfk?'ON':'OFF'));
      return;
    }
    changes++;mapDirty=true;
    if(!paused)status=config.auto?'남은 시간이 1분 이하면 보충합니다.':'＋로 한 번 설치할 수 있습니다.';
    refresh();schedule();
  }

  function crystalAt(cell){
    const t=tileAt(data,cell);
    return t?.objectType==='crystal' && TYPES.includes(t.crystalType)?t.crystalType:null;
  }
  // The game gives each returned shard a unique ID and retains its own time.
  // Wait for both the empty tile and that exact item, not just a count change.
  async function collect(single=null){
    if(!connected())return toast('내 밭 동기화 대기');
    if(busy)return toast(busy==='pickup'?'회수 중입니다.':'설치 완료 후 다시 눌러주세요.');
    const targets=(single?[single]:[...cells.values()]).map(c=>[c,crystalAt(c)]).filter(([,kind])=>kind);
    if(!targets.length)return toast('회수할 크리스탈이 없습니다.');
    const start=epoch;
    let version=changes, picked=0;
    const valid=()=>start===epoch && version===changes && connected();
    async function batch(){
      if(!valid())return;
      if(inventoryBagCount(data.inventory)>=100)throw Error('가방에 빈칸이 없습니다.');
      // Save before the first removal so reconnects and other tabs do not refill.
      if(!single && config.auto){
        update(o=>o.auto=false);
        version=changes;
      }
      for(const [cell,kind] of targets){
        if(!valid())return;
        if(crystalAt(cell)!==kind)continue;
        if(inventoryBagCount(data.inventory)>=100)throw Error('가방이 가득 찼습니다.');
        const itemId=page.crypto.randomUUID();
        report(cell.label+' · '+name(kind)+' 회수 중…');
        await command({type:'PickupCrystal',tileType:cell.tileType,localTileIndex:cell.index,
          crystalType:kind,itemId},d=>d.garden[cell.field] && tileAt(d,cell)==null &&
            d.inventory.items.some(i=>i?.id===itemId && i.itemType==='Tool' && i.toolId===kind+'Shard'));
        ++picked;
      }
      if(!valid())return;
      if(single){
        if(!picked)return report('칸이 바뀌어 회수를 취소했습니다.',true);
        clearPlan(single.key);
        report(single.label+' · 설정 해제 및 회수 완료',true);
      }else{
        const skipped=targets.length-picked;
        report('회수 '+picked+'개'+(skipped?' · 상태 변경 '+skipped+'칸':'')+' · 위치 설정 유지 · 지속 설치 OFF',true);
      }
    }
    clearTimeout(timer);timer=null;
    busy='pickup';dirtyRun=false;refresh();
    try{
      if(navigator.locks?.request)
        await navigator.locks.request(PREFIX+account,{ifAvailable:true},lock=>
          lock?batch():toast('다른 창에서 작업 중입니다.'));
      else await batch();
    }catch(e){
      if(start===epoch)report('회수 '+picked+'개 · '+e.message+(single?' · 위치 설정 유지':''),true);
    }finally{
      busy=false;refresh();
      if(start!==epoch || dirtyRun || config.auto)schedule();
    }
  }


  let view='edit',zoom=100,mutation='',anchor=null,dragCrop=null,stopPlants=false;
  const selectedCrops=new Set();
  const garden=()=>data.garden.tileObjects;
  const vacant=i=>dirt(i)&&garden()[i]==null&&!config.plan['D'+i];
  const itemById=id=>data.inventory.items.find(i=>i?.id===id);
  const journalKey=()=> 'plants.'+account;
  function readBook(){
    const raw=read(journalKey(),'');
    const entries=raw?JSON.parse(raw):[];
    if(!Array.isArray(entries)||entries.length>100||
       entries.some(e=>![e?.slot,e?.dest].every(i=>Number.isInteger(i)&&dirt(i))||
         typeof e.stamp!=='string'||!e.stamp||typeof e.id!=='string'||!e.id)||
       new Set(entries.flatMap(e=>[e.slot,e.dest])).size!==entries.length*2)
      throw Error('원상복구 기록을 확인할 수 없습니다.');
    return {key:journalKey(),raw,entries};
  }
  function saveBook(book){
    if(journalKey()!==book.key||read(book.key,'')!==book.raw)throw Error('다른 창에서 원상복구 기록이 바뀌었습니다.');
    const raw=book.entries.length?JSON.stringify(book.entries):'';
    write(book.key,raw);
    if(read(book.key,'')!==raw)throw Error('원래 위치를 저장하지 못했습니다.');
    book.raw=raw;mapDirty=true;
  }
  function returnState(e){
    const home=garden()[e.slot],away=garden()[e.dest],item=itemById(e.id);
    if(home!=null)return !item&&plantStamp(home)===e.stamp&&plantStamp(away)!==e.stamp?'done':'occupied';
    if(!vacant(e.slot))return 'occupied';
    if(item){
      if(item.itemType!=='Plant'||plantStamp(item)!==e.stamp)return 'missing';
      return lockedItem(data.inventory,item)?'locked':'pot';
    }
    return plantStamp(away)===e.stamp?'garden':'missing';
  }
  function reserved(book,index){
    return book.entries.some(e=>(e.slot===index||e.dest===index)&&returnState(e)!=='done');
  }
  async function plantJob(work){
    if(busy||!connected())return toast('연결 상태 또는 진행 중인 작업을 확인하세요.');
    const start=epoch;
    const check=()=>{
      if(start!==epoch||!connected())throw Error('게임 연결이 변경되었습니다.');
    };
    const batch=async()=>{check();await work(check,readBook());};
    clearTimeout(timer);timer=null;busy='plant';stopPlants=false;refresh();
    try{
      if(navigator.locks?.request)await navigator.locks.request(PREFIX+account,{ifAvailable:true},lock=>
        lock?batch():toast('다른 창에서 작업 중입니다.'));
      else await batch();
    }catch(e){
      if(start===epoch)report(e.message,true);
    }finally{
      busy=false;mapDirty=true;refresh();schedule();
    }
  }
  async function potPlant(index,stamp,id){
    if(!stamp||plantStamp(garden()[index])!==stamp||config.plan['D'+index])throw Error('작물 또는 설치 설정이 변경되었습니다.');
    const before=pots(data.inventory);
    usablePots(data.inventory);
    await command({type:'PotPlant',slot:index,plantItemId:id},d=>
      d.garden.tileObjects[index]==null&&pots(d.inventory)<before&&
      d.inventory.items.some(i=>i?.id===id&&i.itemType==='Plant'&&plantStamp(i)===stamp));
  }
  async function replant(index,stamp,id){
    const item=itemById(id);
    if(!vacant(index)||item?.itemType!=='Plant'||!stamp||plantStamp(item)!==stamp||lockedItem(data.inventory,item))
      throw Error('빈칸과 가방 속 화분 식물의 잠금 상태를 확인하세요.');
    await command({type:'PlantGardenPlant',slot:index,itemId:id},d=>
      !d.inventory.items.some(i=>i?.id===id)&&plantStamp(d.garden.tileObjects[index])===stamp);
  }
  async function transfer(check,from,to,stamp,id){
    if(!vacant(to))throw Error('목적지가 비어 있지 않습니다.');
    await potPlant(from,stamp,id);
    check();
    // Finish the current plant before honoring a stop request.
    const dest=vacant(to)?to:from;
    try{await replant(dest,stamp,id);}
    catch(e){throw Error(e.message+' · 가방과 밭을 확인하세요.');}
    check();
    if(dest!==to)throw Error('목적지가 바뀌어 기존 칸에 다시 심었습니다.');
  }
  function moveCrop(from,stamp,to=null){
    plantJob(async(check,book)=>{
      if(reserved(book,from)||reserved(book,to))throw Error('변이 탭에서 먼저 원상복구하세요.');
      const id=page.crypto.randomUUID();
      if(to==null)await potPlant(from,stamp,id);
      else await transfer(check,from,to,stamp,id);
      check();report(to==null?'화분에 담아 가방에 넣었습니다.':'작물을 옮겨 심었습니다.',true);
    });
  }
  function plantFromBag(index,choice){
    closeDetail();
    plantJob(async(check,book)=>{
      if(!vacant(index)||reserved(book,index))throw Error('예약되지 않은 빈칸을 선택하세요.');
      const {id,species,itemType}=choice;
      if(itemType==='Plant'){
        if(book.entries.some(e=>e.id===id))throw Error('변이 탭에서 원상복구하세요.');
        await replant(index,plantStamp(choice),id);
      }else{
        const seed=inv=>inv.items.find(i=>i?.itemType==='Seed'&&i.species===species&&quantity(i));
        const current=seed(data.inventory);
        if(!current||lockedItem(data.inventory,current))throw Error('씨앗 수량과 잠금을 확인하세요.');
        const count=inv=>inv.items.reduce((n,i)=>n+(i?.itemType==='Seed'&&i.species===species?quantity(i):0),0);
        const before=count(data.inventory);
        await command({type:'PlantSeed',slot:index,species},d=>{
          const t=d.garden.tileObjects[index];
          return t?.species===species&&['plant','seed'].includes(t.objectType)&&count(d.inventory)<before;
        });
      }
      check();report(species+' 심기 완료',true);
    });
  }
  // Destruction is scoped to the plants actually shown when the action was requested.
  const destroySelection=new Map(),destroyable=new Map();
  let destroyRunning=false;
  function shovelProblem(){
    const inv=data.inventory,shovel=inv.items.find(i=>i?.itemType==='Tool'&&i.toolId==='Shovel'&&quantity(i));
    if(!shovel)return '가방에 정원 삽(Garden Shovel)이 필요합니다.';
    return lockedItem(inv,shovel)?'가방에서 정원 삽의 잠금을 확인하세요.':'';
  }
  function destructionBlock(t){
    if(t?.objectType!=='plant'||!plantStamp(t))return '작물 정보 확인 대기';
    if(t.slots.some(s=>s?.locked))return '잠긴 열매가 있습니다.';
    return '';
  }
  function toggleDestroy(indices){
    if(view!=='destroy'||busy||!connected()||!indices.length)return;
    const clear=indices.every(i=>destroySelection.has(i));
    for(const i of indices){
      const crop=destroyable.get(i);
      if(clear)destroySelection.delete(i);
      else if(crop&&crop.stamp===plantStamp(garden()[i]))destroySelection.set(i,crop.stamp);
    }
    mapDirty=true;paint();
  }
  function destroyCrops(mode,index){
    if(view!=='destroy'||busy||!connected()||shovelProblem())return;
    const single=mode==='single',except=mode==='except';
    if(!single&&!destroySelection.size)return;
    const targets=[...destroyable.values()].filter(t=>single?t.index===index:
      (destroySelection.get(t.index)===t.stamp)!==except);
    if(!targets.length)return;
    plantJob(async check=>{
      const tool=shovelProblem();
      if(tool)throw Error(tool);
      if(!single){
        const counts=new Map();
        for(const t of targets)counts.set(t.species,(counts.get(t.species)||0)+1);
        const message=[except?'체크한 작물은 남기고 나머지를 파괴합니다.':'체크한 작물만 파괴합니다.',
          '파괴 대상 · '+[...counts].map(([id,n])=>id+' '+n+'포기').join(', '),
          '총 '+targets.length+'포기와 달린 열매가 사라집니다. 되돌릴 수 없습니다.'];
        if(targets.some(t=>t.preserved))message.push('보존된 열매도 포함되어 있습니다.');
        if(!page.confirm(message.join('\n')))return;
      }
      destroyRunning=true;
      let done=0;
      try{
        for(const target of targets){
          check();
          if(stopPlants||view!=='destroy'||!visible())break;
          const i=target.index,live=garden()[i];
          if(destructionBlock(live)||plantStamp(live)!==target.stamp||
             reserved(readBook(),i)||(!target.preserved&&live.slots.some(s=>s?.preserved)))continue;
          const problem=shovelProblem();
          if(problem)throw Error(problem);
          report(dirt(i).label+' · '+target.species+' 파괴 중');
          await command({type:'RemoveGardenObject',slot:i,slotType:'Dirt'},
            d=>!!d.garden?.tileObjects&&d.garden.tileObjects[i]==null);
          check();done++;
          destroySelection.delete(i);
        }
        if(!single&&done===targets.length)destroySelection.clear();
        report(done===targets.length?(single?targets[0].species+' 파괴 완료':'작물 파괴 완료'):
          (stopPlants?'파괴 중지':'상태가 바뀐 작물은 건너뛰었습니다.')+' · '+done+'포기 파괴',true);
      }finally{destroyRunning=false;}
    });
  }

  function gather(){
    const selected=mutation,point=anchor,crops=new Set(selectedCrops);
    plantJob(async(check,book)=>{
      if(book.entries.length)throw Error('이전 작업을 먼저 원상복구하세요.');
      if(!selected||point==null)throw Error('변이와 모을 위치를 골라주세요.');
      const plan=layout(garden(),config.plan,selected,point,crops);
      if(!plan.moves.length)throw Error(plan.unplaced?'3×3 공간이 부족합니다.':'이동할 작물이 없습니다.');
      const available=usablePots(data.inventory),moves=plan.moves.slice(0,available);
      const left=plan.unplaced+plan.moves.length-moves.length;
      if(!page.confirm([selected+' · 3×3 모으기 · '+dirt(plan.zones[0]).label+' 중심',
        '작물 · '+(crops.size?[...crops].sort().join(', '):'전체'),
        '대상 '+plan.count+'포기 중 '+moves.length+'포기 이동 · 화분 '+moves.length+'개 사용 (보유 '+available+'개)',
        ...(left?['공간 또는 화분 부족으로 '+left+'포기는 구역 밖에 남습니다.']:[]),
        '한 포기의 모든 열매가 함께 이동합니다. 원상복구에도 한 포기당 화분 1개가 더 필요합니다.'].join('\n')))return;
      let moved=0;
      for(const {slot,dest,stamp} of moves){
        check();if(stopPlants)break;
        const live=garden()[slot];
        if(plantStamp(live)!==stamp||!includesCrop(crops,live)||!mutationsOf(live).includes(selected)||
           !vacant(dest)||config.plan['D'+slot])continue;
        usablePots(data.inventory);
        const id=page.crypto.randomUUID();
        book.entries.push({slot,dest,stamp,id});saveBook(book);
        report('작물을 모으고 있습니다.');
        await transfer(check,slot,dest,stamp,id);
        moved++;
      }
      report(stopPlants?'모으기 중지':left||moved<moves.length?'일부 작물은 원래 자리에 남았습니다.':'모으기 완료',true);
    });
  }
  function restorePlants(){
    plantJob(async(check,book)=>{
      book.entries=book.entries.filter(e=>returnState(e)!=='done');saveBook(book);
      if(!book.entries.length)return report('모두 원래 위치에 있습니다.',true);
      const list=state=>book.entries.filter(e=>returnState(e)===state);
      const potted=list('pot'),standing=list('garden');
      let available=0,reason='';
      if(standing.length)try{available=usablePots(data.inventory);}catch(e){reason=e.message;}
      const moving=standing.slice(0,available),work=[...potted,...moving];
      if(!work.length){
        if(list('missing').length===book.entries.length){
          if(page.confirm('기록된 작물을 찾을 수 없습니다. 가방과 밭을 확인한 뒤, 복구 기록만 삭제할까요?')){
            check();book.entries=[];saveBook(book);report('복구 기록만 삭제했습니다.',true);
          }
          return;
        }
        throw Error(reason||'원래 칸을 비우고 예약 설정과 화분 식물 잠금을 확인하세요.');
      }
      if(!page.confirm('원상복구 '+work.length+'포기 · 화분 '+moving.length+'개 사용\n이번에 복구하지 못한 기록은 남겨 둡니다.'))return;
      for(const e of work){
        check();if(stopPlants)break;
        const state=returnState(e);
        report('원래 위치에 심고 있습니다.');
        if(state==='pot')await replant(e.slot,e.stamp,e.id);
        else if(state==='garden'&&moving.includes(e)){
          usablePots(data.inventory);
          e.id=page.crypto.randomUUID();saveBook(book);
          await transfer(check,e.dest,e.slot,e.stamp,e.id);
        }else continue;
        check();book.entries.splice(book.entries.indexOf(e),1);saveBook(book);
      }
      report(book.entries.length?'복구할 작물이 남아 있습니다.':'원상복구 완료',true);
    });
  }

  const styles=`
    :host{all:initial;color-scheme:dark;--ink:#f0f3fa;--bg:#181b20;--bar:#111419;--slot:#222730;--sub:#a7b2c3;--line:#30353e;--blue:#9ab8f0;--accent:#3d64c2;--soft:#273c5e;--warm:#ffc16c;--green:#64d7af;
      color:var(--ink);font:500 12px/1.4 "Segoe UI","Noto Sans KR","Malgun Gothic",sans-serif;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
    *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#424c5c transparent}
    [hidden]{display:none!important}
    .ui-icon{display:block;flex:none;pointer-events:none}
    button,input,select{font:inherit;letter-spacing:inherit;color:inherit;accent-color:var(--blue)}
    button{cursor:pointer;border:1px solid #364150;border-radius:5px;padding:5px 8px;background:var(--slot);transition:background .13s,color .13s;touch-action:manipulation}
    button:enabled:hover{background-color:#2b3544;border-color:#536788}
    button:disabled{cursor:default;opacity:.45}
    :focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
    .tools button,.icon{display:grid;place-items:center;flex:none;width:var(--icon-size,44px);height:var(--icon-size,44px);padding:0;border-radius:50%;background:var(--bar);color:var(--blue);box-shadow:0 4px 12px #0005;touch-action:none;user-select:none;cursor:grab}
    .tools button:enabled:hover,.icon:enabled:hover{background:var(--soft);border-color:#536788}
    .panel,.dialog{max-height:calc(100dvh - 16px);background:var(--bg);border:1px solid var(--line);border-radius:6px;box-shadow:0 14px 32px -9px #03071270,0 3px 8px #0002;overflow:hidden}
    .panel{position:fixed;z-index:2147483646;max-width:calc(100vw - 16px);display:flex;flex-direction:column}
    header{display:flex;align-items:center;flex:none;height:42px;gap:7px;padding:0 9px 0 13px;border-bottom:1px solid var(--line);cursor:move;touch-action:none;user-select:none}
    header:active{cursor:grabbing}
    header strong{font-size:15px;letter-spacing:-.045em;white-space:nowrap;font-weight:700}
    .version{color:var(--sub);font-size:10px;font-weight:500;letter-spacing:0}
    .close{display:grid;place-items:center;border:0;padding:0;width:26px;height:26px;color:var(--sub);background:none;flex:none}
    .tabs{display:flex;flex-direction:column;align-items:stretch;width:51px;padding:8px 4px;gap:6px;background:var(--bar);flex:none;overflow:auto}
    .tabs button{flex-shrink:0}
    .tabs button{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;height:53px;padding:0;background:none;color:#b2bfd4;font-size:11px;font-weight:600;white-space:nowrap;border:none}
    .tabs button:enabled:hover{background:var(--slot);color:white}
    .tabs button[aria-pressed=true]{background:var(--accent);color:white;font-weight:700}
    .switch input{appearance:none;cursor:pointer;flex:none;position:relative;width:36px;height:21px;border:0;border-radius:14px;padding:3px;margin:0;background:#4b576a}
    .switch input:before{content:'';display:block;width:15px;height:15px;border-radius:50%;background:white;transition:transform .15s}
    .switch input:checked{background:var(--blue)}.switch input:checked:before{transform:translateX(15px);background:#0a2252}
    .switch input:disabled{opacity:.5;cursor:default}
    .online:before{content:'';display:inline-block;width:6px;height:6px;vertical-align:2px;margin-right:6px;border-radius:50%;background:#23bb88;box-shadow:0 0 0 3px #23bb8818}
    .tools,.overlay,.toast{position:fixed;z-index:2147483644}
    .tools{display:flex;touch-action:none;user-select:none}
    .tools [aria-busy=true]{outline:2px solid var(--blue)}
    .panel{width:calc(77px + var(--field-width,533px))}
    .panel.managing{width:610px}
    .map{min-width:var(--field-width,533px)}
    .panel:not([data-view=edit]) .caption,.panel:not([data-view=mutations]) :is(.gather-options:not(.destroy-options),.note,.mut-actions),
    .panel:not([data-view=crops]) .crop-help,.panel:is([data-view=edit],[data-view=destroy]) .inspect,
    .panel:not([data-view=destroy]) :is(.destroy-options,.destroy-help,.destroy-actions){display:none}
    .panel[data-view=destroy] .destroy-tab{background:#a53846}
    .destroy-help{color:var(--sub);font-size:11px;margin:9px 0}
    .destroy-help.warning{color:#ffb5bd}
    .destroy-actions .except{border-color:#834651;background:#302328;color:#ffb5bd}
    .destroy-actions .destroy-selected{background:#ad3747;border-color:#ca5866;color:white}
    .destroy-actions .destroy-selected:enabled:hover{background:#c74455}
    .filters.destroy-kinds button[aria-pressed=true]{background:#542c37;border-color:#ef8791;color:#ffd1d5}
    .destroy-kinds button[aria-pressed=mixed]{border-color:#ef8791;border-style:dashed;color:#ffbec5}
    .panel[data-view=destroy] .plant:disabled{filter:grayscale(.8) brightness(.75)}
    .panel[data-view=destroy] .plant[aria-pressed=true]:after{background:#9d3044cd;box-shadow:inset 0 0 0 1px #ffc2c9}
    .cell .crop-check{position:absolute;width:78%;height:78%;color:white;filter:drop-shadow(0 1px 1px #17030b);pointer-events:none}
    .cell[aria-pressed=true] img{opacity:.28}
    .gather-options{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 10px;margin-bottom:10px;align-items:start}
    .filter-label{font-size:11px;color:var(--sub);padding-top:5px}
    .filters{display:flex;flex-wrap:wrap;gap:5px;max-height:112px;overflow:auto;overscroll-behavior:contain}
    .filters button{max-width:100%;overflow-wrap:anywhere}
    .crop-options button[aria-pressed=true]:not([data-species=""]){color:var(--green);background:#163c35;border-color:#4ca88a}
    .filters button{display:flex;align-items:center;gap:4px;padding:4px 7px;font-size:11px}
    .filters button[aria-pressed=true]{background:var(--soft);color:var(--blue);border-color:var(--blue)}
    .filters button.weather:before{content:'';width:9px;height:9px;border-radius:2px;background:var(--weather)}
    .panel:not([data-view=edit]) .stats{min-height:0;justify-content:flex-end}
    .panel:not([data-view=edit]) .stats b{display:none}
    .inspect,.note,.crop-help{color:var(--sub);font-size:11px;overflow-wrap:anywhere;margin-top:8px}
    .inspect{color:var(--ink)}.mut-actions{margin-top:10px}
    .search{width:100%;padding:7px 10px;border:1px solid var(--line);border-radius:5px;background:var(--slot)}
    .inventory .choice{overflow-wrap:anywhere}.inventory small{max-width:100%}
    .scale input{min-width:55px;width:44%}
    .panel[data-view=crops] .plant:enabled{touch-action:none;cursor:grab}
    .cell.zone:after{box-shadow:inset 0 0 0 1px #94e4ff;background-color:var(--fill,#1385bc75)}
    .cell.plant{--fill:var(--weather,#45c57dce)}
    .cell.match{outline:1px solid #fff;outline-offset:-1px}
    .cell.faded{filter:brightness(.64)}
    .cell.origin:after{border:2px dashed #ffdf95}
    .cell.center,.cell.drop{outline:2px solid white;outline-offset:-2px;z-index:2}
    .cell.drop:after{background:#78ffafb0}
    .cell.dragging{opacity:.55}

    header{justify-content:space-between}
    .line,.actions,.legend,.stats,.brand,.caption,.app-name,.auto-label,.workspace,.option,.entry,footer{display:flex;align-items:center;gap:7px}
    .brand>.ui-icon,.manage .ui-icon{color:var(--blue)}
    .auto-label{cursor:pointer;white-space:nowrap;font-size:11.5px;padding:4px 0}
    .manage{display:flex;align-items:center;gap:4px;border:0;background:var(--soft);color:var(--blue);font-weight:600;padding:5px 8px;font-size:11px}
    .manage:before{content:'설치 관리'}.managing .manage{display:none}
    .workspace{min-height:0;align-items:stretch;gap:0;overflow:hidden}
    .body,.workspace>.dialog{padding:0 12px 12px;overflow:auto;min-width:0;flex:1;overscroll-behavior:contain}
    .managing .body{display:none}
    .stats,.line{justify-content:space-between}.stats{min-height:43px;flex-wrap:wrap;padding:6px 0}
    .stats b{font-weight:600;color:var(--blue)}
    .legend{font-size:11px;gap:5px 10px;color:var(--sub);flex-wrap:wrap;margin:9px 0 12px}
    .legend span{display:flex;align-items:center;gap:5px}
    .legend i{width:8px;height:8px;border-radius:2px}
    .plant{--fill:#45c57dce}.decor{--fill:#ffdc56ed}.plan{--fill:#ffa0c5ed}
    .live{--fill:#87d8fecc}.other{--fill:#9aabb9cb}
    .legend i{background:var(--fill)}
    .board{overflow:auto;overscroll-behavior:contain;border-radius:5px;background:#868686}
    .map{display:grid;grid-template-columns:repeat(23,minmax(0,1fr));gap:1px;isolation:isolate}
    .cell{position:relative;aspect-ratio:1;min-width:0;min-height:0;display:grid;place-items:center;
      border-radius:0;border:0;padding:0;background:#9c653e;color:#fff;isolation:isolate}
    .cell.walk{background:#ba895d}
    .cell:before,.cell:after{position:absolute;inset:0;content:"";pointer-events:none}
    .cell:before{background:var(--tile) center / 100% 100% no-repeat;z-index:-2}
    .cell.mirror:before{transform:scaleX(-1)}
    .cell:after{z-index:-1}
    .cell.plan:after{box-shadow:inset 0 0 0 1.5px #fff0f899}
    .cell.waiting:after{border:1.5px dashed #a53867}
    .cell:enabled:is(:hover,:focus-visible){outline:2px solid #fffcce;outline-offset:-2px;z-index:1}
    .cell:enabled:hover:not(.plant):not(.drop):after{background:#fff6}
    img{object-fit:contain;image-rendering:pixelated;user-select:none;pointer-events:none}
    .cell img{position:absolute;inset:6%;width:88%;height:88%;filter:drop-shadow(0 1px 1px #30170766)}
    .cell span{font-size:10px;color:#302821;font-weight:bold}
    .cell:disabled{opacity:1}.cell{border-radius:1px}
    .cell:after{background:var(--fill,#12172363)}.walk:after{background:var(--fill,#221d285c)}
    .caption{flex-direction:column;align-items:stretch;gap:0}
    :is(.batch,.mut-actions,.destroy-actions) button{display:flex;align-items:center;justify-content:center;gap:5px;flex:1;font-weight:600;min-height:33px;white-space:nowrap}
    .once,.gather{background:var(--accent);border-color:transparent}.once:enabled:hover,.gather:enabled:hover{background:#4b70ce}
    .remove{background:#302328;color:#ffb5b7;border-color:#633b43}
    .remove:enabled:hover{background:#472c34;border-color:#975665}
    footer{border-top:1px solid var(--line);color:var(--sub);font-size:11px;min-height:35px;padding:7px 13px;flex:none}
    .badge{white-space:nowrap;color:var(--blue)}.badge.off{color:var(--sub)}
    footer .message{margin-left:auto;overflow-wrap:anywhere;max-height:3em;overflow:auto;text-align:right}
    .overlay{inset:0;display:grid;place-items:center;background:#060a12aa;z-index:2147483647}
    .dialog{overflow:auto;overscroll-behavior:contain}
    .overlay .dialog{width:min(456px,calc(100vw - 24px));padding:0 14px 14px}
    .workspace>.dialog{border:0;box-shadow:none;border-radius:0}
    .line{padding:8px 0}.line strong{font-size:14px}
    .dialog .line{position:sticky;top:0;background:var(--bg);z-index:1}
    small,.help{display:block;color:var(--sub);font-size:11px;overflow-wrap:anywhere}
    .help{margin:0 0 10px}.choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px}
    .choice{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;padding:9px 2px}
    .choice.selected{background:var(--soft);border-color:var(--blue)}
    .choice img{width:32px;height:32px}.choice .actions{gap:3px}
    .dialog>.remove,.return{width:100%;margin-top:7px}
    .return{background:var(--soft);color:var(--blue);border:none;padding:8px}
    .option,.entry{min-height:44px;padding:8px 0;border-top:1px solid var(--line);gap:10px}
    .option{cursor:pointer}.grow{flex:1;min-width:0}b{font-weight:600}
    .entry img{width:28px;height:28px}.entry button{padding:4px 8px;font-size:11px}
    .sub{font-weight:650;padding:14px 0 8px;color:var(--blue)}
    .toast{z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);max-width:calc(100vw - 32px);pointer-events:none;background:var(--ink);color:var(--bar);padding:8px 12px;border-radius:6px;box-shadow:0 5px 18px #0004}
    .mobile{display:none}
    .panel:not([hidden])~.toast{bottom:auto;top:8px}
    @media(max-width:565px){
      .board{max-height:48dvh}
      .mut-actions button{padding:6px 3px}
    }
    @media(max-width:565px),(max-height:340px){
      .workspace{flex-direction:column}
    .tabs{width:auto;flex-direction:row;padding:5px 10px}
    .tabs button{flex:1;flex-direction:row;height:31px}
    .destroy-actions button{padding:5px 2px;font-size:11px}
    .tabs svg{width:15px}
      .panel{width:610px}
      .map{min-width:var(--mobile-width,191.667%)}
      .board{scroll-snap-type:x proximity}
      .cell[data-key="W0"]{scroll-snap-align:start}.cell[data-key="W22"]{scroll-snap-align:end}
      .mobile{display:flex;gap:4px}.mobile button{font-size:11px;padding:3px 6px}
      .legend{gap:5px 8px}.body,.workspace>.dialog{padding:0 9px 9px}
      .choices{grid-template-columns:repeat(2,minmax(0,1fr))}
      header{padding:0 6px 0 10px;gap:3px}.actions,.brand,.app-name{gap:4px}
      .manage{padding:4px}.manage:before{display:none}
      .batch button{padding:6px 3px}.auto-label{gap:4px;font-size:11px}
    }
    @media(max-width:365px){.app-name{flex-direction:column;align-items:flex-start;line-height:1.1;gap:0}.stats{font-size:11px}.mobile button{padding:3px 4px}}
    @media(max-height:340px){.panel{overflow:auto}.workspace{flex:none}}
  `;

  let mutationTab,cropTab,gatherOptions,cropOptions,filters,mutNote,mutActions,inspectLine,cropHelp,gatherBtn,returnBtn,stopBtn;
  let destroyTab,destroyOptions,destroyKinds,destroyHelp,destroyActions,exceptBtn,destroyBtn,destroyStop;
  let hasReturns=false,hasMoves=false;
  const tabLabels={edit:'수정',mutations:'변이',crops:'작물',destroy:'파괴'};
  function showField(next){
    if(view==='destroy'&&next!==view){
      if(destroyRunning)stopPlants=true;
      destroySelection.clear();destroyable.clear();
    }
    closeDetail();view=next;dragCrop=null;mapDirty=true;
    setView(false);paint();
  }
  function plantControls(body){
    gatherOptions=el('div','gather-options');
    cropOptions=el('div','filters crop-options');filters=el('div','filters mutation-options');
    for(const [group,label] of [[cropOptions,'작물 선택'],[filters,'변이 선택']]){
      group.setAttribute('role','group');group.setAttribute('aria-label',label);
      gatherOptions.append(el('b','filter-label',label),group);
    }
    cropOptions.title='여러 작물을 선택할 수 있습니다. 선택을 모두 해제하면 전체 작물이 대상입니다.';
    inspectLine=el('div','inspect');
    mutNote=el('div','note');
    mutActions=el('div','actions mut-actions');
    returnBtn=btn('원상복구','restore',restorePlants);
    gatherBtn=btn('모으기','gather',gather,'3×3 모으기');
    stopBtn=btn('중지','remove',()=>{stopPlants=true;stopBtn.disabled=true;});
    mutActions.append(returnBtn,gatherBtn,stopBtn);
    cropHelp=el('div','crop-help','빈칸 클릭 · 식물 / 씨앗 심기　 작물 우클릭 · 화분에 담기　 드래그 · 옮겨심기');
    makeDestroyControls();
    body.append(gatherOptions,destroyOptions,board,inspectLine,mutNote,mutActions,cropHelp,destroyHelp,destroyActions);
  }
  function makeDestroyControls(){
    destroyOptions=el('div','gather-options destroy-options');
    destroyKinds=el('div','filters destroy-kinds');
    destroyKinds.setAttribute('role','group');destroyKinds.setAttribute('aria-label','파괴할 작물 선택');
    destroyOptions.append(el('b','filter-label','작물 선택'),destroyKinds);
    destroyHelp=el('div','destroy-help');
    destroyActions=el('div','actions destroy-actions');
    exceptBtn=btn('제외하고 파괴','except',()=>destroyCrops('except'));
    exceptBtn.title='체크한 작물은 남기고 체크하지 않은 작물을 파괴합니다.';
    destroyBtn=btn('선택한 작물 파괴','destroy-selected',()=>destroyCrops('selected'));
    destroyBtn.title='체크한 작물만 파괴합니다.';
    destroyStop=btn('파괴 중지','remove',()=>{stopPlants=true;destroyStop.disabled=true;});
    destroyActions.append(exceptBtn,destroyBtn,destroyStop);
  }
  function drawDestroy(){
    const kinds=new Map(),protectedSlots=new Set(),reasons=new Map();
    destroyable.clear();
    let error='';
    try{
      for(const e of readBook().entries){
        protectedSlots.add(e.slot);protectedSlots.add(e.dest);
      }
    }catch(e){error=e.message;}
    for(let i=0;i<200;i++){
      const t=garden()[i];
      if(t?.objectType!=='plant'||!t.species)continue;
      if(!kinds.has(t.species))kinds.set(t.species,[]);
      const reason=error||(protectedSlots.has(i)?'원상복구 예약':destructionBlock(t));
      if(reason){reasons.set(i,reason);continue;}
      const crop={index:i,stamp:plantStamp(t),species:t.species,preserved:t.slots.some(s=>s?.preserved)};
      destroyable.set(i,crop);kinds.get(t.species).push(i);
    }
    for(const [i,stamp] of destroySelection)if(destroyable.get(i)?.stamp!==stamp)destroySelection.delete(i);
    const names=[...kinds.keys()].sort(),key=JSON.stringify(names);
    if(destroyKinds.dataset.list!==key){
      destroyKinds.dataset.list=key;destroyKinds.replaceChildren();
      for(const id of ['',...names]){
        const button=btn(id||'전체','',()=>toggleDestroy([...destroyable.values()]
          .filter(c=>!id||c.species===id).map(c=>c.index)));
        button.dataset.destroySpecies=id;
        destroyKinds.append(button);
      }
    }
    for(const b of destroyKinds.children){
      const id=b.dataset.destroySpecies,indices=id?kinds.get(id):[...destroyable.keys()];
      const n=indices.filter(i=>destroySelection.has(i)).length;
      b.disabled=!indices.length;
      b.setAttribute('aria-pressed',!n?'false':n===indices.length?'true':'mixed');
    }
    const tool=shovelProblem();
    destroyHelp.classList.toggle('warning',!!(error||tool));
    destroyHelp.textContent=error||tool||(!names.length?'밭에 작물이 없습니다.':
      '클릭으로 여러 칸 선택 · 우클릭 즉시 파괴'+(reasons.size?' · 회색 작물은 보호됨':''));
    summary.textContent='';
    return {reasons};
  }

  function drawCropOptions(species){
    // Keep a missing selection until explicitly cleared, so it never silently expands to all crops.
    const kinds=[...new Set([...species,...selectedCrops])].sort(),key=JSON.stringify(kinds);
    if(cropOptions.dataset.list!==key){
      cropOptions.replaceChildren();cropOptions.dataset.list=key;
      for(const id of ['',...kinds]){
        const b=btn(id||'전체','',()=>{
          if(!id)selectedCrops.clear();
          else if(!selectedCrops.delete(id))selectedCrops.add(id);
          anchor=null;mapDirty=true;paint();
        });
        b.dataset.species=id;cropOptions.append(b);
      }
    }
    for(const b of cropOptions.children){
      const id=b.dataset.species;
      b.setAttribute('aria-pressed',String(id?selectedCrops.has(id):!selectedCrops.size));
    }
  }
  function drawPlants(){
    const grouping=view==='mutations',tiles=garden(),available=new Set(),species=new Set(),bySlot=new Map();
    for(let i=0;i<200;i++){
      const t=tiles[i];
      if(t?.objectType!=='plant')continue;
      const ids=mutationsOf(t);bySlot.set(i,ids);
      if(grouping&&t.species){
        species.add(t.species);
        if(includesCrop(selectedCrops,t))for(const id of ids)available.add(id);
      }
    }
    hasReturns=hasMoves=false;
    let entries=[];
    try{entries=readBook().entries;}catch(e){mutNote.textContent=e.message;gatherBtn.disabled=returnBtn.disabled=true;return null;}
    const homes=new Set(entries.map(e=>e.slot)),away=new Set(entries.map(e=>e.dest));
    const state={bySlot,homes,away};
    inspectLine.textContent='작물에 마우스를 올리면 변이를 확인할 수 있습니다.';
    summary.textContent='';
    if(!grouping)return state;
    drawCropOptions(species);
    if(!available.has(mutation)&&busy!=='plant'){mutation='';anchor=null;}
    const kinds=[...available].sort(),key=JSON.stringify(kinds);
    if(filters.dataset.list!==key){
      filters.replaceChildren();filters.dataset.list=key;
      for(const id of ['',...kinds]){
        const b=btn(id||'전체',weatherColors.has(id)?'weather':'',()=>{
          if(id!==mutation)anchor=null;
          mutation=id;
          mapDirty=true;paint();
        });
        b.dataset.mutation=id;
        if(weatherColors.has(id))b.style.setProperty('--weather',weatherColors.get(id));
        filters.append(b);
      }
    }
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.mutation===mutation));

    const p=mutation&&anchor!=null&&!entries.length?layout(tiles,config.plan,mutation,anchor,selectedCrops):null;
    state.plan=p;
    hasReturns=!!entries.length;hasMoves=!!p?.moves.length;
    if(anchor!=null)inspectLine.textContent=describePlant(dirt(anchor));
    mutNote.textContent=entries.length?'점선으로 표시된 칸이 원래 위치입니다.':
      !available.size?(selectedCrops.size?'선택한 작물에 변이가 없습니다.':'현재 변이가 있는 작물이 없습니다.'):
      !mutation?'작물은 여러 종류를 선택할 수 있습니다. 원하는 변이를 골라주세요.':
      !p?'밭에서 작물을 모을 위치를 눌러주세요.':
      !p.count?'옮길 수 있는 작물이 없습니다. 예약 칸과 작물 정보를 확인하세요.':
      p.unplaced?'빈칸이 부족해 일부 작물은 원래 자리에 남습니다.':
      p.moves.length?'다른 칸을 누르면 모을 위치가 바뀝니다.':'선택한 작물이 이미 구역 안에 있습니다.';
    return state;
  }
  function describePlant(c){
    const t=tileAt(data,c),ids=mutationsOf(t);
    return (t?.species||t?.decorId||t?.crystalType||t?.eggId||'빈칸')+
      (t?.objectType==='plant'?' · '+(ids.join(' / ')||'변이 없음'):'')+(config.plan[c.key]?' · 보석 예약':'');
  }
  function cropPicker(c){
    const plant=garden()[c.index];
    if(plant){
      const stamp=plantStamp(plant);
      dialog.append(el('div','help',describePlant(c)));
      const pot=btn('화분에 담기 · 화분 1개 사용','return',()=>{closeDetail();moveCrop(c.index,stamp);});
      pot.disabled=!stamp;dialog.append(pot);return;
    }
    const items=data.inventory.items.filter(i=>['Plant','Seed'].includes(i?.itemType)&&i.species&&quantity(i));
    if(!items.length){dialog.append(el('div','help','가방에 심을 식물이나 씨앗이 없습니다.'));return;}
    const search=el('input','search');search.type='search';search.placeholder='이름 또는 변이 검색';
    search.setAttribute('aria-label',search.placeholder);
    const list=el('div','inventory');
    const render=()=>{
      list.replaceChildren();
      const query=search.value.trim().toLowerCase();
      for(const type of ['Plant','Seed']){
        const choices=el('div','choices');
        for(const i of items){
          if(i.itemType!==type)continue;
          const ids=mutationsOf(i),seed=type==='Seed';
          if(![i.species,...ids].join(' ').toLowerCase().includes(query))continue;
          const locked=lockedItem(data.inventory,i),saved=clone(i);
          const b=btn('','choice',()=>plantFromBag(c.index,saved));
          b.disabled=locked||(!seed&&(!i.id||!plantStamp(i)));
          b.append(picture(sprite('seeds',seedNames[i.species]||i.species),i.species),
            el('b','',i.species),el('small','',(locked?'잠김 · ':'')+(seed?quantity(i)+'개':ids.join(' / ')||'변이 없음')));
          choices.append(b);
        }
        if(choices.children.length)list.append(el('div','sub',type==='Seed'?'씨앗':'화분 식물'),choices);
      }
      if(!list.children.length)list.append(el('div','sub','검색 결과가 없습니다.'));
    };
    search.oninput=render;dialog.append(search,list);render();
  }
  function bindField(){
    const fromEvent=e=>cells.get(e.target.closest?.('.cell')?.dataset.key);
    const hit=e=>cells.get(shadow.elementFromPoint(e.clientX,e.clientY)?.closest('.cell')?.dataset.key);
    let suppress=false,highlight=null;
    map.addEventListener('pointerover',e=>{
      const c=fromEvent(e);
      if((view==='mutations'||view==='crops')&&c&&!c.walk&&connected())inspectLine.textContent=describePlant(c);
    });
    map.addEventListener('click',e=>{
      if(suppress&&e.detail){suppress=false;return;}
      const c=fromEvent(e);
      if(!connected()||!c||buttons.get(c.key).disabled)return;
      if(view==='destroy')return toggleDestroy([c.index]);
      if(view==='mutations'){
        if(!mutation||hasReturns){inspectLine.textContent=describePlant(c);return;}
        anchor=c.index;mapDirty=true;paint();
      }else openDetail(c.key);
    });
    map.addEventListener('contextmenu',e=>{
      if(view!=='crops'&&view!=='destroy')return;
      e.preventDefault();e.stopPropagation();
      const c=fromEvent(e);
      if(!c||c.walk||!connected()||buttons.get(c.key).disabled)return;
      if(view==='destroy'){
        if(e.button===2&&e.pointerType!=='touch')destroyCrops('single',c.index);
        return;
      }
      const stamp=plantStamp(garden()[c.index]);
      if(stamp)moveCrop(c.index,stamp);
    });
    map.addEventListener('pointerdown',e=>{
      suppress=false;
      const c=fromEvent(e);
      if(view!=='crops'||busy||!connected()||!e.isPrimary||e.button!==0||!c||c.walk||buttons.get(c.key).disabled)return;
      const stamp=plantStamp(garden()[c.index]);
      if(!stamp)return;
      const b=buttons.get(c.key);
      b.setPointerCapture(e.pointerId);
      dragCrop={b,stamp,index:c.index,x:e.clientX,y:e.clientY,id:e.pointerId};
    });
    map.addEventListener('pointermove',e=>{
      const d=dragCrop;
      if(!d||d.id!==e.pointerId||!connected())return;
      if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
      d.moved=true;d.b.classList.add('dragging');
      const rect=board.getBoundingClientRect();
      if(e.clientX>rect.right-16)board.scrollLeft+=12;
      else if(e.clientX<rect.left+16)board.scrollLeft-=12;
      const c=hit(e);
      highlight?.classList.remove('drop');highlight=null;
      if(c&&!c.walk&&vacant(c.index)&&!buttons.get(c.key).disabled){
        highlight=buttons.get(c.key);highlight.classList.add('drop');
        inspectLine.textContent='여기에 놓으면 화분을 사용해 옮겨 심습니다.';
      }
    });
    const finish=e=>{
      const d=dragCrop;
      if(!d||d.id!==e.pointerId)return;
      dragCrop=null;d.b.classList.remove('dragging');
      highlight?.classList.remove('drop');highlight=null;
      if(!d.moved)return;
      suppress=true;
      if(e.type!=='pointerup'||view!=='crops'||!connected())return;
      const c=hit(e);
      if(c&&!c.walk&&vacant(c.index)&&!buttons.get(c.key).disabled)moveCrop(d.index,d.stamp,c.index);
      else toast('예약되지 않은 빈 밭 칸에 놓아주세요.');
    };
    for(const event of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(event,finish);
  }

  let workspace,homeTab,manageTab,autoToggle;
  let shadow,tools,panel,overlay,dialog,board,map,summary,badge,footer,plus,notification;
  let detail=null,returnFocus=null,frame,toastTimer,lastSlot=-1;
  const buttons=new Map(), signatures=new Map();
  const el=(tag,cls='',text='')=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    return node;
  };
  // UI symbols only. Game art and naming strings are kept separate.
  const uiPaths={
    gem:'M2 9l5-6h10l5 6-10 12ZM2 9h20M7 3l5 18 5-18M8.7 9 12 3l3.3 6',
    field:'M3 4h18v16H3ZM3 10h18M10 10v10M16 4v6',
    mutate:'M10 4 8 10 2 12l6 2 2 6 2-6 6-2-6-2ZM19 2v6m-3-3h6M19 16v6m-3-3h6',
    crop:'M12 21v-8C5 13 3 9 3 5c6 0 9 3 9 8Zm0 2C12 8 14 4 21 4c0 5-2 8-9 8M6 21h12',
    tools:'M3 5h3m4 0h11M3 12h11m4 0h3M3 19h4m4 0h10M6 3h4v4H6zM14 10h4v4h-4zM7 17h4v4H7z',
    trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    check:'M4 12l5 5L20 6',
    plus:'M12 5v14M5 12h14',
    minus:'M5 12h14',
    close:'M6 6l12 12M6 18 18 6'
  };
  function uiIcon(id,size=18){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    for(const [key,value] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'ui-icon'}))svg.setAttribute(key,value);
    path.setAttribute('d',uiPaths[id]);svg.append(path);return svg;
  }
  function btn(text,cls,click,title){
    const b=el('button',cls,text);b.type='button';
    if(title){b.title=title;b.setAttribute('aria-label',title);}
    if(click)b.addEventListener('click',click);
    return b;
  }
  function picture(src,fallback){
    const img=el('img');img.alt='';img.decoding='async';img.draggable=false;
    img.referrerPolicy='no-referrer';
    img.onerror=()=>img.replaceWith(el('span','',fallback.slice(0,2)));
    img.src=src;return img;
  }
  function toast(message){
    if(!notification)return;
    notification.textContent=message;notification.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>notification.hidden=true,4500);
  }
  const visible=()=>panel&&!panel.hidden;
  const detailOpen=()=>visible()&&detail!==null;
  function refresh(){
    if(!shadow)return;
    plus.setAttribute('aria-busy',String(!!busy));
    if(!frame && visible())frame=requestAnimationFrame(()=>{
      frame=null;if(visible())paint();
    });
  }
  function buildMap(){
    if(!buttons.size){
      const fragment=document.createDocumentFragment();
      for(const c of cells.values()){
        const b=btn('','cell');b.dataset.key=c.key;
        buttons.set(c.key,b);fragment.append(b);
      }
      map.append(fragment);
    }
    if(lastSlot===slot)return;
    lastSlot=slot;signatures.clear();
    for(const c of cells.values()){
      const code=(SURFACES[slot]||SURFACES[0])[c.offset];
      const texture={a:'Dirt_A',b:'Dirt_B',c:'Dirt_C',d:'WoodPlatform_A',e:'WoodPlatform_B',f:'WoodPlatform_A'}[code];
      const b=buttons.get(c.key);
      b.style.setProperty('--tile','url("'+sprite('tiles',texture)+'")');
      b.dataset.base='cell'+(c.walk?' walk':'')+(code==='f'?' mirror':'');
    }
  }
  const blocked=t=>t!=null && t.objectType!=='crystal';
  function drawCell(c,state){
    const b=buttons.get(c.key), t=tileAt(data,c), plan=config.plan[c.key];
    const unavailable=!data.garden[c.field];
    const type=t?.objectType, kind=t?.crystalType;
    const grouped=view==='mutations',destroy=view==='destroy',i=c.index,ids=c.walk?[]:state?.bySlot?.get(i)||[];
    const selectable=destroy&&!c.walk&&destroyable.has(i);
    const checked=selectable&&destroySelection.has(i);
    const reason=destroy&&!c.walk?state?.reasons.get(i):'';
    const fill=grouped&&ids.length?weatherFill(ids,mutation):'';
    const filtering=grouped&&type==='plant'&&(!!mutation||selectedCrops.size>0);
    const match=filtering&&includesCrop(selectedCrops,t)&&(!mutation||ids.includes(mutation));
    const faded=filtering&&!match;
    const zone=!c.walk&&state?.plan?.covered.has(i),center=zone&&state.plan.zones.includes(i);
    const home=!c.walk&&state?.homes?.has(i),away=!c.walk&&state?.away?.has(i);
    const stamp=[view,type,t?.species,t?.decorId,t?.eggId,kind,plan,unavailable,t?.remainingActiveSeconds===0,
      ids.join(','),fill,match,faded,zone,center,home,away,selectable,checked,reason].join('|');
    if(signatures.get(c.key)===stamp)return;
    signatures.set(c.key,stamp);
    let cls='',desc='빈칸',src='',fallback='';
    b.disabled=unavailable||blocked(t);
    if(unavailable){cls='other';desc='동기화 대기';}
    else if(type==='plant'||type==='seed'){
      cls='plant';fallback=t.species||'씨앗';desc=fallback+' 씨앗';
      src=sprite('seeds',seedNames[fallback]||fallback);
    }else if(type==='decor'){cls='decor';desc=t.decorId||'장식';}
    else if(b.disabled){cls='other';desc=t.eggId||'사용 중';}
    else if(plan || type==='crystal'){
      const live=type==='crystal' && t.remainingActiveSeconds!==0;
      cls=plan?'plan'+(live && kind===plan?'':' waiting'):'live';
      fallback=plan||kind||'보석';
      desc=(live?name(kind||'')+' Crystal · ':'')+(plan?name(plan)+' 설정':'미설정');
      if(live && (!plan||kind===plan))src=sprite('items',fallback+'Crystal');
      else src=shardSprite(fallback);
    }
    if(destroy){
      b.disabled=!selectable;
      if(type==='plant')desc=t.species+(reason?' · '+reason:' · 우클릭 즉시 파괴');
    }else if(view!=='edit'){
      b.disabled=unavailable||c.walk||!state||(!grouped&&(!!plan||home||away||t!=null&&type!=='plant'));
      if(type==='plant')desc=t.species+' · '+(ids.join(' / ')||'변이 없음');
      if(home||away)desc+=' · 원상복구 예약';
      if(zone)cls+=' zone';
      if(center)cls+=' center';
      if(match||away)cls+=' match';
      else if(faded)cls+=' faded';
      if(home)cls+=' origin';
    }
    b.className=b.dataset.base+' '+cls;
    if(fill)b.style.setProperty('--weather',fill);
    else b.style.removeProperty('--weather');
    b.title=view==='edit'?c.label+' · '+desc:desc;
    b.setAttribute('aria-label',c.label+' · '+desc);
    b.replaceChildren();
    if(src)b.append(picture(src,fallback));
    if(selectable)b.setAttribute('aria-pressed',String(checked));else b.removeAttribute('aria-pressed');
    if(checked){
      const mark=uiIcon('check');
      mark.classList.add('crop-check');mark.setAttribute('stroke-width','3.5');b.append(mark);
    }
  }
  function paint(){
    const online=!!connected();
    board.hidden=!online;
    panel.style.setProperty('--field-width',Math.round(533*zoom/100)+'px');
    panel.style.setProperty('--mobile-width',zoom*23/12+'%');
    badge.textContent=!online?'연결 대기':busy==='pickup'?'회수 중':paused?'확인 필요':busy?'설치 중':config.auto?'지속 설치 ON':'지속 설치 OFF';
    if(busy==='plant')badge.textContent='작물 작업 중';
    badge.classList.toggle('off',!online||paused||!config.auto);
    badge.classList.toggle('online',online);
    const hint=view==='destroy'?'파괴한 작물은 복구할 수 없습니다.':view==='edit'?'칸을 눌러 설치할 도구를 선택하세요.':view==='mutations'?
      '같은 포기의 열매는 함께 이동합니다.':'담기와 옮겨심기에는 화분이 필요합니다.';
    const message=status||hint;
    if(footer.textContent!==message)footer.textContent=message;
    autoToggle.checked=!!config.auto;
    autoToggle.disabled=manageTab.disabled=panel.querySelector('.manage').disabled=!online||busy==='pickup'||busy==='plant';
    for(const b of panel.querySelectorAll('.batch button'))b.disabled=!online||!!busy;
    map.inert=dialog.inert=busy==='pickup'||busy==='plant';
    gatherOptions.inert=busy==='plant';
    destroyOptions.inert=!!busy;
    destroyOptions.hidden=destroyHelp.hidden=destroyActions.hidden=!online;
    stopBtn.hidden=busy!=='plant';stopBtn.disabled=stopPlants;
    gatherOptions.hidden=inspectLine.hidden=cropHelp.hidden=mutNote.hidden=!online;
    if(!online)summary.textContent='내 밭을 기다리고 있습니다.';
    if(online && mapDirty){
      mapDirty=false;
      buildMap();
      const state=view==='edit'?null:view==='destroy'?drawDestroy():drawPlants();
      let active=0;
      for(const c of cells.values()){
        drawCell(c,state);
        const t=tileAt(data,c);
        if(t?.objectType==='crystal' && t.remainingActiveSeconds!==0 && t.crystalType===config.plan[c.key])active++;
      }
      if(view==='edit')summary.textContent='설정 '+Object.keys(config.plan).length+'칸  ·  가동 '+active+'칸';
    }
    if(view==='destroy'){
      destroyStop.hidden=!destroyRunning;destroyStop.disabled=stopPlants;
      exceptBtn.hidden=destroyBtn.hidden=destroyRunning;
      destroyBtn.disabled=!online||!!busy||!destroySelection.size||!!shovelProblem();
      exceptBtn.disabled=destroyBtn.disabled||destroySelection.size>=destroyable.size;
    }
    gatherBtn.disabled=!online||!!busy||!hasMoves;
    returnBtn.disabled=!online||!!busy||!hasReturns;
    if(online && detailOpen())refreshDetail();
    position(panel);
  }
  function setView(managing){
    panel.classList.toggle('managing',managing);
    panel.dataset.view=view;
    for(const [key,b] of [['edit',homeTab],['mutations',mutationTab],['crops',cropTab],['destroy',destroyTab]])
      b.setAttribute('aria-pressed',String(!managing&&view===key));
    board.title=view==='edit'?'빈칸을 눌러 도구 선택 · 분홍색 점선은 설치 대기':'';
    manageTab.setAttribute('aria-pressed',String(managing));
    // Keep the existing field nodes and scroll position while managing locations.
    if(managing){
      dialog.setAttribute('role','region');dialog.removeAttribute('aria-modal');
      workspace.append(dialog);
    }else{
      dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
      overlay.append(dialog);
    }
  }
  function closeDetail(){
    if(!detail)return;
    const managing=detail.key==='manage';
    detail=null;overlay.hidden=true;dialog.replaceChildren();panel.inert=false;
    if(managing){setView(false);position(panel);}
    returnFocus?.focus({preventScroll:true});returnFocus=null;
  }
  function openDetail(key){
    if(!connected())return;
    const managing=key==='manage';
    const crop=!managing&&view==='crops';
    if(!managing&&!crop&&(blocked(tileAt(data,cells.get(key)))||!data.garden[cells.get(key).field]))return;
    if(crop&&(busy||buttons.get(key).disabled))return;
    if(!managing&&!crop&&!cells.get(key).walk&&!config.plan[key]){
      try{
        if(reserved(readBook(),cells.get(key).index))return toast('변이 탭에서 먼저 원상복구하세요.');
      }catch(e){return toast(e.message);}
    }
    if(!detail)returnFocus=shadow.activeElement;
    detail={key,rows:[],crop};dialog.replaceChildren();
    setView(managing);
    panel.inert=!managing;overlay.hidden=managing;
    const top=el('div','line');
    const title=managing?'설치 관리':cells.get(key).label+(crop?(tileAt(data,cells.get(key))?' · 작물 정보':' · 가방에서 심기'):' · 도구 선택');
    dialog.setAttribute('aria-label',title);
    const back=tabLabels[view]+' 탭으로 돌아가기';
    const close=btn('','close',closeDetail,managing?back:'팝업 닫기');
    close.append(uiIcon('close',16));
    top.append(el('strong','',title),close);dialog.append(top);
    if(managing){
      management();dialog.append(btn(back,'return',closeDetail));
      position(panel);
    }else if(crop)cropPicker(cells.get(key));
    else picker(cells.get(key));
    refreshDetail();close.focus({preventScroll:true});dialog.scrollTop=0;
  }
  function removePlan(key){
    if(!connected()||!config.plan[key])return;
    if(busy)return toast('진행 중인 작업이 끝나면 다시 눌러주세요.');
    const cell=cells.get(key);
    if(config.collectOnRemove && crystalAt(cell))return collect(cell);
    clearPlan(key);
  }
  function clearPlan(key){
    update(o=>delete o.plan[key]);
    if(detail?.key==='manage')openDetail('manage');else if(detail?.key===key)closeDetail();
  }
  function management(){
    dialog.append(el('div','help','지속 설치는 1분 이하일 때 보충합니다. 한 번 전체 설치는 빈칸에 설치하고 8시간 미만인 칸에 한 개씩 보충합니다.'));
    for(const [key,label,hint] of [
      ['storage','보관함 속 도구 사용','도구 보관함에서 필요한 만큼 한 개씩 꺼냅니다.'],
      ['locked','잠긴 도구 사용','잠금을 잠시 풀고 사용 후 남은 도구를 다시 잠급니다.'],
      ['collectOnRemove','설정 해제 시 회수','해제한 칸의 크리스탈을 가방으로 돌려보냅니다.'],
      ['antiAfk','Anti-AFK · 백그라운드 접속 유지','창 최소화·복원과 탭 전환 시 불필요한 재접속을 줄입니다.']
    ]){
      const row=el('label','option switch'), desc=el('div','grow'), toggle=el('input');
      desc.append(el('b','',label),el('small','',hint));
      toggle.type='checkbox';toggle.checked=config[key];toggle.setAttribute('aria-label',label);
      toggle.onchange=()=>update(o=>o[key]=toggle.checked,key==='antiAfk');
      row.append(desc,toggle);dialog.append(row);
    }
    const row=el('div','option scale'),scale=el('input'),label=el('b','grow','밭 크기 '+zoom+'%');
    scale.type='range';scale.min='75';scale.max='180';scale.step='5';scale.value=String(zoom);
    scale.setAttribute('aria-label','밭 크기');
    scale.oninput=()=>{zoom=Number(scale.value);label.textContent='밭 크기 '+zoom+'%';refresh();};
    scale.onchange=()=>write('zoom.'+account,zoom);
    row.append(label,scale,btn('기본값','',()=>{scale.value='100';scale.oninput();scale.onchange();}));
    dialog.append(row);
    const plans=Object.entries(config.plan);
    dialog.append(el('div','sub','설정한 위치 · '+plans.length+'칸'));
    if(!plans.length)dialog.append(el('small','','밭에서 빈칸을 눌러 도구를 선택하세요.'));
    for(const [key,kind] of plans){
      const c=cells.get(key),row=el('div','entry'), info=el('div','grow'),note=el('small');
      info.append(el('b','',c.label+' · '+name(kind)),note);
      row.append(picture(shardSprite(kind),kind),info,btn('해제','remove',()=>removePlan(key),c.label+' 설정 해제'));
      dialog.append(row);detail.rows.push({kind,c,note});
    }
  }
  function picker(c){
    const plan=config.plan[c.key], options=el('div','choices');
    detail.info=el('div','help');dialog.append(detail.info,options);
    for(const kind of TYPES){
      const choice=btn('','choice'+(plan===kind?' selected':''),()=>{
        if(!connected()||blocked(tileAt(data,c)))return;
        update(o=>o.plan[c.key]=kind);closeDetail();
      },name(kind)+' Shard 선택');
      const icons=el('div','actions'),stock=el('small'),count=el('small');
      icons.append(picture(shardSprite(kind),kind),picture(sprite('items',kind+'Crystal'),kind));
      choice.append(icons,el('b','',name(kind)+' Shard'),stock,count);
      choice.setAttribute('aria-pressed',String(plan===kind));
      options.append(choice);detail.rows.push({kind,stock,count});
    }
    dialog.append(el('div','help','새 샤드 4시간 · 회수한 도구는 남은 시간만큼 작동합니다. 자동 보충은 1분 이하, 한 번 전체 설치은 8시간 미만입니다.'));
    if(plan){
      detail.remove=btn('이 칸 설정 해제','remove',()=>removePlan(c.key));
      dialog.append(detail.remove);
    }
  }
  function duration(t){
    const s=t?.remainingActiveSeconds;
    if(!finite(s))return '';
    if(s<=0)return '만료';
    if(s<=REFILL_AT)return s+'초 남음';
    const m=Math.ceil(s/60);
    return (m>=60?Math.floor(m/60)+'시간 ':'')+m%60+'분 남음';
  }
  function refreshDetail(){
    if(detail.crop)return;
    const counts=activeCounts(data);
    if(detail.info){
      const t=tileAt(data,cells.get(detail.key));
      if(blocked(t)){closeDetail();return;}
      if(detail.remove)detail.remove.textContent=config.collectOnRemove && crystalAt(cells.get(detail.key))?
        '이 칸 설정 해제 및 회수':'이 칸 설정 해제';
      detail.info.textContent=(t?name(t.crystalType||'')+' Crystal · '+duration(t)+' / ':'')+
        (config.auto&&!paused?'선택하면 설치 가능한 칸에 바로 설치합니다.':'위치를 저장한 후 한 번 전체 설치로 설치하세요.');
    }
    for(const {kind,c,note,stock,count} of detail.rows){
      if(note){
        const reason=target(data,c,kind,counts);
        const t=tileAt(data,c);
        note.textContent=reason==='설치됨'?duration(t)||reason:
          reason || (t?duration(t)+' · ':'')+(choose(data.inventory,kind,config).reason||(t?'보충 대기':'설치 대기'));
      }else{
        const items=sources(data.inventory,kind);
        const total=stored=>items.reduce((n,i)=>n+(i.stored===stored?i.quantity:0),0);
        const reason=choose(data.inventory,kind,config).reason;
        stock.textContent='가방 '+total(false)+' · 보관함 '+total(true);
        count.textContent='가동 '+counts[kind]+'/'+limit(kind)+(reason?' · '+reason:'');
      }
    }
  }

  const positions=new Map();
  // Original Snail 1.11.5 anchors the primary icon, not the bar's left edge.
  let barBounds;
  function placeTools(p){
    const size=Math.min(44,Math.max(1,Math.floor((innerWidth-16)/2)));
    const x=finite(p?.left)?p.left:innerWidth-60;
    const reverse=x+size/2>innerWidth/2;
    const width=2*size, offset=reverse?size:0;
    const left=Math.max(8,Math.min(innerWidth-width-8,x-offset));
    let top=Math.max(8,Math.min(innerHeight-size-8,finite(p?.top)?p.top:innerHeight*.35));
    // When both scripts start at the same default position, keep both reachable.
    if(!p){
      const other=document.getElementById('snail-in-cherry')?.shadowRoot?.querySelector('.icon-bar')?.getBoundingClientRect();
      if(other && other.left<left+width && other.right>left && other.top<top+size && other.bottom>top)
        top=other.bottom+size+8<=innerHeight?other.bottom:Math.max(8,other.top-size);
    }
    barBounds={left,top,right:left+width,bottom:top+size,anchor:left+offset};
    tools.style.flexDirection=reverse?'row-reverse':'row';
    tools.style.setProperty('--icon-size',size+'px');
    tools.style.left=left+'px';tools.style.top=top+'px';
  }
  function position(node,p=positions.get(node)){
    if(!node||node.hidden)return;
    if(node===tools)return placeTools(p);
    const w=node.offsetWidth,h=node.offsetHeight;
    let left=Math.max(8,Math.min(innerWidth-w-8,finite(p?.left)?p.left:(innerWidth-w)/2));
    let top=Math.max(8,Math.min(innerHeight-h-8,finite(p?.top)?p.top:(innerHeight-h)/2));
    if(!p && barBounds && left<barBounds.right && left+w>barBounds.left && top<barBounds.bottom && top+h>barBounds.top){
      if(barBounds.left>=w+16)left=barBounds.left-w-8;
      else if(innerWidth-barBounds.right>=w+16)left=barBounds.right+8;
      else if(innerHeight-barBounds.bottom>=h+16)top=barBounds.bottom+8;
      else if(barBounds.top>=h+16)top=barBounds.top-h-8;
    }
    node.style.left=left+'px';node.style.top=top+'px';
  }
  function draggable(node,handle,key){
    let drag=null,suppress=false;
    positions.set(node,read(key));
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0 || drag || !event.isPrimary || node===panel && event.target.closest('button,label,input'))return;
      const capture=node===tools?event.target.closest('button'):event.target;
      if(!capture)return;
      suppress=false;
      const {left,top}=node===tools?{left:barBounds.anchor,top:barBounds.top}:node.getBoundingClientRect();
      drag={id:event.pointerId,capture,left,top,x:event.clientX,y:event.clientY};
      capture.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      const pos={left:drag.left+dx,top:drag.top+dy};
      if(node!==tools)positions.set(node,pos);
      position(node,pos);
    });
    function finish(e){
      if(!drag||drag.id!==e.pointerId)return;
      const {capture,moved}=drag;drag=null;suppress=!!moved;
      if(capture.hasPointerCapture(e.pointerId))capture.releasePointerCapture(e.pointerId);
      if(moved && !node.hidden){
        const {left,top}=node===tools?{left:barBounds.anchor,top:barBounds.top}:node.getBoundingClientRect();
        positions.set(node,{left,top});write(key,{left,top});
        if(node===tools)position(panel);
      }
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finish);
    handle.addEventListener('click',e=>{
      if(suppress && e.detail){e.preventDefault();e.stopImmediatePropagation();suppress=false;}
    },true);
  }
  function mount(){
    const host=el('div');host.id='snail-gem';
    host.dataset.snailVersion=VERSION;
    document.documentElement.append(host);shadow=host.attachShadow({mode:'open'});
    tools=el('div','tools');panel=el('section','panel');panel.hidden=true;
    panel.setAttribute('aria-label','Snail Gem');
    function hide(){
      if(view==='destroy'){
        if(destroyRunning)stopPlants=true;
        destroySelection.clear();mapDirty=true;
      }
      closeDetail();panel.hidden=true;
    }
    const launch=btn('','',()=>{
      if(visible())hide();else{panel.hidden=false;paint();}
    },'Snail Gem 열기');
    launch.title+=' · Alt+X 아이콘 숨기기/표시';
    plus=btn('','',()=>run(true),'설정한 빈칸에 설치하고 8시간 미만인 칸에 한 개씩 보충');
    launch.append(uiIcon('gem',23));plus.append(uiIcon('plus',23));
    tools.append(launch,plus);
    const head=el('header'),brand=el('div','brand'),actions=el('div','actions');
    const title=el('div','app-name');
    title.append(el('strong','','Snail Gem'),el('small','version','v'+VERSION));
    brand.append(uiIcon('gem',20),title);
    badge=el('span','badge');
    autoToggle=el('input');autoToggle.type='checkbox';autoToggle.setAttribute('aria-label','지속 설치');
    autoToggle.onchange=()=>update(o=>o.auto=autoToggle.checked);
    const autoLabel=el('label','auto-label switch','지속 설치');
    autoLabel.title='빈칸에 바로 설치하고 남은 시간이 1분 이하면 한 개씩 보충합니다.';
    autoLabel.append(autoToggle);
    const manage=btn('','manage',()=>openDetail('manage'),'설치관리'),close=btn('','close',hide,'밭 닫기');
    manage.append(uiIcon('tools',15));close.append(uiIcon('close',16));
    actions.append(autoLabel,manage,close);head.append(brand,actions);
    const body=el('div','body'), stats=el('div','stats'), legend=el('div','legend'),mobile=el('div','mobile');
    summary=el('b');board=el('div','board');map=el('div','map');
    for(const [cls,label] of [['plant','씨앗'],['decor','장식'],['plan','설정'],['live','미설정 크리스탈'],['other','기타']]){
      const item=el('span');item.append(el('i',cls),label);legend.append(item);
    }
    mobile.append(btn('‹ 왼쪽','',()=>board.scrollLeft=0),btn('오른쪽 ›','',()=>board.scrollLeft=board.scrollWidth));
    stats.append(summary,mobile);
    board.append(map);
    bindField();
    const caption=el('div','caption'), batch=el('div','actions batch');
    const pickup=btn('지금 전체 회수','remove',()=>collect());
    pickup.title='미설정 크리스탈까지 모두 회수합니다. 위치는 저장하고 지속 설치는 끕니다.';
    const once=btn('한 번 전체 설치','once',()=>run(true),plus.title);
    pickup.prepend(uiIcon('minus',15));once.prepend(uiIcon('plus',15));
    batch.append(pickup,once);
    caption.append(legend,batch);board.title='빈칸을 눌러 도구 선택 · 분홍색 점선은 설치 대기';
    body.append(stats);plantControls(body);body.append(caption);
    const rail=el('nav','tabs'),bottom=el('footer');
    homeTab=btn('수정','',()=>showField('edit'));
    mutationTab=btn('변이','',()=>showField('mutations'));mutationTab.prepend(uiIcon('mutate',19));
    cropTab=btn('작물','',()=>showField('crops'));cropTab.prepend(uiIcon('crop',19));
    destroyTab=btn('파괴','destroy-tab',()=>showField('destroy'));destroyTab.prepend(uiIcon('trash',19));
    manageTab=btn('관리','',()=>{if(detail?.key!=='manage')openDetail('manage');});
    homeTab.prepend(uiIcon('field',19));manageTab.prepend(uiIcon('tools',19));
    rail.setAttribute('aria-label','Gem 메뉴');rail.append(homeTab,mutationTab,cropTab,destroyTab,manageTab);
    workspace=el('div','workspace');workspace.append(rail,body);
    footer=el('span','message');footer.setAttribute('role','status');
    bottom.append(badge,footer);panel.append(head,workspace,bottom);
    overlay=el('div','overlay');overlay.hidden=true;
    dialog=el('section','dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    setView(false);overlay.onclick=e=>{if(e.target===overlay)closeDetail();};
    notification=el('div','toast');notification.hidden=true;notification.setAttribute('role','status');
    shadow.append(el('style','',styles),tools,panel,overlay,notification);
    draggable(tools,tools,'tools');draggable(panel,head,'panel');position(tools);
    // Let Original Snail finish its synchronous positioning before checking overlap.
    let layoutFrame;
    function relayout(){
      if(layoutFrame)return;
      layoutFrame=requestAnimationFrame(()=>{layoutFrame=null;position(tools);position(panel);});
    }
    relayout();
    page.addEventListener('keydown',e=>{
      if(!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || e.isComposing)return;
      // The physical X key also works when the Korean layout reports ㅌ.
      if(e.code!=='KeyX' && (e.code || e.key?.toLowerCase()!=='x'))return;
      const target=e.composedPath()[0];
      if(target?.isContentEditable || target?.closest?.('textarea,select,input:not([type=checkbox]),[role="textbox"]'))return;
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      tools.hidden=!tools.hidden;
      if(!tools.hidden)position(tools);
    },true);
    window.addEventListener('resize',relayout);
    shadow.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'){if(detail)closeDetail();else hide();}
      if(e.key==='Tab' && detail && detail.key!=='manage'){
        const list=dialog.querySelectorAll('button,input'), first=list[0],last=list[list.length-1];
        if(shadow.activeElement===(e.shiftKey?first:last)){
          e.preventDefault();(e.shiftKey?last:first).focus();
        }
      }
    });
    for(const type of ['pointerdown','pointerup','click','wheel','keyup'])
      shadow.addEventListener(type,e=>e.stopPropagation());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();schedule();}});
  }
  connect();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
