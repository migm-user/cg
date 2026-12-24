// ==UserScript==
// @name         Snail Gem
// @namespace    Snail Gem
// @author       0_"
// @version      1.3.1
// @description  내 밭의 샤드·크리스탈 위치별 자동 보충, 전체 설치 및 회수, Anti-AFK 백그라운드 접속 유지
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
  const VERSION=(typeof GM_info!=='undefined' && GM_info?.script?.version) || '1.3.1';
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
  if(typeof module!=='undefined' && module.exports && typeof window==='undefined'){
    module.exports={cells,SURFACES,choose,placement,settings,target,sources,activeCounts,mySlot};return;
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
      paused=false;
      closeDetail();
      config=id?settings(read(profile())):settings();
      background.sync();
      needsRestore=!!(id && read(journal()));
      status=id?'칸을 눌러 설치할 도구를 선택하세요.':'내 밭 동기화 대기';
      if(typeof GM_addValueChangeListener==='function' && id && !watched.has(id)){
        watched.add(id);
        GM_addValueChangeListener(PREFIX+profile(),(_key,_old,value,remote)=>{
          if(remote && account===id){config=settings(value);background.sync();changes++;mapDirty=true;closeDetail();refresh();schedule();}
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
      if(/^inventory(?:\/(?:items|storages|favoritedItemIds|toolRing)(?:\/|$)|$)/.test(field))dirty=true;
      else if(/^garden(?:\/(?:boardwalkTileObjects|tileObjects)(?:\/\d+(?:\/(?:objectType|species|crystalType|decorId|eggId))?)?)?$/.test(field))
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
    if(busy){if(manual)toast(busy==='pickup'?'회수 중입니다.':'이미 설치 중입니다.');return;}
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
      let counts=activeCounts(data);
      for(const [key,kind] of plans){
        if(!valid())break;
        const cell=cells.get(key);
        let reason=target(data,cell,kind,counts,manual), source;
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
    .tabs{display:flex;flex-direction:column;align-items:stretch;width:51px;padding:8px 4px;gap:6px;background:var(--bar);flex:none}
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
    .panel{width:610px}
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
    .board{overflow:auto;overscroll-behavior:contain;border-radius:5px;background:#111419}
    .map{display:grid;grid-template-columns:repeat(23,minmax(0,1fr));gap:1px;isolation:isolate}
    .cell{position:relative;aspect-ratio:1;min-width:0;min-height:0;display:grid;place-items:center;
      border-radius:0;border:0;padding:0;background:#9c653e;color:#fff;isolation:isolate}
    .cell.walk{background:#ba895d}
    .cell:before,.cell:after{position:absolute;inset:0;content:"";pointer-events:none}
    .cell:before{background:var(--tile) center / 100% 100% no-repeat;z-index:-2}
    .cell.mirror:before{transform:scaleX(-1)}
    .cell:after{background:var(--fill,transparent);box-shadow:inset 0 0 0 .65px #48251259;z-index:-1}
    .walk:after{box-shadow:inset 0 0 0 .5px #40240e36}
    .cell.plan:after{box-shadow:inset 0 0 0 1.5px #fff0f899}
    .cell.waiting:after{border:1.5px dashed #a53867}
    .cell:enabled:is(:hover,:focus-visible){outline:2px solid #fffcce;outline-offset:-2px;z-index:1;box-shadow:0 0 0 2px #412b1f}
    .cell:enabled:hover:after{background:#fff6}
    img{object-fit:contain;image-rendering:pixelated;user-select:none;pointer-events:none}
    .cell img{position:absolute;inset:6%;width:88%;height:88%;filter:drop-shadow(0 1px 1px #30170766)}
    .cell span{font-size:10px;color:#302821;font-weight:bold}
    .cell:disabled{opacity:1}.cell{border-radius:1px}
    .cell:after{background:var(--fill,#12172363)}.walk:after{background:var(--fill,#221d285c)}
    .caption{flex-direction:column;align-items:stretch;gap:0}
    .batch button{display:flex;align-items:center;justify-content:center;gap:5px;flex:1;font-weight:600;min-height:33px;white-space:nowrap}
    .once{background:var(--accent);border-color:transparent}.once:enabled:hover{background:#4b70ce}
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
    @media(max-width:565px),(max-height:340px){
      .workspace{flex-direction:column}
    .tabs{width:auto;flex-direction:row;padding:5px 10px}
    .tabs button{flex:1;flex-direction:row;height:31px}
    .tabs svg{width:15px}
      .map{min-width:calc(100% * 23 / 12);gap:0}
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
    tools:'M3 5h3m4 0h11M3 12h11m4 0h3M3 19h4m4 0h10M6 3h4v4H6zM14 10h4v4h-4zM7 17h4v4H7z',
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
  function drawCell(c){
    const b=buttons.get(c.key), t=tileAt(data,c), plan=config.plan[c.key];
    const unavailable=!data.garden[c.field];
    const type=t?.objectType, kind=t?.crystalType;
    const stamp=[type,t?.species,t?.decorId,t?.eggId,kind,plan,unavailable,t?.remainingActiveSeconds===0].join('|');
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
    b.className=b.dataset.base+' '+cls;
    b.title=c.label+' · '+desc;b.setAttribute('aria-label',b.title);
    b.replaceChildren();
    if(src)b.append(picture(src,fallback));
  }
  function paint(){
    const online=!!connected();
    board.hidden=!online;
    badge.textContent=!online?'연결 대기':busy==='pickup'?'회수 중':paused?'확인 필요':busy?'설치 중':config.auto?'지속 설치 ON':'지속 설치 OFF';
    badge.classList.toggle('off',!online||paused||!config.auto);
    badge.classList.toggle('online',online);
    if(footer.textContent!==status)footer.textContent=status;
    autoToggle.checked=!!config.auto;
    autoToggle.disabled=manageTab.disabled=panel.querySelector('.manage').disabled=!online||busy==='pickup';
    for(const b of panel.querySelectorAll('.batch button'))b.disabled=!online||!!busy;
    map.inert=dialog.inert=busy==='pickup';
    if(!online)summary.textContent='내 밭을 기다리고 있습니다.';
    if(online && mapDirty){
      mapDirty=false;
      buildMap();
      let active=0;
      for(const c of cells.values()){
        drawCell(c);
        const t=tileAt(data,c);
        if(t?.objectType==='crystal' && t.remainingActiveSeconds!==0 && t.crystalType===config.plan[c.key])active++;
      }
      summary.textContent='설정 '+Object.keys(config.plan).length+'칸  ·  가동 '+active+'칸';
    }
    if(online && detailOpen())refreshDetail();
    position(panel);
  }
  function setView(managing){
    panel.classList.toggle('managing',managing);
    homeTab.setAttribute('aria-pressed',String(!managing));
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
    if(!managing&&(blocked(tileAt(data,cells.get(key)))||!data.garden[cells.get(key).field]))return;
    if(!detail)returnFocus=shadow.activeElement;
    detail={key,rows:[]};dialog.replaceChildren();
    setView(managing);
    panel.inert=!managing;overlay.hidden=managing;
    const top=el('div','line');
    const title=managing?'설치 관리':cells.get(key).label+' · 도구 선택';
    dialog.setAttribute('aria-label',title);
    const close=btn('','close',closeDetail,managing?'내 밭으로 돌아가기':'팝업 닫기');
    close.append(uiIcon('close',16));
    top.append(el('strong','',title),close);dialog.append(top);
    if(managing){
      management();dialog.append(btn('내 밭으로 돌아가기','return',closeDetail));
      position(panel);
    }else picker(cells.get(key));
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
    function hide(){closeDetail();panel.hidden=true;}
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
    map.addEventListener('click',e=>{
      const b=e.target.closest('.cell');if(b&&!b.disabled)openDetail(b.dataset.key);
    });
    const caption=el('div','caption'), batch=el('div','actions batch');
    const pickup=btn('지금 전체 회수','remove',()=>collect());
    pickup.title='미설정 크리스탈까지 모두 회수합니다. 위치는 저장하고 지속 설치는 끕니다.';
    const once=btn('한 번 전체 설치','once',()=>run(true),plus.title);
    pickup.prepend(uiIcon('minus',15));once.prepend(uiIcon('plus',15));
    batch.append(pickup,once);
    caption.append(legend,batch);board.title='빈칸을 눌러 도구 선택 · 분홍색 점선은 설치 대기';
    body.append(stats,board,caption);
    const rail=el('nav','tabs'),bottom=el('footer');
    homeTab=btn('내 밭','',closeDetail);
    manageTab=btn('관리','',()=>{if(detail?.key!=='manage')openDetail('manage');});
    homeTab.prepend(uiIcon('field',19));manageTab.prepend(uiIcon('tools',19));
    rail.setAttribute('aria-label','Gem 메뉴');rail.append(homeTab,manageTab);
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
