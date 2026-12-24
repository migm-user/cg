// ==UserScript==
// @name         Original Snail
// @namespace    Original Snail
// @author       0_"
// @version      1.11.6
// @description  독립 상점 구매·알 심기·부화·펫 판매·펫 먹이·펫 성장·화분 담기·변이 지우기·인벤토리 잠금·작물 관리·작물 보존·일기 예보·단축키·스킨과 설정 백업
// @match        https://1227719606223765687.discordsays.com/*
// @match        https://magiccircle.gg/r/*
// @match        https://magicgarden.gg/r/*
// @match        https://starweaver.org/r/*
// @run-at       document-start
// @inject-into  page
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      mg-api.ariedam.fr
// @connect      magicgarden.gg
// @connect      discord.com
// @connect      raw.githubusercontent.com
// @updateURL    https://raw.githubusercontent.com/migm-user/cg/main/Original%20Snail.user.js
// @downloadURL  https://raw.githubusercontent.com/migm-user/cg/main/Original%20Snail.user.js
// ==/UserScript==

/* Protocol and geometry checked against the supplied Arie's Mod 3.2.217 and
 * MG-AFK-Portable sources. No other mod, local server or injected atom store is
 * required. This file observes the game's existing connection; it never logs in
 * or creates a second game connection. Native team reads use the game's own
 * state store, never another mod's saved teams. CommonJS exports are for tests. */
(function () {
  'use strict';
  // Preserve the namespace, storage keys and DOM bridge when renaming/updating.
  const VERSION = '1.11.6', KEY = 'snail-in-cherry.settings.v1';
  // 각 모드의 화면 요소 ID와 고정 다운로드 주소를 등록합니다.
  const RECOMMENDED_MODS = [
    {name:'Original Snail',description:'편의성 모드, 항상 표시',hostId:'snail-in-cherry',url:'https://raw.githubusercontent.com/migm-user/cg/main/Original%20Snail.user.js'},
    {name:'Snail Gem',description:'크리스탈 설치 관리 모드, Alt+X',hostId:'snail-gem',url:'https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Gem.user.js'},
    {name:'Snail Sorter',description:'아이템 정렬 및 펫 네이밍 획일화 모드, Alt+X',hostId:'snail-sorter',url:'https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Sorter.user.js'},
  ];
  const API = 'https://mg-api.ariedam.fr';
  const FIELDS = { Seed: 'species', Egg: 'eggId', Tool: 'toolId', Decor: 'decorId' };
  const COLS = 20, ROWS = 10, CAPACITY = 98;
  const clone = value => JSON.parse(JSON.stringify(value));
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const quantity = item => finite(item?.quantity) ? Math.max(0, item.quantity) : 1;
  const itemId = item => String(item?.[FIELDS[item?.itemType]] || '');
  const choiceKey = item => `${item.itemType}:${itemId(item)}`;
  // v2315 is the last opt-in catalog. Old settings omit unchecked keys.
  // Keep this baseline fixed so future releases and imports retain the same defaults.
  const OPT_IN_SHOP_ITEMS={
    Seed:new Set('Carrot Cabbage Strawberry Aloe Beet Daisy PurpleDaisy Clover FourLeafClover Rose FavaBean Delphinium Snowdrop SnowdropDouble Blueberry Apple OrangeTulip Tomato Daffodil Corn Watermelon Echeveria Pumpkin Cattail VariegatedCattail Pear Gentian Lavender Coconut PineTree Banana Leek Lily Saffron Cardoon Camellia Squash Peach BurrosTail Persimmon Mushroom Cactus Bamboo Eggplant PricklyPear VioletCort Chrysanthemum Date Grape Poinsettia Habanero Pepper Ube Milkcap Lemon PassionFruit DragonFruit Cacao Lychee Sunflower Marigold Dawnbreaker Emberbloom Embercrown Starweaver ThunderCelestial ThunderCelestialShroomPlant DawnCelestial MoonCelestial GhostPlant Foxfire Witchfire DeadlyNightshade'.split(' ')),
    Egg:new Set('CommonEgg UncommonEgg RareEgg LegendaryEgg SnowEgg DawnEgg ThunderEgg AmberEgg HorseEgg MythicalEgg SpookyEgg WinterEgg'.split(' ')),
    Tool:new Set('WateringCan PlanterPot CropCleanser HydroCleanser LunarCleanser Camera WetPotion ChilledPotion DawnlitPotion DawnboundPotion Shovel CarvingKnife FrozenPotion ThunderstruckPotion ThunderchargedPotion AmberlitPotion AmberboundPotion GoldPotion ReplenishPotion XPPotion RainbowPotion DawnCapsule AmberCapsule RainWardShard SnowWardShard ThunderWardShard HungerShard XPShard StrengthShard'.split(' ')),
    Decor:new Set('SmallRock MediumRock LargeRock HayBale StringLights ColoredStringLights PaperLantern FanousLantern SmallGravestone WoodCaribou WoodBench WoodStoolShort WoodStool WoodArch WoodPergola WoodBridge WoodLampPost WoodOwl WoodFrog WoodBirdhouse WoodWindmill MediumGravestone StoneCaribou StoneBench StoneArch StoneBridge StoneLampPost StoneGnome StoneGnomess StoneBirdbath StonePedestal LargeGravestone MarbleCaribou MarbleBench MarbleArch MarbleBridge MarblePedestal MarbleLampPost MarbleBlobling MarbleKnight MarbleFountain StoneMoonGate StoneTorch StoneFirepit MiniFairyCottage Cauldron HauntLamp CroakwardenLamp HaySheave Spiderweb StoneGargoyle WindchimeMoon WindchimeStar WindSpinner WindTurner StrawScarecrow MiniFairyForge MiniFairyKeep MiniWizardTower MiniFairyCastle FeedingTrough DecorShed PetHutch SeedSilo ToolShack WeatherStation BoobooBooth'.split(' '))
  };
  function buyEnabled(settings,type,id) {
    const key=type+':'+id;
    if(own(settings.buy,key))return settings.buy[key]===true;
    return !!id && own(OPT_IN_SHOP_ITEMS,type) && !OPT_IN_SHOP_ITEMS[type].has(id);
  }
  const SHOP_CATEGORIES={Seed:'씨앗',Egg:'알',Tool:'도구',Decor:'장식'};
  const SPECIAL_SHOPS=['Amber','Dawn','Thunder','Snow','Rain','Event'];
  const NORMAL_SHOPS=new Set(['seed','egg','tool','decor','normal']);
  const rarityLabel=name=>name==='Mythical'?'Mythic':name;
  function shopSources(catalog,type,id,entry) {
    const shops=entry.eligibleShops;
    if(Array.isArray(shops)&&shops.length)return shops;
    const parent=type==='Seed' && catalog.plants?.[id]?.rareCropOf;
    return parent?catalog.plants?.[parent]?.seed?.eligibleShops || []:[];
  }
  function shopBulkGroups(catalog,items) {
    const all=[],grades=new Map(),shops=new Map(SPECIAL_SHOPS.map(name=>[name,[]]));
    const order=(catalog.enums?.rarity || ['Common','Uncommon','Rare','Legendary','Mythic','Divine','Celestial']).map(rarityLabel);
    for(const {id,type,entry,live} of items) {
      // A sold-out listing still participates. Never opt into credit-only listings.
      const info=live?{...entry,...live.item}:entry;
      if(![info.coinPrice,info.dustPrice].some(price=>finite(price)&&price>=0))continue;
      all.push(id);
      const eligible=shopSources(catalog,type,id,entry);
      const sources=eligible.length?eligible:
        live?[live.shop]:entry.eligibleShops==null?['normal']:['Event'];
      const buckets=new Set();
      for(const source of sources){
        const name=String(source).toLowerCase().replace(/[ _-]|shop$/g,'');
        if(NORMAL_SHOPS.has(name)){
          const grade=rarityLabel(info.rarity)||'Unranked';
          if(!grades.has(grade))grades.set(grade,[]);
          buckets.add(grades.get(grade));
        }else{
          const special=SPECIAL_SHOPS.find(s=>s.toLowerCase()===name);
          buckets.add(shops.get(special || 'Event'));
        }
      }
      for(const bucket of buckets)bucket.push(id);
    }
    return {all,grades:[...grades].sort(([a],[b])=>order.indexOf(b)-order.indexOf(a)),shops};
  }
  // Public /data verified 2026-09-27 (v1294); used only when catalog fields are absent.
  const TOOL_LIMIT_FALLBACK = {
    WateringCan:99,CropCleanser:199,ChilledPotion:99,FrozenPotion:99,
    ReplenishPotion:99,XPPotion:99,RainbowPotion:99,
    WetPotion:1,DawnlitPotion:1,AmberlitPotion:1,GoldPotion:1,Shovel:1,Camera:1
  };
  const CLEANSER_GROUPS={HydroCleanser:['Hydro'],LunarCleanser:['Lunar']};
  // v2198 introduced these tools before the public /data extractor caught up.
  const WEATHER_TOOL_RELEASE=[
    ['HydroCleanser','Hydro Cleanser',1000000,'Rare','Tool'],
    ['LunarCleanser','Lunar Cleanser',10000000,'Legendary','Tool'],
    ['WetPotion','Wet Potion',100000,'Common','Rain','Wet'],
    ['ChilledPotion','Chilled Potion',150000,'Uncommon','Snow','Chilled'],
    ['FrozenPotion','Frozen Potion',800000,'Mythic','Snow','Frozen'],
    ['ThunderstruckPotion','Thunderstruck Potion',600000,'Rare','Thunder','Thunderstruck'],
    ['ThunderchargedPotion','Thundercharged Potion',70000000,'Divine','Thunder','Thundercharged'],
    ['DawnlitPotion','Dawnlit Potion',400000,'Rare','Dawn','Dawnlit'],
    ['DawnboundPotion','Dawnbound Potion',75000000,'Divine','Dawn','Dawncharged'],
    ['AmberlitPotion','Amberlit Potion',1000000,'Mythic','Amber','Ambershine'],
    ['AmberboundPotion','Amberbound Potion',100000000,'Divine','Amber','Ambercharged'],
    ['GoldPotion','Gold Potion',250000000,'Divine','Tool','Gold']
  ];
  function supplementCatalog(data) {
    const items={...data.items},decor={...data.decor};
    const releasePresent=['HydroCleanser','LunarCleanser','ThunderstruckPotion','ThunderchargedPotion','DawnboundPotion','AmberboundPotion']
      .every(id=>finite(items[id]?.coinPrice));
    for(const [id,name,coinPrice,rarity,shop,grantedMutation] of WEATHER_TOOL_RELEASE) {
      const entry=items[id];
      const fallback={name,coinPrice,rarity,eligibleShops:[shop],maxInventoryQuantity:99,isOneTimePurchase:false,
        sprite:`${API}/assets/sprites/items/${id}.png?v=2531`,
        ...(grantedMutation?{grantedMutation}:{clearsMutationGroups:CLEANSER_GROUPS[id]})};
      items[id]=releasePresent?{...fallback,...entry}:{...entry,...fallback};
    }
    const shack=decor.ToolShack;
    if(shack?.baseCapacitySlots===10) {
      const upgrades=[...shack.upgrades || []];
      let capacity=upgrades.at(-1)?.toCapacitySlots ?? shack.baseCapacitySlots;
      if([10,15,20,25,30,35,40,45].includes(capacity)) {
        for(;capacity<50;capacity+=5)upgrades.push({fromCapacitySlots:capacity,toCapacitySlots:capacity+5});
        decor.ToolShack={...shack,upgrades};
      }
    }
    return {...data,items,decor};
  }
  // v1864: ring pins for ordinary stacks refer to items; Camera/Shovel may exist
  // only as a ring pin. Never count an ordinary stack twice or use stored food.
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
  function acquiredOutsideBag(data,item,metadata={}) {
    const id=itemId(item),inventory=data.inventory || {};
    const inBag=(inventory.items || []).some(i=>i?.itemType===item.itemType && itemId(i)===id && quantity(i)>0);
    const ring=item.itemType==='Tool' && (metadata.joinsToolRingOnAcquire===true || ['Camera','Shovel'].includes(id)) && !inBag &&
      inventoryPins(inventory).some(pin=>pin.itemType==='Tool' && pin.id===id)?1:0;
    const installed=item.itemType==='Decor' && metadata.isOneTimePurchase===true &&
      (inventory.storages || []).some(s=>(s?.decorId || s?.id)===id)?1:0;
    return ring+installed;
  }
  function purchaseBudget(data,item,metadata={}) {
    const info={...metadata,...item};
    if(finite(info.dustPrice)&&info.dustPrice>=0) {
      const known=finite(data.magicDustCount)&&data.magicDustCount>=0;
      return {currency:'Magic Dust',known,affordable:info.dustPrice===0?Infinity:known?Math.floor(data.magicDustCount/info.dustPrice):0};
    }
    if(finite(info.coinPrice)&&info.coinPrice>=0) {
      const known=finite(data.coinsCount)&&data.coinsCount>=0;
      return {currency:'코인',known,affordable:info.coinPrice===0?Infinity:known?Math.floor(data.coinsCount/info.coinPrice):0};
    }
    // Credit-only items never reach a purchase endpoint that spends credits.
    return {currency:'구매 가격',known:false,affordable:0};
  }
  function purchaseCapacity(data,item,metadata = {}) {
    const id=itemId(item), info={...metadata,...item};
    const storedOwner=info.isOneTimePurchase===true && info.joinsToolRingOnAcquire===true &&
      (data.inventory?.storages || []).some(s=>storageItems(s).some(i=>i?.itemType===item.itemType && itemId(i)===id && quantity(i)>0))?1:0;
    const held=(data.inventory?.items || []).reduce((sum,entry) =>
      sum+(entry?.itemType === item.itemType && itemId(entry) === id ? quantity(entry) : 0),0)+acquiredOutsideBag(data,item,info)+storedOwner;
    const max=Number(info.maxInventoryQuantity);
    const limit=info.isOneTimePurchase === true ? 1 : Number.isFinite(max) && max>0 ? Math.floor(max) :
      !own(info,'maxInventoryQuantity') && !own(info,'isOneTimePurchase') && item.itemType === 'Tool' ? TOOL_LIMIT_FALLBACK[id] ?? Infinity : Infinity;
    return {held,limit,remaining:Math.max(0,limit-held)};
  }
  const STORAGE_FOR = { Seed:'SeedSilo',Tool:'ToolShack',Decor:'DecorShed' };
  // v1422 MoveItem uses catalog keys for stacks; lock commands still use individual IDs.
  const moveItemKey = item => FIELDS[item?.itemType] ? itemId(item) : String(item?.id || '');
  const storageItems = storage => Array.isArray(storage?.items) ? storage.items : [];
  const storageCount = (storage,item) => storageItems(storage).reduce((sum,entry) =>
    sum+(entry && (!entry.itemType || entry.itemType===item.itemType) && entry[FIELDS[item.itemType]]===itemId(item) ? quantity(entry) : 0),0);
  function storagePlan(data,item,purchased,heldBefore,storageMeta = {}) {
    const storageId=STORAGE_FOR[item.itemType];
    if(!storageId)return {reason:''};
    const storage=data.inventory?.storages?.find(s=>(s?.decorId || s?.id)===storageId);
    if(!storage)return {reason:'보관함 없음 · 인벤토리 유지'};
    const entries=(data.inventory.items || []).filter(i=>i?.itemType===item.itemType && itemId(i)===itemId(item));
    const held=entries.reduce((n,i)=>n+quantity(i),0),amount=Math.min(purchased,Math.max(0,held-heldBefore));
    if(amount<=0)return {reason:'구매 수량 확인 대기 · 인벤토리 유지'};
    let slots=storage.capacitySlots;
    if(!finite(slots)) {
      const level=Number(storage.capacityLevel)||0;
      slots=level>0 ? storageMeta.upgrades?.[level-1]?.toCapacitySlots : storageMeta.baseCapacitySlots;
    }
    if(!finite(slots))return {reason:'보관함 용량 확인 대기 · 인벤토리 유지'};
    const stackable=item.itemType!=='Tool' || entries.some(i=>finite(i.quantity));
    const merges=stackable && storageCount(storage,item)>0;
    if(!merges && storageItems(storage).filter(Boolean).length>=slots)return {reason:'보관함 가득 참 · 인벤토리 유지'};
    const entry=entries.find(i=>!foodLocked(data.inventory,i));
    if(!entry)return {reason:'잠긴 품목 · 인벤토리 유지'};
    return {storage,storageId,held,amount:Math.min(amount,quantity(entry)),itemKey:moveItemKey(entry)};
  }
  const defaultRooms = legacy => legacy ? [{name:'연화',room:'yeonhwa'},{name:'체리',room:'cherry'},{name:'혜',room:'hye'}] :
    [{name:'연화',room:'yeonhwa'},{name:'KR',room:'kr'},{name:'KR1',room:'kr1'}];
  function roomShortcut(raw) {
    if(!raw || typeof raw.name!=='string' || !raw.name.trim() || raw.name.trim().length>24 || typeof raw.room!=='string')throw Error('방 이름과 표시 이름을 확인하세요.');
    let room=raw.room.trim();
    if(/^https?:\/\//i.test(room)) {
      const url=new URL(room),match=url.pathname.match(/^\/r\/([^/]+)\/?$/);
      if(url.protocol!=='https:' || url.hostname!=='magicgarden.gg' || url.port || url.username || url.password || url.search || url.hash || !match)throw Error('매직가든 방 링크를 입력하세요.');
      room=decodeURIComponent(match[1]);
    }
    if(!/^[a-z0-9_-]{1,80}$/i.test(room))throw Error('방 이름은 영문·숫자·_·-로 입력하세요.');
    return {name:raw.name.trim(),room:room.toLowerCase()};
  }
  const defaults = () => ({
    autoBuy: false, autoStore: false, autoFeed: false, buy: {},
    feed: { potionDefault:true,allowLockedPotions:true,allowLockedCrops:true,allowed:{},openEggs:[],openPets:[],webhook:{enabled:false,url:''} },
    eggs: { order: [], enabled: {}, direction: '좌' },
    cropManager: {iconVisible:false,iconPosition:null,minSize:100,selected:{},conditions:{...FRUIT_MONITOR_CONDITION_DEFAULTS},cropsOpen:false,goalsOpen:false,protectHarvest:true,harvestPreserved:true,sortDirection:'desc'},
    forecastIconVisible:false, forecastFirst:false,
    pots: { selected: {} },
    decorPickup: { selected: {}, autoStore: false },
    cleanse: { selected: {} }, rooms: defaultRooms(false),
    protect: { gold: false, rainbow: false, str: false, threshold: 95 },
    teams: { hatch: '', sell: '', cropSell: '', cropHarvest: '', restore: 'current' },
    registeredTeams: [], manualTeamsOpen: false, hotkeys: [],
    webhook: { enabled: false, url: '' }, position: null, panelPosition: null, collapsedShops: []
  });
  const KEY_CODE=/^(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter|Equal|Comma)|Arrow(?:Left|Right|Up|Down)|Minus|Equal|Backquote|BracketLeft|BracketRight|Backslash|IntlBackslash|Semicolon|Quote|Comma|Period|Slash|Space|Enter|Home|End|PageUp|PageDown|Insert|Delete|Backspace)$/;
  function validShortcut(key) {
    if(typeof key!=='string'||key.length>48)return false;
    const code=key.split('+').at(-1);
    return KEY_CODE.test(code)&&/^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:Meta\+)?[a-zA-Z0-9]+$/.test(key);
  }
  function settingsFrom(raw,{legacy=false}={}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('설정 객체가 아닙니다.');
    const s = defaults();
    if(legacy && !own(raw,'rooms'))s.rooms=defaultRooms(true);
    const bool = (src, key, dst) => {
      if (own(src, key)) {
        if (typeof src[key] !== 'boolean') throw Error(`${key}: On/Off 값이 잘못되었습니다.`);
        dst[key] = src[key];
      }
    };
    for (const key of ['autoBuy', 'autoStore', 'autoFeed','manualTeamsOpen','forecastIconVisible','forecastFirst']) bool(raw, key, s);
    for (const section of ['eggs', 'protect', 'teams', 'webhook', 'feed','pots','cleanse','cropManager','decorPickup']) {
      if (own(raw, section) && (!raw[section] || typeof raw[section] !== 'object' || Array.isArray(raw[section]))) throw Error(`${section}: 형식 오류`);
    }
    const dict = source => {
      if (!source || typeof source !== 'object' || Array.isArray(source) || Object.keys(source).length > 5000) throw Error('선택 목록 형식 오류');
      const result = {};
      for (const [key, value] of Object.entries(source)) {
        if (!/^[\w:.-]{1,160}$/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key) || typeof value !== 'boolean') throw Error('선택 목록 값 오류');
        result[key] = value;
      }
      return result;
    };
    if(raw.decorPickup) {
      bool(raw.decorPickup,'autoStore',s.decorPickup);
      if(own(raw.decorPickup,'selected'))s.decorPickup.selected=dict(raw.decorPickup.selected);
    }
    if(raw.cropManager) {
      const source=raw.cropManager,target=s.cropManager;
      for(const key of ['iconVisible','cropsOpen','goalsOpen','protectHarvest','harvestPreserved'])bool(source,key,target);
      if(own(source,'sortDirection')) {
        if(!['asc','desc'].includes(source.sortDirection))throw Error('대상 작물 정렬 설정 오류');
        target.sortDirection=source.sortDirection;
      }
      if(own(source,'selected'))target.selected=dict(source.selected);
      if(own(source,'conditions')) {
        const values=dict(source.conditions);
        if(Object.keys(values).some(key=>!own(FRUIT_MONITOR_CONDITION_DEFAULTS,key)))throw Error('작물 완료 조건 오류');
        target.conditions={...target.conditions,...values};
      }
      if(own(source,'minSize')) {
        if(!Number.isInteger(source.minSize)||source.minSize<50||source.minSize>100)throw Error('완료 크기는 50~100 정수로 입력하세요.');
        target.minSize=source.minSize;
      }
      if(source.iconPosition!=null) {
        if(!finite(source.iconPosition.left)||!finite(source.iconPosition.top))throw Error('작물 관리 아이콘 위치 오류');
        target.iconPosition={left:source.iconPosition.left,top:source.iconPosition.top};
      }
    }
    if (own(raw, 'buy')) s.buy = dict(raw.buy);
    if(own(raw.pots,'selected'))s.pots.selected=dict(raw.pots.selected);
    if(own(raw.cleanse,'selected'))s.cleanse.selected=dict(raw.cleanse.selected);
    if(own(raw,'rooms')) {
      if(!Array.isArray(raw.rooms) || raw.rooms.length!==3)throw Error('방 바로가기는 3개로 설정하세요.');
      s.rooms=raw.rooms.map(roomShortcut);
    }
    if(raw.feed) {
      if(own(raw.feed,'allowed'))s.feed.allowed=dict(raw.feed.allowed);
      for(const key of ['potionDefault','allowLockedPotions','allowLockedCrops'])bool(raw.feed,key,s.feed);
      // Convert the removed master gate into ordinary per-pet choices. These
      // choices can be enabled individually or by the remaining bulk button.
      if(own(raw.feed,'hungerPotion')) {
        if(typeof raw.feed.hungerPotion!=='boolean')throw Error('hungerPotion: On/Off 값이 잘못되었습니다.');
        if(!own(raw.feed,'potionDefault') && !raw.feed.hungerPotion) {
          s.feed.potionDefault=false;
          for(const key of Object.keys(s.feed.allowed))if(key.endsWith(':Tool:ReplenishPotion'))s.feed.allowed[key]=false;
        }
      }
      for(const key of ['openEggs','openPets'])if(own(raw.feed,key)) {
        if(!Array.isArray(raw.feed[key]) || raw.feed[key].length>1000 || raw.feed[key].some(v=>typeof v!=='string'||!/^[\w:.-]{1,160}$/.test(v)))throw Error('펫 먹이 접기 설정 오류');
        s.feed[key]=[...new Set(raw.feed[key])];
      }
      if(own(raw.feed,'webhook')) {
        const hook=raw.feed.webhook;
        if(!hook || typeof hook!=='object' || Array.isArray(hook))throw Error('펫 먹이 웹후크 설정 오류');
        bool(hook,'enabled',s.feed.webhook);
        if(own(hook,'url')) {
          if(typeof hook.url!=='string'||hook.url.length>2048)throw Error('펫 먹이 웹후크 주소 오류');
          s.feed.webhook.url=hook.url.trim();if(s.feed.webhook.url)webhookURL(s.feed.webhook.url);
        }
      }
    }
    if (raw.eggs) {
      if (own(raw.eggs, 'order')) {
        if (!Array.isArray(raw.eggs.order) || raw.eggs.order.length > 1000 || raw.eggs.order.some(id => typeof id !== 'string' || !/^[\w.-]{1,120}$/.test(id) || ['__proto__','constructor','prototype'].includes(id))) throw Error('알 순서 형식 오류');
        s.eggs.order = [...new Set(raw.eggs.order)];
      }
      if (own(raw.eggs, 'enabled')) s.eggs.enabled = dict(raw.eggs.enabled);
      if (own(raw.eggs, 'direction')) {
        if (!['상','하','좌','우'].includes(raw.eggs.direction)) throw Error('심기 방향 오류');
        s.eggs.direction = ['좌','우'].includes(raw.eggs.direction) ? raw.eggs.direction : '좌';
      }
    }
    if (raw.protect) {
      for (const key of ['gold','rainbow','str']) bool(raw.protect, key, s.protect);
      if (own(raw.protect, 'threshold')) {
        if (!Number.isInteger(raw.protect.threshold) || raw.protect.threshold < 0 || raw.protect.threshold > 1000000) throw Error('STR은 0 이상 1,000,000 이하 정수로 입력하세요.');
        s.protect.threshold = raw.protect.threshold;
      }
    }
    for (const key of ['hatch','sell','cropSell','cropHarvest','restore']) if (own(raw.teams, key)) {
      if (typeof raw.teams[key] !== 'string' || raw.teams[key].length > 160) throw Error('팀 설정 형식 오류');
      s.teams[key] = raw.teams[key];
    }
    if(own(raw,'hotkeys')){
      if(!Array.isArray(raw.hotkeys)||raw.hotkeys.length>500)throw Error('단축키 목록 형식 오류');
      const actions=new Set(),keys=new Set();
      for(const entry of raw.hotkeys){
        const {accountId,action,key}=entry||{};
        if(typeof accountId!=='string'||!accountId||accountId.length>160||typeof action!=='string'||
          !/^(?:sell|cropSell|team:.{1,160})$/.test(action)||!validShortcut(key))throw Error('단축키 설정 형식 오류');
        const a=JSON.stringify([accountId,action]),k=JSON.stringify([accountId,key]);
        if(actions.has(a)||keys.has(k))throw Error('중복된 단축키 설정입니다.');
        actions.add(a);keys.add(k);s.hotkeys.push({accountId,action,key});
      }
    }
    if(own(raw,'registeredTeams')) {
      const validId=v=>typeof v==='string' && /^[\w:.-]{1,160}$/.test(v);
      if(!Array.isArray(raw.registeredTeams) || raw.registeredTeams.length>60)throw Error('직접 등록한 프리셋 형식 오류');
      const seen=new Set();
      for(const t of raw.registeredTeams) {
        if(!t || !validId(t.id) || !validId(t.accountId) || typeof t.name!=='string' || !t.name.trim() || t.name.length>80 ||
          !Array.isArray(t.members) || t.members.length<1 || t.members.length>3 || t.members.some(m=>!validId(m?.petId)) || new Set(t.members.map(m=>m.petId)).size!==t.members.length)throw Error('직접 등록한 프리셋 값 오류');
        const key=t.accountId+':'+t.id;if(seen.has(key))throw Error('중복된 직접 등록 프리셋');seen.add(key);
        s.registeredTeams.push({id:t.id,accountId:t.accountId,name:t.name.trim(),members:t.members.map(m=>({petId:m.petId}))});
      }
    }
    if (raw.webhook) {
      bool(raw.webhook, 'enabled', s.webhook);
      if (own(raw.webhook, 'url')) {
        if (typeof raw.webhook.url !== 'string' || raw.webhook.url.length > 2048) throw Error('웹후크 주소 형식 오류');
        s.webhook.url = raw.webhook.url.trim();
        if (s.webhook.url) webhookURL(s.webhook.url);
      }
    }
    for (const key of ['position','panelPosition']) if (raw[key] != null) {
      if (!finite(raw[key].left) || !finite(raw[key].top)) throw Error('창 또는 아이콘 위치 형식 오류');
      s[key] = { left: raw[key].left, top: raw[key].top };
    }
    if (own(raw,'collapsedShops')) {
      if (!Array.isArray(raw.collapsedShops) || raw.collapsedShops.some(type=>!own(FIELDS,type))) throw Error('상점 접기 설정 오류');
      s.collapsedShops = [...new Set(raw.collapsedShops)];
    }
    return s;
  }
  function parseSettings(text) {
    if (typeof text !== 'string' || text.length > 1024 * 1024) throw Error('설정 파일은 1MB 이하여야 합니다.');
    const pack = JSON.parse(text);
    if (!['Original Snail','Snail in Cherry'].includes(pack?.format) || pack.version !== 1) throw Error('지원하는 Original Snail 설정 파일이 아닙니다.');
    return settingsFrom(pack.settings,{legacy:pack.format==='Snail in Cherry'});
  }
  function webhookURL(text) {
    const u = new URL(text);
    if (u.protocol !== 'https:' || u.hostname !== 'discord.com' || u.port || u.username || u.password || !/^\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/.test(u.pathname)) throw Error('Discord 웹후크 주소를 확인하세요.');
    u.search = '?wait=true'; u.hash = ''; return u.href;
  }
  function orderedTiles(direction, tiles = Array.from({ length: COLS * ROWS }, (_, i) => i)) {
    const groups = new Map();
    for (const tile of tiles) {
      if (!Number.isInteger(tile) || tile < 0 || tile >= COLS * ROWS) continue;
      const major = tile % COLS;
      if (!groups.has(major)) groups.set(major, []);
      groups.get(major).push(tile);
    }
    const reverse = direction === '우';
    const majors = [...groups.keys()].sort((a,b) => reverse ? b-a : a-b);
    // Alternation uses the physical row/column, even when an entire line is empty.
    const total = COLS;
    return majors.flatMap(major => groups.get(major).sort((a,b) => {
      const rank = reverse ? total-1-major : major;
      return rank % 2 ? b-a : a-b;
    }));
  }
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
  function maxStrength(pet, catalog) {
    const entry = catalog?.pets?.[pet?.petSpecies];
    if (!entry || !finite(entry.maxScale) || !finite(pet?.targetScale)) return null;
    if(pet.targetScale<=1)return 80;
    if(pet.targetScale>=entry.maxScale)return 100;
    return Math.floor(80+20*((pet.targetScale-1)/(entry.maxScale-1)));
  }
  // v2531 uses base STR for maturity, independent of day/night and team bonuses.
  function petGrowth(pet,catalog) {
    const meta=catalog.pets?.[pet?.petSpecies],max=maxStrength(pet,catalog);
    if(max===null || meta.maxScale<=1 || !finite(meta.hoursToMature) || meta.hoursToMature<=0 ||
      !finite(pet.xp) || pet.xp<0 || pet.targetScale<=0)return null;
    const level=Math.floor(max-30+Math.min(30,(30/meta.hoursToMature)*(pet.xp/3600)));
    return {level,max};
  }
  function growthPlan(pet,catalog,target) {
    const stats=petGrowth(pet,catalog),amount=catalog.items?.XPPotion?.xpAmount;
    if(!stats || !Number.isInteger(target) || target<1 || target>stats.max || !Number.isSafeInteger(amount) || amount<=0)return null;
    if(stats.level>=target)return {...stats,amount,count:0,result:stats.level};
    const hours=catalog.pets[pet.petSpecies].hoursToMature;
    const required=(target-stats.max+30)*hours*120;
    let count=Math.max(1,Math.ceil((required-pet.xp)/amount));
    if(!Number.isSafeInteger(count))return null;
    // Check the boundary using the game's exact order of floating-point operations.
    const levelAfter=n=>petGrowth({...pet,xp:pet.xp+n*amount},catalog)?.level ?? -1;
    if(count>1 && levelAfter(count-1)>=target)count--;
    let result=levelAfter(count);
    if(result<target)result=levelAfter(++count);
    return result<target?null:{...stats,amount,count,result};
  }
  const mutations = pet => (Array.isArray(pet?.mutations) ? pet.mutations : []).map(m => String(m).toLowerCase());
  function saleReason(pet, inventory, rules, catalog) {
    if (!Array.isArray(inventory?.favoritedItemIds)) return '잠금 정보 대기';
    if (pet?.itemType !== 'Pet' || typeof pet.id !== 'string' || !pet.id) return '펫 아님';
    if (pet.locked || pet.isLocked || pet.favorited || inventory.favoritedItemIds.includes(pet.id)) return '잠금';
    const muts = mutations(pet);
    if (rules.gold && muts.includes('gold')) return 'Gold 보호';
    if (rules.rainbow && muts.includes('rainbow')) return 'Rainbow 보호';
    if (rules.str) {
      const str = maxStrength(pet,catalog);
      if (str === null) return 'STR 확인 대기';
      if (str >= rules.threshold) return `STR ${str} 보호`;
    }
    return '';
  }
  function readyEgg(tile, now = Date.now()) {
    if (String(tile?.objectType).toLowerCase() !== 'egg') return false;
    const value = tile.maturedAt ?? tile.endTime ?? tile.readyAt ?? tile.hatchTime;
    const time = Number(value);
    return time > 0 && Number.isFinite(time) && (time < 1e11 ? time * 1000 : time) <= now;
  }
  // A hatch changes taps; growth abilities may change maturedAt. Neither means
  // that a different egg has been planted. Server-only reveal data is not read.
  function eggStamp(tile) {
    if(String(tile?.objectType).toLowerCase()!=='egg' || typeof tile.eggId!=='string' || !tile.eggId)return '';
    const planted=finite(tile.plantedAt)?tile.plantedAt:null;
    return JSON.stringify([tile.eggId,planted,planted===null?(tile.maturedAt??tile.endTime??tile.readyAt??tile.hatchTime??null):null]);
  }
  function eggTaps(tile) {
    if(tile?.taps===undefined)return 0;
    if(!Number.isSafeInteger(tile.taps)||tile.taps<0)throw Error('알 터치 상태 확인 필요 · 추가 부화 중단');
    return tile.taps;
  }
  const gainedHatchPet=(data,petIds,eggId)=>(data.inventory?.items || []).some(p=>
    p?.itemType==='Pet' && typeof p.id==='string' && p.id && !petIds.has(p.id) && (!p.sourceEggId || p.sourceEggId===eggId));
  function purchaseRecord(shop,record,staleMarker='') {
    const modern=own(shop,'restockId') || own(record,'restockId');
    if(modern) {
      const restockId=shop?.restockId;
      const loaded=typeof restockId==='string' && !!restockId && shop?.open!==false;
      const matches=loaded && record?.restockId===restockId;
      // Old purchase records now survive restocks. Never subtract them from new stock.
      // A newer/mismatched snapshot is unknown: wait for the matching shop frame.
      const older=finite(record?.startedAtMs) && finite(shop?.startedAtMs) && record.startedAtMs<shop.startedAtMs;
      return {modern,restockId,ready:loaded && (!record || matches || older),counts:matches?record.purchases || {}:{},epoch:Number(shop?.startedAtMs || 0)};
    }
    const stale=staleMarker && staleMarker===JSON.stringify(record || {});
    return {modern,restockId:undefined,ready:shop?.open!==false,counts:stale?{}:record?.purchases || {},epoch:Number(record?.createdAt || 0)};
  }
  function stock(root, data, shop, id, staleMarker = '') {
    const value=root?.child?.data?.shops?.[shop];
    const item=Array.isArray(value?.inventory)?value.inventory.find(i=>itemId(i)===id):undefined;
    return stockFromRecord(item,id,purchaseRecord(value,data?.shopPurchases?.[shop],staleMarker));
  }
  function stockFromRecord(item,id,record) {
    const bought=Math.max(0,Number(record.counts[id]) || 0);
    return {item,bought,available:record.ready && item && finite(item.initialStock)?Math.max(0,item.initialStock-bought):0,epoch:record.epoch,restockId:record.restockId,ready:record.ready};
  }
  function shopViewMode(page,shop) {
    try {
      const storage=page.localStorage;
      for(let i=0;i<storage.length;i++) {
        const key=storage.key(i),match=/^shop:.*:([^:]+):viewMode$/.exec(key || '');
        if(!match || match[1]!==shop)continue;
        let value=storage.getItem(key);try{value=JSON.parse(value);}catch{}
        if(value==='list' || value==='grid')return value;
      }
    }catch{}
    return 'list';
  }
  const members = team => (Array.isArray(team?.members) ? team.members : []).map(m => String(m?.petId || '')).filter(Boolean).sort();
  // Native v1240 teams are part of the current player's authoritative data.
  const nativeTeams = data => Array.isArray(data?.petTeams) ? data.petTeams.filter(t=>t && typeof t.id==='string' && t.id.trim()) : null;
  function accountKey(root,selfId) {
    const player=root?.data?.players?.find(p=>String(p?.id)===String(selfId)),slot=mySlot(root,selfId);
    for(const key of ['databaseUserId','discordUserId','userId'])for(const obj of [player,player?.data,slot,slot?.data]) {
      const id=obj?.[key];if((typeof id==='string' && id || finite(id)) && !String(id).startsWith('p_'))return String(id);
    }
    return '';
  }
  function requireTeam(data,id) {
    const team=nativeTeams(data)?.find(t=>t.id===id);
    if(!team)throw Error('선택한 펫 팀을 찾을 수 없습니다. 설정에서 팀 목록을 확인하세요.');
    const ids=members(team);
    if(!Array.isArray(team.members) || ids.length!==team.members.length || !ids.length || ids.length>3 || new Set(ids).size!==ids.length)throw Error('선택한 펫 팀의 구성원을 확인할 수 없습니다.');
    return team;
  }
  // v1634: journal seed rarity -> seed coin price -> catalog order. Rare Patch
  // crops inherit their parent seed metadata; a pot always picks up the whole Patch.
  const PATCH_PARENTS={PurpleDaisy:'Daisy',FourLeafClover:'Clover',SnowdropDouble:'Snowdrop',VariegatedCattail:'Cattail',Embercrown:'Emberbloom',Witchfire:'Foxfire',ScrubFirDecorated:'ScrubFir',VelvetEnoki:'Enoki'};
  function potGroup(species,catalog) {
    const parent=catalog.plants?.[species]?.rareCropOf || PATCH_PARENTS[species];
    return parent && catalog.plants?.[parent]?.plant?.slotCapacity>0?parent:species;
  }
  const plantOrderCache=new WeakMap();
  function journalPlants(catalog) {
    if(plantOrderCache.has(catalog))return plantOrderCache.get(catalog);
    const ids=Object.keys(catalog.plants || {}),groups=new Map();
    const rarities=Array.isArray(catalog.enums?.rarity)?catalog.enums.rarity:['Common','Uncommon','Rare','Legendary','Mythic','Mythical','Divine','Celestial'];
    for(const [index,id] of ids.entries()) {
      const group=potGroup(id,catalog);
      const entry=catalog.plants[group];if(!entry?.plant || !entry?.seed)continue;
      if(!groups.has(group))groups.set(group,{id:group,entry,aliases:[],index});
      if(id!==group)groups.get(group).aliases.push(id);else groups.get(group).index=index;
    }
    const rarityName=value=>value==='Mythical'?'Mythic':value;
    const rank=entry=>{const index=rarities.findIndex(r=>rarityName(r)===rarityName(entry.seed.rarity));return index<0?Infinity:index;};
    const result=[...groups.values()].sort((a,b)=>rank(a.entry)-rank(b.entry) ||
      (finite(a.entry.seed.coinPrice)?a.entry.seed.coinPrice:Infinity)-(finite(b.entry.seed.coinPrice)?b.entry.seed.coinPrice:Infinity) || a.index-b.index);
    plantOrderCache.set(catalog,result);return result;
  }
  // Cache immutable catalog order. Inventory and garden patches do not rebuild it.
  const journalOrderCache=new WeakMap();
  function journalOrder(catalog,type,ids,descending=false) {
    let cache=journalOrderCache.get(catalog);if(!cache){cache={};journalOrderCache.set(catalog,cache);}
    if(!cache[type]) {
      let ordered;
      if(type==='Seed'||type==='Produce')ordered=journalPlants(catalog).flatMap(({id,aliases})=>[id,...aliases]);
      else {
        const source=catalog[({Egg:'eggs',Pet:'pets',Tool:'items',Decor:'decor'})[type]] || {};
        const rarities=(catalog.enums?.rarity || ['Common','Uncommon','Rare','Legendary','Mythical','Divine','Celestial']).map(v=>v==='Mythic'?'Mythical':v);
        const rank=id=>{const i=rarities.indexOf(source[id].rarity==='Mythic'?'Mythical':source[id].rarity);return i<0?Infinity:i;};
        ordered=Object.keys(source).sort((a,b)=>rank(a)-rank(b)||(source[a].coinPrice??Infinity)-(source[b].coinPrice??Infinity));
      }
      cache[type]=new Map(ordered.map((id,index)=>[id,index]));
    }
    const ranks=cache[type],direction=descending?-1:1;
    return [...new Set(ids)].sort((a,b)=>{
      const x=ranks.get(a),y=ranks.get(b);
      if(x===undefined || y===undefined)return x===y?a.localeCompare(b):x===undefined?1:-1;
      return (x-y)*direction;
    });
  }
  function journalRewardTargets(journal,catalog) {
    const targets=[];
    for(const [section,source,milestones] of [['produce',catalog.plants,[5,10]],['pets',catalog.pets,[2,4]]]) {
      for(const [speciesId,page] of Object.entries(journal?.[section] || {})) {
        if(!Object.hasOwn(source || {},speciesId)||!Array.isArray(page?.variantsLogged)||
          (page.milestonesClaimed!==undefined&&!Array.isArray(page.milestonesClaimed)))continue;
        for(const milestone of milestones)if(page.variantsLogged.length>=milestone&&!page.milestonesClaimed?.includes(milestone))
          targets.push({section,speciesId,milestone});
      }
    }
    return targets;
  }
  function inventoryCropGroups(inventory,catalog) {
    const groups=new Map();
    for(const item of inventory?.items || []) {
      if(item?.itemType!=='Produce'||typeof item.species!=='string')continue;
      if(!groups.has(item.species))groups.set(item.species,{id:item.species,items:[],locked:0,invalid:0});
      const group=groups.get(item.species);group.items.push(item);
      if(foodLocked(inventory,item))group.locked++;
      if(typeof item.id!=='string'||!item.id)group.invalid++;
    }
    return journalOrder(catalog,'Produce',[...groups.keys()]).map(id=>{
      const group=groups.get(id);return {...group,state:group.locked===group.items.length?'locked':group.locked===0?'unlocked':'mixed'};
    });
  }

  // Same six-plot DirtTiles geometry verified against the official v1634 map.
  // Prefer the actual game map when available; do not guess a cell on a boardwalk.
  function potTilePosition(slotIndex,localIndex) {
    if(!Number.isInteger(slotIndex)||slotIndex<0||slotIndex>5||!Number.isInteger(localIndex)||localIndex<0||localIndex>=200)return null;
    const x=localIndex%20;
    return {x:14+(slotIndex%3)*26+x+(x>=10?1:0),y:14+Math.floor(slotIndex/3)*22+Math.floor(localIndex/20)};
  }
  function standingPlantSlot(root,selfId,map,currentPosition) {
    const ownSlot=mySlot(root,selfId),index=root?.child?.data?.userSlots?.indexOf(ownSlot);
    const position=currentPosition===undefined ? ownSlot?.position ?? ownSlot?.data?.position : currentPosition;
    if(index<0 || !Number.isInteger(position?.x) || !Number.isInteger(position?.y))return null;
    if(map?.globalTileIdxToDirtTile && finite(map.cols)) {
      const tile=map.globalTileIdxToDirtTile[position.y*map.cols+position.x];
      return tile?.userSlotIdx===index && Number.isInteger(tile.dirtTileIdx)?tile.dirtTileIdx:null;
    }
    for(let slot=0;slot<200;slot++){const point=potTilePosition(index,slot);if(point?.x===position.x && point.y===position.y)return slot;}
    return null;
  }
  const TILE_LISTS={Dirt:'tileObjects',Boardwalk:'boardwalkTileObjects'};
  const EDGE_PARTS=['line','hanging','backdrop'];
  function decorStandingCell(root,selfId,map,currentPosition) {
    const ownSlot=mySlot(root,selfId),owner=root?.child?.data?.userSlots?.indexOf(ownSlot);
    const pos=currentPosition===undefined?ownSlot?.position ?? ownSlot?.data?.position:currentPosition;
    if(!Number.isInteger(owner)||owner<0||!Number.isInteger(pos?.x)||!Number.isInteger(pos?.y))return null;
    if(map?.globalTileIdxToDirtTile && Number.isInteger(map.cols) && map.cols>0) {
      if(pos.x<0 || pos.x>=map.cols || pos.y<0 || (finite(map.rows)&&pos.y>=map.rows))return null;
      const global=pos.y*map.cols+pos.x, dirt=map.globalTileIdxToDirtTile[global],walk=map.globalTileIdxToBoardwalk?.[global];
      const tile=dirt || walk;
      if(tile?.userSlotIdx!==owner)return null;
      const owned=[...map.userSlotIdxAndDirtTileIdxToGlobalTileIdx?.[owner] || [],...map.userSlotIdxAndBoardwalkTileIdxToGlobalTileIdx?.[owner] || []];
      if(!owned.length)return null;
      const slot=dirt?tile.dirtTileIdx:tile.boardwalkTileIdx;
      if(!Number.isInteger(slot))return null;
      return {tileType:dirt?'Dirt':'Boardwalk',slot,x:pos.x-Math.min(...owned.map(i=>i%map.cols)),y:pos.y-Math.min(...owned.map(i=>Math.floor(i/map.cols)))};
    }
    // Stock v2162 plot geometry, including the boardwalk around and through it.
    if(owner>5)return null;
    const x=pos.x-13-owner%3*26,y=pos.y-13-Math.floor(owner/3)*22;
    if(x<0 || x>22 || y<0 || y>11)return null;
    if(y===0)return {tileType:'Boardwalk',slot:x,x,y};
    if(y===11)return {tileType:'Boardwalk',slot:53+x,x,y};
    if(x===0 || x===11 || x===22)return {tileType:'Boardwalk',slot:23+(y-1)*3+x/11,x,y};
    return {tileType:'Dirt',slot:(y-1)*20+x-(x<11?1:2),x,y};
  }
  function decorPickupTargets(garden,cell=null) {
    const targets=[];
    for(const [tileType,list] of Object.entries(TILE_LISTS)) {
      if(cell && cell.tileType!==tileType)continue;
      const tiles=garden?.[list] || {};
      const entries=cell?[[String(cell.slot),tiles[cell.slot]]]:Object.entries(tiles);
      for(const [key,tile] of entries) {
        if(!/^\d+$/.test(key)||tile?.objectType!=='decor'||typeof tile.decorId!=='string')continue;
        targets.push({tileType,slot:Number(key),id:tile.decorId,rotation:tile.rotation,cropId:tile.mountedCrop?.id});
      }
    }
    const edges=garden?.edgeObjects || {};
    const sides=cell?new Map([
      [`h:${cell.x}:${cell.y}`,'up'],[`h:${cell.x}:${cell.y+1}`,'down'],
      [`v:${cell.x}:${cell.y}`,'left'],[`v:${cell.x+1}:${cell.y}`,'right']
    ]):null;
    for(const [key,parts] of Object.entries(edges)) {
      const match=/^([hv]):(\d{1,3}):(\d{1,3})$/.exec(key);
      if(!match || (sides && !sides.has(key)))continue;
      const [,orientation,x,y]=match,edge={orientation,x:Number(x),y:Number(y)};
      const side=sides?.get(key) || (orientation==='h'?(edge.y===12?'down':'up'):(edge.x===23?'right':'left'));
      for(const part of EDGE_PARTS) {
        const decor=parts?.[part];
        if(typeof decor?.decorId==='string')targets.push({edge,key,part,side,id:decor.decorId,mirrored:decor.mirrored});
      }
    }
    return targets;
  }
  function unprotectedProduce(inventory) {
    if(!Array.isArray(inventory?.favoritedItemIds))throw Error('작물 잠금 정보 확인 대기');
    return inventory.items.filter(item=>item?.itemType==='Produce' && !foodLocked(inventory,item) && !inventory.favoritedItemIds.includes(item.species));
  }
  const isPotPlant=tile=>tile?.objectType==='plant' && typeof tile.species==='string' && finite(tile.plantedAt) && Array.isArray(tile.slots);
  const potPlantStamp=tile=>isPotPlant(tile)?JSON.stringify([tile.species,tile.plantedAt]):'';
  const WEATHER_MUTATIONS=['Wet','Chilled','Frozen','Thunderstruck','Dawnlit','Ambershine','Dawncharged','Ambercharged','Thundercharged'];
  const cleanserLists=new WeakMap();
  function cleanserMutations(catalog) {
    if(cleanserLists.has(catalog))return cleanserLists.get(catalog);
    const order=catalog.enums?.mutationTierOrder;
    // mutationTierOrder is a partial list (bound/charged mutations may be absent).
    const ids=[...(Array.isArray(order)?order:[]),...Object.keys(catalog.mutations || {}),...WEATHER_MUTATIONS];
    const list=new Set(ids.filter(id=>typeof id==='string' && id!=='Gold' && id!=='Rainbow' &&
      ['Hydro','Lunar'].includes(cleanserGroup(id,catalog))));
    cleanserLists.set(catalog,list);return list;
  }
  const growSlotStamp=slot=>slot && Number.isInteger(slot.slotId) && typeof slot.species==='string' && finite(slot.startTime) ?
    JSON.stringify([slot.slotId,slot.species,slot.startTime]):'';
  function cleanserTargets(tile,catalog,selection,mode='selected') {
    if(!isPotPlant(tile))return [];
    const weather=cleanserMutations(catalog),ids=new Set();
    return tile.slots.filter(slot=>{
      if(!growSlotStamp(slot) || slot.preserved || !Array.isArray(slot.mutations) || !slot.mutations.some(id=>weather.has(id)) || ids.has(slot.slotId) ||
        (selection!==undefined && !cleanserFruitSelected(slot,catalog,selection,mode)))return false;
      ids.add(slot.slotId);return true;
    }).map(slot=>({slotId:slot.slotId,stamp:growSlotStamp(slot)}));
  }
  function cleanserFruitSelected(fruit,catalog,selection,mode='selected') {
    return cleanserSelectedMutations(fruit,catalog,selection,mode).length>0;
  }
  function cleanserSelectedMutations(fruit,catalog,selection,mode='selected') {
    const weather=cleanserMutations(catalog);
    if(!Array.isArray(fruit?.mutations)||!Object.keys(selection).some(id=>selection[id]&&weather.has(id)))return [];
    return fruit.mutations.filter(id=>weather.has(id)&&(mode==='other'?selection[id]!==true:selection[id]===true));
  }
  const toolCount=(data,toolId)=>(data.inventory?.items || []).reduce((n,item)=>n+(item?.itemType==='Tool' && item.toolId===toolId?quantity(item):0),0);
  const cleanserCount=(data,toolId)=>own(CLEANSER_GROUPS,toolId)?toolCount(data,toolId):0;
  function cleanserAvailable(data,toolId) {
    if(!own(CLEANSER_GROUPS,toolId))throw Error('지원하지 않는 세정제입니다.');
    const name=toolId.replace('Cleanser',' Cleanser');
    const first=(data.inventory?.items || []).find(item=>item?.itemType==='Tool' && item.toolId===toolId && quantity(item)>0);
    if(!first)throw Error(`${name} 부족 · 인벤토리에 세정제가 필요합니다.`);
    const locks=data.inventory?.favoritedItemIds;
    if(!Array.isArray(locks))throw Error(`${name} 잠금 정보 확인 대기`);
    if(foodLocked(data.inventory,first))throw Error(`${name} 잠금 · 사용할 세정제의 잠금을 해제하세요.`);
    return first;
  }
  function cleanserGroup(id,catalog) {
    return catalog.mutations?.[id]?.group ?? (WEATHER_MUTATIONS.includes(id)
      ? (['Dawnlit','Dawncharged','Ambershine','Ambercharged'].includes(id)?'Lunar':'Hydro') : null);
  }
  function cleanserPlan(data,mutations,catalog,selected) {
    const wanted=new Set(selected),tools=[],errors=[];
    let remaining=[...mutations];
    for(const toolId of Object.keys(CLEANSER_GROUPS)) {
      const removed=remaining.filter(id=>CLEANSER_GROUPS[toolId].includes(cleanserGroup(id,catalog)));
      if(!removed.some(id=>wanted.has(id))||removed.some(id=>!wanted.has(id)))continue;
      try{cleanserAvailable(data,toolId);}
      catch(error){errors.push(error.message);continue;}
      tools.push(toolId);remaining=remaining.filter(id=>!removed.includes(id));
    }
    if(remaining.some(id=>wanted.has(id))) {
      // None of these group-based tools may remove a mutation the user kept.
      const blocked=remaining.some(id=>wanted.has(id)&&remaining.some(other=>!wanted.has(other)&&cleanserGroup(other,catalog)===cleanserGroup(id,catalog)));
      if(blocked)return null;
      throw Error(errors.join(' · ')||'남길 변이를 보호할 수 있는 세정제가 없습니다.');
    }
    return tools;
  }
  function potTargets(data,catalog,selection,mode,direction='좌') {
    const tiles=data.garden?.tileObjects || {};
    return orderedTiles(direction,Object.keys(tiles).map(Number)).filter(slot=>isPotPlant(tiles[slot]) &&
      (mode==='selected'?!!selection[potGroup(tiles[slot].species,catalog)]:!selection[potGroup(tiles[slot].species,catalog)]))
      .map(slot=>({slot,stamp:potPlantStamp(tiles[slot])}));
  }
  const planterCount=data=>(data.inventory?.items || []).reduce((n,item)=>n+(item?.itemType==='Tool' && item.toolId==='PlanterPot'?quantity(item):0),0);
  function planterAvailable(data) {
    const items=(data.inventory?.items || []).filter(i=>i?.itemType==='Tool' && i.toolId==='PlanterPot' && quantity(i)>0);
    if(!items.length)throw Error('화분 부족 · 인벤토리에 Planter Pot이 필요합니다.');
    const locks=data.inventory?.favoritedItemIds;
    if(!Array.isArray(locks))throw Error('화분 잠금 정보 확인 대기');
    // The native planner consumes the first PlanterPot entry; never unlock or
    // silently consume a locked stack, even if another unlocked stack follows it.
    const first=items[0];if(first.locked || first.isLocked || first.favorited || locks.includes(first.id) || locks.includes(first.toolId))throw Error('화분 잠금 · 사용할 Planter Pot의 잠금을 해제하세요.');
    if(inventoryBagCount(data.inventory)>=100)throw Error('인벤토리 가득 참 · 화분 담기 중단');
    return first;
  }
  class NativeGameTeams {
    constructor(page,changed=()=>{}) {this.page=page;this.changed=changed;this.get=null;this.pending=null;this.lastTeams=null;this.unsub=[];}
    atom(label) {
      const cache=this.page.jotaiAtomCache?.cache;
      if(!cache?.entries)return null;
      for(const [key,atom] of cache.entries())if(atom && (atom.debugLabel===label || atom.label===label || String(key).endsWith('/'+label)))return atom;
      return null;
    }
    location(selfId,roomState) {
      if(!this.get)return null;
      try {
        const read=label=>{const atom=this.atom(label);return atom?this.get(atom):undefined;};
        const state=read('stateAtom'),root=state?.child?state:state?.state,me=read('playerAtom');
        if((me?.id && selfId && String(me.id)!==String(selfId)) ||
          (root?.data?.roomSessionId && roomState?.data?.roomSessionId && root.data.roomSessionId!==roomState.data.roomSessionId))return {position:null,map:null};
        // localPlayerPositionAtom is null when unseated. Never replace that with
        // lastPositionInMyGardenAtom or a stale server snapshot.
        const position=read('localPlayerPositionAtom');
        const current=position===undefined?read('positionAtom'):position;
        if(current===undefined)return null;
        return {position:current,map:read('mapAtom')};
      }catch{return null;}
    }
    read(selfId,roomState) {
      if(!this.get)return null;
      try {
        const read=label=>{try{const atom=this.atom(label);return atom?this.get(atom):null;}catch{return null;}};
        const state=read('stateAtom'),root=state?.child?state:state?.state,me=read('playerAtom');
        if(me?.id && selfId && String(me.id)!==String(selfId))return null;
        if(root?.data?.roomSessionId && roomState?.data?.roomSessionId && root.data.roomSessionId!==roomState.data.roomSessionId)return null;
        // These are the game's authoritative own-player atoms, never prediction atoms.
        // They remain usable when stateAtom is absent or exposes a publication wrapper.
        const sources=[nativeTeams(read('myDataAtom')),nativeTeams(read('myUserSlotAtom')?.data),nativeTeams(mySlot(root,me?.id || selfId)?.data)];
        return sources.find(teams=>teams?.length) ?? sources.find(teams=>teams!==null) ?? null;
      }catch{return null;}
    }
    async connect() {
      if(this.get)return true;
      if(this.pending)return this.pending;
      this.pending=this.capture().finally(()=>{this.pending=null;});return this.pending;
    }
    async capture() {
      const cache=this.page.jotaiAtomCache?.cache;if(!cache?.values || !['stateAtom','myDataAtom','myUserSlotAtom'].some(label=>this.atom(label)))return false;
      // Same native stateAtom/playerAtom path used by Arie's server-team watcher.
      // Discover a real game store, without reading Arie's globals or saved settings.
      const hook=this.page.__REACT_DEVTOOLS_GLOBAL_HOOK__;
      for(const [id] of hook?.renderers || [])for(const root of hook.getFiberRoots?.(id) || []) {
        const stack=[root.current],seen=new Set();
        while(stack.length && seen.size<10000) {
          const fiber=stack.pop();if(!fiber || seen.has(fiber))continue;seen.add(fiber);
          for(const store of [fiber.pendingProps?.value,fiber.memoizedProps?.value])if(typeof store?.get==='function' && typeof store.sub==='function') {
            this.get=atom=>store.get(atom);
            const changed=()=>{const teams=this.read();const signature=JSON.stringify(teams);if(signature!==this.lastTeams){this.lastTeams=signature;this.changed();}};
            for(const atom of ['stateAtom','playerAtom','myDataAtom','myUserSlotAtom'].map(label=>this.atom(label)).filter(Boolean))this.unsub.push(store.sub(atom,changed));
            return true;
          }
          stack.push(fiber.child,fiber.sibling,fiber.alternate);
        }
      }
      // Capture only the read accessor during one normal game write, then restore
      // every wrapper. No synthetic game writes and no permanent polling interval.
      return new Promise(resolve=>{
        const patches=[];let settled=false;
        const finish=get=>{
          if(settled)return;settled=true;clearTimeout(timer);
          for(const [atom,original,wrapped] of patches)if(atom.write===wrapped)atom.write=original;
          if(get)this.get=get;resolve(!!get);
        };
        const timer=setTimeout(()=>finish(null),1500);
        for(const atom of cache.values())if(typeof atom?.write==='function') {
          const original=atom.write;
          const wrapped=function(get,...args){finish(get);return original.call(this,get,...args);};
          try{atom.write=wrapped;if(atom.write===wrapped)patches.push([atom,original,wrapped]);}catch{}
        }
        if(!patches.length)finish(null);
      });
    }
  }
  const activeIds = data => (Array.isArray(data?.petSlots) ? data.petSlots : []).map(p => String(p?.id || '')).filter(Boolean).sort();
  const sameIds = (a,b) => a.length === b.length && a.every((v,i) => v === b[i]);
  const FEED_THRESHOLD=5;
  function hungerPercent(pet,catalog) {
    const max=catalog.pets?.[pet?.petSpecies]?.coinsToFullyReplenishHunger;
    return finite(max) && max>0 && finite(pet?.hunger) && pet.hunger>=0 ? Math.min(100,pet.hunger/max*100) : null;
  }
  const hungryStage = (pet,catalog) => {
    const percent=hungerPercent(pet,catalog);
    return percent===null || percent>=FEED_THRESHOLD ? '' : percent===0 ? 'empty' : 'low';
  };
  function petFoodGroups(catalog) {
    const seen=new Set();
    const groups=Object.entries(catalog.eggs || {}).sort(([a,x],[b,y])=>
      (finite(x.coinPrice)?x.coinPrice:Infinity)-(finite(y.coinPrice)?y.coinPrice:Infinity) || a.localeCompare(b)).map(([id,egg])=> {
      const weights=Object.entries(egg.faunaSpawnWeights || {}).filter(([,v])=>finite(v)&&v>0);
      const total=weights.reduce((n,[,w])=>n+w,0);
      const pets=weights.filter(([species])=>catalog.pets?.[species]).sort(([a,x],[b,y])=>y-x || a.localeCompare(b)).map(([species,weight])=> {
        seen.add(species);return {species,probability:weight/total*100};
      });
      return {id,pets};
    }).filter(g=>g.pets.length);
    const other=Object.keys(catalog.pets || {}).filter(s=>!seen.has(s)).sort().map(species=>({species,probability:null}));
    if(other.length)groups.push({id:'Other',pets:other});
    return groups;
  }
  const foodKey = (species,type,id) => `${species}:${type}:${id}`;
  const foodAllowed = (settings,species,type,id) =>
    settings.feed.allowed[foodKey(species,type,id)] ?? (type==='Tool' && id==='ReplenishPotion'?settings.feed.potionDefault!==false:true);
  const lockedFoodAllowed=(settings,item)=>item?.itemType==='Tool'?settings.feed.allowLockedPotions!==false:settings.feed.allowLockedCrops!==false;
  function feedChoiceKeys(catalog,type) {
    return Object.entries(catalog.pets || {}).flatMap(([species,pet])=>type==='potion'?[foodKey(species,'Tool','ReplenishPotion')]:
      [...new Set(Array.isArray(pet.diet)?pet.diet:[])].map(id=>foodKey(species,'Produce',id)));
  }
  function feedBulkState(settings,catalog,type) {
    const keys=feedChoiceKeys(catalog,type);
    if(!keys.length)return 'empty';
    const count=keys.filter(key=>settings.feed.allowed[key] ?? (type==='potion'?settings.feed.potionDefault!==false:true)).length;
    return count===keys.length?'on':count===0?'off':'mixed';
  }
  function setFeedChoices(settings,catalog,type,on) {
    if(type==='potion') {
      settings.feed.potionDefault=on;
      for(const key of Object.keys(settings.feed.allowed))if(key.endsWith(':Tool:ReplenishPotion'))settings.feed.allowed[key]=on;
    }
    for(const key of feedChoiceKeys(catalog,type))settings.feed.allowed[key]=on;
  }
  function chooseFood(data,pet,catalog,settings) {
    const meta=catalog.pets?.[pet.petSpecies];if(!meta)return null;
    const diet=Array.isArray(meta.diet)?meta.diet:[],inventory=data.inventory || {},items=inventory.items || [];
    const eligible=i=>!foodLocked(inventory,i) || lockedFoodAllowed(settings,i);
    const crop=items.find(i=>i?.itemType==='Produce' && i.id && diet.includes(i.species) && quantity(i)>0 && foodAllowed(settings,pet.petSpecies,'Produce',i.species) && eligible(i));
    if(crop)return {item:crop};
    // The native potion command consumes the FIRST matching inventory stack;
    // it has no item/position selector. Never substitute a different stack.
    const potion=items.find(i=>i?.itemType==='Tool' && i.toolId==='ReplenishPotion');
    if(potion && quantity(potion)>0 && foodAllowed(settings,pet.petSpecies,'Tool','ReplenishPotion') && eligible(potion))return {item:potion};
    return null;
  }
  const foodLocked=(inventory,item)=>!!item && (item.locked===true || item.isLocked===true || item.favorited===true ||
    (typeof item.id==='string' && inventory.favoritedItemIds?.includes(item.id)) ||
    (item.itemType==='Tool' && inventory.favoritedItemIds?.includes(item.toolId)));
  const foodLockKey=(inventory,item)=>item?.itemType==='Tool' && inventory.favoritedItemIds?.includes(item.toolId)?item.toolId:
    (typeof item?.id==='string' && item.id?item.id:item?.itemType==='Tool'?item.toolId:null);

  function preservationCost(slot,catalog) {
    const crop=catalog.plants?.[slot.species]?.crop;
    if(!finite(crop?.baseSellPrice)||!finite(crop.maxSizeMultiplier)||!finite(slot.size)||!Array.isArray(slot.mutations))return null;
    const modifiers=slot.mutations.map(id=>catalog.mutations?.[id]);
    if(modifiers.some(m=>!finite(m?.coinMultiplier)||!m.group))return null;
    // Preservation uses the unbonused produce sale price.
    const growth=modifiers.find(m=>m.group==='Growth')?.coinMultiplier ?? 1;
    const weather=1+modifiers.reduce((sum,m)=>sum+(m.group==='Growth'?0:m.coinMultiplier-1),0);
    const progress=(Math.min(100,Math.max(50,Math.round(slot.size)))-50)/50;
    const price=Math.round(crop.baseSellPrice*(1+(crop.maxSizeMultiplier-1)*progress)*(growth*weather));
    return Number.isSafeInteger(price)&&price>=0?price:null;
  }
  const pottedPlants=inventory=>inventory?.items?.filter(item=>item?.itemType==='Plant'&&typeof item.species==='string') || [];
  // Plant locks use the individual pot ID. The species key belongs to the seed.
  const plantLocked=(inventory,plant)=>foodLocked(inventory,plant);
  const preservableFruit=(slot,now)=>Number.isInteger(slot?.slotId)&&slot.slotId>=0&&typeof slot.species==='string'&&finite(slot.startTime)&&
    slot.preserved!==true&&slot.locked!==true&&slot.isLocked!==true&&finite(slot.endTime)&&slot.endTime<=now;
  function duplicateIds(items,key) {
    const seen=new Set(),duplicates=new Set();
    for(const item of items) {
      const id=item?.[key];
      if(seen.has(id))duplicates.add(id);
      else seen.add(id);
    }
    return duplicates;
  }
  function atPreservationStation(position,map) {
    if(!Number.isInteger(position?.x)||!Number.isInteger(position?.y))return false;
    if(map?.locations && Number.isInteger(map.cols)) {
      const {x,y}=position;
      return x>=0 && x<map.cols && y>=0 && (!finite(map.rows)||y<map.rows) &&
        map.locations.preservationStation?.activationTilesIdxs?.includes(y*map.cols+x)===true;
    }
    // Activation area of the standard v2162 map when the native map is unavailable.
    return position.x>=67&&position.x<=71&&position.y>=26&&position.y<=29;
  }

  // Read-only fruit goals. Display names differ from the server mutation IDs.
  const FRUIT_MUTATION_NAMES={Gold:'Gold',Rainbow:'Rainbow',Wet:'Wet',Chilled:'Chilled',Frozen:'Frozen',Thunderstruck:'Thunderstruck',Thundercharged:'Thundercharged',Dawnlit:'Dawnlit',Dawncharged:'Dawnbound',Ambershine:'Amberlit',Ambercharged:'Amberbound'};
  const FRUIT_MUTATION_ALIASES={Amberlit:'Ambershine',Amberbound:'Ambercharged',Dawnbound:'Dawncharged'};
  const FRUIT_MUTATION_GROUPS=[['Gold','Rainbow'],['Wet','Chilled','Frozen','Thunderstruck','Thundercharged'],['Dawnlit','Dawncharged','Ambershine','Ambercharged']];
  const FRUIT_MONITOR_CONDITION_DEFAULTS={Rainbow:true,Gold:true,Thundercharged:true,Thunderstruck:true,Wet:false,Chilled:false,Frozen:false,Ambercharged:true,Ambershine:true,Dawncharged:false,Dawnlit:false,size100:true};
  const FRUIT_MUTATION_UPGRADES={Wet:['Wet','Frozen'],Chilled:['Chilled','Frozen'],Frozen:['Frozen'],Thunderstruck:['Thunderstruck','Thundercharged'],Thundercharged:['Thundercharged'],Dawnlit:['Dawnlit','Dawncharged'],Dawncharged:['Dawncharged'],Ambershine:['Ambershine','Ambercharged'],Ambercharged:['Ambercharged']};
  function fruitMonitorCardPlan(conditions){
    const goal=fruitMonitorConditions(conditions),include=group=>group.filter(id=>goal[id]||group.some(target=>goal[target]&&FRUIT_MUTATION_UPGRADES[id]?.includes(target)));
    const weather=include(['Thundercharged','Thunderstruck','Frozen','Chilled','Wet']),lunar=include(['Dawncharged','Dawnlit','Ambercharged','Ambershine']);
    const dawn=lunar.some(id=>id.startsWith('Dawn')),amber=lunar.some(id=>id.startsWith('Amber'));
    return {color:['Rainbow','Gold'].filter(id=>goal[id]),weather,lunar,lunarFamily:dawn&&amber?'lunar':dawn?'dawn':'amber',size:goal.size100};
  }
  function fruitMonitorConditions(value){return {...FRUIT_MONITOR_CONDITION_DEFAULTS,...value};}
  const managesFruit=(selection,tile,fruit)=>selection?.[tile.species]===true||selection?.[fruit?.species]===true;
  function fruitMonitorSpeciesName(id,catalog={}){return catalog.plants?.[id]?.name||catalog.plants?.[id]?.plant?.name||({Starweaver:'Starweaver',DawnCelestial:'Dawnbinder',MoonCelestial:'Moonbinder'})[id]||id;}
  function inspectFruit(fruit,tileIndex,index,parentSpecies,now,conditions,minSize=100) {
    const species=typeof fruit.species==='string'&&fruit.species?fruit.species:parentSpecies;
    const validMutationArray=Array.isArray(fruit.mutations)&&fruit.mutations.every(id=>typeof id==='string');
    const raw=validMutationArray?fruit.mutations:[],mutations=[...new Set(raw.map(id=>FRUIT_MUTATION_ALIASES[id]||id))];
    const unknownMutation=mutations.some(id=>!Object.hasOwn(FRUIT_MUTATION_NAMES,id));
    const inconsistent=FRUIT_MUTATION_GROUPS.some(group=>mutations.filter(id=>group.includes(id)).length>1);
    const mutationKnown=validMutationArray&&!unknownMutation&&!inconsistent;
    const sizeKnown=typeof fruit.size==='number'&&Number.isFinite(fruit.size)&&fruit.size>=50&&fruit.size<=100;
    minSize=Number.isInteger(minSize)&&minSize>=50&&minSize<=100?minSize:100;
    const has=id=>mutationKnown&&mutations.includes(id),size100=sizeKnown&&fruit.size===100,sizeSatisfied=sizeKnown&&fruit.size>=minSize;
    const goal=fruitMonitorConditions(conditions),colorChecked=goal.Rainbow||goal.Gold,thunderChecked=goal.Thundercharged||goal.Thunderstruck||goal.Wet||goal.Chilled||goal.Frozen,amberChecked=goal.Ambercharged||goal.Ambershine||goal.Dawncharged||goal.Dawnlit;
    // Directed upgrades: lower-tier mutations are not cleanser targets if an allowed upgrade is reachable.
    const reachable=FRUIT_MUTATION_UPGRADES;
    const hydro=mutations.find(id=>FRUIT_MUTATION_GROUPS[1].includes(id)),lunar=mutations.find(id=>FRUIT_MUTATION_GROUPS[2].includes(id));
    const thunderConflict=!!(mutationKnown&&thunderChecked&&hydro&&!reachable[hydro].some(id=>goal[id]));
    const amberConflict=!!(mutationKnown&&amberChecked&&lunar&&!reachable[lunar].some(id=>goal[id]));
    const thunderCleanser=thunderConflict&&fruit.preserved!==true,amberCleanser=amberConflict&&fruit.preserved!==true;
    const conflicts=[...(thunderConflict?[hydro]:[]),...(amberConflict?[lunar]:[])];
    const rainbow=has('Rainbow'),struck=has('Thunderstruck'),charged=has('Thundercharged'),amberlit=has('Ambershine'),amberbound=has('Ambercharged');
    const colorSatisfied=!colorChecked||!!(goal.Rainbow&&rainbow||goal.Gold&&has('Gold'));
    const thunderSatisfied=!thunderChecked||!!(goal.Thundercharged&&charged||goal.Thunderstruck&&struck||goal.Wet&&has('Wet')||goal.Chilled&&has('Chilled')||goal.Frozen&&has('Frozen'));
    // Dawn and Amber are alternative routes within the same mutually exclusive lunar group.
    const amberSatisfied=!amberChecked||!!(goal.Ambercharged&&amberbound||goal.Ambershine&&amberlit||goal.Dawncharged&&has('Dawncharged')||goal.Dawnlit&&has('Dawnlit'));
    const unknown=(colorChecked||thunderChecked||amberChecked)&&!mutationKnown||goal.size100&&!sizeKnown||typeof fruit.species!=='string'||!fruit.species;
    const hasGoal=colorChecked||thunderChecked||amberChecked||goal.size100;
    const basic=!!hasGoal&&!unknown&&colorSatisfied&&thunderSatisfied&&amberSatisfied&&(!goal.size100||sizeSatisfied),advanced=basic&&(!thunderChecked||!reachable[hydro]?.some(id=>id!==hydro&&goal[id]))&&(!amberChecked||!reachable[lunar]?.some(id=>id!==lunar&&goal[id]));
    const timeKnown=typeof fruit.endTime==='number'&&Number.isFinite(fruit.endTime)&&typeof now==='number'&&Number.isFinite(now);
    const issues=[];
    if(!mutationKnown)issues.push('변이 정보 확인 필요');
    else {
      if(colorChecked&&!colorSatisfied)issues.push(has('Gold')?'Gold · 선택 색 조건 미달':'선택 색 변이 없음');
      if(thunderChecked&&!hydro)issues.push('선택 기상 변이 없음');
      if(amberChecked&&!lunar)issues.push('선택 달 변이 없음');
      if(conflicts.length)issues.push('충돌: '+conflicts.map(id=>FRUIT_MUTATION_NAMES[id]).join(' · '));
      if(struck&&goal.Thundercharged)issues.push('Thunderstruck → 직접 강화');
      if(amberlit&&goal.Ambercharged)issues.push('Amberlit → Amberbound 강화 대기');
      if(has('Dawnlit')&&goal.Dawncharged)issues.push('Dawnlit → Dawnbound 강화 대기');
    }
    if(goal.size100){if(!sizeKnown)issues.push('크기 확인 필요');else if(!sizeSatisfied)issues.push('크기 '+fruit.size+' / '+minSize);}
    if(fruit.preserved&&!basic)issues.push('보존됨 · 변경 불가');
    if(timeKnown&&fruit.endTime>now)issues.push('성장 중');
    if(fruit.locked)issues.push('열매 잠금');
    const status=unknown?'확인 필요':advanced?'최상위 완료':basic?'기본 완료':fruit.preserved?'보존 · 미완료':conflicts.length?'변이 충돌':has('Gold')&&colorChecked&&!colorSatisfied?'색 변이 충돌':'목표 미달';
    return {key:JSON.stringify([String(tileIndex),fruit.slotId??index,species,fruit.startTime??null]),species,tileIndex:String(tileIndex),slotId:fruit.slotId??index,
      mutations,mutationKnown,size: sizeKnown?fruit.size:null,size100,sizeSatisfied,unknown,rainbow,struck,charged,amberlit,amberbound,gold:has('Gold'),
      colorChecked,colorSatisfied,thunderChecked,thunderSatisfied,amberChecked,amberSatisfied,thunderCleanser,amberCleanser,lunarChecked:amberChecked,lunarSatisfied:amberSatisfied,lunarCleanser:amberCleanser,dawnlit:has('Dawnlit'),dawnbound:has('Dawncharged'),noMutation:mutationKnown&&mutations.length===0,conflicts,preserved:fruit.preserved===true,growing:timeKnown?fruit.endTime>now:null,basic,advanced,status,issues};
  }
  function countMonitoredFruit(rows) {
    const count=test=>rows.filter(test).length;
    return {mutationCounts:Object.fromEntries(Object.keys(FRUIT_MUTATION_NAMES).map(id=>[id,count(r=>r.mutationKnown&&r.mutations.includes(id))])),lunarSatisfied:count(r=>r.lunarChecked&&r.mutationKnown&&r.lunarSatisfied),lunarMissing:count(r=>r.lunarChecked&&r.mutationKnown&&!r.lunarSatisfied),lunarCleanser:count(r=>r.lunarCleanser),dawnlit:count(r=>r.dawnlit),dawnbound:count(r=>r.dawnbound),total:rows.length,basic:count(r=>r.basic&&!r.unknown),advanced:count(r=>r.advanced&&!r.unknown),rainbow:count(r=>r.rainbow),size100:count(r=>r.size100),sizeSatisfied:count(r=>r.sizeSatisfied),sizeMissing:count(r=>r.size!==null&&!r.sizeSatisfied),
      colorSatisfied:count(r=>r.colorChecked&&r.mutationKnown&&r.colorSatisfied),colorMissing:count(r=>r.colorChecked&&r.mutationKnown&&!r.colorSatisfied),thunderSatisfied:count(r=>r.thunderChecked&&r.mutationKnown&&r.thunderSatisfied),amberSatisfied:count(r=>r.amberChecked&&r.mutationKnown&&r.amberSatisfied),
      thunderCleanser:count(r=>r.thunderCleanser),amberCleanser:count(r=>r.amberCleanser),struck:count(r=>r.struck),charged:count(r=>r.charged),thunderMissing:count(r=>r.thunderChecked&&r.mutationKnown&&!r.thunderSatisfied),
      amberlit:count(r=>r.amberlit),amberbound:count(r=>r.amberbound),amberMissing:count(r=>r.amberChecked&&r.mutationKnown&&!r.amberSatisfied),
      conflict:count(r=>r.conflicts.length>0),gold:count(r=>r.gold),noMutation:count(r=>r.noMutation),preserved:count(r=>r.preserved),unknown:count(r=>r.unknown),growing:count(r=>r.growing===true)};
  }
  function fruitMonitorSnapshot(data,selection,now,conditions,minSize=100) {
    const objects=data?.garden?.tileObjects,ready=!!objects&&typeof objects==='object'&&!Array.isArray(objects);
    const rows=[],unknownTiles=[];
    if(ready)for(const [tileIndex,tile]of Object.entries(objects)) {
      if(tile?.objectType!=='plant')continue;
      if(!Array.isArray(tile.slots)){if(selection?.[tile.species]===true)unknownTiles.push(tileIndex);continue;}
      for(let index=0;index<tile.slots.length;index++) {
        const fruit=tile.slots[index];if(!fruit||typeof fruit!=='object')continue;
        // A selected plant includes its actual alternate fruit species (e.g. Stormcap).
        // Never synthesize fruit from slot capacity or current weather.
        if(!managesFruit(selection,tile,fruit))continue;
        rows.push(inspectFruit(fruit,tileIndex,index,tile.species,now,conditions,minSize));
      }
    }
    return {ready,rows,unknownTiles,counts:countMonitoredFruit(rows)};
  }
  function harvestFruit(tile,slotId) {
    if(tile?.objectType!=='plant'||!Number.isInteger(slotId)||slotId<0||!Array.isArray(tile.slots))return null;
    const matches=tile.slots.filter(fruit=>fruit?.slotId===slotId);
    return matches.length===1?matches[0]:null;
  }
  function harvestEligible(tile,fruit,tileIndex,options,now) {
    return !!fruit&&managesFruit(options.selected,tile,fruit)&&!!growSlotStamp(fruit)&&fruit.locked!==true&&
      (options.harvestPreserved||fruit.preserved!==true)&&
      finite(fruit.endTime)&&fruit.endTime<=now&&inspectFruit(fruit,tileIndex,0,tile.species,now,options.conditions,options.minSize).basic;
  }
  function harvestProtection(objects,command,options,now) {
    if(command?.type!=='HarvestCrop')return '';
    const protectIncomplete=options.protectHarvest&&Object.values(options.conditions).some(Boolean);
    if((!protectIncomplete&&options.harvestPreserved)||!Object.values(options.selected).some(Boolean))return '';
    const tile=objects?.[command.slot];
    if(tile?.objectType!=='plant')return '수확 보호 · 열매 위치 확인 대기';
    const fruit=harvestFruit(tile,command.slotsIndex);
    if(!fruit)return (managesFruit(options.selected,tile)||tile.slots?.some?.(slot=>managesFruit(options.selected,tile,slot)))?
      '수확 보호 · 열매 정보 확인 대기':'';
    if(!managesFruit(options.selected,tile,fruit))return '';
    if(!options.harvestPreserved&&fruit.preserved===true)return '수확 보호 · 보존된 열매';
    if(!protectIncomplete)return '';
    const row=inspectFruit(fruit,command.slot,0,tile.species,now,options.conditions,options.minSize);
    return row.basic?'':row.unknown?'수확 보호 · 완료 조건 확인 대기':'수확 보호 · 완료 조건 미달';
  }

  // Completion is never inferred from zero targets, missing slots or uncertain target data.
  // Each visible mutation/size cell is independent; failure and cleanser cells never use this state.
  function fruitMetricComplete(snapshot,count){
    const total=snapshot?.counts?.total;
    return snapshot?.ready===true&&Number.isInteger(total)&&total>0&&count===total&&snapshot.counts.unknown===0&&Array.isArray(snapshot.unknownTiles)&&snapshot.unknownTiles.length===0;
  }

  // Only an enabled goal matched by every known target receives a green background.
  // Partial goals, prerequisites, missing/cleanser counts and uncertain data stay transparent.
  function fruitMetricState(snapshot,count,status=false,selected=true){
    return !status&&selected&&fruitMetricComplete(snapshot,count)?'complete':'neutral';
  }

  class GameLink {
    constructor(page, changed = () => {}, protectHarvest = () => '') {
      this.page = page; this.changed = changed; this.root = null; this.socket = null;
      this.protectHarvest=protectHarvest;this.nativeHarvestHooks=new WeakSet();
      this.selfId = ''; this.generation = 0; this.revision = 0; this.pending = new Map(); this.sessions = new WeakMap();
      this.shopWatch = new Map();
      this.serverClock=null;
      this.localPosition=null;
      this.manualSelectionRevision=0;
      this.nativeTeamAttempt=null;this.lastNativeTeam=null;
    }
    install() {
      const link = this, Native = this.page.WebSocket, original = Native.prototype.send;
      Native.prototype.send = function (payload) {
        const session = link.track(this);
        let position=null;
        if (this === link.socket && typeof payload === 'string') {
          try {
            const msg = JSON.parse(payload);
            const command=msg.type==='QuinoaCommand'?msg.command:msg;
            if(link.denyHarvest(command,msg.requestId))return;
            if(msg.type==='PlayerPosition' && Array.isArray(msg.scopePath) && msg.scopePath.at(-1)==='Quinoa' &&
              Number.isInteger(msg.position?.x) && Number.isInteger(msg.position?.y))position={x:msg.position.x,y:msg.position.y};
            if (msg.type === 'QuinoaCommand') {
              let seq = session.sent.get(msg.requestId);
              if (!seq) {
                seq = Math.max(session.next, Number(msg.commandSequence) || 1);
                session.next = seq+1;
                session.sent.set(msg.requestId,seq);
                if (session.sent.size > 512) session.sent.delete(session.sent.keys().next().value);
              }
              msg.commandSequence=seq;payload = JSON.stringify(msg);
            }
            if(command?.type==='SetSelectedItem' && !link.pending.has(msg.requestId))link.manualSelectionRevision++;
            if(command?.type==='ApplyPetTeam' && typeof command.teamId==='string' && command.teamId && !link.pending.has(msg.requestId)) {
              const data=link.data(),known=nativeTeams(data)?.find(t=>t.id===command.teamId);
              link.nativeTeamAttempt={id:command.teamId,requestId:msg.requestId,sequence:msg.commandSequence,at:Date.now(),ack:false,watermark:false,touched:false,before:activeIds(data),expected:known?members(known):null};
              link.lastNativeTeam=null;
              link.changed(undefined,{type:'native-team-request'});
            }
          } catch { /* Non-JSON messages are owned by the game. */ }
        }
        const result=original.call(this,payload);
        // Observe the game's existing movement; do not generate movement requests.
        if(position && this===link.socket && link.root)link.localPosition=position;
        return result;
      };
      this.page.WebSocket = new Proxy(Native, {
        construct(target,args,newTarget) {
          const socket = Reflect.construct(target,args,newTarget);
          link.track(socket); return socket;
        }
      });
      const existing = this.page.MagicCircle_RoomConnection?.currentWebSocket;
      if (existing) this.track(existing);
    }
    denyHarvest(command,requestId) {
      if(command?.type!=='HarvestCrop'||!this.root)return false;
      const reason=this.protectHarvest(command,mySlot(this.root,this.selfId)?.data?.garden?.tileObjects,this.serverNow()??Date.now());
      if(!reason)return false;
      const pending=this.pending.get(requestId);
      if(pending)pending.error=Error(reason);
      else this.changed(reason);
      return true;
    }
    hookNativeHarvest() {
      const room=this.page.MagicCircle_RoomConnection;
      if(room?.currentWebSocket!==this.socket||typeof room.trySendMessageNow!=='function'||this.nativeHarvestHooks.has(room))return;
      const link=this,send=room.trySendMessageNow;
      // A false return tells the native client to skip its optimistic harvest.
      const guarded=function(message,...rest) {
        const command=message?.type==='QuinoaCommand'?message.command:message;
        if(this.currentWebSocket===link.socket&&link.denyHarvest(command,message?.requestId))return false;
        return send.call(this,message,...rest);
      };
      try{room.trySendMessageNow=guarded;this.nativeHarvestHooks.add(room);}catch{ /* The socket guard remains available. */ }
    }
    track(socket) {
      if (this.sessions.has(socket)) return this.sessions.get(socket);
      const session = { next: 1, sent: new Map(), chain: Promise.resolve() };
      this.sessions.set(socket,session);
      socket.addEventListener('message', event => {
        // Preserve the wire order even when a browser delivers Blob frames.
        session.chain = session.chain.then(async () => {
          let text = event.data;
          if (typeof text !== 'string') {
            if (typeof text?.text === 'function') text = await text.text();
            else if (text instanceof ArrayBuffer) text = new TextDecoder().decode(text);
            else return;
          }
          let msg; try { msg = JSON.parse(text); } catch { return; }
          this.receive(socket,msg);
        }).catch(() => { if (socket === this.socket) this.invalidate('게임 상태 동기화 실패 · 새로고침이 필요합니다.'); });
      });
      socket.addEventListener('close',() => { if (socket === this.socket) this.invalidate('연결 종료 · 재연결 대기'); });
      return session;
    }
    invalidate(reason) {
      this.root = null; this.generation++;this.serverClock=null;
      this.localPosition=null;
      this.nativeTeamAttempt=null;this.lastNativeTeam=null;
      for (const p of this.pending.values()) p.error = Error(reason);
      this.changed(reason);
    }
    receive(socket,msg) {
      if (msg.type === 'Welcome' && msg.fullState?.child?.data?.userSlots && typeof msg.selfPlayerId === 'string') {
        this.invalidate('게임 연결 확인'); this.socket = socket; this.root = msg.fullState; this.selfId = msg.selfPlayerId;
        if(finite(msg.publishedAtServerMs))this.serverClock={at:msg.publishedAtServerMs,received:Date.now()};
        this.revision++;
        this.shopWatch.clear(); this.observeShops();
        const session = this.sessions.get(socket); session.next = Math.max(1,Number(msg.executedCommandSequence || 0)+1); session.sent.clear();
        this.hookNativeHarvest();
        this.changed('게임 연결됨',{type:'ready'}); return;
      }
      if (socket !== this.socket) return;
      if(finite(msg.publishedAtServerMs))this.serverClock={at:msg.publishedAtServerMs,received:Date.now()};
      if (msg.type === 'QuinoaCommandResult') {
        if(this.nativeTeamAttempt?.requestId===msg.requestId && msg.requestId) {
          if(msg.ok===true)this.nativeTeamAttempt.ack=true;
          else {this.nativeTeamAttempt=null;this.changed('게임에서 펫 팀 적용을 거절했습니다.',{type:'native-team-rejected'});}
        }
        const pending = this.pending.get(msg.requestId);
        if (pending) {
          if (msg.ok === true) pending.ack = true;
          else {
            const details = [...new Set([msg.code,msg.message,msg.reason,msg.error?.message]
              .filter(value => typeof value === 'string' && value.trim()).map(value => value.trim().slice(0,160)))];
            pending.error = Error(failureText(details.join(' · ') || '요청 거부'));
          }
        }
      }
      const patches = msg.type === 'RoomFrame' ? msg.state?.patches : msg.type === 'PartialState' ? msg.patches : null;
      if (this.root && Array.isArray(patches)) {
        this.root = applyPatches(this.root,patches); this.revision++;
        const attempt=this.nativeTeamAttempt;
        if(attempt) {
          const index=this.root.child?.data?.userSlots?.indexOf(mySlot(this.root,this.selfId));
          const prefix=`/child/data/userSlots/${index}`;
          if(index>=0)attempt.touched ||= patches.some(p=>p.path==='' || p.path==='/child' || p.path==='/child/data' || p.path==='/child/data/userSlots' || p.path===prefix || p.path===prefix+'/data' || p.path===prefix+'/data/petSlots' || p.path.startsWith(prefix+'/data/petSlots/'));
        }
        const identityChanged=patches.some(p=>/^\/data(?:\/players(?:\/|$)|$)/.test(p.path) || /^\/child\/data\/userSlots\/\d+(?:\/data)?\/(id|userId|playerId|discordUserId|databaseUserId)(?:\/|$)/.test(p.path));
        const relevant=identityChanged || patches.some(p=>p.path==='' || /^\/child(?:\/data)?$/.test(p.path) || /^\/child\/data\/shops(?:\/|$)/.test(p.path) || /^\/child\/data\/userSlots(?:\/\d+(?:\/data)?)?$/.test(p.path) || /^\/child\/data\/userSlots\/\d+\/data\/(inventory|garden|journal|petTeams|petSlots|coinsCount|magicDustCount|shopPurchases)(?:\/|$)/.test(p.path));
        if(relevant) {
          const fullUpdate=patches.some(p=>p.path==='' || /^\/child(?:\/data)?$/.test(p.path) || /^\/child\/data\/userSlots(?:\/\d+(?:\/data)?)?$/.test(p.path));
          const shopsChanged=identityChanged || fullUpdate || patches.some(p=>/^\/child\/data\/shops(?:\/|$)/.test(p.path) || /\/shopPurchases(?:\/|$)/.test(p.path));
          const events=shopsChanged?this.observeShops():{restocked:[],eggPurchases:[]};
          const uiChanged=patches.some(p=>!p.path.endsWith('/secondsUntilRestock'));
          const feedChanged=fullUpdate || patches.some(p=>/^\/child\/data\/userSlots\/\d+\/data\/(inventory|petSlots)(?:\/|$)/.test(p.path));
          const gardenChanged=identityChanged || fullUpdate || patches.some(p=>/^\/child\/data\/userSlots\/\d+\/data\/garden(?:\/|$)/.test(p.path));
          const teamsChanged=identityChanged || fullUpdate || patches.some(p=>p.path.includes('/petTeams'));
          this.changed(undefined,{type:'state',uiChanged,feedChanged,gardenChanged,teamsChanged,...events});
        }
      }
      const attempt=this.nativeTeamAttempt;
      if(attempt && Date.now()-attempt.at>10000){this.nativeTeamAttempt=null;this.changed(undefined,{type:'native-team-expired'});return;}
      if(attempt && finite(attempt.sequence) && finite(msg.executedCommandSequence) && msg.executedCommandSequence>=attempt.sequence)attempt.watermark=true;
      if(attempt?.touched) {
        const ids=activeIds(mySlot(this.root,this.selfId)?.data),accountId=accountKey(this.root,this.selfId);
        if(attempt.expected && !sameIds(ids,attempt.expected))return;
        if(!(attempt.ack || attempt.watermark || !sameIds(ids,attempt.before)))return;
        if(accountId && ids.length>=1 && ids.length<=3 && new Set(ids).size===ids.length) {
          this.lastNativeTeam={id:attempt.id,accountId,members:ids.map(petId=>({petId})),generation:this.generation};
          this.nativeTeamAttempt=null;this.changed(undefined,{type:'native-team-confirmed'});
        }
      }
    }
    observeShops() {
      const purchases = mySlot(this.root,this.selfId)?.data?.shopPurchases;
      const events={restocked:[],eggPurchases:[]};
      for (const [shop,value] of Object.entries(this.root?.child?.data?.shops || {})) {
        if (!value) continue;
        const left = Number(value.secondsUntilRestock);
        const previous = this.shopWatch.get(shop);
        const snapshot=purchaseRecord(value,purchases?.[shop]);
        const marker=snapshot.modern?'':JSON.stringify(purchases?.[shop] || {});
        const inventorySignature=JSON.stringify(value.inventory||[]);
        const changedInventory=previous && previous.inventorySignature!==inventorySignature;
        const resetDetected = previous && (snapshot.modern ? previous.restockId!==snapshot.restockId : ((Number.isFinite(left) && Number.isFinite(previous.left) && left > previous.left+2) || changedInventory));
        // Inventory and countdown can arrive in separate frames for one restock.
        const restocked=resetDetected && (snapshot.modern || !previous.lastRestockAt || Date.now()-previous.lastRestockAt>3000);
        let stale = previous?.stale || '';
        if(snapshot.modern)stale='';
        else if (restocked && previous.marker === marker) stale = marker;
        if (stale && stale !== marker) stale = '';
        const record=stale?purchaseRecord(value,purchases?.[shop],stale):snapshot,counts={...record.counts},epoch=record.epoch;
        if(snapshot.ready && (restocked || !previous || !previous.ready || (snapshot.modern && changedInventory)))events.restocked.push(shop);
        if(previous && !stale)for(const item of Array.isArray(value.inventory)?value.inventory:[]) {
          if(item?.itemType!=='Egg')continue;
          const id=itemId(item),before=(previous.stale || previous.epoch!==epoch || previous.restockId!==snapshot.restockId)?0:Number(previous.counts?.[id]||0);
          if(Number(counts[id]||0)>before)events.eggPurchases.push({shop,id,quantity:Number(counts[id])-before});
        }
        this.shopWatch.set(shop,{left,marker,stale,counts,epoch,restockId:snapshot.restockId,ready:snapshot.ready,inventorySignature,lastRestockAt:restocked?Date.now():previous?.lastRestockAt||0,cycle:(previous?.cycle || 0)+(restocked ? 1 : 0)});
      }
      return events;
    }
    stock(shop,id) {
      const watch = this.shopWatch.get(shop);
      return {...stock(this.root,this.data(),shop,id,watch?.stale),cycle:watch?.cycle || 0};
    }
    serverNow() { return this.serverClock ? this.serverClock.at+Date.now()-this.serverClock.received : null; }
    data() {
      if (!this.root || this.socket?.readyState !== 1) throw Error('게임 연결 대기 · 설치 후 게임 페이지를 새로고침하세요.');
      const data = mySlot(this.root,this.selfId)?.data;
      if (!data?.inventory || !Array.isArray(data.inventory.items)) throw Error('내 인벤토리 동기화 대기');
      return data;
    }
    async command(type,params,predicate,timeout = 12000,{stateConfirms = false,flat = false} = {}) {
      this.data();
      const generation = this.generation, revision = this.revision, requestId = this.page.crypto.randomUUID();
      const pending = { ack: false, error: null }; this.pending.set(requestId,pending);
      try {
        this.socket.send(JSON.stringify(flat ? {scopePath:['Room','Quinoa'],type,...params} : { scopePath: ['Room','Quinoa'], type: 'QuinoaCommand', requestId,
          commandSequence: this.sessions.get(this.socket).next, command: { type,...params } }));
        const deadline = Date.now()+timeout;
        while (Date.now() < deadline) {
          if (pending.error) throw pending.error;
          if (this.generation !== generation) throw Error('연결이 변경되어 작업을 중단했습니다.');
          if ((pending.ack || (stateConfirms && this.revision > revision)) && predicate(this.data())) return;
          await sleep(80);
        }
        throw Error('서버 상태 확인 시간 초과 · 중복 실행을 막기 위해 중단했습니다.');
      } finally { this.pending.delete(requestId); }
    }
  }
  // UTC weather slots and the three-day lunar deck follow the supplied JH_Manager.
  const WX_DAY=86400000,WX_SLOT=300000,WX_KST=9*3600000;
  const WX_ICONS={
    Dawn:['Dawn','🌅'],AmberMoon:['Amber','🌕'],Frost:['눈','🌨️'],Rain:['비','🌧️'],Thunderstorm:['천둥','⛈️']
  };
  const WX_BASE={
    Hydro:{durationMinutes:10,randomTimeSlots:{minFrequencyMinutes:40,maxFrequencyMinutes:60},
      dropTable:[{weatherId:'Rain',weight:50},{weatherId:'Frost',weight:30},{weatherId:'Thunderstorm',weight:20}]},
    Lunar:{durationMinutes:10,fixedTimeSlots:[0,48,96,144,192,240],
      deck:{cycleDays:3,baseWeatherId:'Dawn',dealtWeatherId:'AmberMoon',splits:[[2,2,2],[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]}}
  };
  function weatherRandom(seed) {
    let n=4022871197;
    const unit=1/4294967296;
    function mash(text){
      for(let i=0;i<text.length;i++){
        n+=text.charCodeAt(i);
        let part=0.02519603282416938*n;n=part>>>0;
        part=(part-n)*n;n=part>>>0;n+=((part-n)*4294967296)>>>0;
      }
      return (n>>>0)*unit;
    }
    let a=mash(' '),b=mash(' '),c=mash(' '),carry=1;
    a-=mash(seed);if(a<0)a++;
    b-=mash(seed);if(b<0)b++;
    c-=mash(seed);if(c<0)c++;
    return ()=>{
      const t=2091639*a+carry*unit;
      a=b;b=c;carry=Math.floor(t);c=t-carry;return c;
    };
  }
  function forecastDay(day,groups) {
    let lunar=groups?.Lunar,hydro=groups?.Hydro;
    const durationOk=g=>Number.isInteger(g?.durationMinutes)&&g.durationMinutes>0&&g.durationMinutes<=240;
    const slots=lunar?.fixedTimeSlots,deck=lunar?.deck;
    if(!durationOk(lunar)||!Array.isArray(slots)||!slots.length||!slots.every((s,i)=>Number.isInteger(s)&&s>=0&&s<288&&(!i||slots[i-1]<s))||
       !Number.isInteger(deck?.cycleDays)||deck.cycleDays<1||!Array.isArray(deck.splits)||!deck.splits.length||
       !deck.splits.every(s=>Array.isArray(s)&&s.length===deck.cycleDays&&s.every(n=>Number.isInteger(n)&&n>=0))||
       deck.baseWeatherId!=='Dawn'||deck.dealtWeatherId!=='AmberMoon')lunar=WX_BASE.Lunar;
    const times=hydro?.randomTimeSlots;
    if(!durationOk(hydro)||!finite(times?.minFrequencyMinutes)||!finite(times.maxFrequencyMinutes)||
       times.minFrequencyMinutes<5||times.maxFrequencyMinutes<times.minFrequencyMinutes||times.maxFrequencyMinutes>1440||
       !Array.isArray(hydro.dropTable)||!hydro.dropTable.length||!hydro.dropTable.every(r=>finite(r?.weight)&&r.weight>0))hydro=WX_BASE.Hydro;
    const cycle=Math.floor(day/lunar.deck.cycleDays),dayInCycle=day-cycle*lunar.deck.cycleDays;
    const deal=weatherRandom('quinoa-weather-deck:'+cycle),shuffled=lunar.fixedTimeSlots.slice();
    const splits=lunar.deck.splits,split=splits[Math.floor(deal()*splits.length)];
    for(let i=shuffled.length-1;i>0;i--){
      const j=Math.floor(deal()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
    }
    const offset=split.slice(0,dayInCycle).reduce((sum,n)=>sum+n,0);
    const amber=new Set(shuffled.slice(offset,offset+split[dayInCycle]));
    const start=day*WX_DAY,moons=[],skies=[],reserved=new Uint8Array(288);
    const moonLength=Math.max(1,Math.round(lunar.durationMinutes/5)),length=Math.max(1,Math.round(hydro.durationMinutes/5));
    for(const slot of lunar.fixedTimeSlots){
      reserved.fill(1,slot,slot+moonLength);
      moons.push({id:amber.has(slot)?'AmberMoon':'Dawn',start:start+slot*WX_SLOT,end:start+(slot+moonLength)*WX_SLOT});
    }
    const key=new Date(start).toISOString().slice(0,10),random=weatherRandom(key);
    const min=Math.floor(hydro.randomTimeSlots.minFrequencyMinutes/5),max=Math.floor(hydro.randomTimeSlots.maxFrequencyMinutes/5);
    const table=hydro.dropTable,total=table.reduce((sum,r)=>sum+r.weight,0);
    // The winter event changes observed frequencies while /data still lists the normal table.
    // Approximation from /stats/weather/events, limited to this event and the unmodified table.
    const winter=key>='2026-12-16'&&key<'2026-12-29'&&table.map(r=>r.weatherId+r.weight).join(',')==='Rain50,Frost30,Thunderstorm20';
    for(let slot=Math.floor(random()*min);slot<288;slot+=min+Math.floor(random()*(max-min))){
      const roll=random();
      if(slot+length>288||reserved.subarray(slot,slot+length).includes(1))continue;
      let threshold=roll*total;
      const id=winter?(roll<.20?'Rain':roll<.81?'Frost':'Thunderstorm'):table.find(r=>(threshold-=r.weight)<=0)?.weatherId;
      if(['Frost','Rain','Thunderstorm'].includes(id))skies.push({id,start:start+slot*WX_SLOT,end:start+(slot+length)*WX_SLOT});
    }
    return {moons,skies};
  }
  function weatherForecast(groups) {
    const days=new Map();
    return now=>{
      const first=Math.floor(now/WX_DAY),moons=[],skies=[];
      for(const d of days.keys())if(d<first||d>=first+4)days.delete(d);
      for(let day=first;day<first+4 && (moons.length<7||skies.length<24);day++){
        if(!days.has(day))days.set(day,forecastDay(day,groups));
        const list=days.get(day);
        for(const event of list.moons)if(event.end>now&&moons.length<7)moons.push(event);
        for(const event of list.skies)if(event.start>now&&skies.length<24)skies.push(event);
      }
      const hero=moons.shift(),active=hero.start<=now;
      const next=Math.min(active?hero.end:hero.start,skies[0]?.start??Infinity,(first+1)*WX_DAY);
      return {hero,active,moons,skies,next};
    };
  }
  function weatherClock(ms,now) {
    const date=new Date(ms+WX_KST),hour=date.getUTCHours(),minute=date.getUTCMinutes();
    const days=Math.floor((ms+WX_KST)/WX_DAY)-Math.floor((now+WX_KST)/WX_DAY);
    return (days>1?'모레 ':days===1?'내일 ':'')+(hour<12?'오전 ':'오후 ')+(hour%12||12)+'시'+(minute?' '+minute+'분':'');
  }
  function weatherDuration(ms,short=false) {
    const sec=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60;
    if(short)return [h,m,s].map(n=>String(n).padStart(2,'0')).join(':');
    return (h?h+'시간 ':'')+(h||m?m+'분 ':'')+s+'초';
  }
  function failureText(code) {
    const detail = code.slice(0,640);
    if (/inventory.*(full|capacity|space)|(full|capacity).*inventory/i.test(code)) return `인벤토리 가득 참 · ${detail}`;
    if (/coin|fund|balance|afford/i.test(code)) return `잔액 부족 · ${detail}`;
    if (/stock|sold.?out/i.test(code)) return `재고 부족 · ${detail}`;
    return `게임 요청 거부: ${detail}`;
  }
  const exported = {journalOrder,inventoryCropGroups,FRUIT_MONITOR_CONDITION_DEFAULTS,fruitMonitorConditions,fruitMonitorSnapshot,fruitMetricComplete,fruitMetricState,fruitMonitorCardPlan,inspectFruit, foodAllowed,foodLocked,foodLockKey,lockedFoodAllowed,defaultRooms,roomShortcut,feedChoiceKeys,feedBulkState,setFeedChoices,cleanserFruitSelected,cleanserMutations,growSlotStamp,cleanserTargets,cleanserCount,cleanserAvailable,potGroup,journalPlants,potTilePosition,standingPlantSlot,isPotPlant,potPlantStamp,potTargets,planterCount,planterAvailable,settingsFrom,parseSettings,defaults,orderedTiles,applyPatches,mySlot,accountKey,maxStrength,saleReason,readyEgg,stock,purchaseRecord,shopViewMode,GameLink,NativeGameTeams,members,activeIds,sameIds,webhookURL,purchaseCapacity,storagePlan,hungerPercent,hungryStage,petFoodGroups,chooseFood };
  Object.assign(exported,{inventoryPins,inventoryBagCount,acquiredOutsideBag,purchaseBudget,eggStamp,eggTaps,gainedHatchPet,decorStandingCell,decorPickupTargets,unprotectedProduce,supplementCatalog,journalRewardTargets,cleanserSelectedMutations,cleanserPlan,buyEnabled,petGrowth,growthPlan});
  exported.shopBulkGroups=shopBulkGroups;
  Object.assign(exported,{weatherForecast,weatherClock,weatherDuration,forecastDay});
  if (typeof module === 'object' && module.exports) { module.exports = exported; return; }
  const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  if (page.__SNAIL_IN_CHERRY__) return;
  page.__SNAIL_IN_CHERRY__ = VERSION;
  page.__ORIGINAL_SNAIL__ = VERSION;
  let settings;
  try {
    const saved=GM_getValue(KEY,null),previousCatalog=GM_getValue('snail-in-cherry.catalog.v1',null);
    settings=saved==null?(previousCatalog?settingsFrom({},{legacy:true}):defaults()):settingsFrom(saved,{legacy:true});
    GM_setValue(KEY,settings);
  } catch { settings = defaults(); }
  let catalog = supplementCatalog({}), catalogSource=null,catalogAt = 0, catalogPromise = null, catalogRetryAt = 0, catalogETag = '', running = null, status = '게임 연결 대기', view = 'home';
  let liveInfo={},liveAt=0,livePromise=null,liveRetryAt=0,homePage=0;
  const skinsAPI=()=>page.__SNAIL_WITH_SKINS__;
  function syncSkinsControl() {
    const control=shadow?.querySelector('input[aria-label="스킨·숨기기 전체 적용"]');
    if(control){control.disabled=!skinsAPI()?.setEnabled;control.checked=!!skinsAPI()?.getConfig?.().enabled;}
  }
  function setSkinsEnabled(value) {
    const api=skinsAPI();
    if(!api?.setEnabled){report('스킨 기능 준비 중입니다.');return;}
    Promise.resolve(api.setEnabled(value)).catch(error=>report(error.message));syncSkinsControl();
  }
  function openSkins() {
    const api=skinsAPI();
    if(api?.setPanelOpen){syncSkinsCatalog();api.setPanelOpen(true);return;}
    // Reuse an already running standalone instance without a second renderer hook.
    const host=document.querySelector('#snail-with-skins'),skinPanel=host?.shadowRoot?.querySelector('.panel');
    if(skinPanel){host.shadowRoot.querySelector('.launcher')?.remove();host.style.zIndex='2147483646';skinPanel.hidden=false;return;}
    report('스킨 UI 준비 중입니다. 잠시 뒤 다시 눌러 주세요.');
  }
  function syncSkinsCatalog() {
    if(!catalog.plants)return;
    skinsAPI()?.setCatalog?.(catalog,journalOrder(catalog,'Produce',Object.keys(catalog.plants),true));
  }
  page.addEventListener('snail-with-skins:config-change',syncSkinsControl);
  let panel, content, footer, iconBar, icon, cropIcon, forecastIcon, cropPanel, cropContent, cropFooter, shadow, paintTimer=null, cropRevision=0;
  const pendingBuy=new Set(),checkedShopKeys=new Set(),missingPrices=new Set();let drainTimer=null,draining=false,readyGeneration=-1;
  const pendingFeed=new Map(),feedStates=new Map();let feedTimer=null,lastFeedAt=0;
  let webhookQueue = Promise.resolve();
  const log = [];
  const save = () => GM_setValue(KEY,settings);
  function report(message) {
    if(cropFooter && cropFooter.textContent!==message && (running?.kind==='cropHarvest'||message.startsWith('수확 보호'))){
      cropFooter.hidden=false;cropFooter.textContent=message;
    }
    if(status===message)return;
    status = message; log.unshift(`${new Date().toLocaleTimeString('ko-KR')}  ${message}`); log.length = Math.min(log.length,50);
    if (footer) footer.textContent = message;
  }
  let teamRevision=0;
  const game = new GameLink(page,(message,event) => {
    if(!game.root || event?.type==='ready' || event?.teamsChanged)teamRevision++;
    if(!game.root || event?.type==='ready' || event?.gardenChanged)cropRevision++;
    if (message) report(message);
    if(!game.root) { pendingBuy.clear();missingPrices.clear();clearFeeding();readyGeneration=-1;schedulePaint();return; }
    let data;try{data=game.data();}catch{return;}
    if(readyGeneration!==game.generation) {
      readyGeneration=game.generation;syncEggs();
      void loadShopCatalog().then(observeFeed);void loadLive();scheduleBuy();schedulePaint();return;
    }
    if(event?.restocked?.length) { scheduleBuy(event.restocked);void loadShopCatalog();void loadLive(); }
    if(event?.feedChanged)observeFeed();
    if(event?.uiChanged || event?.restocked?.length || event?.type?.startsWith('native-team'))schedulePaint();
    if (footer && footer.textContent!==status) footer.textContent = status;
  },(command,objects,now)=>harvestProtection(objects,command,settings.cropManager,now));
  game.install();
  const nativeGameTeams=new NativeGameTeams(page,()=>{teamRevision++;schedulePaint();});
  function request(url, options = {}) {
    return new Promise((resolve,reject) => {
      GM_xmlhttpRequest({ method: options.method || 'GET', url, anonymous: true, timeout: 15000,
        headers: options.body ? { 'Content-Type': 'application/json' } : (options.headers||{}), data: options.body,
        onload: response => resolve(response), onerror: () => reject(Error('외부 연결 실패 · 주소와 접근 권한을 확인하세요.')),
        ontimeout: () => reject(Error('외부 연결 시간 초과')) });
    });
  }
  const CATALOG_KEY='snail-in-cherry.catalog.v1';
  try {
    const cached=GM_getValue(CATALOG_KEY,null);
    if(cached?.data?.eggs && cached.data.pets) {catalogSource=cached.data;catalog=supplementCatalog(catalogSource);catalogAt=cached.scriptVersion===VERSION?Number(cached.at)||0:0;catalogETag=typeof cached.etag==='string'?cached.etag:'';}
  }catch{}
  // When a game release leads the API cache, revalidate once per unseen item.
  function loadShopCatalog() {
    let fresh=false;
    for(const shop of Object.values(game.root?.child?.data?.shops || {})) {
      if(!Array.isArray(shop?.inventory))continue;
      for(const item of shop.inventory) {
        const id=itemId(item);
        if(!id)continue;
        const key=choiceKey(item);
        if(!checkedShopKeys.has(key) && !Object.keys(meta(item.itemType,id)).length) {
          checkedShopKeys.add(key);fresh=true;
        }
      }
    }
    return loadCatalog(fresh);
  }
  function loadCatalog(force=false) {
    if(catalogPromise)return catalogPromise;
    if((!force && Date.now()-catalogAt<300000) || Date.now()<catalogRetryAt)return Promise.resolve();
    catalogPromise=fetchCatalog().finally(()=>catalogPromise=null);return catalogPromise;
  }
  async function fetchCatalog() {
    try {
      const response = await request(`${API}/data`,{headers:catalogETag?{'If-None-Match':catalogETag}:{}});
      if(response.status===304) { catalogAt=Date.now();GM_setValue(CATALOG_KEY,{at:catalogAt,etag:catalogETag,scriptVersion:VERSION,data:catalogSource});return; }
      if (response.status !== 200) throw Error('이미지·품목 API 응답 오류');
      const data = JSON.parse(response.responseText);
      if (['plants','items','decor','eggs','pets'].some(key=>!data?.[key] || typeof data[key]!=='object' || Array.isArray(data[key]))) throw Error('품목 API 일부 누락 · 기존 캐시 유지');
      catalogSource=data;catalog = supplementCatalog(data); catalogAt = Date.now();catalogRetryAt=0;
      if(settings.autoBuy && missingPrices.size) {
        // Only reconsider listings skipped before any command was sent.
        for(const {shop,item,id,available} of shopRows()) {
          const key=choiceKey(item);
          if(!missingPrices.has(key))continue;
          const entry=meta(item.itemType,id);
          if(!finite(entry.coinPrice) && !finite(entry.dustPrice))continue;
          missingPrices.delete(key);
          if(available && buyEnabled(settings,item.itemType,id))scheduleBuy([shop]);
        }
      }
      catalogETag=String(response.responseHeaders||'').match(/^etag:\s*(.+)$/im)?.[1]?.trim()||'';
      GM_setValue(CATALOG_KEY,{at:catalogAt,etag:catalogETag,scriptVersion:VERSION,data:catalogSource});syncEggs();syncSkinsCatalog();observeFeed();schedulePaint();
    } catch (error) { catalogRetryAt=Date.now()+60000;report(error.message); }
  }
  function loadLive() {
    if(livePromise)return livePromise;
    if(Date.now()-liveAt<60000 || Date.now()<liveRetryAt)return Promise.resolve();
    livePromise=(async()=>{
      try {
        const response=await request(`${API}/live`);
        if(response.status!==200)throw Error('상점 갱신 API 응답 오류');
        const data=JSON.parse(response.responseText);
        if(!data.shops || typeof data.shops!=='object')throw Error('상점 갱신 API 형식 오류');
        liveInfo=data.shops;liveAt=Date.now();liveRetryAt=0;schedulePaint();
      }catch(error){liveRetryAt=Date.now()+60000;report(error.message);}
    })().finally(()=>livePromise=null);return livePromise;
  }
  function schedulePaint() {
    if(!panel || (panel.hidden && cropPanel?.hidden) || paintTimer!==null)return;
    paintTimer=setTimeout(()=>{paintTimer=null;refresh();},350);
  }
  function setAutoBuy(value) {
    const was=settings.autoBuy;settings.autoBuy=value;
    if(!value){pendingBuy.clear();missingPrices.clear();}
    report(`상점 구매 ${value?'On · 접속·재입고 때 확인':'Off'}`);
    if(value&&!was) {void loadShopCatalog();void loadLive();scheduleBuy();}
  }
  function scheduleBuy(shops=['*']) {
    if(!settings.autoBuy)return;
    for(const shop of shops)pendingBuy.add(shop);wakeAutomation();
  }
  function clearFeeding() {
    pendingFeed.clear();feedStates.clear();if(feedTimer!==null)clearTimeout(feedTimer);feedTimer=null;
  }
  function setAutoFeed(value) {
    settings.autoFeed=value;clearFeeding();
    report(`펫 먹이 ${value?'On · 배고픔 5% 미만에서 급식':'Off'}`);
    if(value)void loadCatalog().then(observeFeed);
  }
  function observeFeed() {
    if(!settings.autoFeed || !game.root || ['feed','hatch','sell'].includes(running?.kind))return;
    let pets;try{pets=(game.data().petSlots || []).filter(Boolean).slice(0,3);}catch{return;}
    const ids=new Set(pets.map(p=>p.id));
    for(const id of pendingFeed.keys())if(!ids.has(id))pendingFeed.delete(id);
    for(const pet of pets) {
      if(!pet.id)continue;
      const stage=hungryStage(pet,catalog);
      if(!stage){feedStates.delete(pet.id);pendingFeed.delete(pet.id);continue;}
      let state=feedStates.get(pet.id);
      if(!state || state.stage!==stage) {
        state={stage,complete:false,waiting:false};feedStates.set(pet.id,state);
        report(`${pet.name || title('Pet',pet.petSpecies)} · 배고픔 알림 (${hungerPercent(pet,catalog).toFixed(1)}%)`);
        notifyFeed(pet,'배고픔 알림',`배고픔 ${hungerPercent(pet,catalog).toFixed(1)}% · 1~5초 후 급식 대기`);
      }
      if(state.complete || pendingFeed.has(pet.id))continue;
      if(state.waiting && !chooseFood(game.data(),pet,catalog,settings))continue;
      state.waiting=false;
      pendingFeed.set(pet.id,{id:pet.id,species:pet.petSpecies,hunger:pet.hunger,due:Date.now()+1000+Math.floor(Math.random()*4001)});
    }
    armFeedTimer();
  }
  function readyFeed() {
    if(!settings.autoFeed || Date.now()<lastFeedAt+2000)return null;
    return [...pendingFeed.values()].find(entry=>entry.due<=Date.now()) || null;
  }
  function armFeedTimer() {
    if(feedTimer!==null)clearTimeout(feedTimer);feedTimer=null;
    if(!settings.autoFeed || !pendingFeed.size || running || draining)return;
    const due=Math.max(lastFeedAt+2000,Math.min(...[...pendingFeed.values()].map(e=>e.due)));
    feedTimer=setTimeout(()=>{feedTimer=null;wakeAutomation();},Math.max(0,due-Date.now()));
  }
  function wakeAutomation() {
    if(drainTimer!==null || draining || running || !game.root)return;
    if(!pendingBuy.size && !readyFeed()){armFeedTimer();return;}
    // Coalesce shop updates and multi-unit purchases arriving in one short burst.
    drainTimer=setTimeout(()=>{drainTimer=null;void drainAutomation();},readyFeed()?0:200);
  }
  async function drainAutomation() {
    if(draining || running || !game.root)return;
    draining=true;
    try {
      const feed=readyFeed();
      if(feed) {
        pendingFeed.delete(feed.id);
        await run('feed',job=>feedPet(job,feed));
      }else if(pendingBuy.size) {
        const shops=new Set(pendingBuy);pendingBuy.clear();
        const generation=game.generation;
        if(settings.autoBuy) {
          await loadCatalog();
          if(settings.autoBuy && generation===game.generation) {
            if(running)scheduleBuy(shops);
            else await run('buy',job=>buy(job,shops));
          }
        }
      }
    }finally{draining=false;wakeAutomation();}
  }
  function meta(type,id) {
    return type === 'Produce' ? catalog.plants?.[id]?.crop || {} : type === 'Seed' ? catalog.plants?.[id]?.seed || {} :
      catalog[{ Egg:'eggs',Tool:'items',Decor:'decor',Pet:'pets' }[type]]?.[id] || {};
  }
  function sprite(type,id) {
    try {
      const url = new URL(meta(type,id).sprite);
      return url.protocol === 'https:' && url.hostname === 'mg-api.ariedam.fr' ? url.href : '';
    } catch { return ''; }
  }
  const title = (type,id) => meta(type,id).name || id;
  function notifyPurchase(type,id,sent,confirmed,reason) {
    if (!settings.webhook.enabled || !settings.webhook.url) return;
    const image = sprite(type,id);
    const embed = { title: confirmed === sent && !reason ? '🛒 구매 완료' : '🛒 구매 결과',
      description: `${title(type,id)}\n구매 성공 재고 ${confirmed}/${sent}${reason ? `\n${reason}` : ''}`,
      color: reason ? 0xf0ad4e : 0xb34465, footer: { text: 'Original Snail' }, timestamp: new Date().toISOString() };
    if (image) embed.thumbnail = { url: image };
    sendWebhook(settings.webhook,embed);
  }
  function notifyFeed(pet,event,detail) {
    const embed={title:`🍽️ ${event}`,description:`${pet.name || title('Pet',pet.petSpecies)}\n${detail}`,color:0x67987b,footer:{text:'Original Snail'},timestamp:new Date().toISOString()};
    const image=sprite('Pet',pet.petSpecies);if(image)embed.thumbnail={url:image};
    sendWebhook(settings.feed.webhook,embed);
  }
  function sendWebhook(hook,embed) {
    if(!hook.enabled || !hook.url)return;
    const url=webhookURL(hook.url);
    const body = JSON.stringify({ username: 'Original Snail', allowed_mentions: { parse: [] }, embeds: [embed] });
    webhookQueue = webhookQueue.then(async () => {
      for (let attempt=0; attempt<3; attempt++) {
        const response = await request(url,{ method:'POST',body });
        if (response.status >= 200 && response.status < 300) return;
        if (response.status === 429 && attempt < 2) {
          let seconds = 2; try { seconds = Number(JSON.parse(response.responseText).retry_after) || 2; } catch {}
          await sleep(Math.min(60000,Math.max(1000,seconds*1000))); continue;
        }
        throw Error(`웹후크 전송 실패 (${response.status})`);
      }
    }).catch(error => report(error.message));
  }
  function syncEggs() {
    const all = new Set(Object.keys(catalog.eggs || {}));
    try { for (const i of game.data().inventory.items) if (i?.itemType === 'Egg') all.add(i.eggId); } catch {}
    let changed = false;
    for (const id of journalOrder(catalog,'Egg',all,true)) if (id && !settings.eggs.order.includes(id)) { settings.eggs.order.push(id); changed = true; }
    if (changed) save();
  }
  const countEgg = (data,id) => data.inventory.items.reduce((n,i) => n+(i?.itemType === 'Egg' && i.eggId === id ? quantity(i) : 0),0);
  function garden(data) {
    if (!data.garden?.tileObjects || typeof data.garden.tileObjects !== 'object') throw Error('밭 정보 동기화 대기');
    return data.garden.tileObjects;
  }
  function checkJob(job, restoring = false) {
    if (game.generation !== job.generation) throw Error('연결이 변경되어 작업을 중단했습니다.');
    if (!restoring && (job.cancel || (job.kind === 'buy' && !settings.autoBuy) || (job.kind==='feed' && !settings.autoFeed))) throw Error('작업 중지');
    game.data();
  }
  async function run(kind,action) {
    if (running) { report('진행 중인 작업이 끝난 뒤 실행하세요.'); return; }
    const job = { kind,generation:game.generation,cancel:false };
    running = job; refresh();
    try { game.data(); await action(job); }
    catch(error) {
      report(error.message+(kind==='buy' && settings.autoBuy?' · 입고 시 구매 On 유지 · 다음 입고·재접속 때 재확인':''));
    } finally { running = null; observeFeed();refresh();wakeAutomation(); }
  }
  function stopCurrentJob() {
    if(!running)return;
    running.cancel=true;
    if(running.kind==='feed')setAutoFeed(false);
    if(running.kind==='buy')setAutoBuy(false);
    save();
    report('현재 요청 확인 후 중지합니다.');
  }
  function xpSupply(data) {
    const inv=data.inventory,first=inv.items.find(i=>i?.itemType==='Tool' && i.toolId==='XPPotion');
    const count=toolCount(data,'XPPotion');
    const reason=!first || !count?'인벤토리에 XP Potion이 없습니다.':
      !Array.isArray(inv.favoritedItemIds)?'XP Potion 잠금 정보 확인 대기':
      foodLocked(inv,first)?'XP Potion이 잠겨 있습니다.':'';
    return {count,reason};
  }
  function growPet(pet,target,preview) {
    const {id,petSpecies,targetScale}=pet;
    const current=data=>{
      const found=data.petSlots?.find(p=>p?.id===id);
      if(!found || found.petSpecies!==petSpecies || found.targetScale!==targetScale)throw Error('사용 중인 펫이 바뀌어 중지했습니다.');
      return found;
    };
    void run('growth',async job=>{
      let used=0;
      try {
        await loadCatalog();
        while(true) {
          checkJob(job);
          const data=game.data(),active=current(data),plan=growthPlan(active,catalog,target);
          if(!plan || plan.amount!==preview.amount || plan.max!==preview.max || used+plan.count>preview.count)
            throw Error('성장 정보가 변경되었습니다. 목표를 다시 확인하세요.');
          if(plan.level>=target) {
            growthTargets.delete(id);
            report(`펫 성장 완료 · STR ${plan.level} · XP Potion ${used}개 사용`);return;
          }
          const {count,reason}=xpSupply(data);
          if(reason)throw Error(reason);
          const xp=active.xp;
          report(`${title('Pet',petSpecies)} 성장 중 · STR ${plan.level} → ${target} · ${used}개 사용`);
          await game.command('XPPotion',{petItemId:id},next=>{
            const after=current(next);
            return finite(after.xp) && after.xp>=xp+plan.amount && toolCount(next,'XPPotion')<count;
          },12000,{stateConfirms:true});
          used++;
          if(plan.count>1)await sleep(250);
        }
      }catch(error){throw Error(`펫 성장 · ${used}개 사용 확인 · ${error.message}`);}
    });
  }
  async function feedPet(job,entry) {
    const state=feedStates.get(entry.id);if(state)state.complete=true;
    const current=()=>game.data().petSlots?.find(p=>p?.id===entry.id && p.petSpecies===entry.species);
    let pet=current();
    if(!pet || !hungryStage(pet,catalog) || pet.hunger>entry.hunger)return;
    const recipient={...pet};
    const notice=(event,message)=>{report(`${recipient.name || title('Pet',recipient.petSpecies)} · ${message}`);notifyFeed(recipient,event,message);};
    const selected=chooseFood(game.data(),pet,catalog,settings);
    if(!selected) {
      if(state){state.complete=false;state.waiting=true;}
      notice('급식 대기','인벤토리에서 사용 가능한 먹이 없음 · 먹이·설정 변경 시 다시 확인');return;
    }
    let unlockedKey=null;
    const food=selected.item,potion=food.itemType==='Tool';
    let wasLocked=foodLocked(game.data().inventory,food);
    const sameFood=item=>potion?item?.itemType==='Tool' && item.toolId===food.toolId:item?.id===food.id;
    const canFeedSelected=()=> {
      checkJob(job);pet=current();
      if(!pet || !hungryStage(pet,catalog) || pet.hunger>entry.hunger)return false;
      if(foodAllowed(settings,pet.petSpecies,food.itemType,food.species || food.toolId) && (!wasLocked || lockedFoodAllowed(settings,food)))return true;
      if(state){state.complete=false;state.waiting=true;}
      notice('급식 취소','먹이 선택 변경 · 선택한 먹이 급식 취소');
      return false;
    };
    try {
      checkJob(job);
      if(!canFeedSelected())return;
      const inv=game.data().inventory;
      if(!Array.isArray(inv.favoritedItemIds))throw Error('먹이 잠금 정보 확인 대기');
      const candidate=inv.items.find(sameFood);
      if(!candidate || (food.id && candidate.id!==food.id) || quantity(candidate)<=0)throw Error('선택한 먹이가 없어 급식 보류');
      if(foodLocked(inv,candidate)) {
        wasLocked=true;if(!canFeedSelected())return;
        // Crops use individual IDs. Native tool locks may use the toolId.
        unlockedKey=foodLockKey(inv,candidate);
        if(!unlockedKey)throw Error('먹이 잠금 식별자 확인 대기 · 잠금 유지');
        await game.command('ToggleLockItem',{itemId:unlockedKey},next=> {
          const selected=next.inventory.items.find(sameFood);
          return !!selected && !foodLocked(next.inventory,selected);
        },12000,{stateConfirms:true});
      }
      if(!canFeedSelected())return;
      const dataBefore=game.data(),selectedNow=dataBefore.inventory.items.find(sameFood);
      if(!selectedNow || (food.id && selectedNow.id!==food.id) || quantity(selectedNow)<=0 || foodLocked(dataBefore.inventory,selectedNow))throw Error('먹이 수량·잠금·선택 변경 · 급식 보류');
      const countSelected=next=>potion?purchaseCapacity(next,food).held:quantity(next.inventory.items.find(sameFood) || {quantity:0});
      const beforeHunger=pet.hunger,beforeCount=countSelected(dataBefore);
      lastFeedAt=Date.now();
      await game.command(potion?'ReplenishPotion':'FeedPet',potion?{petItemId:pet.id}:{petItemId:pet.id,cropItemId:food.id},next=> {
        const after=next.petSlots?.find(p=>p?.id===pet.id);
        const remaining=countSelected(next);
        return finite(after?.hunger) && after.hunger>beforeHunger && remaining<beforeCount;
      },12000,{stateConfirms:true});
      notice('급식 완료',`${title(potion?'Tool':'Produce',potion?food.toolId:food.species)} 1개 지급 확인`);
    }catch(error){
      notice('급식 중단',error.message);
    }finally{
      if(unlockedKey) {
        try {
          checkJob(job,true);
          const inv=game.data().inventory;
          const matchesLock=item=>potion && unlockedKey===food.toolId?sameFood(item):item?.id===unlockedKey;
          const remaining=[...inv.items,...(inv.storages || []).flatMap(storageItems)].find(matchesLock);
          if(remaining && !foodLocked(inv,remaining))
            await game.command('ToggleLockItem',{itemId:unlockedKey},next=> {
              const same=[...next.inventory.items,...(next.inventory.storages || []).flatMap(storageItems)].find(matchesLock);
              return !!same && foodLocked(next.inventory,same);
            },12000,{stateConfirms:true});
        }catch(error){notice('잠금 복구 확인 필요',error.message);}
      }
    }
  }
  async function buy(job,shops=new Set(['*'])) {
    let attempted = false, capped = false;
    const rows = shopRows().filter(row => (shops.has('*')||shops.has(row.shop)) && buyEnabled(settings,row.item.itemType,row.id) && row.available > 0);
    for (const row of rows) {
      checkJob(job);
      if (!buyEnabled(settings,row.item.itemType,row.id)) continue;
      const capacity=purchaseCapacity(game.data(),row.item,meta(row.item.itemType,row.id));
      if (!capacity.remaining) {
        capped=true;
        report(`${title(row.item.itemType,row.id)} · 소지 한도 ${capacity.held}/${capacity.limit} · 구매 건너뜀`);
        continue;
      }
      if (attempted) {
        const until = Date.now()+1000+Math.floor(Math.random()*2001);
        while (Date.now() < until) { checkJob(job); await sleep(100); }
      }
      checkJob(job); attempted = true;
      const { shop,id,item } = row, type = item.itemType;
      let sent=0,confirmed=0,reason='',storageNote='';
      const heldBefore=purchaseCapacity(game.data(),item,meta(type,id)).held;
      const initial = game.stock(shop,id);
      const target = initial.available;
      try {
        do {
          checkJob(job);
          if (!buyEnabled(settings,type,id)) break;
          const data = game.data(), before = game.stock(shop,id);
          const capacity=purchaseCapacity(data,before.item || item,meta(type,id));
          if (!capacity.remaining) { reason=`소지 한도 ${capacity.held}/${capacity.limit} · 추가 구매 건너뜀`; break; }
          if (!before.available) { reason='재고 부족'; break; }
          if (before.cycle !== initial.cycle) { reason='재입고 감지 · 다음 검사에서 계속'; break; }
          const budget=purchaseBudget(data,before.item || item,meta(type,id)),affordable=budget.affordable;
          if(!budget.known && affordable!==Infinity){
            if(budget.currency==='구매 가격')missingPrices.add(choiceKey(item));
            reason=`${budget.currency} 정보 동기화 대기`;break;
          }
          missingPrices.delete(choiceKey(item));
          const amount=Math.max(0,Math.floor(Math.min(before.available,capacity.remaining,affordable)));
          if (!amount) { reason=`${budget.currency} 잔액 부족`; break; }
          const joinsRing=type==='Tool' && meta(type,id).joinsToolRingOnAcquire===true && inventoryPins(data.inventory).length<5 &&
            !(data.inventory.storages || []).some(s=>storageCount(s,item)>0);
          const installsStorage=type==='Decor' && meta(type,id).isOneTimePurchase===true && finite(meta(type,id).baseCapacitySlots);
          if (inventoryBagCount(data.inventory) >= CAPACITY && !joinsRing && !installsStorage && !data.inventory.items.some(i => i?.itemType === type && itemId(i) === id)) { reason='인벤토리 가득 참'; break; }
          if(amount<target)reason=capacity.remaining<=affordable?'소지 한도에 맞춰 구매':'잔액에 맞춰 구매';
          report(`${title(type,id)} 모두 구매 중 · ${amount}개`);
          sent=amount;
          // Arie's Mod 3.2.219 ShopsService.buy: one command carries the full quantity.
          // Like the game, omit quantity for a single unit. Never retry an unconfirmed batch.
          await game.command('PurchaseShopItem',{ shop,viewMode:shopViewMode(page,shop),item:{ itemType:type,[FIELDS[type]]:id },...(amount===1?{}:{quantity:amount}) },next => {
            const after = game.stock(shop,id);
            if(after.cycle!==before.cycle || after.restockId!==before.restockId)return false;
            confirmed=Math.max(confirmed,Math.max(0,Math.min(amount,after.bought-before.bought,purchaseCapacity(next,item,meta(type,id)).held-capacity.held)));
            return confirmed===amount;
          },12000,{stateConfirms:true});
        } while(false);
      } catch(error) {
        reason=error.message;
        throw Error(`${title(type,id)} 구매 실패 (${shop}/${id}) · ${reason}`);
      }
      finally {
        if(settings.autoStore && confirmed>0 && !job.cancel && job.generation===game.generation) {
          try { storageNote=await storePurchased(job,item,confirmed,heldBefore); }
          catch(error) { storageNote=`보관함 이동 중단 · ${error.message}`; }
        }
        if (sent) notifyPurchase(type,id,sent,confirmed,reason);
        report(`${title(type,id)} · 구매 확인 ${confirmed}개${reason ? ` · ${reason}` : ''}${storageNote ? ` · ${storageNote}` : ''}`);
      }
      checkJob(job);
    }
    if (!attempted && !capped) report(shopRows().some(r=>buyEnabled(settings,r.item.itemType,r.id) && !r.ready)?'상점 구매 대기 · 최신 입고 정보 동기화 중':'상점 구매 대기 · 선택 품목 재고 없음');
  }
  async function plant(job) {
    syncEggs(); let done=0;
    for (const slot of orderedTiles(settings.eggs.direction)) {
      checkJob(job);
      const data=game.data(), tiles=garden(data);
      if (tiles[slot]) continue;
      const id=settings.eggs.order.find(id => settings.eggs.enabled[id] && countEgg(data,id)>0);
      if (!id) { report(`알 심기 종료 · 선택한 알 재고 없음${done ? ` · ${done}개 심음` : ''}`); return; }
      const before=countEgg(data,id);
      await game.command('GrowEgg',{ slot,eggId:id },next => {
        const tile=garden(next)[slot];
        return tile?.objectType === 'egg' && tile.eggId === id && countEgg(next,id)<before;
      });
      report(`알 심기 · ${++done}개 완료`);
    }
    report(`알 심기 종료 · 밭에 빈칸 없음${done ? ` · ${done}개 심음` : ''}`);
  }
  async function storePurchased(job,item,purchased,heldBefore,enabled=()=>settings.autoStore) {
    if(acquiredOutsideBag(game.data(),item,meta(item.itemType,itemId(item)))>0 &&
      !game.data().inventory.items.some(i=>i?.itemType===item.itemType && itemId(i)===itemId(item)))
      return item.itemType==='Tool'?'도구 고리 지급 확인':'게임 보관함 설치 확인';
    let moved=0;
    while(moved<purchased && enabled()) {
      checkJob(job);
      const plan=storagePlan(game.data(),item,purchased-moved,heldBefore,catalog.decor?.[STORAGE_FOR[item.itemType]]);
      if(!plan.storage)return [moved?`보관함 ${moved}개 이동`:'',plan.reason].filter(Boolean).join(' · ');
      const before=storageCount(plan.storage,item);
      await game.command('MoveItem',{from:'inventory',to:plan.storageId,itemId:plan.itemKey,quantity:plan.amount},next=> {
        const storage=next.inventory.storages?.find(s=>(s?.decorId || s?.id)===plan.storageId);
        return storageCount(storage,item)>=before+plan.amount && purchaseCapacity(next,item).held<=plan.held-plan.amount;
      },12000,{stateConfirms:true});
      moved+=plan.amount;
    }
    return moved ? `보관함 ${moved}개 이동` : '';
  }
  function currentStandingSlot() {
    const native=nativeGameTeams.location(game.selfId,game.root);
    return standingPlantSlot(game.root,game.selfId,native?.map,native?native.position:game.localPosition ?? undefined);
  }
  function currentDecorCell() {
    const native=nativeGameTeams.location(game.selfId,game.root);
    return decorStandingCell(game.root,game.selfId,native?.map,native?native.position:game.localPosition ?? undefined);
  }
  function readDecor(data,target) {
    const garden=data.garden;
    if(target.edge)return garden?.edgeObjects?.[target.key]?.[target.part];
    return garden?.[TILE_LISTS[target.tileType]]?.[target.slot];
  }
  async function pickupDecor(mode) {
    await run('decor',async job=>{
      await loadCatalog();
      if(mode==='standing')await nativeGameTeams.connect();
      checkJob(job);
      const cell=mode==='standing'?currentDecorCell():null;
      if(mode==='standing'&&!cell)throw Error('내 정원의 회수할 칸에 서서 다시 눌러 주세요.');
      const selection=settings.decorPickup.selected;
      if(['selected','other'].includes(mode)&&!Object.values(selection).some(Boolean))
        throw Error('상세 페이지에서 장식 종류를 하나 이상 골라 주세요.');
      const targets=decorPickupTargets(game.data().garden,cell).filter(target=>{
        if(mode==='crops')return !!target.cropId;
        if(mode==='selected')return selection[target.id]===true;
        if(mode==='other')return selection[target.id]!==true;
        return true;
      });
      if(!targets.length){report('회수할 장식이나 받침대 작물이 없습니다.');return;}
      let decors=0,crops=0,stored=0,storageMessage='';
      const verifyJob=()=>{
        checkJob(job);
        if(cell && JSON.stringify(currentDecorCell())!==JSON.stringify(cell))throw Error('서 있는 칸이 바뀌어 회수를 중단했습니다.');
      };
      const summary=()=>`장식 ${decors}개 · 받침대 작물 ${crops}개${stored?` · 장식창고 ${stored}개 수납`:''}${storageMessage?` · ${storageMessage}`:''}`;
      try{
        for(const target of targets) {
          verifyJob();
          const tileArgs={tileType:target.tileType,localTileIndex:target.slot};
          const sameDecor=current=>current?.decorId===target.id && (target.edge?current.mirrored===target.mirrored:current.rotation===target.rotation);
          let data=game.data(),current=readDecor(data,target);
          if(!sameDecor(current))continue;
          if(!target.edge && current.mountedCrop) {
            if(typeof target.cropId!=='string'||!target.cropId||current.mountedCrop.id!==target.cropId)continue;
            if(inventoryBagCount(data.inventory)>=100)throw Error('인벤토리 가득 참');
            const alreadyHeld=data.inventory.items.some(item=>item?.id===target.cropId);
            if(alreadyHeld)throw Error('받침대 작물과 인벤토리 상태가 일치하지 않습니다.');
            await game.command('PickupDisplayedCrop',tileArgs,next=>
              readDecor(next,target)?.mountedCrop?.id!==target.cropId && next.inventory.items.some(item=>item?.itemType==='Produce'&&item.id===target.cropId),
              12000,{stateConfirms:true});
            crops++;
          }
          if(mode==='crops')continue;
          verifyJob();data=game.data();current=readDecor(data,target);
          if(!sameDecor(current)||current.mountedCrop)continue;
          const item={itemType:'Decor',decorId:target.id},held=purchaseCapacity(data,item).held;
          if(!held && inventoryBagCount(data.inventory)>=100)throw Error('인벤토리 가득 참');
          const type=target.edge?'PickupEdgeDecor':'PickupDecor';
          const args=target.edge?{edge:target.edge,side:target.side,part:target.part}:tileArgs;
          await game.command(type,args,next=>!readDecor(next,target) && purchaseCapacity(next,item).held>held,12000,{stateConfirms:true});
          decors++;
          if(settings.decorPickup.autoStore) {
            const note=await storePurchased(job,item,1,held,()=>settings.decorPickup.autoStore);
            if(note==='보관함 1개 이동')stored++;else if(note)storageMessage=note;
          }
          report(`회수 진행 · ${summary()}`);
        }
      }catch(error){throw Error(`회수 중단 · ${summary()} · ${error.message}`);}
      report(`회수 완료 · ${summary()}`);
    });
  }
  async function standingCrop(job,action) {
    await nativeGameTeams.connect();checkJob(job);
    const native=nativeGameTeams.location(game.selfId,game.root),ownSlot=mySlot(game.root,game.selfId);
    if(!native && !game.localPosition && !ownSlot?.position && !ownSlot?.data?.position)
      throw Error(`현재 위치를 아직 읽지 못했습니다. 한 칸 이동한 뒤 ${action}를 다시 누르세요.`);
    const slot=currentStandingSlot();
    if(slot===null)throw Error(`내 밭의 작물 위에 서서 ${action}를 누르세요.`);
    const tile=garden(game.data())[slot];
    if(!isPotPlant(tile))throw Error('서 있는 칸에 작물이 없습니다.');
    return {slot,tile};
  }
  async function potOne(job,target,standing=false) {
    checkJob(job);
    if(standing && currentStandingSlot()!==target.slot)throw Error('위치가 바뀌어 담기를 중단했습니다. 작물 위에서 다시 누르세요.');
    const data=game.data(),tile=garden(data)[target.slot];
    if(!isPotPlant(tile) || potPlantStamp(tile)!==target.stamp)return false;
    planterAvailable(data);
    const before=planterCount(data),plantItemId=page.crypto.randomUUID(),species=tile.species;
    report(`${catalog.plants?.[species]?.plant?.name || species} 담는 중…`);
    await game.command('PotPlant',{slot:target.slot,plantItemId},next=> {
      const potted=next.inventory.items.find(i=>i?.id===plantItemId);
      return !!next.garden?.tileObjects && !next.garden.tileObjects[target.slot] && potted?.itemType==='Plant' && potted.species===species && Array.isArray(potted.slots) && planterCount(next)<before;
    },12000,{stateConfirms:true});
    return true;
  }
  function potStanding() {
    void run('pot',async job=> {
      const {slot,tile}=await standingCrop(job,'담기');
      const done=await potOne(job,{slot,stamp:potPlantStamp(tile)},true);checkJob(job);
      report(done?'화분 담기 완료 · 1개':'대상 작물이 바뀌어 담지 않았습니다.');
    });
  }
  function preserveHere() {
    const native=nativeGameTeams.location(game.selfId,game.root);
    const slot=mySlot(game.root,game.selfId);
    if(!atPreservationStation(native?native.position:game.localPosition ?? slot?.position ?? slot?.data?.position,native?.map))
      throw Error('마을의 작물 보존소에 서서 다시 눌러 주세요.');
  }
  function heldItem() {
    const slot=mySlot(game.root,game.selfId);
    // Current rooms publish the hand in userSlots[i].data, including an empty hand.
    // Only use the legacy field if the current field is absent.
    const held=own(slot?.data,'heldItem')?slot.data.heldItem:slot?.heldItem;
    if(!held || (held.itemId!==null && typeof held.itemId!=='string') || !finite(held.decorRotation))
      throw Error('손에 든 아이템 동기화 대기 · 게임에서 화분을 한 번 들어 주세요.');
    return {itemId:held.itemId,decorRotation:held.decorRotation};
  }
  function selectPreservationItem(selection) {
    return game.command('SetSelectedItem',selection,()=>{
      const held=heldItem();
      return held.itemId===selection.itemId&&held.decorRotation===selection.decorRotation;
    },12000,{stateConfirms:true});
  }
  function preserveCrops(species) {
    void run('preserve',async job=>{
      await Promise.all([loadCatalog(),nativeGameTeams.connect()]);
      checkJob(job);preserveHere();
      const original=heldItem(),manualRevision=game.manualSelectionRevision;
      const data=game.data(),{inventory}=data;
      if(!Array.isArray(inventory.favoritedItemIds))throw Error('잠금 정보 동기화 대기');
      const plants=pottedPlants(inventory).filter(plant=>species===undefined?plant.id===original.itemId:potGroup(plant.species,catalog)===species);
      if(!plants.length)throw Error(species===undefined?'인벤토리의 화분에 담긴 작물을 손에 들어 주세요.':'선택한 종류의 화분 작물이 없습니다.');
      const targets=[],now=game.serverNow()??Date.now();
      const duplicateItems=duplicateIds(inventory.items,'id');
      for(const plant of plants) {
        if(plantLocked(inventory,plant))continue;
        if(typeof plant.id!=='string'||!plant.id||duplicateItems.has(plant.id)||!Array.isArray(plant.slots))
          throw Error('화분의 개별 식별 정보 확인 대기');
        const duplicateSlots=duplicateIds(plant.slots,'slotId');
        for(const slot of plant.slots) {
          if(!preservableFruit(slot,now))continue;
          if(duplicateSlots.has(slot.slotId))throw Error('열매의 개별 식별 정보 확인 대기');
          const cost=preservationCost(slot,catalog);
          if(cost===null)throw Error('보존 비용을 확인할 수 없습니다. 작물 정보가 로드된 뒤 다시 시도하세요.');
          targets.push({itemId:plant.id,plantSpecies:plant.species,plantedAt:plant.plantedAt,slotId:slot.slotId,stamp:growSlotStamp(slot),cost});
        }
      }
      if(!targets.length){report('보존할 열매가 없습니다. 잠긴 화분·열매, 이미 보존된 열매, 성장 중인 열매는 제외됩니다.');return;}
      const total=targets.reduce((sum,target)=>sum+target.cost,0);
      if(!Number.isSafeInteger(total)||!finite(data.coinsCount))throw Error('보존 비용 또는 코인 잔액 확인 대기');
      if(data.coinsCount<total)throw Error(`잔액 부족 · 보존에 ${total.toLocaleString('ko-KR')}코인 필요`);
      if(!await confirmAction('작물 보존 확인','작물을 보존할까요?',`화분 ${new Set(targets.map(t=>t.itemId)).size}개 · 열매 ${targets.length}개 · ${total.toLocaleString('ko-KR')}코인. 보존은 되돌릴 수 없습니다.`,'보존 진행')){
        report('작물 보존 취소');return;
      }

      let active=original,lastRequested=null,done=0,skipped=0,actionError='',restoreError='';
      const verify=()=>{
        checkJob(job);preserveHere();
        const held=heldItem();
        if(game.manualSelectionRevision!==manualRevision||held.itemId!==active.itemId||held.decorRotation!==active.decorRotation)
          throw Error('손에 든 아이템이 바뀌었습니다.');
      };
      const currentTarget=target=>{
        const current=game.data(),inv=current.inventory;
        if(!Array.isArray(inv.favoritedItemIds))throw Error('잠금 정보 동기화 대기');
        const plant=inv.items.find(item=>item?.itemType==='Plant'&&item.id===target.itemId);
        if(!plant||plant.species!==target.plantSpecies||plant.plantedAt!==target.plantedAt||plantLocked(inv,plant))return false;
        const slot=plant.slots?.find(fruit=>fruit?.slotId===target.slotId);
        if(!preservableFruit(slot,game.serverNow()??Date.now())||growSlotStamp(slot)!==target.stamp)return false;
        if(preservationCost(slot,catalog)!==target.cost){throw Error('보존 비용이 바뀌었습니다. 다시 선택해 주세요.');}
        if(!finite(current.coinsCount)||current.coinsCount<target.cost)throw Error('잔액 부족 · 작물 보존 중단');
        return true;
      };
      try{
        for(const target of targets) {
          verify();
          if(!currentTarget(target)){skipped++;continue;}
          if(active.itemId!==target.itemId) {
            lastRequested={itemId:target.itemId,decorRotation:0};
            await selectPreservationItem(lastRequested);
            active=lastRequested;
            verify();
            if(!currentTarget(target)){skipped++;continue;}
          }
          await game.command('Preserve',{itemId:target.itemId,growSlotIdx:target.slotId},next=>
            next.inventory.items.some(item=>item?.itemType==='Plant'&&item.id===target.itemId&&
              item.species===target.plantSpecies&&item.plantedAt===target.plantedAt&&
              item.slots?.some(fruit=>fruit?.slotId===target.slotId&&fruit.preserved===true&&growSlotStamp(fruit)===target.stamp)),
            12000,{stateConfirms:true});
          report(`작물 보존 · ${++done}/${targets.length}개 확인`);
        }
      }catch(error){actionError=error.message;}
      if(lastRequested && job.generation===game.generation && game.manualSelectionRevision===manualRevision) {
        try{
          const held=heldItem();
          if(held.itemId===lastRequested.itemId&&held.decorRotation===lastRequested.decorRotation&&
            (held.itemId!==original.itemId||held.decorRotation!==original.decorRotation))
            await selectPreservationItem(original);
        }catch(error){restoreError=`손에 들었던 아이템 복구 실패 · ${error.message}`;}
      }
      const count=`열매 ${done}개${skipped?` · 제외 ${skipped}개`:''}`;
      if(actionError||restoreError)throw Error(['작물 보존 중단',count,actionError,restoreError].filter(Boolean).join(' · '));
      report(`작물 보존 완료 · ${count}`);
    });
  }
  function cleanseStanding(mode='selected') {
    void run('cleanse',async job=> {
      await loadCatalog();checkJob(job);
      const weather=cleanserMutations(catalog),selection=Object.fromEntries(Object.entries(settings.cleanse.selected).filter(([id,on])=>on && weather.has(id)));
      if(!Object.keys(selection).length)throw Error('상세 페이지에서 변이를 하나 이상 켜세요.');
      const {slot,tile}=await standingCrop(job,'지우기'),plantStamp=potPlantStamp(tile);
      const targets=cleanserTargets(tile,catalog,selection,mode);
      const preserved=tile.slots.filter(s=>s?.preserved && s.mutations?.some(id=>weather.has(id)) && cleanserFruitSelected(s,catalog,selection,mode)).length;
      if(!targets.length){report(`선택 조건에 맞는 지울 열매가 없습니다.${preserved?' · 보존된 열매 제외':''} Gold·Rainbow는 유지됩니다.`);return;}
      let done=0,skipped=0;
      try {
        for(const target of targets) {
          checkJob(job);
          if(currentStandingSlot()!==slot)throw Error('위치가 바뀌어 중단했습니다.');
          const data=game.data(),current=garden(data)[slot];
          if(potPlantStamp(current)!==plantStamp)throw Error('대상 작물이 바뀌어 중단했습니다.');
          const fruit=current.slots.find(s=>s?.slotId===target.slotId);
          if(growSlotStamp(fruit)!==target.stamp || fruit.preserved || !fruit.mutations?.some(id=>weather.has(id)) ||
            !cleanserFruitSelected(fruit,catalog,selection,mode)){skipped++;continue;}
          const plantMeta=catalog.plants?.[current.species]?.plant;
          if(!plantMeta)throw Error('작물 정보 확인 대기');
          if(plantMeta.harvestType!=='Single' && (!finite(current.maturedAt) || current.maturedAt>(game.serverNow() ?? Date.now())))
            throw Error('아직 성장 중인 작물에는 세정제를 사용할 수 없습니다.');
          const selected=cleanserSelectedMutations(fruit,catalog,selection,mode);
          const tools=cleanserPlan(data,fruit.mutations,catalog,selected);
          if(tools===null){skipped++;continue;}
          let expected=[...fruit.mutations].sort(),used=0;
          try{
            for(const toolId of tools) {
              checkJob(job);
              if(currentStandingSlot()!==slot)throw Error('위치가 바뀌어 중단했습니다.');
              const state=game.data(),plant=garden(state)[slot],targetFruit=plant?.slots?.find(s=>s?.slotId===target.slotId);
              if(potPlantStamp(plant)!==plantStamp||growSlotStamp(targetFruit)!==target.stamp||targetFruit.preserved||
                !Array.isArray(targetFruit.mutations)||!sameIds([...targetFruit.mutations].sort(),expected))
                throw Error('대상 작물 또는 열매가 바뀌어 중단했습니다.');
              cleanserAvailable(state,toolId);
              const before=cleanserCount(state,toolId),groups=CLEANSER_GROUPS[toolId];
              const keep=expected.filter(id=>!weather.has(id)||!groups.includes(cleanserGroup(id,catalog)));
              report(`${title('Tool',toolId)} 사용 중 · ${done}/${targets.length}`);
              await game.command('CropCleanser',{toolId,tileObjectIdx:slot,growSlotIdx:target.slotId},next=> {
                const latest=garden(next)[slot],after=latest?.slots?.find(s=>s?.slotId===target.slotId);
                if(potPlantStamp(latest)!==plantStamp || growSlotStamp(after)!==target.stamp)throw Error('대상 작물 또는 열매가 바뀌어 중단했습니다.');
                return Array.isArray(after.mutations)&&sameIds([...after.mutations].sort(),keep)&&cleanserCount(next,toolId)<before;
              },12000,{stateConfirms:true});
              used++;expected=keep;
            }
          }catch(error){throw Error(used?`현재 열매 일부 세정 확인 · ${error.message}`:error.message);}
          done++;report(`변이 지우기 · ${done}/${targets.length}`);
        }
        checkJob(job);
      }catch(error){throw Error(`변이 지우기 ${done}개 확인 · ${error.message}`);}
      report(`변이 지우기 완료 · 열매 ${done}개${preserved?` · 보존 ${preserved}개 제외`:''}${skipped?` · 변경·조건·변이 보호 제외 ${skipped}개`:''} · Gold·Rainbow 유지`);
    });
  }
  function potSelection(mode) {
    void run('pot',async job=> {
      await loadCatalog();checkJob(job);
      const selection={};
      for(const [id,on] of Object.entries(settings.pots.selected))if(on && catalog.plants?.[id])selection[potGroup(id,catalog)]=true;
      if(!Object.keys(selection).length)throw Error('작물 종류를 하나 이상 선택하세요.');
      const targets=potTargets(game.data(),catalog,selection,mode,settings.eggs.direction);
      if(!targets.length){report('조건에 맞는 담을 작물이 없습니다.');return;}
      let done=0,skipped=0;
      try {
        for(const target of targets) {
          checkJob(job);
          if(await potOne(job,target)){done++;report(`화분 담기 · ${done}/${targets.length}`);}else skipped++;
        }
        checkJob(job);
      }catch(error){throw Error(`화분 담기 ${done}개 확인 · ${error.message}`);}
      report(`화분 담기 완료 · ${done}개${skipped?` · 바뀐 대상 ${skipped}개 제외`:''}`);
    });
  }
  async function applyTeam(id,job,restore = false) {
    if (!id) return;
    checkJob(job,restore);
    const data=game.data(), team=requireTeam({petTeams:teamSnapshot()},id);
    const ids=members(team);
    if (sameIds(activeIds(data),ids)) return team;
    report(`${restore ? '프리셋 복구' : '프리셋 적용'} · ${team.name || id}`);
    await game.command('ApplyPetTeam',{ teamId:id },next => sameIds(activeIds(next),ids),12000,{stateConfirms:true});
    return team;
  }
  async function withTeam(kind,job,action) {
    await nativeGameTeams.connect();checkJob(job);
    const data={...game.data(),petTeams:teamSnapshot()}, target=settings.teams[kind];
    const original=(nativeTeams(data) || []).find(t => sameIds(members(t),activeIds(data)));
    const restore=settings.teams.restore === 'current' ? String(original?.id || '') : settings.teams.restore;
    if (target && settings.teams.restore === 'current' && !restore) throw Error('현재 구성이 저장된 펫 팀과 일치하지 않습니다. 게임에서 팀을 저장하거나 복구 팀을 선택하세요.');
    // Keep saved selections through initial/delayed snapshots, but never run an
    // action when its target or recovery team is unavailable.
    if(target)requireTeam(data,target);
    if(restore)requireTeam(data,restore);
    let changed=false;
    try {
      if (target) { changed=true; await applyTeam(target,job); }
      await action();
    } finally {
      if (restore && (changed || settings.teams.restore !== 'current')) await applyTeam(restore,job,true);
    }
  }
  function harvestCompletedCrops() {
    void run('cropHarvest',async job=>{
      const options=settings.cropManager;
      const tiles=garden(game.data()),now=game.serverNow()??Date.now();
      const targets=[];
      for(const slot of orderedTiles(settings.eggs.direction,Object.keys(tiles).map(Number))) {
        const tile=tiles[slot];
        if(tile?.objectType!=='plant'||!Array.isArray(tile.slots))continue;
        for(const fruit of tile.slots)if(fruit&&harvestFruit(tile,fruit.slotId)===fruit&&harvestEligible(tile,fruit,slot,options,now)) {
          targets.push({slot,slotId:fruit.slotId,plantSpecies:tile.species,plantedAt:tile.plantedAt,
            stamp:growSlotStamp(fruit),species:fruit.species,preserved:fruit.preserved===true});
        }
      }
      if(!targets.length){report('완료 조건을 충족한 수확 가능 열매가 없습니다.');return;}
      if(inventoryBagCount(game.data().inventory)>=100)throw Error('인벤토리 가득 참');
      const preserved=targets.filter(target=>target.preserved).length;
      if(!await confirmAction('완료 작물 수확 확인','완료한 열매를 수확할까요?',
        `대상 열매 ${targets.length}개${preserved?` · 보존된 열매 ${preserved}개 포함`:''}`,'수확 진행')){
        report('작물 수확 취소');return;
      }
      let done=0,skipped=0;
      const harvest=async()=>{
        for(const target of targets) {
          checkJob(job);
          const data=game.data(),tile=garden(data)[target.slot],fruit=harvestFruit(tile,target.slotId);
          if(tile?.species!==target.plantSpecies||tile.plantedAt!==target.plantedAt||growSlotStamp(fruit)!==target.stamp||
            (fruit.preserved===true&&!target.preserved)||!harvestEligible(tile,fruit,target.slot,settings.cropManager,game.serverNow()??Date.now())) {
            skipped++;continue;
          }
          if(inventoryBagCount(data.inventory)>=100)throw Error('인벤토리 가득 참');
          const cropItemId=page.crypto.randomUUID();
          report(`작물 수확 중 · ${done}개 확인`);
          await game.command('HarvestCrop',{slot:target.slot,slotsIndex:target.slotId,cropItemId},next=>
            growSlotStamp(harvestFruit(next.garden?.tileObjects?.[target.slot],target.slotId))!==target.stamp&&
              next.inventory.items.some(item=>item?.itemType==='Produce'&&item.id===cropItemId&&item.species===target.species),
            12000,{stateConfirms:true});
          done++;
        }
      };
      try{
        if(settings.teams.cropHarvest)await withTeam('cropHarvest',job,harvest);
        else await harvest();
      }catch(error){throw Error(`작물 수확 ${done}개 확인 · ${error.message}`);}
      report(`작물 수확 완료 · 열매 ${done}개${skipped?` · 변경·조건 제외 ${skipped}개`:''}`);
    });
  }
  function claimJournalRewards() {
    void run('journal',async job=>{
      await loadCatalog();checkJob(job);
      if(!game.data().journal)throw Error('도감 정보 동기화 대기');
      const targets=journalRewardTargets(game.data().journal,catalog);
      if(!targets.length){report('수령 가능한 도감 보상이 없습니다.');return;}
      let done=0,skipped=0;
      const summary=()=>`수령 ${done}개 · 건너뜀 ${skipped}개`;
      try{
        for(const target of targets) {
          checkJob(job);
          const current=game.data().journal?.[target.section]?.[target.speciesId];
          if(!current||current.milestonesClaimed?.includes(target.milestone)||
            !Array.isArray(current.variantsLogged)||current.variantsLogged.length<target.milestone){skipped++;continue;}
          report(`도감 보상 수령 중 · ${summary()}`);
          try{
            await game.command('ClaimJournalSpeciesMilestone',{speciesId:target.speciesId,milestone:target.milestone},
              next=>next.journal?.[target.section]?.[target.speciesId]?.milestonesClaimed?.includes(target.milestone)===true,
              5000,{stateConfirms:true});
            done++;
          }catch(error){
            checkJob(job);
            skipped++;
            report(`도감 보상 건너뜀 · ${target.speciesId} ${target.milestone}개 · ${error.message}`);
          }
          await sleep(150);
        }
        checkJob(job);
      }catch(error){throw Error(`도감 보상 중단 · ${summary()} · ${error.message}`);}
      report(`도감 보상 완료 · ${summary()}`);
    });
  }
  function sellCrops() {
    if(running){report('진행 중인 작업이 끝난 뒤 실행하세요.');return;}
    if(!settings.teams.cropSell) {
      panel.hidden=false;
      const existing=shadow.querySelector('.crop-preset-dialog');
      if(existing){existing.querySelector('button').focus();return;}
      const overlay=el('div',{class:'overlay crop-preset-dialog',role:'dialog',ariaLabel:'작물 판매 프리셋 필요'});
      const setup=button('설정 열기',()=>{overlay.remove();go('settings');content.querySelector('[data-preset="cropSell"]')?.focus();},'primary');
      overlay.append(el('div',{class:'dialog'},el('h2',{text:'작물 판매 프리셋을 추가하세요'}),el('p',{text:'설정의 작물 프리셋에서 판매에 사용할 펫 팀을 선택해 주세요.'}),el('div',{class:'actions'},button('닫기',()=>overlay.remove()),setup)));
      overlay.addEventListener('keydown',event=>{if(event.key==='Escape')overlay.remove();});
      shadow.append(overlay);setup.focus();return;
    }
    void run('cropSell',async job=>{
      if(!unprotectedProduce(game.data().inventory).length){report('판매할 잠금 해제 작물이 없습니다.');return;}
      let sales=0;
      try{
        await withTeam('cropSell',job,async()=>{
          while(true) {
            checkJob(job);
            const data=game.data(),{inventory}=data,items=unprotectedProduce(inventory);
            if(!items.length)return;
            if(items.some(item=>typeof item.id!=='string'||!item.id))throw Error('작물 식별 정보 확인 대기');
            const ids=new Set(items.map(item=>item.id));
            report(`작물 판매 중 · 남은 작물 ${items.length}개`);
            // Native bulk sell respects favorite IDs. If any alternate lock
            // flag exists without the corresponding native lock, stop safely.
            if(inventory.items.some(item=>item?.itemType==='Produce' &&
              (foodLocked(inventory,item) || inventory.favoritedItemIds.includes(item.species)) &&
              !inventory.favoritedItemIds.includes(item.id)))
              throw Error('잠긴 작물의 게임 잠금 상태가 확인되지 않아 판매를 중단했습니다.');
            const previousLogs=new Set((data.activityLogs||[]).filter(log=>log?.action==='sellAllCrops').map(log=>JSON.stringify(log)));
            await game.command('SellAllCrops',{},next=>{
              const remaining=new Set(next.inventory.items.filter(item=>item?.itemType==='Produce').map(item=>item.id));
              return [...ids].some(id=>!remaining.has(id)) || (next.activityLogs||[]).some(log=>
                log?.action==='sellAllCrops' && log.parameters?.cropsSold?.some(item=>ids.has(item?.id)) && !previousLogs.has(JSON.stringify(log)));
            },12000,{stateConfirms:true});
            sales++;
            // A native sale can return saved produce in a separate state update.
            await sleep(300);
          }
        });
      }catch(error){throw Error(`작물 판매 ${sales}회 확인 · ${error.message}`);}
      report(`작물 판매 완료 · ${sales}회`);
    });
  }
  function hatchAll() { void hatch(); }
  async function hatchOne(job,target) {
    let data=game.data(),tile=garden(data)[target.slot];
    if(eggStamp(tile)!==target.stamp || !readyEgg(tile,game.serverNow()??Date.now()))return false;
    const petIds=new Set(data.inventory.items.filter(p=>p?.itemType==='Pet').map(p=>p.id));
    const complete=next=>!garden(next)[target.slot] && gainedHatchPet(next,petIds,target.eggId);
    // v2078 HatchEgg advances a public tap counter before it reveals the pet.
    // Only a confirmed increase permits the next request; never retry an ACK-
    // only, rejected, or timed-out command. Bound even a future unknown protocol.
    for(let step=0;step<=32;step++) {
      data=game.data();if(complete(data))return true;
      checkJob(job);tile=garden(data)[target.slot];
      if(!tile) {
        // Garden removal and inventory delivery may arrive in separate frames.
        const until=Date.now()+12000;
        while(Date.now()<until){checkJob(job);data=game.data();if(complete(data))return true;if(garden(data)[target.slot])break;await sleep(80);}
        throw Error('알 제거 후 펫 지급 확인 대기 · 추가 부화 중단');
      }
      if(eggStamp(tile)!==target.stamp)throw Error('대상 알이 바뀌어 부화를 중단했습니다.');
      if(step===32)throw Error('알 부화 단계 확인 한도 도달 · 자동 반복 중단');
      if(!readyEgg(tile,game.serverNow()??Date.now()))throw Error('알 성장 상태가 바뀌어 부화를 중단했습니다.');
      if(inventoryBagCount(data.inventory)>=CAPACITY)throw Error('인벤토리 가득 참');
      const taps=eggTaps(tile);
      report(`${title('Egg',target.eggId)} 부화 진행 · 터치 ${taps+1}`);
      await game.command('HatchEgg',{slot:target.slot},next=>{
        const after=garden(next)[target.slot];
        if(!after)return gainedHatchPet(next,petIds,target.eggId);
        if(eggStamp(after)!==target.stamp)throw Error('대상 알이 바뀌어 부화를 중단했습니다.');
        const count=eggTaps(after);
        if(count<taps)throw Error('알 터치 상태가 초기화되어 부화를 중단했습니다.');
        return count>taps;
      },12000,{stateConfirms:true});
      if(complete(game.data()))return true;
      // Give the current reveal's split frames time to settle, not a burst of
      // guessed taps. Stop is checked before every subsequent request.
      await sleep(200);
    }
    throw Error('알 부화 단계 확인 한도 도달 · 자동 반복 중단');
  }
  async function hatch(eggId = '') {
    await run('hatch',async job => {
      const initial=garden(game.data());
      const slots=orderedTiles(settings.eggs.direction,Object.keys(initial).map(Number))
        .filter(slot => readyEgg(initial[slot],game.serverNow()??Date.now()) && (!eggId || initial[slot].eggId === eggId))
        .map(slot => ({slot,eggId:initial[slot].eggId,stamp:eggStamp(initial[slot])}));
      if (!slots.length) { report('부화 가능한 알이 없습니다.'); return; }
      let done=0,skipped=0;
      try { await withTeam('hatch',job,async () => {
        for (const target of slots) {
          checkJob(job);
          if(await hatchOne(job,target)){done++;report(`알 부화 · ${done}/${slots.length}`);}else skipped++;
        }
      }); }catch(error){throw Error(`알 부화 ${done}개 확인 · ${error.message}`);}
      report(`알 부화 완료 · ${done}개${skipped?` · 바뀐 대상 ${skipped}개 제외`:''}`);
    });
  }
  async function sell() {
    await run('sell',async job => {
      const rules=clone(settings.protect), data=game.data();
      if (!Array.isArray(data.inventory.favoritedItemIds)) throw Error('잠금 정보 동기화 대기');
      const targets=data.inventory.items.filter(p => !saleReason(p,data.inventory,rules,catalog)).map(clone);
      if (!targets.length) { report('판매 대상 펫이 없습니다.'); return; }
      const rainbows=targets.filter(p => mutations(p).includes('rainbow'));
      if (rainbows.length && !await askRainbow(rainbows)) { report('판매 취소'); return; }
      checkJob(job); let done=0,skipped=0;
      await withTeam('sell',job,async () => {
        const requests=[];let dispatchError=null;
        try { for (const target of targets) {
          checkJob(job);
          const next=game.data(), current=next.inventory.items.find(p => p?.id === target.id);
          // Snapshot IDs prevent newly arriving pets from joining an approved sale.
          if (!current || saleReason(current,next.inventory,rules,catalog)) { skipped++; continue; }
          if (mutations(current).includes('rainbow') && !rainbows.some(p => p.id === current.id)) { skipped++; continue; }
          // Dispatch the authorized snapshot like the game's bulk-sale flow.
          // Do not let one delayed/missing per-command ACK block the next pet.
          // Each request still needs that exact ID to disappear from server state.
          requests.push(game.command('SellPet',{ itemId:current.id },after => !after.inventory.items.some(p => p?.id === current.id),12000,{stateConfirms:true})
            .then(()=>{report(`펫 판매 · ${++done}/${targets.length}마리 확인`);return {ok:true};},error=>({ok:false,error})));
          // Snail's Mod uses a short 20ms gap and re-reads each target's locks.
          await sleep(20);
        } } catch(error) { dispatchError=error; }
        const results=await Promise.all(requests),failures=results.filter(result=>!result.ok);
        if(failures.length)throw Error(`펫 판매 ${done}마리 확인 · ${failures.length}마리 미확인 · ${failures[0].error.message}`);
        if(dispatchError)throw Error(`펫 판매 ${done}마리 확인 · ${dispatchError.message}`);
      });
      report(`펫 판매 완료 · ${done}마리${skipped ? ` · 제외 ${skipped}마리` : ''}`);
    });
  }
  function shopRows() {
    let data; try { data=game.data(); } catch { return []; }
    const rows=[];
    for(const [shop,value] of Object.entries(game.root.child.data.shops || {})) {
      if(!Array.isArray(value?.inventory))continue;
      const watch=game.shopWatch.get(shop),record=purchaseRecord(value,data.shopPurchases?.[shop],watch?.stale);
      for(const item of value.inventory) {
        const id=itemId(item);
        if(id)rows.push({shop,id,...stockFromRecord(item,id,record),cycle:watch?.cycle || 0});
      }
    }
    return rows;
  }
  // All external strings are assigned as text, never interpreted as HTML/code.
  function el(tag,props={},...children) {
    const node=document.createElement(tag);
    for (const [key,value] of Object.entries(props)) {
      if (key === 'class') node.className=value;
      else if (key === 'text') node.textContent=value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2),value);
      else if (key === 'ariaLabel') node.setAttribute('aria-label',value);
      else node[key]=value;
    }
    for (const child of children.flat()) if (child != null) node.append(child);
    return node;
  }
  const button = (text,onclick,cls='') => el('button',{ type:'button',text,onclick,class:cls });
  function switchFor(value,change,label) {
    return el('label',{ class:'switch',title:label },el('input',{ type:'checkbox',checked:value,ariaLabel:label,
      onchange:event => { change(event.target.checked); save(); } }),el('span'));
  }
  function row(label,control,sub='') {
    return el('div',{ class:'row' },el('div',{ class:'grow' },el('div',{ text:label,class:'label' }),sub ? el('small',{ text:sub }) : null),control);
  }
  function select(value,options,change,label) {
    const node=el('select',{ ariaLabel:label,onchange:event => { change(event.target.value); save(); } },
      options.map(([id,name]) => el('option',{ value:id,text:name })));
    node.value=value; return node;
  }
  function itemLabel(type,id,subtitle) {
    const url=sprite(type,id);
    return el('div',{ class:'item' },url ? el('img',{ src:url,alt:'',loading:'lazy',onerror:event => event.target.hidden=true }) : el('span',{ text:type==='Egg'?'🥚':'✦',class:'fallback' }),
      el('div',{ class:'grow' },el('div',{class:'label'},title(type,id),...shopBadges(type,id)),el('small',{ text:subtitle })));
  }
  let forecastPanel,forecastContent,forecastPanelPosition=null,forecastUI=null,preservationTimer=null;
  function stopForecast() {
    forecastUI?.dispose();forecastUI=null;
  }
  function closeForecast(){
    forecastPanel.hidden=true;stopForecast();
  }
  function openForecast(toggle=false){
    if(toggle&&!forecastPanel.hidden){closeForecast();return;}
    forecastPanel.hidden=false;
    if(!forecastUI||forecastUI.catalog!==catalog)renderForecast();
    placeWindow(forecastPanel,forecastPanelPosition);
    bringForward(forecastPanel);
  }
  function closePanel() {
    cancelHotkey();
    panel.hidden=true;clearTimeout(preservationTimer);
  }
  function go(next) {
    cancelHotkey();
    if(next!=='hotkeys')keyUI=null;
    if(next!=='preserve')clearTimeout(preservationTimer);
    dragEgg=''; shadow?.activeElement?.blur(); view=next; refresh(true);
    if(next==='settings'||next==='hotkeys')void refreshNativeTeams();
  }
  // Garden, hunger and currency patches need not rebuild unrelated control lists.
  let lastViewState=null;
  function unchangedView(force,inventoryView) {
    if(!inventoryView&&!['buy','growth','cleanse'].includes(view)){lastViewState=null;return false;}
    let state;
    if(inventoryView)state=[!!running,inventoryView.ready,inventoryView.locksReady,inventoryView.rows];
    else try {
      const data=game.data();
      if(view==='growth'){
        state=[!!running,xpSupply(data),data.petSlots?.slice(0,3).map(p=>p && [p.id,p.petSpecies,p.name,p.targetScale,p.xp])];
      }else if(view==='buy'){
        const inv=data.inventory;
        const stacks=items=>(items || []).map(i=>[i.itemType,itemId(i)||i.species||i.toolId||i.decorId,quantity(i)]);
        state=[settings.autoBuy,settings.autoStore,liveAt,stacks(inv.items),inv.toolRing,
          (inv.storages || []).map(s=>[s.decorId||s.id,stacks(storageItems(s))]),
          shopRows().map(r=>[r.shop,r.item.itemType,r.id,r.available,r.item.coinPrice,r.item.dustPrice,r.item.rarity])];
      }else state=!!running;
    }catch{state=null;}
    const key=JSON.stringify(state);
    if(!force && lastViewState?.view===view && lastViewState.catalog===catalog &&
      lastViewState.generation===game.generation && lastViewState.key===key)return true;
    lastViewState={view,catalog,generation:game.generation,key};
    return false;
  }
  function refresh(force = false) {
    if (!content) return;
    if(cropPanel && !cropPanel.hidden){renderCropManager();placeWindow(cropPanel,cropPanelPosition);}
    if(panel.hidden)return;
    syncSkinsControl();
    const connection=shadow.querySelector('.connection'),label=game.root?'● 연결됨':'○ 연결 대기';
    if(connection.textContent!==label)connection.textContent=label;
    shadow.querySelector('.stop').hidden=!running;
    if(view==='recommendations'&&!force&&content.querySelector('.mod-list'))return;
    if(view==='hotkeys' && keyUI?.root.isConnected && !force){
      if(keyUI.revision!==teamRevision){syncHotkeys();placePanel();}
      return;
    }
    placePanel();
    // Team options must still follow server patches while a select or text field
    // has focus. Update these controls in place without discarding the user's edit.
    if(view==='settings')syncTeamControls();
    // Background work must not replace an input while the user is editing it.
    if (!force && (dragEgg || (content.contains(shadow.activeElement) && shadow.activeElement?.matches('input:not([type=checkbox]),select')))) return;
    const inventoryView=view==='preserve'||view==='locks'?inventoryOverview():null;
    if(unchangedView(force,inventoryView))return;
    content.replaceChildren();
    panel.classList.toggle('home',view==='home');
    const names={ home:'내 정원',buy:'상점 구매',plant:'알 심기',hatch:'알 부화',sell:'펫 판매',feed:'펫 먹이',growth:'펫 성장',pot:'화분 담기',preserve:'작물 보존',cleanse:'변이 지우기',locks:'인벤토리 잠금',decor:'장식 회수',hotkeys:'단축키',recommendations:'추천 기능',settings:'설정' };
    shadow.querySelector('.page-name').textContent=names[view];
    const back=shadow.querySelector('.back'); back.hidden=view==='home';
    if (view==='home') {
      if(homePage===0)for (const [key,name,glyph] of [['buy','상점 구매','🛒'],['plant','알 심기','🥚'],['hatch','알 부화','🐣'],['sell','펫 판매','🐾'],['feed','펫 먹이','🍽️']]) {
        const control=key==='feed'?switchFor(settings.autoFeed,setAutoFeed,'펫 먹이 자동 지급'):key==='buy' ? switchFor(settings.autoBuy,setAutoBuy,'입고 시 구매') :
          button(key==='plant'?'심기':key==='hatch'?'부화':'판매',() => key==='plant'?void run('plant',plant):key==='hatch'?hatchAll():void sell(),'pill');
        if(key==='hatch')control.disabled=!!running;
        content.append(el('div',{ class:'menu-row' },button(`${glyph}  ${name}`,()=>go(key),'menu-link'),control));
      }
      if(homePage===0)content.append(el('div',{class:'menu-row'},button('🧪 펫 성장',()=>go('growth'),'menu-link'),button('열기',()=>go('growth'),'pill')));
      if(homePage===1)content.append(
        el('div',{class:'menu-row'},button('🏡 작물 관리',()=>openCropManager(),'menu-link'),switchFor(settings.cropManager.iconVisible,v=>setLauncher('crop',v),'작물 관리 아이콘 표시')),
        el('div',{class:'menu-row'},button('🫧 변이 지우기',()=>go('cleanse'),'menu-link'),button('지우기',()=>cleanseStanding('selected'),'pill')),
        el('div',{class:'menu-row'},button('🪴 화분 담기',()=>go('pot'),'menu-link'),button('담기',potStanding,'pill')),
        el('div',{class:'menu-row'},button('🫙 작물 보존',()=>go('preserve'),'menu-link'),el('button',{type:'button',text:'보존',class:'pill',disabled:!!running,onclick:()=>preserveCrops()})),
        el('div',{class:'menu-row'},button('🧺 작물 판매',sellCrops,'menu-link'),button('판매',sellCrops,'pill')),
        el('div',{class:'menu-row'},button('🔒 인벤토리 잠금',()=>go('locks'),'menu-link'),button('잠금',()=>go('locks'),'pill')));
      if(homePage===2)content.append(
        el('div',{class:'menu-row'},button('🌦️ 일기 예보',()=>openForecast(),'menu-link'),switchFor(settings.forecastIconVisible,v=>setLauncher('forecast',v),'일기 예보 아이콘 표시')),
        el('div',{class:'menu-row'},button('⌨️ 단축키',()=>go('hotkeys'),'menu-link'),button('지정',()=>go('hotkeys'),'pill')),
        el('div',{class:'menu-row'},button('🪑 장식 회수',()=>go('decor'),'menu-link'),button('회수',()=>void pickupDecor('standing'),'pill')),
        el('div',{class:'menu-row'},el('button',{type:'button',text:'📖 도감 보상',class:'menu-link',disabled:!!running,onclick:claimJournalRewards}),
          el('button',{type:'button',text:'수령',class:'pill',disabled:!!running,onclick:claimJournalRewards})),
        el('div',{class:'menu-row'},button('📷 숨기기',openSkins,'menu-link'),switchFor(!!skinsAPI()?.getConfig?.().enabled,setSkinsEnabled,'스킨·숨기기 전체 적용')),
        el('div',{class:'menu-row'},button('👍 추천 기능',()=>go('recommendations'),'menu-link'),button('확인',()=>go('recommendations'),'pill')));
      const previous=button('◀',()=>{homePage=(homePage+2)%3;refresh(true);});previous.setAttribute('aria-label','이전 메뉴 페이지');
      const next=button('▶',()=>{homePage=(homePage+1)%3;refresh(true);});next.setAttribute('aria-label','다음 메뉴 페이지');
      content.append(el('nav',{class:'menu-pages',ariaLabel:'메뉴 페이지 전환'},previous,el('span',{text:`${homePage+1} / 3`}),next),
        el('div',{class:'menu-bottom'},button('⚙️  설정',()=>go('settings'),'menu-link'),
          el('nav',{class:'rooms',ariaLabel:'방 이동'},...settings.rooms.map(({name,room})=>
            el('a',{text:name,href:`https://magicgarden.gg/r/${room}`,title:`${room} 방으로 이동`})))));
      syncSkinsControl();
    } else {
      if (view==='buy') renderBuy();
      if (view==='plant') renderPlant();
      if (view==='hatch') renderHatch();
      if (view==='sell') renderSell();
      if (view==='feed') renderFeed();
      if (view==='growth') renderGrowth();
      if (view==='hotkeys') renderHotkeys();
      if (view==='recommendations') renderRecommendations();
      if (view==='locks') renderInventoryLocks(inventoryView);
      if (view==='preserve') renderPreservation(inventoryView);
      if (view==='decor') renderDecorPickup();
      if (view==='pot') renderPot();
      if (view==='cleanse') renderCleanse();
      if (view==='settings') renderSettings();
    }
    if(footer.textContent!==status)footer.textContent=status;
    placePanel();
  }
  const SHOP_BADGES={Seed:['Seed Shop','#97c786'],Tool:['Tool Shop','#c7bb9d'],Rain:['Rain','#87bfee'],Snow:['Snow','#b0dbe6'],Thunder:['Thunderstorm','#e3cc78'],Dawn:['Dawn','#eea7bc'],Amber:['Amber Moon','#e4b16e'],Spooky:['Spooky Shop','#c3a1e9'],Apology:['Apology Shop','#9fcac6']};
  const numericVersion=value=>typeof value==='string'&&/^\d{1,9}(?:\.\d{1,9}){0,7}$/.test(value);
  function installedModVersion({hostId}){
    if(hostId==='snail-in-cherry')return VERSION;
    const host=document.getElementById(hostId);
    // null means absent in this tab. Older Gem builds signal presence but expose no version.
    if(!host)return hostId==='snail-gem'&&page.__snailGemInstalled?'':null;
    const version=host.dataset.snailVersion || (hostId==='snail-sorter'&&host.shadowRoot?.querySelector('header small')?.textContent.trim());
    return numericVersion(version)?version:'';
  }
  function compareVersions(a,b){
    const left=a.split('.').map(Number),right=b.split('.').map(Number);
    for(let i=0;i<Math.max(left.length,right.length);i++){
      const diff=(left[i]||0)-(right[i]||0);
      if(diff)return diff;
    }
    return 0;
  }
  async function publishedVersion(mod){
    const response=await request(mod.url,{headers:{Range:'bytes=0-2047','Cache-Control':'no-cache'}});
    if(![200,206].includes(response.status))throw Error('버전 확인 실패 · HTTP '+response.status);
    const header=response.responseText?.slice(0,2048).trimStart().split('// ==/UserScript==')[0]||'';
    const name=header.match(/^\/\/[ \t]+@name[ \t]+(.+)$/m)?.[1].trim();
    const version=header.match(/^\/\/[ \t]+@version[ \t]+(\S+)/m)?.[1];
    if(!header.startsWith('// ==UserScript==')||name!==mod.name||!numericVersion(version))
      throw Error('배포 파일에서 이름과 버전을 확인할 수 없습니다.');
    return version;
  }
  function modLink(mod,label){
    return el('a',{class:'primary mod-install',href:mod.url,target:'_blank',rel:'noopener noreferrer',
      text:label,ariaLabel:mod.name+' '+label,title:'새 탭에서 스크립트 열기'});
  }
  async function checkModUpdate(mod,control){
    if(control.disabled)return;
    const current=installedModVersion(mod);
    if(current===null){control.replaceWith(modLink(mod,'설치하기'));return;}
    control.disabled=true;control.textContent='확인 중';
    const active=()=>control.isConnected&&!panel.hidden&&view==='recommendations';
    try{
      if(current){
        report(mod.name+' · 최신 버전 확인 중');
        const latest=await publishedVersion(mod);
        if(!active())return;
        const diff=compareVersions(current,latest);
        if(diff===0){report(`${mod.name} · 이미 최신 버전입니다. (v${current})`);return;}
        if(diff>0){report(`${mod.name} · 설치 버전(v${current})이 배포 버전(v${latest})보다 높습니다.`);return;}
        report(`${mod.name} · v${current} → v${latest} · 새 탭에서 업데이트를 확인하세요.`);
      }else report(mod.name+' · 설치 버전을 읽을 수 없어 스크립트 관리자에서 확인합니다.');
      // Only the preconfigured URL is opened. Remote metadata never supplies code or a target URL.
      if(typeof GM_openInTab==='function')GM_openInTab(mod.url,{active:true,insert:true});
      else modLink(mod,'업데이트').click();
    }catch(error){
      if(active())report(mod.name+' · '+error.message);
    }finally{
      control.disabled=false;control.textContent='업데이트';
    }
  }
  function renderRecommendations() {
    const list=el('div',{class:'mod-list'});
    for(const mod of RECOMMENDED_MODS) {
      const version=installedModVersion(mod);
      const control=version===null?modLink(mod,'설치하기'):el('button',{type:'button',class:'primary mod-install',
        text:'업데이트',ariaLabel:mod.name+' 업데이트',onclick:e=>void checkModUpdate(mod,e.currentTarget)});
      list.append(el('article',{class:'mod-card'},el('div',{},el('strong',{text:mod.name}),
        version?el('span',{class:'mod-version',text:'v'+version}):null),control,el('small',{text:mod.description})));
    }
    content.append(list);
  }
  function weatherIcon(id) {
    const [,fallback]=WX_ICONS[id];
    const icon=el('span',{class:'wx-icon',title:''});
    icon.setAttribute('aria-hidden','true');
    let src='';
    try {
      const url=new URL(catalog.weathers?.[id]?.sprite);
      if(url.origin===API)src=url.href;
    }catch{}
    if(src)icon.append(el('img',{src,alt:'',draggable:false,decoding:'async',onerror:()=>{icon.textContent=fallback;}}));
    else icon.textContent=fallback;
    return icon;
  }
  function renderForecast() {
    stopForecast();
    const forecast=weatherForecast(catalog.weatherGroups);
    const clock=()=>game.serverNow()??Date.now();
    const root=el('section',{class:'forecast',ariaLabel:'일기 예보'});
    const hero=el('div',{class:'wx-hero'}),phase=el('span',{class:'wx-phase'}),time=el('strong',{class:'wx-time'});
    const ring=el('div',{class:'wx-ring'}),name=el('strong',{class:'wx-name'}),when=el('span',{class:'wx-when'});
    hero.append(el('div',{class:'wx-count'},phase,time),el('div',{class:'wx-orbit'},ring),el('div',{class:'wx-caption'},name,when));
    root.append(hero);
    function strip(label,kind,hint) {
      const detail=el('span',{class:'wx-detail',text:hint});
      const grid=el('div',{class:'wx-grid wx-'+kind,ariaLabel:label,role:'group'});
      root.append(el('div',{class:'wx-heading'},el('strong',{text:label}),detail),grid);
      let selected=null,items=[];
      function describe(now) {
        const event=selected?.event;
        const text=event?WX_ICONS[event.id][0]+' · '+(kind==='lunar'?weatherClock(event.start,now):weatherDuration(event.start-now)+' 후'):(items.length?hint:'예정된 날씨 없음');
        if(detail.textContent!==text)detail.textContent=text;
      }
      function highlight(item) {
        selected?.node.classList.remove('wx-picked');selected=item;
        selected?.node.classList.add('wx-picked');describe(clock());
      }
      function eventLabel(event,now) {
        return WX_ICONS[event.id][0]+' · '+weatherClock(event.start,now);
      }
      function relabel(now) {
        for(const {node,event} of items)node.setAttribute('aria-label',eventLabel(event,now));
        describe(now);
      }
      function fill(events,now) {
        // Upcoming events normally shift by one. Keep the other buttons and images mounted.
        while(items.length && items[0].event.start!==events[0]?.start){
          const item=items.shift();
          if(item===selected)highlight(null);
          item.node.remove();
        }
        const added=document.createDocumentFragment();
        for(let i=items.length;i<events.length;i++){
          const event=events[i];
          const node=el('button',{type:'button',class:'wx-cell',ariaLabel:eventLabel(event,now)},weatherIcon(event.id));
          node.dataset.weather=event.id;node.dataset.start=event.start;
          const item={node,event};
          node.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')highlight(item);});
          node.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch' && selected===item)highlight(null);});
          node.addEventListener('focus',()=>highlight(item));
          node.addEventListener('blur',()=>{if(selected===item)highlight(null);});
          node.addEventListener('click',()=>highlight(item));
          items.push(item);added.append(node);
        }
        if(added.firstChild)grid.append(added);
        describe(now);
      }
      return {fill,describe,relabel};
    }
    const lunar=strip('다음 Dawn · Amber','lunar','시작 시각 · 한국 시간');
    const hydro=strip('눈 · 비 · 천둥','hydro','시작까지 남은 시간');
    root.append(el('small',{class:'wx-hint',text:'아이콘에 마우스를 올리거나 눌러 보세요.'}));
    forecastContent.replaceChildren(root);
    let timer=null,snapshot=null,last=0,heroId='',start=0;
    function tick() {
      clearTimeout(timer);timer=null;
      if(document.hidden || forecastPanel.hidden || !root.isConnected)return;
      if(forecastUI.catalog!==catalog){renderForecast();return;}
      const now=clock();
      if(!snapshot || now>=snapshot.next || now<last) {
        snapshot=forecast(now);
        lunar.fill(snapshot.moons,now);hydro.fill(snapshot.skies,now);
      }
      const {hero:event,active}=snapshot;
      const raw=game.root?.child?.data?.weather;
      const actual=typeof raw==='string'?raw:raw?.weatherId??raw?.id;
      const id=active && (actual==='Dawn'||actual==='AmberMoon')?actual:event.id;
      if(id!==heroId){
        heroId=id;hero.dataset.weather=id;ring.replaceChildren(weatherIcon(id));name.textContent=WX_ICONS[id][0];
      }
      const remaining=(active?event.end:event.start)-now;
      if(hero.dataset.active!==String(active)){
        hero.dataset.active=String(active);phase.textContent=active?'진행 중 · 종료까지':'시작까지';
      }
      const display=weatherDuration(remaining,true);
      if(time.textContent!==display)time.textContent=display;
      if(active)ring.style.setProperty('--wx-progress',(remaining/(event.end-event.start)*100).toFixed(2)+'%');
      const newDay=last!==0 && Math.floor((last+WX_KST)/WX_DAY)!==Math.floor((now+WX_KST)/WX_DAY);
      if(start!==event.start||newDay){
        start=event.start;when.textContent=weatherClock(start,now)+' 시작';
      }
      if(newDay){lunar.relabel(now);hydro.relabel(now);}
      hydro.describe(now);
      last=now;timer=setTimeout(tick,1000-now%1000+5);
    }
    forecastUI={catalog,dispose:()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick);}};
    document.addEventListener('visibilitychange',tick);
    tick();
  }
  function shopBadges(type,id) {
    const item=meta(type,id);
    if(type!=='Seed' && (type!=='Tool'||!item.grantedMutation&&!CLEANSER_GROUPS[id]))return [];
    const source=shopSources(catalog,type,id,item);
    return [...new Set(source.filter(v=>typeof v==='string'))].map(shop=>{
      const [name,color]=SHOP_BADGES[shop] || [shop+' Shop','#b4bdb8'];
      const node=el('span',{class:'seed-badge',text:name});node.style.setProperty('--badge',color);return node;
    });
  }
  // Keep item IDs out of the display cache. Actions always resolve the current inventory again.
  function inventoryOverview() {
    let inventory;try{inventory=game.data().inventory;}catch{}
    const result={ready:!!inventory,locksReady:Array.isArray(inventory?.favoritedItemIds),rows:[]};
    clearTimeout(preservationTimer);
    if(!inventory)return result;
    if(view==='locks'){
      result.rows=inventoryCropGroups(inventory,catalog).map(({id,items,locked,invalid,state})=>({id,count:items.length,locked,invalid,state}));
      return result;
    }
    const groups=new Map(),now=game.serverNow()??Date.now();
    let next=Infinity;
    for(const plant of pottedPlants(inventory)){
      const id=potGroup(plant.species,catalog);
      if(!groups.has(id))groups.set(id,{id,count:0,ready:0});
      const group=groups.get(id);group.count++;
      if(plantLocked(inventory,plant)||!Array.isArray(plant.slots))continue;
      for(const slot of plant.slots){
        if(!preservableFruit(slot,Infinity))continue;
        if(slot.endTime<=now)group.ready++;
        else next=Math.min(next,slot.endTime);
      }
    }
    // A fruit can ripen without a new inventory patch. Wake only at the next maturity.
    if(finite(next))preservationTimer=setTimeout(()=>{if(view==='preserve'&&!panel.hidden)refresh();},Math.min(2147483647,next-now+50));
    result.rows=journalOrder(catalog,'Produce',[...groups.keys()]).map(id=>groups.get(id));
    return result;
  }
  function renderInventoryLocks({ready,locksReady,rows:groups}) {
    content.append(el('p',{text:'인벤토리에 있는 작물만 표시합니다. 그림을 누르면 같은 종류를 모두 잠그거나 풉니다. 일부만 잠겨 있으면 모두 잠급니다.'}),el('small',{text:'🔒 모두 잠김 · 🔓 모두 해제 · 🔓/🔒 일부 잠김. 보관함·씨앗·펫에는 적용하지 않습니다.'}));
    const grid=el('div',{class:'lock-grid'});
    if(!ready)content.append(el('p',{text:'인벤토리 동기화 대기'}));
    else if(!groups.length)content.append(el('p',{text:'인벤토리에 작물이 없습니다.'}));
    for(const group of groups) {
      const name=title('Produce',group.id),state=group.state==='locked'?'🔒':group.state==='unlocked'?'🔓':'🔓/🔒';
      const control=button('',()=>void lockCropSpecies(group.id,group.state!=='locked'),'crop-lock');
      control.dataset.species=group.id;control.dataset.lock=group.state;control.disabled=!!running||group.invalid>0||!locksReady;
      control.setAttribute('aria-label',`${name} ${group.state==='locked'?'모두 잠금 해제':'모두 잠금'}`);
      const url=sprite('Produce',group.id);
      control.append(url?el('img',{src:url,alt:name,loading:'lazy',onerror:e=>e.target.hidden=true}):el('span',{text:'🌱'}),el('span',{class:'crop-name',text:name}),el('span',{text:state}),el('small',{text:`${group.locked}/${group.count}개 잠김`}));
      if(control.disabled)control.title=running?'작업 진행 중':group.invalid?'개별 아이템 ID 확인 필요':'잠금 정보 동기화 대기';
      grid.append(control);
    }
    content.append(grid);
  }
  function renderPreservation({ready:loaded,locksReady,rows}) {
    content.append(el('p',{text:'마을의 작물 보존소에서 그림을 누르면 해당 종류의 화분에 담긴 열매를 모두 보존합니다.'}),
      el('small',{text:'열매의 판매가만큼 코인이 듭니다. 잠긴 화분과 열매, 이미 보존된 열매, 성장 중인 열매는 제외합니다.'}));
    if(!loaded){content.append(el('p',{text:'인벤토리 동기화 대기'}));return;}
    if(!rows.length){content.append(el('p',{text:'인벤토리에 화분에 담긴 작물이 없습니다.'}));return;}
    if(!locksReady)content.append(el('p',{text:'잠금 정보 동기화 대기'}));
    const grid=el('div',{class:'lock-grid'});
    for(const {id,count,ready} of rows) {
      const name=title('Produce',id),url=sprite('Produce',id);
      const control=el('button',{type:'button',class:'crop-lock',ariaLabel:`${name} 종류 보존`,
        disabled:!!running||!ready||!locksReady,onclick:()=>preserveCrops(id)},
        url?el('img',{src:url,alt:'',loading:'lazy',onerror:e=>e.target.hidden=true}):el('span',{text:'🌱'}),
        el('span',{class:'crop-name',text:name}),el('small',{text:`화분 ${count}개`}),el('small',{text:`열매 ${ready}개 가능`}));
      control.dataset.species=id;grid.append(control);
    }
    content.append(grid);
  }
  async function lockCropSpecies(species,locked) {
    await run('lock',async job=>{
      const inventory=game.data().inventory;
      if(!Array.isArray(inventory.favoritedItemIds))throw Error('잠금 정보 동기화 대기');
      const ids=inventory.items.filter(i=>i?.itemType==='Produce'&&i.species===species).map(i=>i.id);
      if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('개별 작물 ID 확인 필요');
      let done=0;
      for(const id of ids) {
        checkJob(job);
        const inv=game.data().inventory,current=inv.items.find(i=>i?.id===id&&i.itemType==='Produce'&&i.species===species);
        if(!current||foodLocked(inv,current)===locked)continue;
        report(`${title('Produce',species)} ${locked?'잠금':'해제'} · ${done}/${ids.length}개 확인`);
        await game.command('ToggleLockItem',{itemId:id},next=>{
          const item=next.inventory.items.find(i=>i?.id===id&&i.itemType==='Produce'&&i.species===species);
          return !!item&&foodLocked(next.inventory,item)===locked;
        },12000,{stateConfirms:true});
        done++;
      }
      report(`${title('Produce',species)} ${locked?'잠금':'해제'} 완료 · ${done}개 변경 확인`);
    });
  }
  function monitorIcon(id,name=id) {
    const raw=CLEANSER_GROUPS[id]?meta('Tool',id).sprite:catalog.mutations?.[id]?.sprite;
    let url='';try{const value=new URL(raw);if(value.protocol==='https:'&&value.hostname==='mg-api.ariedam.fr')url=value.href;}catch{}
    return url?el('img',{src:url,alt:name,title:name,loading:'lazy',onerror:e=>e.target.replaceWith(el('span',{text:name,title:name}))}):el('span',{text:id==='missing'?'❌':id==='size100'?'📏':id==='CropCleanser'?'🫧':name,title:name});
  }
  let cropManagerUI=null;
  let cropPanelPosition=null;
  function openCropManager(toggle=false) {
    cropPanel.hidden=toggle?!cropPanel.hidden:false;
    if(!cropPanel.hidden){renderCropManager();placeWindow(cropPanel,cropPanelPosition);bringForward(cropPanel);}
  }
  function renderCropManager() {
    const options=settings.cropManager;
    if(!cropManagerUI?.root.isConnected) {
      const root=el('div',{class:'crop-manager'}),stats=el('div',{class:'crop-stats'}),total=el('div',{class:'crop-total'}),notice=el('div',{class:'crop-info'});
      const crops=el('details',{class:'shop-category',open:options.cropsOpen}),goals=el('details',{class:'shop-category',open:options.goalsOpen});
      const cropSummary=el('span',{text:'대상 작물'}),choices=el('div');
      const sortButtons=[['asc','오름차순'],['desc','내림차순']].map(([direction,label])=>[direction,button(label,()=>{
        settings.cropManager.sortDirection=direction;save();renderCropManager();
      })]);
      const bulk=el('div',{class:'pot-actions'},
        button('모두 선택',()=>{for(const id of cropManagerUI.availableIds)settings.cropManager.selected[id]=true;save();renderCropManager();}),
        button('모두 해제',()=>{settings.cropManager.selected={};save();renderCropManager();}));
      crops.append(el('summary',{},cropSummary),el('div',{class:'category-body'},
        el('div',{class:'pot-actions',role:'group',ariaLabel:'대상 작물 도감 순서'},sortButtons.map(([,control])=>control)),bulk,choices));
      goals.append(el('summary',{text:'완료 조건'}));
      for(const [key,details] of [['cropsOpen',crops],['goalsOpen',goals]])details.addEventListener('toggle',()=>{if(!details.isConnected)return;settings.cropManager[key]=details.open;save();placeWindow(cropPanel,cropPanelPosition);});
      const conditions=el('div',{class:'category-body'}),checks=new Map();
      const protection=switchFor(options.protectHarvest,value=>{
        settings.cropManager.protectHarvest=value;
        report(`수확 보호 ${value?'On':'Off'}`);
      },'미완료 열매 수확 보호');
      conditions.append(row('미완료 열매 수확 보호',protection,'대상 작물에 적용됩니다.'));
      const harvestPreserved=switchFor(options.harvestPreserved,value=>{
        settings.cropManager.harvestPreserved=value;
        report(`보존된 작물 수확 ${value?'On':'Off'}`);
      },'보존된 작물 수확');
      conditions.append(row('보존된 작물 수확',harvestPreserved,'끄면 대상 작물의 보존 열매는 직접 수확과 일괄 수확에서 제외됩니다.'));
      for(const [name,ids] of [['색 변이',['Rainbow','Gold']],['기상',['Thundercharged','Thunderstruck','Wet','Chilled','Frozen']],['달 변이',['Ambercharged','Ambershine','Dawncharged','Dawnlit']]]) {
        const group=el('div',{class:'goal-options'});
        for(const id of ids) {
          const label=FRUIT_MUTATION_NAMES[id],input=el('input',{type:'checkbox',ariaLabel:`${label} 완료 조건`,checked:options.conditions[id],onchange:e=>{settings.cropManager.conditions[id]=e.target.checked;save();renderCropManager();}});
          checks.set(id,input);group.append(el('label',{title:label},input,monitorIcon(id,label)));
        }
        conditions.append(el('div',{class:'goal-row'},el('small',{text:name}),group));
      }
      const sizeCheck=el('input',{type:'checkbox',checked:options.conditions.size100,ariaLabel:'크기 완료 조건',onchange:e=>{settings.cropManager.conditions.size100=e.target.checked;save();renderCropManager();}});
      checks.set('size100',sizeCheck);
      const size=el('input',{type:'number',min:50,max:100,step:1,value:options.minSize,ariaLabel:'완료 크기 기준',onchange:e=>{
        const value=e.target.valueAsNumber;if(Number.isInteger(value)&&value>=50&&value<=100){settings.cropManager.minSize=value;save();renderCropManager();}else{e.target.value=settings.cropManager.minSize;report('완료 크기는 50~100 정수로 입력하세요.');}
      }});
      conditions.append(el('div',{class:'goal-row'},el('small',{text:'크기'}),el('div',{class:'goal-options'},el('label',{},sizeCheck,monitorIcon('size100','크기')),size,'이상')),
        el('small',{text:'같은 줄은 하나만 충족해도 됩니다. 켜 둔 줄은 모두 충족해야 완료입니다. 선택된 목표가 모든 대상 열매에 적용되면 초록색으로 표시합니다.'}));goals.append(conditions);
      const harvest=button('완료 작물 모두 수확',harvestCompletedCrops,'primary');
      const stop=el('div',{class:'pot-actions',hidden:true},button('작물 수확 중지',stopCurrentJob,'crop-stop'));
      root.append(el('div',{class:'pot-actions'},harvest),stats,total,notice,crops,goals,
        el('small',{text:'❌ 조건 미달 · 🫧 강화로 해결할 수 없어 세정제가 필요한 열매(보존 열매 제외).'}),stop);
      cropContent.append(root);cropManagerUI={root,stats,total,notice,crops,goals,cropSummary,choices,sortButtons,checks,size,protection,harvestPreserved,harvest,stop,choiceSignature:'',resultSignature:''};
    }
    const ui=cropManagerUI;
    ui.harvest.disabled=!!running;
    ui.stop.hidden=running?.kind!=='cropHarvest';
    ui.protection.querySelector('input').checked=options.protectHarvest;
    ui.harvestPreserved.querySelector('input').checked=options.harvestPreserved;
    let data=null;try{data=game.data();}catch{}
    if(ui.availableRevision!==cropRevision || ui.availableCatalog!==catalog) {
      const available=new Set(Object.keys(catalog.plants || {}).filter(id=>catalog.plants[id]?.crop));
      for(const tile of Object.values(data?.garden?.tileObjects || {}))if(tile?.objectType==='plant'&&typeof tile.species==='string')available.add(tile.species);
      ui.availableIds=journalOrder(catalog,'Produce',[...available]);ui.availableRevision=cropRevision;ui.availableCatalog=catalog;
      ui.availableSignature=JSON.stringify(ui.availableIds.map(id=>[id,title('Produce',id),sprite('Produce',id)]));
    }
    const ids=ui.availableIds,signature=ui.availableSignature;
    // Keep selectors and focused number inputs intact when new garden data arrives.
    if(ui.choiceSignature!==signature || ui.sortDirection!==options.sortDirection) {
      ui.choiceSignature=signature;ui.sortDirection=options.sortDirection;ui.choices.replaceChildren();ui.cropChecks=new Map();
      for(const [direction,control] of ui.sortButtons) {
        const active=direction===options.sortDirection;
        control.classList.toggle('primary',active);control.setAttribute('aria-pressed',String(active));
      }
      const ordered=options.sortDirection==='desc'?[...ids].reverse():ids;
      for(const id of ordered) {
        const input=el('input',{type:'checkbox',checked:!!options.selected[id],ariaLabel:`${title('Produce',id)} 관리 대상`,onchange:e=>{settings.cropManager.selected[id]=e.target.checked;save();renderCropManager();}});ui.cropChecks.set(id,input);
        ui.choices.append(el('label',{class:'row pot-crop'},input,itemLabel('Produce',id,'')));
      }
    }
    for(const [id,input] of ui.cropChecks)input.checked=!!options.selected[id];
    const selectedCount=ids.filter(id=>options.selected[id]).length;
    ui.cropSummary.textContent=`대상 작물 · ${selectedCount}종`;
    const scanKey=JSON.stringify([cropRevision,!!data,options.selected,options.conditions,options.minSize]);
    if(ui.scanKey!==scanKey){ui.scanKey=scanKey;ui.snapshot=fruitMonitorSnapshot(data,options.selected,game.serverNow()??Date.now(),options.conditions,options.minSize);}
    const snapshot=ui.snapshot,c=snapshot.counts,plan=fruitMonitorCardPlan(options.conditions);
    const resultSignature=JSON.stringify([c,snapshot.ready,snapshot.unknownTiles,plan,options.conditions,options.minSize]);
    if(ui.resultSignature===resultSignature)return;ui.resultSignature=resultSignature;
    ui.total.replaceChildren(el('span',{text:'대상 열매'}),el('b',{text:snapshot.ready?`${c.total}개`:'—'}));
    ui.notice.textContent=!snapshot.ready?'밭 정보 동기화 대기':`${c.basic}개 완료 · 최상위 ${c.advanced}개 · 보존 ${c.preserved}개${c.unknown||snapshot.unknownTiles.length?` · 확인 필요 ${c.unknown}개 / ${snapshot.unknownTiles.length}칸`:''}`;
    const metric=(ids,count,label,status=false,selected=true)=>{
      const node=el('div',{class:`crop-metric ${fruitMetricState(snapshot,count,status,selected)}`,title:label,ariaLabel:`${label} ${count}개`},el('div',{class:'metric-icons'},ids.map(id=>monitorIcon(id,FRUIT_MUTATION_NAMES[id] || label))),el('b',{text:`${count}개`}),el('small',{text:label}));return node;
    };
    const lines=[];
    if(plan.color.length||plan.size) {
      const line=el('div',{class:'crop-metrics'});
      if(plan.color.length)line.append(metric(plan.color,c.colorSatisfied,'색 충족'),metric(['missing'],c.colorMissing,'색 미달',true));
      if(plan.size)line.append(metric(['size100'],c.sizeSatisfied,`크기 ${options.minSize} 이상`),metric(['missing'],c.sizeMissing,'크기 미달',true));
      line.style.gridTemplateColumns=`repeat(${line.childElementCount},minmax(0,1fr))`;lines.push(line);
    }
    for(const [ids,missing,cleanser,name] of [[plan.weather,c.thunderMissing,c.thunderCleanser,'기상'],[plan.lunar,c.lunarMissing,c.lunarCleanser,'달']]) {
      if(!ids.length)continue;
      const line=el('div',{class:'crop-metrics'});
      for(const id of ids)line.append(metric([id],c.mutationCounts[id],FRUIT_MUTATION_NAMES[id],false,!!options.conditions[id]));
      line.append(metric(['missing'],missing,`${name} 미달`,true),metric([name==='기상'?'HydroCleanser':'LunarCleanser'],cleanser,`${name} 세정 필요`,true));
      line.style.gridTemplateColumns=`repeat(${line.childElementCount===6?3:Math.min(4,line.childElementCount)},minmax(0,1fr))`;lines.push(line);
    }
    if(!lines.length)lines.push(el('p',{text:'완료 조건을 하나 이상 선택하세요.'}));ui.stats.replaceChildren(...lines);
  }
  function setLauncher(kind,visible) {
    if(kind==='forecast')settings.forecastIconVisible=visible;
    else settings.cropManager.iconVisible=visible;
    // With two optional icons, the one just enabled always belongs at the outer end.
    settings.forecastFirst=settings.forecastIconVisible&&(!settings.cropManager.iconVisible||kind==='crop');
    syncLaunchers();placeWindows();
  }

  function renderCleanse() {
    content.append(el('p',{text:'서 있는 작물에서 켜 둔 변이만 지웁니다. 메뉴의 지우기도 같은 설정을 사용합니다.'}),
      el('small',{text:'Frozen만 켜면 Frozen을 지우고 같은 열매의 Dawnlit은 남깁니다. 제외 버튼은 켜 둔 변이를 남기고 나머지 날씨 변이를 지웁니다. Gold와 Rainbow에는 영향이 없습니다.'}));
    const actions=el('div',{class:'pot-actions'},button('선택한 변이 지우기',()=>cleanseStanding('selected'),'primary'),button('선택 제외한 변이 지우기',()=>cleanseStanding('other')));
    for(const control of actions.querySelectorAll('button'))control.disabled=!!running;
    content.append(actions,el('small',{text:'기상 변이는 Hydro Cleanser, 달 변이는 Lunar Cleanser만 사용합니다. Crop Cleanser는 사용하지 않습니다. 같은 그룹에 남길 변이가 있거나 보존된 열매는 건너뜁니다. 전용 세정제가 부족하거나 잠겨 있으면 중지합니다.'}));
    for(const id of [...cleanserMutations(catalog)].reverse()) {
      const name=catalog.mutations?.[id]?.name || id;
      const toggle=switchFor(!!settings.cleanse.selected[id],on=>settings.cleanse.selected[id]=on,`${name} 변이 선택`);
      toggle.querySelector('input').disabled=!!running;
      content.append(row(name,toggle,cleanserGroup(id,catalog)==='Hydro'?'Hydro Cleanser':'Lunar Cleanser'));
    }
  }
  function renderDecorPickup() {
    let placed=[];
    try{placed=decorPickupTargets(game.data().garden);}catch{}
    const counts=new Map();
    for(const target of placed)counts.set(target.id,(counts.get(target.id)||0)+1);
    const popupAction=(label,mode,primary=false)=>{
      const control=button(label,()=>void pickupDecor(mode),primary?'primary':'');
      control.disabled=!!running;
      return control;
    };
    content.append(
      row('장식창고 자동 수납',switchFor(settings.decorPickup.autoStore,value=>{settings.decorPickup.autoStore=value;},'장식창고 자동 수납')),
      el('div',{class:'pot-actions'},popupAction('선택한 장식 회수','selected',true),popupAction('선택 제외하고 회수','other')),
      el('div',{class:'pot-actions'},popupAction('받침대 작물 모두 회수','crops')),
      el('small',{text:'상세 버튼은 내 정원 전체에 적용합니다. 받침대를 회수할 때 위에 놓인 작물부터 인벤토리로 옮깁니다.'})
    );
    const ids=journalOrder(catalog,'Decor',[...counts.keys(),...Object.keys(settings.decorPickup.selected).filter(id=>settings.decorPickup.selected[id])]);
    if(!ids.length)content.append(el('p',{text:'내 정원에 배치된 장식이 없습니다.'}));
    for(const id of ids) {
      const input=el('input',{type:'checkbox',ariaLabel:`${title('Decor',id)} 회수 선택`,checked:settings.decorPickup.selected[id]===true,disabled:!!running,onchange:event=>{
        if(event.target.checked)settings.decorPickup.selected[id]=true;
        else delete settings.decorPickup.selected[id];
        save();
      }});
      content.append(el('label',{class:'row pot-crop'},input,itemLabel('Decor',id,`배치 ${counts.get(id)||0}개`)));
    }
  }
  function renderPot() {
    let data=null;try{data=game.data();}catch{}
    content.append(el('small',{text:'아래 버튼은 알 심기·부화처럼 내 밭을 지그재그 순서로 처리합니다. 서 있는 위치와 관계없이 실행할 수 있습니다. 메뉴의 담기 버튼은 서 있는 칸만 처리합니다.'}));
    const direction=select(settings.eggs.direction,['좌','우'].map(x=>[x,x]),v=>{settings.eggs.direction=v;refresh();},'화분 담기 시작 방향');
    direction.disabled=!!running;
    content.append(row('시작 방향',direction,'알 심기·부화와 같은 방향 설정'));
    const actions=el('div',{class:'pot-actions'},button('선택한 작물 담기',()=>potSelection('selected'),'primary'),button('선택 외 작물 담기',()=>potSelection('other')));
    for(const control of actions.querySelectorAll('button'))control.disabled=!!running;
    content.append(actions,el('small',{text:`인벤토리 화분 ${data?planterCount(data):'—'}개 · 작물 1칸당 화분 1개 사용`}),
      el('small',{text:'Patch는 일반·희귀 작물이 섞여 있어도 통째로 담습니다. Clover(네잎클로버 포함)·Foxfire(Witchfire 포함)처럼 묶어서 선택합니다.'}));
    const groups=journalPlants(catalog).slice().reverse(),counts=new Map();
    for(const tile of Object.values(data?.garden?.tileObjects || {}))if(isPotPlant(tile)){
      const group=potGroup(tile.species,catalog);
      counts.set(group,(counts.get(group)||0)+1);
    }
    if(!groups.length)content.append(el('p',{text:'저널 작물 목록을 불러오는 중입니다.'}));
    for(const {id,entry,aliases} of groups) {
      const count=counts.get(id)||0;
      const label=el('label',{class:'row pot-crop'}),input=el('input',{type:'checkbox',ariaLabel:`${entry.name || id} 담기 선택`,checked:[id,...aliases].some(s=>settings.pots.selected[s]),onchange:e=>{for(const alias of aliases)delete settings.pots.selected[alias];settings.pots.selected[id]=e.target.checked;save();}});
      input.disabled=!!running;
      const extra=aliases.length?` · ${aliases.map(s=>catalog.plants[s].name || s).join(', ')} 포함`:'';
      label.append(input,itemLabel('Produce',id,`내 밭 ${count}칸${entry.plant.slotCapacity>0?' · Patch 전체':''}${extra}`));content.append(label);
    }
  }
  function shopBulkControls(type,group,summaryCount) {
    const section=SHOP_CATEGORIES[type],{all,grades,shops}=shopBulkGroups(catalog,group);
    const inputs=new Map(),controls=[];
    const root=el('div',{class:'shop-bulk'});
    function sync() {
      let selected=0;
      for(const input of inputs.values())if(input.checked)selected++;
      summaryCount.textContent=`선택 ${selected} / ${group.length}`;
      for(const {control,ids,label} of controls) {
        const count=ids.reduce((n,id)=>n+Number(inputs.get(id).checked),0);
        const full=count>0 && count===ids.length;
        control.setAttribute('aria-pressed',full?'true':count?'mixed':'false');
        control.title=ids.length?`${section} · ${label} ${count}/${ids.length} · 모두 ${full?'끄기':'켜기'}`:`${section} · ${label} 상품 없음`;
      }
    }
    function choice(label,ids) {
      const control=button(label,()=>{
        const on=!ids.every(id=>inputs.get(id).checked);
        for(const id of ids) {
          settings.buy[`${type}:${id}`]=on;
          inputs.get(id).checked=on;
        }
        save();sync();
      },'shop-choice');
      control.disabled=!ids.length;control.dataset.group=label;
      control.setAttribute('aria-label',`${section} ${label}`);
      controls.push({control,ids,label});return control;
    }
    const heading=el('div',{class:'shop-bulk-title'},el('strong',{text:section+' 일괄 선택'}),choice('전체',all));
    root.append(heading);
    for(const [name,buckets] of [['등급 · 일반 상점',grades],['상점',shops]]) {
      if(!buckets.length && !buckets.size)continue;
      const grid=el('div',{class:'shop-choices'});
      for(const [label,ids] of buckets)grid.append(choice(label,ids));
      root.append(el('small',{text:name}),grid);
    }
    if(all.length<group.length)root.append(el('small',{text:'가격 미확인·크레딧 전용 품목은 일괄 선택에서 제외됩니다.'}));
    return {root,inputs,sync};
  }
  function renderBuy() {
    content.append(row('입고 시 구매',switchFor(settings.autoBuy,setAutoBuy,'입고 시 구매'),'신규 품목은 기본 On · 품목 사이 1~3초'),
      row('보관함 자동 이동',switchFor(settings.autoStore,v=>settings.autoStore=v,'보관함 자동 이동'),'이 스크립트로 구매한 수량만 이동합니다.'));
    const rows=shopRows(),entries=new Map(),availability=new Map(),inventoryCounts=new Map(),storedCounts=new Map();
    for(const r of rows){
      const key=choiceKey(r.item);
      availability.set(key,(availability.get(key)||0)+r.available);
    }
    let inventory;try{inventory=game.data().inventory;}catch{}
    const addCounts=(items,map)=>{for(const item of items || [])if(FIELDS[item?.itemType]){const key=choiceKey(item);map.set(key,(map.get(key)||0)+quantity(item));}};
    addCounts(inventory?.items,inventoryCounts);
    for(const storage of inventory?.storages || []) {
      // Some older storage entries omit itemType; infer it only for known stores.
      const type=Object.keys(STORAGE_FOR).find(type=>STORAGE_FOR[type]===(storage.decorId || storage.id));
      addCounts(storageItems(storage).map(item=>item&&!item.itemType&&type?{...item,itemType:type}:item),storedCounts);
    }
    for (const [type,source] of [['Seed',catalog.plants],['Egg',catalog.eggs],['Tool',catalog.items],['Decor',catalog.decor]]) {
      for (const id of Object.keys(source || {})) {
        const entry=meta(type,id);
        if (entry.eligibleShops?.length===0 && entry.coinPrice===0 && !entry.dustPrice)continue;
        if (finite(entry.coinPrice) || finite(entry.dustPrice)) entries.set(`${type}:${id}`,{type,id});
      }
    }
    for (const r of rows) entries.set(choiceKey(r.item),{type:r.item.itemType,id:r.id,live:r});
    for (const key of Object.keys(settings.buy)) {
      const [type,id]=key.split(':'); if (own(FIELDS,type) && id && !entries.has(key)) entries.set(key,{type,id});
    }
    for (const [type,section] of Object.entries(SHOP_CATEGORIES)) {
      const byId=new Map([...entries.values()].filter(e=>e.type===type).map(e=>[e.id,e]));
      const group=journalOrder(catalog,type,byId.keys(),true).map(id=>({...byId.get(id),entry:meta(type,id)}));
      if (!group.length) continue;
      const category=el('details',{ class:'shop-category',open:!settings.collapsedShops.includes(type) });
      category.dataset.category=type;
      const selected=group.filter(({id})=>buyEnabled(settings,type,id)).length;
      const summaryCount=el('small',{text:`선택 ${selected} / ${group.length}`});
      category.append(el('summary',{},el('span',{text:section}),summaryCount));
      category.addEventListener('toggle',()=>{
        // Ignore delayed toggle events from nodes replaced during a page change.
        if(!category.isConnected)return;
        if(category.open && category.childElementCount===1)fillCategory();
        if(settings.collapsedShops.includes(type)===(!category.open))return;
        settings.collapsedShops=settings.collapsedShops.filter(value=>value!==type);
        if(!category.open)settings.collapsedShops.push(type);
        save();placePanel();
      });
      if(category.open)fillCategory();
      content.append(category);
      function fillCategory() {
        const bulk=shopBulkControls(type,group,summaryCount);
        const categoryBody=el('div',{class:'category-body'},bulk.root);category.append(categoryBody);
        const shopKey=({Seed:'seed',Egg:'egg',Tool:'tool',Decor:'decor'})[type];
        const nextAt=Date.parse(liveInfo[shopKey]?.nextRestockAt);
        if(Number.isFinite(nextAt))categoryBody.append(el('small',{text:`다음 갱신 ${new Date(nextAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}${nextAt<Date.now()?' · 서버 갱신 확인 대기':''}`}));
        for (const {id,entry} of group) {
          const key=`${type}:${id}`,available=availability.get(key)||0;
          const checkOutside=type==='Decor' && entry.isOneTimePurchase || type==='Tool' && (entry.joinsToolRingOnAcquire || id==='Camera' || id==='Shovel');
          const outside=inventory && checkOutside?acquiredOutsideBag({inventory},{itemType:type,[FIELDS[type]]:id},entry):0;
          const held=inventory?(inventoryCounts.get(key)||0)+(storedCounts.get(key)||0)+outside:'—';
          const breakdown=inventory?`인벤토리 ${inventoryCounts.get(key)||0} · 보관함 ${storedCounts.get(key)||0}${outside?` · ${type==='Tool'?'도구 고리':'설치됨'} ${outside}`:''}`:'';
          const label=itemLabel(type,id,`재고 ${available} · 보유 ${held}`);label.title=breakdown;
          const toggle=switchFor(buyEnabled(settings,type,id),v=>{
            settings.buy[key]=v;bulk.sync();
          },`${title(type,id)} 구매`);
          bulk.inputs.set(id,toggle.querySelector('input'));
          categoryBody.append(el('div',{class:'row'},label,toggle));
        }
        bulk.sync();
      }
    }
    if (!entries.size) content.append(el('p',{text:'품목 목록을 불러오는 중입니다.'}));
    content.append(el('h3',{text:'구매 결과 알림'}),row('Discord 웹후크',switchFor(settings.webhook.enabled,v=>settings.webhook.enabled=v,'구매 결과 웹후크')),
      el('input',{type:'password',placeholder:'https://discord.com/api/webhooks/…',value:settings.webhook.url,ariaLabel:'웹후크 주소',onchange:e=>{
        try { const value=e.target.value.trim(); if(value) webhookURL(value); settings.webhook.url=value;save();report('웹후크 주소 저장됨'); }
        catch(error){report(error.message);e.target.value=settings.webhook.url;}
      }}));
  }
  let dragEgg='';
  function moveEgg(id,before) {
    if(id===before)return;
    const order=settings.eggs.order.filter(x=>x!==id),index=order.indexOf(before);
    if(index<0)return; order.splice(index,0,id);settings.eggs.order=order;dragEgg='';save();refresh(true);
  }
  function renderPlant() {
    syncEggs();
    content.append(row('알 심기',button('심기',()=>void run('plant',plant),'primary'),'위쪽 알부터 소진 · 심기·부화는 지그재그 순서'),
      row('시작 방향',select(settings.eggs.direction,['좌','우'].map(x=>[x,x]),v=>{settings.eggs.direction=v;refresh();},'밭 시작 방향')));
    let data;try{data=game.data();}catch{}
    for (const [index,id] of settings.eggs.order.entries()) {
      const r=el('div',{class:'row egg-row',draggable:true,ondragstart:e=>{dragEgg=id;e.dataTransfer.setData('text/plain',id);},ondragend:()=>{dragEgg='';},ondragover:e=>e.preventDefault(),ondrop:e=>{e.preventDefault();const from=dragEgg;dragEgg='';if(from)moveEgg(from,id);}},
        el('span',{text:'⠿',class:'grip'}),itemLabel('Egg',id,`${index+1}순위 · 보유 ${data?countEgg(data,id):'—'}개`),
        el('div',{class:'arrows'},button('↑',()=>{if(index>0)moveEgg(id,settings.eggs.order[index-1]);}),button('↓',()=>{if(index<settings.eggs.order.length-1)moveEgg(settings.eggs.order[index+1],id);})),
        switchFor(!!settings.eggs.enabled[id],v=>settings.eggs.enabled[id]=v,`${title('Egg',id)} 심기`));
      content.append(r);
    }
  }
  function renderHatch() {
    const all=button('모두 부화',hatchAll,'primary');all.disabled=!!running;
    content.append(el('p',{text:'한 번 누르면 현재 부화 가능한 알을 끝까지 부화합니다. 인벤토리가 가득 차거나 중지를 누르면 멈춥니다.'}),all);
    let tiles={};try{tiles=garden(game.data());}catch{}
    const ids=journalOrder(catalog,'Egg',[...Object.keys(catalog.eggs||{}),...Object.values(tiles).filter(t=>t?.eggId).map(t=>t.eggId)],true);
    for (const id of ids) {
      const eggs=Object.values(tiles).filter(t=>t?.eggId===id),ready=eggs.filter(t=>readyEgg(t,game.serverNow()??Date.now())).length;
      const b=button('부화',()=>void hatch(id),'pill');b.disabled=ready===0||!!running;
      content.append(el('div',{class:'row'},itemLabel('Egg',id,`부화 가능 ${ready} / 심어진 알 ${eggs.length}`),b));
    }
  }
  function renderSell() {
    content.append(el('p',{text:'인벤토리의 잠금 해제된 펫만 판매합니다. 켜진 보호 조건 중 하나라도 맞으면 제외합니다.'}));
    for(const [key,label] of [['gold','Gold 보호'],['rainbow','Rainbow 보호'],['str','최대 STR 보호']]) content.append(row(label,switchFor(settings.protect[key],v=>{settings.protect[key]=v;refresh();},label)));
    content.append(row('최대 STR 기준',el('input',{type:'number',min:0,max:1000000,step:1,value:settings.protect.threshold,disabled:!settings.protect.str,ariaLabel:'보호할 최대 STR 이상',onchange:e=>{
      const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=1000000){settings.protect.threshold=n;save();refresh();}else{e.target.value=settings.protect.threshold;report('STR은 0 이상 정수로 입력하세요.');}
    }}),'입력한 값 이상인 펫을 보호합니다.'));
    let inventory;try{inventory=game.data().inventory;}catch{}
    const pets=(inventory?.items||[]).filter(p=>p?.itemType==='Pet');
    const eligible=pets.filter(p=>!saleReason(p,inventory,settings.protect,catalog));
    content.append(el('div',{class:'summary',text:`인벤토리 ${pets.length}마리 · 판매 대상 ${eligible.length}마리`}),button('펫 판매',()=>void sell(),'primary'),el('small',{text:'판매 대상에 Rainbow가 있으면 실행 전에 한 번 확인합니다.'}));
  }
  const growthTargets=new Map();
  function renderGrowth() {
    let data;
    try{data=game.data();}catch(error){content.append(el('p',{text:error.message}));return;}
    const {count,reason}=xpSupply(data),amount=catalog.items?.XPPotion?.xpAmount;
    content.append(el('div',{class:'row'},itemLabel('Tool','XPPotion',finite(amount)?`1개당 ${amount.toLocaleString('ko-KR')} XP`:'경험치 정보 확인 대기'),el('strong',{text:`보유 ${count}개`})),
      el('small',{text:'사용 중인 펫의 기본 STR을 선택하세요. 한 병으로 목표를 넘을 수 있습니다. 잠긴 포션과 보관함은 사용하지 않습니다.'}));
    if(reason)content.append(el('p',{text:reason}));
    const slots=Array.isArray(data.petSlots)?data.petSlots.slice(0,3):[];
    if(!slots.some(Boolean))content.append(el('p',{text:'현재 사용 중인 펫이 없습니다.'}));
    slots.forEach((pet,index)=>{
      if(!pet)return;
      const stats=petGrowth(pet,catalog),name=`${index+1}번 · ${pet.name || title('Pet',pet.petSpecies)}`;
      if(!stats || !pet.id || !finite(amount) || amount<=0){content.append(row(name,'성장 정보 확인 대기'));return;}
      const {level,max}=stats;
      const info=itemLabel('Pet',pet.petSpecies,`${name} · STR ${level} / ${max}`);
      if(level>=max){content.append(el('div',{class:'row'},info,el('strong',{text:'성장 완료'})));return;}
      const target=growthTargets.get(pet.id),options=[['','목표 STR']];
      for(let n=max;n>level;n--)options.push([String(n),String(n)+(n===max?' (최대)':'')]);
      const picker=select(target>level?String(target):'',options,value=>{
        if(value)growthTargets.set(pet.id,Number(value));else growthTargets.delete(pet.id);
        refresh(true);
      },name+' 목표 STR');
      picker.options[0].hidden=true;
      picker.disabled=!!running;
      const plan=growthPlan(pet,catalog,target);
      // PartialState patches can mutate the displayed slot in place before a click.
      const displayed={id:pet.id,petSpecies:pet.petSpecies,targetScale:pet.targetScale};
      const action=button('성장',()=>growPet(displayed,target,plan),'primary');
      action.disabled=!!running || !!reason || !plan?.count;
      const note=plan?.count?`예상 ${plan.count}개 → STR ${plan.result}${plan.count>count?' · 보유량까지만 사용':''}`:'';
      content.append(el('div',{class:'row'},info,picker,action));
      if(note)content.append(el('small',{text:note}));
    });
  }
  function renderFeed() {
    content.append(row('펫 먹이',switchFor(settings.autoFeed,setAutoFeed,'펫 먹이 자동 지급'),'사용 중인 펫 · 배고픔 5% 미만'),
      row('잠긴 포션 사용',switchFor(settings.feed.allowLockedPotions,v=>{settings.feed.allowLockedPotions=v;observeFeed();},'잠긴 포션 사용'),'Off이면 잠긴 Hunger Potion은 사용하지 않습니다.'),
      row('잠긴 작물 사용',switchFor(settings.feed.allowLockedCrops,v=>{settings.feed.allowLockedCrops=v;observeFeed();},'잠긴 작물 사용'),'Off이면 잠긴 작물은 먹이로 사용하지 않습니다.'),
      el('small',{text:'알림 후 1~5초 대기 · 여러 펫은 2초 간격 · 일반 먹이 우선, 허용한 포션만 사용'}),
      el('small',{text:'인벤토리의 먹이만 사용합니다. 보관함에서 꺼내지 않습니다. 허용한 잠긴 먹이는 사용 직전에 잠금을 풀고, 남아 있으면 다시 잠급니다.'}));
    const bulk=el('div',{class:'feed-bulk'});
    for(const [type,label] of [['potion','Hunger Potion'],['produce','작물 먹이']]) {
      const state=feedBulkState(settings,catalog,type),text=state==='mixed'?`${label} 개별 적용`:`모든 ${label} ${state==='off'?'꺼짐':'켜짐'}`;
      const control=button(text,()=>{
        const on=feedBulkState(settings,catalog,type)!=='on';setFeedChoices(settings,catalog,type,on);save();observeFeed();refresh(true);
        report(`${label} 펫별 선택을 모두 ${on?'켰습니다.':'껐습니다.'}`);
      });
      control.dataset.feedBulk=type;control.disabled=state==='empty';bulk.append(control);
    }
    content.append(bulk,el('small',{text:'버튼은 모든 펫의 먹이 선택을 변경합니다. 개별 적용에서 누르면 모두 켜집니다. 잠긴 먹이를 쓸지는 위의 포션·작물 설정을 각각 따릅니다.'}));
    const byEgg=new Map(petFoodGroups(catalog).map(group=>[group.id,group]));
    const groups=journalOrder(catalog,'Egg',byEgg.keys(),true).map(id=>byEgg.get(id));
    if(!groups.length)content.append(el('p',{text:'동물과 먹이 정보를 불러오는 중입니다.'}));
    function folded(key,id,label,className) {
      const details=el('details',{class:className,open:settings.feed[key].includes(id)});
      details.append(el('summary',{},label));
      details.addEventListener('toggle',()=>{
        if(!details.isConnected)return;
        settings.feed[key]=settings.feed[key].filter(v=>v!==id);if(details.open)settings.feed[key].push(id);save();placePanel();
      });
      return details;
    }
    for(const group of groups) {
      const egg=folded('openEggs',group.id,el('span',{text:group.id==='Other'?'기타 동물':title('Egg',group.id)}),'shop-category feed-egg');
      egg.dataset.egg=group.id;
      const body=el('div',{class:'category-body'});egg.append(body);
      for(const {species,probability} of group.pets) {
        const animal=folded('openPets',`${group.id}:${species}`,itemLabel('Pet',species,probability===null?'알 정보 없음':`등장 확률 ${Number(probability.toFixed(2))}%`),'feed-pet');
        animal.dataset.species=species;
        const diet=journalOrder(catalog,'Produce',catalog.pets?.[species]?.diet || [],true);
        for(const [type,id] of [...diet.map(id=>['Produce',id]),['Tool','ReplenishPotion']]) {
          const key=foodKey(species,type,id);
          const toggle=switchFor(foodAllowed(settings,species,type,id),v=>{
            settings.feed.allowed[key]=v;observeFeed();syncFeedBulk();
          },`${title('Pet',species)} · ${title(type,id)} 먹이`);
          animal.append(el('div',{class:'row'},itemLabel(type,id,''),toggle));
        }
        body.append(animal);
      }
      content.append(egg);
    }
    content.append(el('h3',{text:'Discord 웹후크'}),row('먹이 알림',switchFor(settings.feed.webhook.enabled,v=>settings.feed.webhook.enabled=v,'펫 먹이 웹후크'),'배고픔·급식 완료·급식 중단 알림'),
      el('input',{type:'password',placeholder:'https://discord.com/api/webhooks/…',value:settings.feed.webhook.url,ariaLabel:'펫 먹이 웹후크 주소',onchange:e=>{
        try{const value=e.target.value.trim();if(value)webhookURL(value);settings.feed.webhook.url=value;save();report('펫 먹이 웹후크 주소 저장됨');}
        catch(error){report(error.message);e.target.value=settings.feed.webhook.url;}
      }}));
  }
  function syncFeedBulk() {
    for(const button of content.querySelectorAll('button[data-feed-bulk]')) {
      const type=button.dataset.feedBulk,label=type==='potion'?'Hunger Potion':'작물 먹이',state=feedBulkState(settings,catalog,type);
      button.textContent=state==='mixed'?`${label} 개별 적용`:`모든 ${label} ${state==='off'?'꺼짐':'켜짐'}`;button.disabled=state==='empty';
    }
  }
  const SHORTCUT_NAMES={sell:'펫 판매',cropSell:'작물 판매'};
  const KEY_NAMES={Minus:'-',Equal:'=',Backquote:'`',BracketLeft:'[',BracketRight:']',Backslash:'\\',
    Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Space:'Space'};
  const shortcutText=key=>key?key.split('+').map(code=>KEY_NAMES[code]||code.replace(/^(Key|Digit)/,'').replace(/^Numpad/,'Num ')).join(' + '):'미지정';
  const shortcutOwner=()=>game.root && (accountKey(game.root,game.selfId)||game.selfId);
  const shortcutKey=e=>[e.ctrlKey&&'Ctrl',e.altKey&&'Alt',e.shiftKey&&'Shift',e.metaKey&&'Meta',e.code].filter(Boolean).join('+');
  let keyUI=null,capture=null;
  function cancelHotkey(){
    if(!capture)return;
    const {button:control,key}=capture;capture=null;
    control.classList.remove('listening');control.textContent=shortcutText(key);
    control.setAttribute('aria-pressed','false');
  }
  function setHotkey(row,key){
    if(!row.button.isConnected||panel.hidden||row.accountId!==shortcutOwner())return cancelHotkey();
    const {accountId,action,name}=row;
    const conflict=key&&keyUI.rows.find(other=>other!==row&&other.key===key);
    if(conflict){report(`${shortcutText(key)} · ${conflict.name}에 지정된 키입니다. 다른 키를 눌러 주세요.`);return;}
    const next=settings.hotkeys.filter(b=>b.accountId!==accountId||b.action!==action);
    if(key)next.push({accountId,action,key});
    if(next.length>500){report('저장한 단축키가 너무 많습니다. 사용하지 않는 키를 해제하세요.');return;}
    cancelHotkey();settings.hotkeys=next;save();row.key=key;
    paintHotkey(row);row.button.blur();
    report(`${name} · ${key?shortcutText(key)+' 지정':'단축키 해제'}`);
  }
  function paintHotkey(row){
    row.button.textContent=shortcutText(row.key);
    row.button.classList.toggle('assigned',!!row.key);row.clear.hidden=!row.key;
  }
  function shortcutRow(accountId,action,name,key='',unavailable=false){
    const bind=button('',()=>{
      if(capture===row){cancelHotkey();return;}
      cancelHotkey();capture=row;bind.focus({preventScroll:true});
      bind.classList.add('listening');bind.textContent='키를 누르세요';
      bind.setAttribute('aria-pressed','true');
    },'key-bind');
    const clear=button('×',()=>setHotkey(row,''),'key-clear');
    const row={accountId,action,name,key,button:bind,clear};
    bind.disabled=!accountId||unavailable;
    bind.setAttribute('aria-label',name+' 단축키 지정');bind.setAttribute('aria-pressed','false');
    clear.setAttribute('aria-label',name+' 단축키 해제');clear.title='단축키 해제';
    bind.addEventListener('blur',()=>{if(capture===row)cancelHotkey();});
    paintHotkey(row);keyUI.rows.push(row);
    return el('div',{class:'key-row'},el('span',{text:name,title:name}),bind,el('div',{class:'key-end'},clear));
  }
  function syncHotkeys(){
    if(!keyUI?.root.isConnected)return;
    keyUI.revision=teamRevision;
    const accountId=shortcutOwner(),teams=teamSnapshot();
    const names=teams?.map(t=>['team:'+t.id,(t.manual?'직접 등록 · ':'')+(t.name?.trim?.()||t.id)]);
    const signature=JSON.stringify([accountId,names]);
    if(signature===keyUI.signature)return;
    cancelHotkey();keyUI.signature=signature;keyUI.rows=[];
    const saved=new Map(settings.hotkeys.filter(b=>b.accountId===accountId).map(b=>[b.action,b.key]));
    const list=new Map(names);
    const rows=Array.from(list,([action,name])=>shortcutRow(accountId,action,name,saved.get(action)));
    keyUI.count.textContent=teams===null?'동기화 중':list.size+'개';
    if(!rows.length)rows.push(el('small',{class:'key-empty',text:teams===null?'게임 펫 팀 동기화 대기':'게임에서 펫 팀을 만들면 여기에 표시됩니다.'}));
    for(const [action,key] of saved)if(action.startsWith('team:')&&!list.has(action))
      rows.push(shortcutRow(accountId,action,'팀 확인 필요',key,true));
    keyUI.teams.replaceChildren(...rows);
    keyUI.sales.replaceChildren(...Object.entries(SHORTCUT_NAMES).map(([action,name])=>shortcutRow(accountId,action,name,saved.get(action))));
  }
  function renderHotkeys(){
    cancelHotkey();
    const root=el('div',{class:'hotkeys'}),count=el('small'),teams=el('div',{class:'category-body'}),sales=el('div',{class:'category-body'});
    const section=(label,body,info)=>el('details',{class:'shop-category',open:true},el('summary',{},label,info),body);
    root.append(el('small',{class:'key-tip',text:'미지정 또는 지정된 키를 누른 뒤 사용할 키를 입력하세요. Ctrl·Alt·Shift 조합도 가능합니다.'}),
      section('펫 팀',teams,count),section('판매',sales,el('small',{text:'기존 보호 조건 적용'})),
      el('small',{class:'key-help',text:'Esc로 취소 · ×로 해제'}),el('small',{text:'판매 키는 판매 버튼과 같이 즉시 실행됩니다.'}));
    content.append(root);keyUI={root,count,teams,sales};syncHotkeys();
  }
  function runShortcut(action){
    if(running){report('진행 중인 작업이 끝난 뒤 실행하세요.');return;}
    if(action==='sell'){void sell();return;}
    if(action==='cropSell'){sellCrops();return;}
    const id=action.slice(5);
    void run('team',async job=>{
      if(!game.data().petTeams?.some?.(team=>team?.id===id))await nativeGameTeams.connect();
      const team=await applyTeam(id,job);
      report('펫 팀 적용 완료 · '+(team.name||id));
    });
  }
  const consumedKeys=new Set();
  // Binding edits and imports replace the array. Unbound keys never need a team or account lookup.
  let indexedBindings;
  const shortcutsByKey=new Map();
  function findShortcut(event){
    if(indexedBindings!==settings.hotkeys){
      shortcutsByKey.clear();indexedBindings=settings.hotkeys;
      for(const b of indexedBindings){
        if(!shortcutsByKey.has(b.key))shortcutsByKey.set(b.key,new Map());
        shortcutsByKey.get(b.key).set(b.accountId,b);
      }
    }
    return shortcutsByKey.get(shortcutKey(event))?.get(shortcutOwner());
  }
  function handleKeys(event){
    const down=event.type==='keydown',code=event.code;
    if(consumedKeys.has(code)){
      if(event.type==='keyup')consumedKeys.delete(code);
      event.stopImmediatePropagation();event.preventDefault();return;
    }
    // Shield shadow inputs before the game's number-row and movement listeners.
    // Leave native editing, IME composition, Tab and clipboard defaults intact.
    const inside=event.target===shadow?.host||event.target?.id==='snail-with-skins';
    if(!inside&&!capture&&(!down||!settings.hotkeys.length||!KEY_CODE.test(code)))return;
    const target=event.composedPath()[0];
    if(target?.isContentEditable||target?.closest?.('input,textarea,select,[role="textbox"],[role="combobox"]')){
      if(inside)event.stopImmediatePropagation();
      return;
    }
    if(!down||!event.isTrusted||event.isComposing||document.hidden)return;
    if(capture){
      if(!capture.button.isConnected||panel.hidden||shadow.activeElement!==capture.button){cancelHotkey();return;}
      event.stopImmediatePropagation();event.preventDefault();
      if(event.repeat||/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(code))return;
      if(code)consumedKeys.add(code);
      if(code==='Escape'){cancelHotkey();return;}
      if(!KEY_CODE.test(code)){report('다른 키를 눌러 주세요. Esc로 취소할 수 있습니다.');return;}
      setHotkey(capture,shortcutKey(event));return;
    }
    if(!game.root||!settings.hotkeys.length||event.defaultPrevented||
       (['Space','Enter','NumpadEnter'].includes(code)&&target?.closest?.('button,a,summary,[role="button"]')))return;
    const binding=findShortcut(event);
    if(!binding||shadow?.querySelector('.overlay')||target?.closest?.('dialog,[role="dialog"]'))return;
    event.preventDefault();event.stopImmediatePropagation();consumedKeys.add(code);
    if(!event.repeat)runShortcut(binding.action);
  }
  for(const type of ['keydown','keypress','keyup'])page.addEventListener(type,handleKeys,true);
  page.addEventListener('blur',()=>{cancelHotkey();consumedKeys.clear();});
  function teamSnapshot() {
    if(game.socket && game.socket.readyState!==1)return null;
    const native=nativeGameTeams.read(game.selfId,game.root);
    const wire=nativeTeams(mySlot(game.root,game.selfId)?.data),accountId=accountKey(game.root,game.selfId);
    const registered=settings.registeredTeams.filter(t=>accountId && t.accountId===accountId).map(t=>({...t,manual:true}));
    if(native===null && wire===null && !registered.length)return null;
    // An empty/unavailable reader must not hide another source's confirmed teams.
    const merged=new Map(registered.map(t=>[t.id,t]));
    for(const t of [...(wire || []),...(native || [])])merged.set(t.id,t);
    return [...merged.values()];
  }
  async function refreshNativeTeams() {
    await nativeGameTeams.connect();
    if(view==='settings')report(syncTeamControls());
    if(view==='hotkeys'&&!panel.hidden)syncHotkeys();
  }
  function teamOptions(key,teams) {
    const options=(teams || []).map(t=>[t.id,`${t.manual?'직접 등록 · ':''}${typeof t.name==='string' && t.name.trim()?t.name:t.id}`]);
    const opts=key==='restore'?[['current','현재 프리셋'],...options]:[['',key==='cropSell'?'팀 선택':key==='cropHarvest'?'현재 팀 사용':'변경 안 함'],...options];
    if(settings.teams[key]&&!opts.some(([id])=>id===settings.teams[key]))opts.push([settings.teams[key],teams===null?'팀 목록 확인 대기':'선택한 팀 확인 필요']);
    return opts;
  }
  function syncTeamControls() {
    const teams=teamSnapshot();
    for(const node of content.querySelectorAll('select[data-preset]')) {
      const key=node.dataset.preset,opts=teamOptions(key,teams),signature=JSON.stringify(opts);
      if(node.dataset.options!==signature) {
        node.replaceChildren(...opts.map(([value,text])=>el('option',{value,text})));
        node.dataset.options=signature;node.value=settings.teams[key];
      }
    }
    const missing=teams!==null && Object.entries(settings.teams).some(([key,id])=>id && !(key==='restore' && id==='current') && !teams.some(t=>t.id===id));
    const manualCount=teams?.filter(t=>t.manual).length || 0,nativeCount=(teams?.length || 0)-manualCount;
    const text=teams===null?'게임 펫 팀 동기화 대기':`게임 펫 팀 ${nativeCount}개${manualCount?` · 직접 등록 ${manualCount}개`:''}${missing?' · 찾을 수 없는 선택이 있습니다. 팀을 다시 선택하세요.':nativeCount?' · 새 팀과 이름 변경 자동 반영':manualCount?' · 등록한 프리셋 사용 가능':' · 목록이 비어 있으면 아래에서 직접 등록하세요.'}`;
    const label=content.querySelector('.team-status');if(label)label.textContent=text;
    const current=content.querySelector('.manual-team-current');
    if(current)current.textContent=`감지된 현재 프리셋: ${currentTeam()?.id || '게임에서 사용할 펫 팀을 한 번 적용하세요.'}`;
    return text;
  }
  function currentTeam() {
    if(game.nativeTeamAttempt && Date.now()-game.nativeTeamAttempt.at<=10000)return null;
    let data;try{data=game.data();}catch{return null;}
    const ids=activeIds(data),accountId=accountKey(game.root,game.selfId);
    if(!ids.length)return null;
    const observed=game.lastNativeTeam;
    if(observed && observed.generation===game.generation && observed.accountId===accountId && sameIds(members(observed),ids))return observed;
    return teamSnapshot()?.find(t=>sameIds(members(t),ids)) || null;
  }
  function registerCurrentTeam(key,explicitId='') {
    if(running)throw Error('진행 중인 작업이 끝난 뒤 프리셋을 등록하세요.');
    if(game.nativeTeamAttempt && Date.now()-game.nativeTeamAttempt.at<=10000)throw Error('게임 펫 팀 변경 확인 중 · 적용이 끝난 뒤 등록하세요.');
    const data=game.data(),accountId=accountKey(game.root,game.selfId),ids=activeIds(data);
    const detected=currentTeam(),id=explicitId.trim() || detected?.id;
    if(!id)throw Error('게임에서 원하는 펫 팀을 한 번 적용한 뒤 현재 프리셋을 누르세요.');
    if(!/^[\w:.-]{1,160}$/.test(id))throw Error('프리셋 ID 형식을 확인하세요.');
    if(!accountId)throw Error('내 계정 정보 확인 대기 · 프리셋 등록 보류');
    if(ids.length<1 || ids.length>3 || new Set(ids).size!==ids.length)throw Error('사용 중인 펫 1~3마리를 확인한 뒤 등록하세요.');
    const names={hatch:'부화',sell:'판매',cropSell:'작물 판매',cropHarvest:'작물 수확',restore:'복구'};
    const previous=settings.registeredTeams.find(t=>t.id===id && t.accountId===accountId);
    if(!previous && settings.registeredTeams.length>=60)throw Error('직접 등록 프리셋은 최대 60개입니다.');
    const record={id,accountId,name:previous?.name || (detected?.id===id && detected.name) || `${names[key]} 프리셋`,members:ids.map(petId=>({petId}))};
    settings.registeredTeams=settings.registeredTeams.filter(t=>!(t.id===id && t.accountId===accountId));
    settings.registeredTeams.push(record);settings.teams[key]=id;save();refresh(true);
    report(`${names[key]} 현재 프리셋 등록 완료 · 펫 ${ids.length}마리`);
  }
  function renderManualTeams() {
    const details=el('details',{class:'shop-category manual-teams',open:settings.manualTeamsOpen});
    details.append(el('summary',{text:'현재 프리셋 직접 등록'}));
    details.addEventListener('toggle',()=>{if(details.isConnected){settings.manualTeamsOpen=details.open;save();placePanel();}});
    const body=el('div',{class:'category-body'});
    body.append(el('small',{text:'게임에서 원하는 펫 팀을 한 번 적용한 뒤, 해당 용도의 현재 프리셋 버튼을 누르세요. 팀 목록 없이도 등록할 수 있습니다.'}));
    for(const [key,label] of [['hatch','부화'],['sell','판매'],['cropHarvest','작물 수확'],['cropSell','작물 판매'],['restore','복구']]) {
      const input=el('input',{type:'text',ariaLabel:`${label} 프리셋 ID 직접 입력`,placeholder:'현재 팀 ID 또는 직접 입력',value:settings.teams[key]==='current'?'':settings.teams[key],maxLength:160});
      const apply=button('현재 프리셋',()=>{try{registerCurrentTeam(key);}catch(error){report(error.message);}});
      apply.setAttribute('aria-label',`${label} 현재 프리셋 등록`);
      input.addEventListener('change',()=>{
        try{if(input.value.trim())registerCurrentTeam(key,input.value);else{settings.teams[key]=key==='restore'?'current':'';save();syncTeamControls();}}
        catch(error){report(error.message);input.value=settings.teams[key]==='current'?'':settings.teams[key];}
      });
      body.append(el('div',{class:'row'},el('span',{text:label}),el('div',{class:'manual-team-input'},input,apply)));
    }
    body.append(el('small',{class:'manual-team-current'}),el('small',{text:'직접 입력할 ID는 현재 착용 중인 게임 팀의 ID여야 합니다. 등록 내용은 설정 파일에 함께 저장됩니다.'}));
    details.append(body);return details;
  }
  function renderSettings() {
    content.append(el('h3',{text:'방 바로가기'}),el('small',{text:'표시 이름과 방 이름 또는 매직가든 방 링크를 입력하세요. 세 개의 바로가기에 바로 반영됩니다.'}));
    settings.rooms.forEach((shortcut,index)=>{
      const fields=el('div',{class:'room-fields'});
      for(const [key,label] of [['name','표시 이름'],['room','방 이름 또는 링크']]) {
        const input=el('input',{type:'text',value:shortcut[key],maxLength:key==='name'?24:200,ariaLabel:`바로가기 ${index+1} ${label}`,placeholder:label});
        input.addEventListener('change',()=>{
          try{settings.rooms[index]=roomShortcut({...settings.rooms[index],[key]:input.value});input.value=settings.rooms[index][key];save();report(`바로가기 ${index+1} 저장됨`);}
          catch(error){input.value=settings.rooms[index][key];report(error.message);}
        });fields.append(input);
      }
      content.append(row(`바로가기 ${index+1}`,fields));
    });
    content.append(el('h3',{text:'펫 프리셋'}));
    const teams=teamSnapshot();
    for (const [key,name] of [['hatch','부화 프리셋'],['sell','판매 프리셋'],['restore','종료 후 복구']]) {
      const opts=teamOptions(key,teams),node=select(settings.teams[key],opts,v=>{settings.teams[key]=v;syncTeamControls();},name);
      node.dataset.preset=key;node.dataset.options=JSON.stringify(opts);content.append(row(name,node));
    }
    content.append(el('h3',{text:'작물 프리셋'}));
    for(const [key,name] of [['cropHarvest','작물 수확 프리셋'],['cropSell','작물 판매 프리셋']]) {
      const opts=teamOptions(key,teams),node=select(settings.teams[key],opts,value=>{settings.teams[key]=value;syncTeamControls();},name);
      node.dataset.preset=key;node.dataset.options=JSON.stringify(opts);content.append(row(name,node));
    }
    content.append(el('small',{class:'team-status'}),button('팀 목록 새로고침',()=>void refreshNativeTeams()));
    content.append(renderManualTeams());
    syncTeamControls();
    content.append(el('small',{text:'현재 프리셋은 실행 직전의 게임 펫 팀입니다. 복구도 게임 팀 변경 기능을 사용합니다.'}),el('h3',{text:'설정 백업'}));
    content.append(button('모든 설정 파일로 저장',exportSettings,'primary'),el('small',{text:'웹후크 주소, On/Off 상태와 아이콘 위치도 파일에 포함됩니다.'}));
    const input=el('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:async e=>{
      const picker=e.currentTarget,file=picker.files?.[0];if(!file)return;
      try{if(file.size>1024*1024)throw Error('설정 파일은 1MB 이하여야 합니다.');importSettings(await file.text());}catch(error){report(error.message);}picker.value='';
    }});
    const url=el('input',{type:'url',placeholder:'설정 JSON 직접 다운로드 링크',ariaLabel:'설정 링크'});
    content.append(button('설정 파일 불러오기',()=>input.click()),input,el('h3',{text:'링크에서 불러오기'}),url,
      button('링크 불러오기',async()=>{
        try {
          if(running)throw Error('진행 중인 작업이 끝난 뒤 설정을 불러오세요.');
          const link=new URL(url.value.trim());if(link.protocol!=='https:'||link.username||link.password)throw Error('HTTPS 설정 파일 주소를 입력하세요.');
          report('설정 링크 불러오는 중…');
          const res=await request(link.href);if(res.status!==200)throw Error(`설정 다운로드 실패 (${res.status})`);
          importSettings(res.responseText);
        }catch(error){report(error.message);}
      }),el('small',{text:'로그인 없이 JSON을 직접 내려주는 링크를 사용하세요.'}),el('h3',{text:'최근 상태'}),el('pre',{text:log.slice(0,12).join('\n')||'아직 기록이 없습니다.'}),el('small',{text:`Original Snail ${VERSION} · 0_"`}));
  }
  function exportSettings() {
    const text=JSON.stringify({format:'Original Snail',version:1,scriptVersion:VERSION,settings},null,2);
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const a=el('a',{href:url,download:`Original-Snail-settings-${new Date().toISOString().slice(0,10)}.json`});
    shadow.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);report('설정 파일 저장 완료');
  }
  function importSettings(text) {
    if(running)throw Error('진행 중인 작업이 끝난 뒤 설정을 불러오세요.');
    const next=parseSettings(text),wasBuy=settings.autoBuy;settings=next;clearFeeding();save();syncEggs();syncLaunchers();content.replaceChildren();cropContent.replaceChildren();refresh(true);report('모든 설정을 불러왔습니다.');
    if(!settings.autoBuy){pendingBuy.clear();missingPrices.clear();}
    if(settings.autoBuy&&!wasBuy){void loadShopCatalog();void loadLive();scheduleBuy();}
    if(settings.autoFeed)void loadCatalog().then(observeFeed);
  }
  function askRainbow(pets) {
    return confirmAction('Rainbow 펫 판매 확인','Rainbow 펫이 포함되어 있어요',`이번 판매에 Rainbow ${pets.length}마리가 포함됩니다.`,
      '판매 진행',pets.map(p=>p.name||title('Pet',p.petSpecies)));
  }
  function confirmAction(label,heading,description,action,items=[]) {
    return new Promise(resolve=>{
      const overlay=el('div',{class:'overlay',role:'dialog',ariaLabel:label});
      const end=value=>{overlay.remove();resolve(value);};
      const yes=button(action,()=>end(true),'primary');
      const no=button('취소',()=>end(false));
      overlay.append(el('div',{class:'dialog'},el('h2',{text:heading}),el('p',{text:description}),
        items.length?el('ul',{},items.map(text=>el('li',{text}))):null,el('div',{class:'actions'},no,yes)));
      overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();end(false);}if(e.key==='Tab'){e.preventDefault();(shadow.activeElement===no?yes:no).focus();}});
      shadow.append(overlay);no.focus();
    });
  }
  let barBounds;
  function syncLaunchers() {
    cropIcon.hidden=!settings.cropManager.iconVisible;
    forecastIcon.hidden=!settings.forecastIconVisible;
    if(settings.forecastFirst)iconBar.append(forecastIcon,cropIcon);
    else iconBar.append(cropIcon,forecastIcon);
    placeIcon();
  }
  function placeIcon(position=settings.position) {
    const p=position||{left:innerWidth-60,top:innerHeight*.35};
    const count=1+Number(!cropIcon.hidden)+Number(!forecastIcon.hidden);
    const size=Math.min(44,Math.max(1,Math.floor((innerWidth-16)/count)));
    const reverse=p.left+size/2>innerWidth/2;
    const width=size*count,offset=reverse?width-size:0;
    const left=Math.max(8,Math.min(innerWidth-width-8,p.left-offset));
    const top=Math.max(8,Math.min(innerHeight-size-8,p.top));
    barBounds={left,top,right:left+width,bottom:top+size,anchor:left+offset};
    iconBar.style.flexDirection=reverse?'row-reverse':'row';
    iconBar.style.setProperty('--icon-size',size+'px');
    iconBar.style.left=left+'px';iconBar.style.top=top+'px';
  }
  function enableLauncherDrag(){
    let drag=null,suppress=false;
    iconBar.addEventListener('click',e=>{
      if(suppress&&e.detail){e.preventDefault();e.stopImmediatePropagation();}
      suppress=false;
    },true);
    iconBar.addEventListener('pointerdown',e=>{
      if(drag||e.button!==0||!e.isPrimary)return;
      const handle=e.target.closest('button');
      if(!handle)return;
      suppress=false;
      drag={id:e.pointerId,handle,x:e.clientX,y:e.clientY,left:barBounds.anchor,top:barBounds.top,moved:false};
      handle.setPointerCapture(e.pointerId);
    });
    iconBar.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      placeIcon({left:drag.left+dx,top:drag.top+dy});
    });
    const finish=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const {handle,moved}=drag;drag=null;suppress=moved;
      if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
      if(moved){
        settings.position={left:barBounds.anchor,top:barBounds.top};
        save();placeWindows();
      }
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])iconBar.addEventListener(type,finish);
  }
  function placePanel() {
    placeWindow(panel,settings.panelPosition);
  }
  function placeWindows(){
    placePanel();placeWindow(cropPanel,cropPanelPosition);placeWindow(forecastPanel,forecastPanelPosition);
  }
  function bringForward(active){
    if(active.style.zIndex==='2147483646')return;
    for(const win of [panel,cropPanel,forecastPanel])win.style.zIndex=win===active?'2147483646':'';
  }
  function placeWindow(windowEl,position) {
    if(!windowEl || windowEl.hidden)return;
    const rect=windowEl.getBoundingClientRect();
    const p=position || {left:windowEl===cropPanel?12:innerWidth-rect.width-(innerWidth<520?12:76),top:Math.min(68,innerHeight*.08)};
    if(!position&&windowEl===forecastPanel){
      const leftEdge=cropPanel.hidden?12:cropPanel.getBoundingClientRect().right+10;
      const menu=panel.hidden?null:panel.getBoundingClientRect();
      const rightEdge=menu?menu.left-10:innerWidth-12;
      if(rightEdge-leftEdge>=rect.width)p.left=rightEdge-rect.width;
      else if(menu&&innerWidth-menu.right>=rect.width+18)p.left=menu.right+10;
      else if(!panel.hidden&&rightEdge>=rect.width+8)p.left=rightEdge-rect.width;
      else p.left=(innerWidth-rect.width)/2;
    }
    let left=Math.max(8,Math.min(innerWidth-rect.width-8,p.left)),top=Math.max(8,Math.min(innerHeight-rect.height-8,p.top));
    if(!position&&barBounds&&left<barBounds.right&&left+rect.width>barBounds.left&&top<barBounds.bottom&&top+rect.height>barBounds.top){
      if(barBounds.left>=rect.width+16)left=barBounds.left-rect.width-8;
      else if(innerWidth-barBounds.right>=rect.width+16)left=barBounds.right+8;
      else if(innerHeight-barBounds.bottom>=rect.height+16)top=barBounds.bottom+8;
      else if(barBounds.top>=rect.height+16)top=barBounds.top-rect.height-8;
    }
    windowEl.style.right='auto';
    windowEl.style.left=left+'px';windowEl.style.top=top+'px';
  }
  function enablePanelDrag(handle,windowEl=panel,move=position=>{settings.panelPosition=position;placePanel();}) {
    let drag=null;
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0 || event.target.closest('button,input,select'))return;
      const rect=windowEl.getBoundingClientRect();
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,moved:false};
      handle.setPointerCapture(event.pointerId);event.preventDefault();
    });
    handle.addEventListener('pointermove',event=>{
      if(!drag || drag.id!==event.pointerId)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<4)return;
      drag.moved=true;move({left:drag.left+dx,top:drag.top+dy});
    });
    const finish=event=>{
      if(!drag || drag.id!==event.pointerId)return;
      if(drag.moved){const rect=windowEl.getBoundingClientRect();move({left:rect.left,top:rect.top});if(windowEl===panel)save();}
      drag=null;if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId);
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finish);
  }
  function mount() {
    const host=el('div',{id:'snail-in-cherry'});document.documentElement.append(host);shadow=host.attachShadow({mode:'open'});
    const style=el('style',{text:`
      :host{all:initial;color-scheme:dark;font:12px/1.45 system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#e5e8e9}
      *{box-sizing:border-box}[hidden]{display:none!important}button,input,select{font:inherit;color:inherit}button{cursor:pointer;border:1px solid #ffffff24;background:#ffffff07;border-radius:5px;padding:5px 8px;transition:background .12s}button:hover{background:#ffffff13;border-color:#ffffff40}button:disabled{opacity:.4;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #6caf84;outline-offset:2px}
      .icon-bar{position:fixed;display:flex;gap:0;z-index:2147483644;touch-action:none;user-select:none}
      .icon{flex:none;width:var(--icon-size);height:var(--icon-size);padding:0;border-radius:50%;background:#293229ed;color:#fff;font-size:min(24px,calc(var(--icon-size)*.6));box-shadow:0 5px 18px #0005;touch-action:none;cursor:grab}
      .panel,.crop-window,.forecast-window{position:fixed;right:76px;top:68px;width:340px;max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);display:flex;flex-direction:column;background:linear-gradient(135deg,#242821f5,#22262ef5);backdrop-filter:blur(16px);border:1px solid #ffffff1c;border-radius:8px;box-shadow:0 14px 40px #0005;z-index:2147483645;overflow:hidden}.panel.home{width:224px}
      header{padding:9px 10px 0;flex:none;cursor:move;touch-action:none;user-select:none}.brand{display:flex;align-items:center;justify-content:space-between;gap:8px}.brand strong{font-size:13px;font-weight:650;flex:1;padding:5px 0;letter-spacing:-.2px}.brand button{font-size:17px;line-height:1;width:25px;height:25px;padding:0;color:#c7cccd;cursor:pointer}.badges{display:flex;align-items:center;gap:7px;margin:6px 0 8px}.badges span{font-size:11px;border:1px solid #4b8562;background:#32544044;border-radius:5px;padding:2px 6px;color:#e0eee5}.subhead{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #ffffff16;cursor:default}.page-name{flex:1;font-size:12px;color:#aeb8b4}.home .subhead{padding:0;border-top:0}.home .page-name{display:none}.back{font-size:11px;padding:4px 8px}.stop{font-size:11px;color:#f0c8c2;border-color:#8c635f;margin:6px 10px;align-self:flex-end;flex:none}
      .body{padding:0 10px 9px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff28 transparent;min-height:0}.home .body{padding:4px 10px 8px;border-top:1px solid #ffffff16}.menu-row{display:flex;align-items:center;min-height:34px;gap:8px}.menu-link{flex:1;text-align:left;background:none;border:0;font-weight:500;padding:6px 0;border-radius:4px}.menu-link:hover{background:#ffffff06}.pill{font-size:12px;min-width:43px;padding:4px 7px;border:1px solid #ffffff25;background:#ffffff06}
      .row{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #ffffff0d}.grow{flex:1;min-width:0}.label{font-weight:500;overflow-wrap:anywhere}small{display:block;font-size:11px;color:#97a39f;line-height:1.4;margin-top:2px}p{font-size:12px;color:#b1bab7;margin:7px 0 9px}h3{font-size:12px;color:#b7c9bf;margin:12px 0 4px;font-weight:600}h2{font-size:17px;margin-top:0}
      .manual-team-input{display:flex;gap:4px;flex:1;min-width:0}.manual-team-input input{width:0;flex:1}.manual-team-input button{flex:none;font-size:10px;padding:4px 5px}.manual-team-current{overflow-wrap:anywhere;padding:5px 0}.manual-teams .category-body>small{padding-top:5px}
      .menu-bottom>.menu-link{width:100%;margin-top:7px;border-top:1px solid #ffffff16}.crop-window>header,.forecast-window>header{margin-bottom:8px}.crop-window .body{overflow:auto}
      .rooms{display:flex;gap:6px;margin-top:4px}.rooms a{flex:1;text-align:center;color:#dce6df;text-decoration:none;padding:5px 0;border:1px solid #ffffff24;border-radius:4px;background:#ffffff07}.rooms a:hover{background:#ffffff13}
      .menu-pages{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid #ffffff16;margin-top:8px;padding-top:8px}.menu-pages button{padding:3px 13px}.menu-pages span{font-size:11px;color:#a7b7ad}.menu-pages button:disabled{opacity:.35;cursor:default}
      .pot-actions{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.pot-actions button{flex:1;padding:6px 4px;white-space:nowrap}.pot-crop input{accent-color:#6caf84;flex:none;margin:0 3px}
      .feed-bulk{display:flex;flex-direction:column;gap:5px;margin:7px 0}.feed-bulk button{text-align:left}.room-fields{display:flex;flex-direction:column;gap:4px;width:175px;max-width:65%}.room-fields input{width:100%}
      .forecast{--wx-green:#a5d7ae;container-type:inline-size;font-variant-numeric:tabular-nums}
      .wx-hero{--wx-accent:#f3bf94;--wx-tint:251,167,98;display:grid;justify-items:center;gap:7px;padding:11px 8px 10px;border-radius:7px;border:1px solid #ffffff21;background:radial-gradient(ellipse at center,rgba(var(--wx-tint),.11),transparent 75%),#141a1a61}
      .wx-hero[data-weather=Dawn]{--wx-accent:#f0b9cf;--wx-tint:243,155,194}
      .wx-count,.wx-caption,.wx-heading{display:flex;align-items:center;gap:8px}
      .wx-phase,.wx-when{font-size:11px;color:#b3bfbb}.wx-time{font:600 18px/22px system-ui;font-variant-numeric:tabular-nums;color:var(--wx-accent)}
      .wx-hero[data-active=true] .wx-phase{color:var(--wx-green)}
      .wx-orbit{display:flex;align-items:center;gap:14px;width:86%;justify-content:center}
      .wx-orbit:before,.wx-orbit:after{content:'✦';font-size:12px;color:var(--wx-accent);flex:1;opacity:.7;text-align:right;background:linear-gradient(90deg,transparent,rgba(var(--wx-tint),.62)) left center / calc(100% - 18px) 1px no-repeat}
      .wx-orbit:after{transform:scaleX(-1)}
      .wx-ring{width:92px;height:92px;border-radius:50%;padding:3px;background:rgba(var(--wx-tint),.32)}
      .wx-hero[data-active=true] .wx-ring{background:conic-gradient(var(--wx-accent) var(--wx-progress),#ffffff12 0)}
      .wx-icon{display:grid;place-items:center;line-height:1;pointer-events:none;user-select:none}
      .wx-ring .wx-icon{height:100%;border-radius:50%;font-size:52px;background:radial-gradient(circle,rgba(var(--wx-tint),.14),transparent 72%),#222724}
      .wx-icon img{width:1em;height:1em;object-fit:contain;image-rendering:pixelated}
      .wx-ring .wx-icon img{width:64px;height:64px}.wx-name{color:var(--wx-accent);font-size:14px}.wx-when{border-left:1px solid #ffffff25;padding-left:8px}
      .wx-heading{justify-content:space-between;flex-wrap:wrap;gap:2px;margin:12px 1px 6px;color:#dfe7e2;font-size:11px}
      .wx-detail{color:#afbbb4;font-size:11px}.wx-heading:has(+.wx-grid .wx-picked) .wx-detail{color:var(--wx-green)}
      .wx-grid{display:grid;gap:5px}.wx-lunar{grid-template-columns:repeat(6,minmax(0,1fr))}.wx-hydro{grid-template-columns:repeat(8,minmax(0,1fr))}
      .wx-cell{display:grid;place-items:center;min-width:0;aspect-ratio:1;padding:0;background:#ffffff05;border-color:#ffffff20;border-radius:6px;font-size:21px}
      .wx-lunar .wx-cell{font-size:28px;background:#f3bb9110;border-color:#eeb47844}.wx-lunar [data-weather=Dawn]{background:#ed99bb0d;border-color:#d796c23d}
      .wx-grid .wx-cell.wx-picked,.wx-grid .wx-cell:hover{border-color:#7db98b;background:#4b895736}
      .wx-hint{text-align:center;margin-top:9px;font-size:10px}
      @container(max-width:290px){.wx-hydro{grid-template-columns:repeat(6,minmax(0,1fr))}.wx-hydro .wx-cell:nth-child(n+19){display:none}.wx-lunar .wx-cell{font-size:23px}}
      .shop-bulk{padding:7px 0 9px;border-bottom:1px solid #ffffff24}
      .shop-bulk-title{display:flex;align-items:center;justify-content:space-between;color:#cfdbd3;font-size:11px}
      .shop-bulk-title button{min-width:75px}.shop-bulk>small{margin:5px 0 3px}
      .shop-choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
      .shop-choice{display:flex;align-items:center;justify-content:center;gap:4px;min-width:0;padding:4px 1px;line-height:15px;font-size:11px;border-radius:4px;color:#c6d0cb}
      .shop-choice:before{content:'';box-sizing:border-box;flex:none;width:12px;height:12px;border:1px solid #a4aea9;border-radius:3px}
      .shop-choice[aria-pressed=true]{color:#ade9bc;background:#56b37618;border-color:#70cc8a70}
      .shop-choice[aria-pressed=true]:before{content:'✓';font:bold 12px/10px system-ui;text-align:center;color:#152e1f;background:#78df9c;border-color:#78df9c}
      .shop-choice[aria-pressed=mixed]{color:#ffc58a;border-color:#ffa64377}
      .shop-choice[aria-pressed=mixed]:before{border-color:#ffa643;background:radial-gradient(circle,#ffa643 3px,transparent 3.5px)}
      @media(max-width:335px){.shop-choices{grid-template-columns:repeat(2,minmax(0,1fr))}}
      .feed-pet{border-top:1px solid #ffffff14}.feed-pet>summary{padding:7px 0;background:none}.feed-pet>summary .item{min-width:0}.feed-pet>.row{padding:5px 0 5px 10px}.feed-pet>.row small:empty{display:none}
      .switch{display:inline-flex;flex:none;position:relative;width:35px;height:21px;cursor:pointer}.switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}.switch span{width:35px;height:21px;border-radius:12px;background:#ffffff24;pointer-events:none}.switch span:after{content:'';display:block;width:15px;height:15px;border-radius:50%;background:#d7dedb;margin:3px;transition:transform .15s}.switch input:checked+span{background:#498060}.switch input:checked+span:after{transform:translateX(14px);background:#f1fff6}.switch input:focus-visible+span{outline:2px solid #6caf84;outline-offset:3px}
      select,input:not([type=checkbox]){background:#161d1acc;border:1px solid #ffffff26;border-radius:4px;padding:5px;max-width:100%;min-width:0}select option{background:#252e29;color:#e5e8e9}.row select{max-width:175px}.row input[type=number]{width:84px}.body>input{width:100%;margin:8px 0}.body>button{margin:6px 5px 3px 0}.primary{background:#3e664b;border-color:#6a9876;color:#f2fff6}.primary:hover{background:#4a775a}.item{display:flex;align-items:center;gap:9px;flex:1;min-width:0}.item img,.fallback{width:25px;height:25px;object-fit:contain;image-rendering:pixelated;flex:none}.fallback{text-align:center;line-height:25px}.grip{color:#88998f;cursor:grab;user-select:none}.arrows{display:flex;flex-direction:column;gap:2px}.arrows button{font-size:10px;padding:0 5px;border-radius:4px}
      .shop-category{margin-top:7px;border:1px solid #ffffff1b;border-radius:5px;overflow:hidden}.shop-category summary{cursor:pointer;display:flex;align-items:center;gap:7px;padding:7px 8px;background:#ffffff05;list-style:none;font-weight:600;user-select:none}.shop-category summary::-webkit-details-marker{display:none}.shop-category summary:before{content:'›';font-size:17px;line-height:1;color:#9eaea4;transition:transform .12s}.shop-category[open]>summary:before,.feed-pet[open]>summary:before{transform:rotate(90deg)}.shop-category summary small{margin:0 0 0 auto;font-size:10px;font-weight:400}.category-body{padding:0 8px}.category-body .row:last-child{border-bottom:0}
      .mod-list{display:grid;gap:7px;padding-top:2px}
      .mod-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px 10px;background:#ffffff05;border:1px solid #ffffff1b;border-radius:6px;padding:9px 10px;overflow-wrap:anywhere}
      .mod-card strong{font-size:13px}.mod-card small{grid-column:1/-1;margin:0;color:#b6c6bd}
      .mod-version{display:inline-block;font-size:10px;color:#a3c8ac;margin-left:6px}
      .mod-install{border:1px solid #6a9876;border-radius:5px;padding:4px 9px;font-size:11px;text-decoration:none;white-space:nowrap}
      .mod-install:focus-visible{outline:2px solid #94cfaa;outline-offset:2px}
      .hotkeys .key-tip{margin:3px 1px 10px;line-height:1.65}.key-help{margin:10px 0 4px;color:#c0cfc5}
      .key-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(88px,35%) 20px;gap:6px;align-items:center;padding:6px 0}
      .key-row+.key-row{border-top:1px solid #ffffff10}.key-row>span{overflow-wrap:anywhere;font-size:12px}
      .key-bind{padding:5px 3px;min-height:29px;overflow-wrap:anywhere;color:#b4c1b8;font-size:11px}
      .key-bind.assigned{background:#3b684842;border-color:#658b70;color:#c3ebca;font-weight:600}
      .key-bind.listening{background:#73593266;border-color:#d3a868;color:#ffdfab}
      .key-clear{border:0;background:none;color:#aab3ae;font-size:16px;line-height:1;width:20px;padding:5px 0}
      .key-clear:hover{color:#ffbfac;background:#c3786933}.key-empty{padding:9px 0}
      .seed-badge{display:inline-block;font-size:9px;font-weight:500;line-height:1.5;white-space:nowrap;padding:0 4px;margin-left:4px;border:1px solid var(--badge);border-radius:4px;color:var(--badge);background:color-mix(in srgb,var(--badge) 10%,transparent);vertical-align:middle}
      .lock-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:8px}.crop-lock{padding:7px 3px;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.crop-lock img{width:32px;height:32px;object-fit:contain;image-rendering:pixelated}.crop-lock .crop-name{font-size:10px;overflow-wrap:anywhere}.crop-lock[data-lock=locked]{border-color:#67957a;background:#34554055}.crop-lock[data-lock=mixed]{border-style:dashed}.crop-lock small{font-size:10px}
      .crop-stats{display:flex;flex-direction:column;gap:5px}.crop-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.crop-metric{border:1px solid #ffffff1b;border-radius:4px;padding:5px 2px;text-align:center;min-width:0}.crop-metric.complete{background:#42674277;border-color:#7a9c65}.metric-icons{display:flex;justify-content:center;align-items:center;gap:2px;height:22px}.metric-icons img,.goal-options img{width:21px;height:21px;object-fit:contain;image-rendering:pixelated}.crop-metric b{display:block;font-size:12px}.crop-metric small{font-size:9px;margin:1px 0 0;overflow-wrap:anywhere}.crop-total{display:flex;justify-content:space-between;border:1px solid #ffffff1b;border-radius:4px;padding:6px 8px;margin-top:6px}.crop-info{font-size:10px;color:#b5c3bb;margin:5px 0}.goal-row{display:flex;gap:7px;align-items:center;padding:6px 0;border-bottom:1px solid #ffffff10}.goal-row>small{width:39px;flex:none}.goal-options{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.goal-options label{display:flex;align-items:center;gap:2px;font-size:10px}.goal-options input[type=checkbox]{margin:0;accent-color:#6caf84}.goal-options input[type=number]{width:55px}.crop-manager .pot-actions button{font-size:11px}
      .metric-icons{overflow:hidden;min-width:0}.metric-icons span{font-size:10px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .summary{padding:8px;background:#ffffff08;border:1px solid #ffffff13;border-radius:5px;margin:8px 0}footer{padding:6px 10px;border-top:1px solid #ffffff16;font-size:10px;color:#a7b7ad;background:#00000012;overflow-wrap:anywhere;flex:none;max-height:75px;overflow:auto}pre{white-space:pre-wrap;font-size:10px;line-height:1.8;color:#99aaa0;max-height:160px;overflow:auto}.overlay{position:fixed;inset:0;background:#10171299;display:grid;place-items:center;z-index:2147483646}.dialog{background:#262e28;border:1px solid #ffffff24;border-radius:8px;padding:15px;width:370px;max-width:calc(100vw - 24px);box-shadow:0 20px 80px #0007}.dialog ul{max-height:200px;overflow:auto;padding-left:20px}.actions{display:flex;justify-content:flex-end;gap:8px}@media(max-width:520px){.panel{max-height:calc(100dvh - 16px)}.body{padding:0 10px 9px}.row select{max-width:170px}}
    `});
    icon=button('🐌',()=>{
      if(!panel.hidden){closePanel();return;}
      panel.hidden=false;bringForward(panel);refresh(true);
      if(!forecastPanelPosition)placeWindow(forecastPanel,null);
    },'icon');icon.setAttribute('aria-label','Original Snail 열기');
    cropIcon=button('🏡',()=>openCropManager(true),'icon crop-manager-icon');
    cropIcon.setAttribute('aria-label','작물 관리 열기');
    forecastIcon=button('🌦️',()=>openForecast(true),'icon forecast-icon');
    forecastIcon.setAttribute('aria-label','일기 예보 열기');
    iconBar=el('div',{class:'icon-bar',role:'group',ariaLabel:'Original Snail 바로가기'},icon);
    enableLauncherDrag();
    content=el('main',{class:'body'});footer=el('footer',{role:'status','ariaLive':'polite',text:status});
    panel=el('section',{class:'panel',hidden:true,ariaLabel:'Original Snail'},el('header',{},
      el('div',{class:'brand'},el('strong',{text:'Original Snail',class:'title-handle',title:'드래그하여 창 이동'}),button('×',closePanel)),
      el('div',{class:'badges'},el('span',{class:'connection',text:'○ 연결 대기'}),el('span',{class:'version',text:VERSION})),
      el('div',{class:'subhead'},button('‹ 뒤로',()=>go('home'),'back'),el('span',{class:'page-name'}))),content,footer,
      button('중지',stopCurrentJob,'stop'));
    enablePanelDrag(panel.querySelector('header'));
    cropContent=el('main',{class:'body'});
    const cropHeader=el('header',{},el('div',{class:'brand'},el('strong',{text:'🏡 작물 관리'}),button('×',()=>cropPanel.hidden=true)));
    cropFooter=el('footer',{class:'crop-status',role:'status','ariaLive':'polite',hidden:true});
    cropPanel=el('section',{class:'crop-window',hidden:true,ariaLabel:'작물 관리 창'},cropHeader,cropContent,cropFooter);
    enablePanelDrag(cropHeader,cropPanel,position=>{cropPanelPosition=position;placeWindow(cropPanel,position);});
    const forecastHeader=el('header',{},el('div',{class:'brand'},el('strong',{text:'🌦️ 일기 예보'}),button('×',closeForecast)));
    forecastContent=el('main',{class:'body'});
    forecastPanel=el('section',{class:'forecast-window',hidden:true,ariaLabel:'일기 예보 창'},forecastHeader,forecastContent);
    enablePanelDrag(forecastHeader,forecastPanel,position=>{forecastPanelPosition=position;placeWindow(forecastPanel,position);});
    for(const win of [panel,cropPanel,forecastPanel])win.addEventListener('pointerdown',()=>bringForward(win),true);
    shadow.append(style,iconBar,panel,cropPanel,forecastPanel);syncLaunchers();
    window.addEventListener('resize',()=>{placeIcon();placeWindows();});refresh();void loadCatalog();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();

// BEGIN embedded Snail with Skins
if (typeof window !== "undefined" && !(typeof module === "object" && module.exports)) {
// Sprite discovery and atlas decoding adapted from the supplied Arie's Mod 4.0.3.
// Standalone visual controls; does not send game commands or edit game data.
(function () {
'use strict';
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
  // src/platform/pageContext.ts
  function shareGlobal(name, value) {
    try {
      pageWindow[name] = value;
    } catch {
    }
    if (isSandboxed) {
      try {
        sandboxWindow[name] = value;
      } catch {
      }
    }
  }
  function readSharedGlobal(name) {
    if (isSandboxed) {
      const sandboxValue = sandboxWindow[name];
      if (sandboxValue !== void 0) return sandboxValue;
    }
    return pageWindow[name];
  }
  var sandboxWindow, pageWindow, isSandboxed;
  var init_pageContext = __esm({
    "src/platform/pageContext.ts"() {
      "use strict";
      sandboxWindow = window;
      pageWindow = typeof unsafeWindow !== "undefined" && unsafeWindow ? unsafeWindow : sandboxWindow;
      isSandboxed = pageWindow !== sandboxWindow;
    }
  });

  // src/game/sprites/settings.ts
  var DEFAULT_CFG, MUT_G1, MUT_G2, MUT_G3;
  var init_settings = __esm({
    "src/game/sprites/settings.ts"() {
      "use strict";
      DEFAULT_CFG = {
        origin: "https://magicgarden.gg"
      };
      MUT_G1 = ["", "Gold", "Rainbow"].filter(Boolean);
      MUT_G2 = ["", "Wet", "Chilled", "Frozen", "Thunderstruck", "Thundercharged"].filter(Boolean);
      MUT_G3 = ["", "Dawnlit", "Ambershine", "Dawncharged", "Ambercharged"].filter(Boolean);
    }
  });

  // src/game/sprites/state.ts
  function createInitialState() {
    return {
      started: false,
      loaded: false,
      version: null,
      base: null,
      ctors: null,
      app: null,
      renderer: null,
      tex: /* @__PURE__ */ new Map(),
      atlasBases: /* @__PURE__ */ new Set()
    };
  }
  function createSpriteContext() {
    return {
      cfg: { ...DEFAULT_CFG },
      state: createInitialState()
    };
  }
  var init_state = __esm({
    "src/game/sprites/state.ts"() {
      "use strict";
      init_settings();
    }
  });

  // src/game/sprites/context.ts
  function setPixiHooks(hooks2) {
    pixiHooks = hooks2;
  }
  function getSpriteState() {
    return spriteContext.state;
  }
  function getReadySpriteState() {
    const state5 = spriteContext.state;
    return state5.renderer && state5.ctors?.Text ? state5 : null;
  }
  function getPixiApp() {
    return pixiHooks?.app ?? spriteContext.state.app;
  }
  var spriteContext, pixiHooks;
  var init_context = __esm({
    "src/game/sprites/context.ts"() {
      "use strict";
      init_state();
      spriteContext = createSpriteContext();
      pixiHooks = null;
    }
  });

  // src/game/sprites/utils/async.ts
  async function waitWithTimeout(p, ms, label2) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const result = await Promise.race([p, sleep(50).then(() => null)]);
      if (result !== null) return result;
    }
    throw new Error(`${label2} timeout`);
  }
  var sleep;
  var init_async = __esm({
    "src/game/sprites/utils/async.ts"() {
      "use strict";
      init_pageContext();
      sleep = (ms) => new Promise((resolve) => pageWindow.setTimeout(resolve, ms));
    }
  });

  // src/game/sprites/pixi/hooks.ts
  function mkSyntheticApp(renderer) {
    const stage = renderer?.lastObjectRendered ?? renderer?.stage ?? null;
    return { renderer, stage };
  }
  function createPixiHooks() {
    let appResolver;
    let rdrResolver;
    const appReady = new Promise((resolve) => appResolver = resolve);
    const rendererReady = new Promise((resolve) => rdrResolver = resolve);
    let APP = null;
    let RDR = null;
    let PIXI_VER = null;
    const resolveApp = (a) => {
      APP = a;
      appResolver(a);
    };
    const resolveRdr = (r, v) => {
      RDR = r;
      if (v) PIXI_VER = v;
      rdrResolver(r);
      resolveApp(APP ?? mkSyntheticApp(r));
    };
    const hook = (name, cb) => {
      const root4 = pageWindow;
      const prev = root4[name];
      root4[name] = function() {
        try {
          cb.apply(this, arguments);
        } finally {
          if (typeof prev === "function") {
            try {
              prev.apply(this, arguments);
            } catch {
            }
          }
        }
      };
    };
    hook("__PIXI_APP_INIT__", (a, v) => {
      if (v) PIXI_VER = v;
      resolveApp(a);
    });
    hook("__PIXI_RENDERER_INIT__", (r, v) => resolveRdr(r, v));
    const tryResolveExisting = () => {
      const root4 = pageWindow;
      const devtools = root4.__PIXI_DEVTOOLS__;
      if (devtools?.renderers?.size > 0) {
        const rdr = [...devtools.renderers][0];
        if (rdr) resolveRdr(rdr);
      }
      if (!APP) {
        const maybeApp = root4.__PIXI_APP__ || root4.PIXI_APP || root4.app;
        if (maybeApp?.renderer) resolveApp(maybeApp);
      }
      if (!RDR) {
        const maybeRdr = root4.__PIXI_RENDERER__ || root4.renderer || APP?.renderer;
        if (maybeRdr) resolveRdr(maybeRdr);
      }
    };
    tryResolveExisting();
    const pageWin = pageWindow;
    let fallbackPolls = 0;
    const fallbackInterval = pageWin.setInterval(() => {
      if (APP && RDR) {
        pageWin.clearInterval(fallbackInterval);
        return;
      }
      tryResolveExisting();
      fallbackPolls += 1;
      if (fallbackPolls >= 50) {
        pageWin.clearInterval(fallbackInterval);
      }
    }, 100);
    return {
      get app() {
        return APP;
      },
      get renderer() {
        return RDR;
      },
      get pixiVersion() {
        return PIXI_VER;
      },
      appReady,
      rendererReady
    };
  }
  async function waitForPixi(handles, timeoutMs = 15e3) {
    const app = await waitWithTimeout(handles.appReady, timeoutMs, "PIXI app");
    const renderer = await waitWithTimeout(handles.rendererReady, timeoutMs, "PIXI renderer");
    return { app:handles.app ?? app, renderer:handles.renderer ?? renderer, version: handles.pixiVersion };
  }
  var init_hooks = __esm({
    "src/game/sprites/pixi/hooks.ts"() {
      "use strict";
      init_async();
      init_pageContext();
    }
  });

  // src/game/sprites/utils/pixi.ts
  function findAny(root4, pred, lim = 25e3) {
    const stack = [root4];
    const seen = /* @__PURE__ */ new Set();
    let n = 0;
    while (stack.length && n++ < lim) {
      const node = stack.pop();
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (pred(node)) return node;
      const children = node.children;
      if (Array.isArray(children)) {
        for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]);
      }
    }
    return null;
  }
  function findAnyPerBranch(root4, pred, limPerBranch = 25e3) {
    if (!root4) return null;
    if (pred(root4)) return root4;
    const children = root4.children;
    if (!Array.isArray(children)) return null;
    for (const child of children) {
      const hit = findAny(child, pred, limPerBranch);
      if (hit) return hit;
    }
    return null;
  }
  function ctorsFromStage(stage) {
    if (!stage) return null;
    const anySpr = findAnyPerBranch(stage, (x) => x?.texture?.frame && x?.constructor && x?.texture?.constructor && x?.texture?.frame?.constructor);
    if (!anySpr) return null;
    const hasTextAndStyle = (x) => (typeof x?.text === "string" || typeof x?.text === "number") && x?.style;
    const isRiveLikeNode = (x) => !!(x?.artboard || x?.stateMachine || x?.rive);
    const anyTxt = findAnyPerBranch(stage, (x) => hasTextAndStyle(x) && x?.renderPipeId === "text") ?? findAnyPerBranch(stage, (x) => hasTextAndStyle(x) && !isRiveLikeNode(x));
    // Skins do not require a text node.
    return {
      Container: stage.constructor,
      Sprite: anySpr.constructor,
      Texture: anySpr.texture.constructor,
      Rectangle: anySpr.texture.frame.constructor,
      Text: anyTxt?.constructor ?? null
    };
  }
  function getCtors(app) {
    const root4 = pageWindow;
    const P = root4.PIXI;
    if (P?.Texture && P?.Sprite && P?.Container && P?.Rectangle) {
      return { Container: P.Container, Sprite: P.Sprite, Texture: P.Texture, Rectangle: P.Rectangle, Text: P.Text || null };
    }
    const renderer = app?.renderer ?? app;
    for (const candidate of [app?.stage, renderer?.lastObjectRendered, renderer?.stage]) {
      const hit = ctorsFromStage(candidate);
      if (hit) return hit;
    }
    throw new Error("No Sprite found (ctors): PIXI not exposed and stage not yet rendered.");
  }
  function rememberBaseTex(tex, atlasBases) {
    const base = baseTexOf(tex);
    if (base) atlasBases.add(base);
  }
  var baseTexOf;
  var init_pixi = __esm({
    "src/game/sprites/utils/pixi.ts"() {
      "use strict";
      init_pageContext();
      baseTexOf = (tex) => tex?.baseTexture ?? tex?.source?.baseTexture ?? tex?.source ?? tex?._baseTexture ?? null;
    }
  });

  // src/game/sprites/pixi/resolvePixi.ts
  async function resolvePixiFast(hooks2) {
    const root4 = pageWindow;
    const debugInfo = {
      startedAt: Date.now(),
      resolvedVia: null,
      resolvedAt: null
    };
    root4.__SNAIL_SKINS_RESOLVE_PIXI_DEBUG__ = debugInfo;
    const resolved = (via, bundle) => {
      debugInfo.resolvedVia = via;
      debugInfo.resolvedAt = Date.now();
      return bundle;
    };
    const check = () => {
      const app = root4.__PIXI_APP__ || root4.PIXI_APP || root4.app || hooks2.app || null;
      const renderer = root4.__PIXI_RENDERER__ || root4.PIXI_RENDERER__ || root4.renderer || app?.renderer || hooks2.renderer || null;
      return app && renderer ? { app, renderer, version: root4.__PIXI_VERSION__ || null } : null;
    };
    const hit = check();
    if (hit) return resolved("fast-check-immediate", hit);
    const start2 = performance.now();
    while (performance.now() - start2 < 5e3) {
      await sleep(50);
      const retry = check();
      if (retry) return resolved("fast-check-retry", retry);
    }
    const waited = await waitForPixi(hooks2);
    return resolved("waitForPixi-fallback", { app: waited.app, renderer: waited.renderer, version: waited.version });
  }
  function inspectStage(root4) {
    const stack = [root4];
    const seen = /* @__PURE__ */ new Set();
    let totalNodes = 0;
    let spriteLikeCount = 0;
    let textLikeCount = 0;
    let n = 0;
    while (stack.length && n++ < 25e3) {
      const cur = stack.pop();
      if (!cur || seen.has(cur)) continue;
      seen.add(cur);
      totalNodes++;
      if (cur?.texture?.frame && cur?.constructor && cur?.texture?.constructor && cur?.texture?.frame?.constructor) spriteLikeCount++;
      if ((typeof cur?.text === "string" || typeof cur?.text === "number") && cur?.style) textLikeCount++;
      const children = cur.children;
      if (Array.isArray(children)) {
        for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]);
      }
    }
    const topChildLabels = Array.isArray(root4?.children) ? root4.children.map((c) => c?.label || c?.constructor?.name || typeof c) : [];
    return { totalNodes, spriteLikeCount, textLikeCount, topChildLabels };
  }
  async function waitForCtors(app, renderer) {
    const attempts = [];
    pageWindow.__SNAIL_SKINS_CTORS_DEBUG__ = attempts;
    let iteration = 0;
    const snapshot3 = () => {
      const stage = app?.stage;
      const lor = renderer?.lastObjectRendered;
      const rStage = renderer?.stage;
      const walkRoot = stage || lor || rStage || null;
      attempts.push({
        at: Date.now(),
        hasAppStage: !!stage,
        appStageChildren: Array.isArray(stage?.children) ? stage.children.length : -1,
        hasLastObjectRendered: !!lor,
        lastObjectRenderedChildren: Array.isArray(lor?.children) ? lor.children.length : -1,
        hasRendererStage: !!rStage,
        rendererStageChildren: Array.isArray(rStage?.children) ? rStage.children.length : -1,
        documentHidden: typeof document !== "undefined" ? document.hidden : false,
        visibilityState: typeof document !== "undefined" ? document.visibilityState : "unknown",
        hasFocus: typeof document !== "undefined" ? document.hasFocus() : false,
        // The deep walk is costly: about once a second, not every 100 ms.
        inspect: walkRoot && iteration % 10 === 0 ? inspectStage(walkRoot) : null
      });
      iteration += 1;
    };
    const deadline = Date.now() + 1e4;
    while (Date.now() < deadline) {
      app=hooks?.app || app;renderer=hooks?.renderer || renderer;
      snapshot3();
      try {
        return getCtors(app);
      } catch {
      }
      if (app && !app.stage && renderer?.lastObjectRendered) {
        app.stage = renderer.lastObjectRendered;
      }
      await sleep(100);
    }
    snapshot3();
    return getCtors(app);
  }
  var init_resolvePixi = __esm({
    "src/game/sprites/pixi/resolvePixi.ts"() {
      "use strict";
      init_pageContext();
      init_hooks();
      init_pixi();
      init_async();
    }
  });

  // src/game/sprites/pixi/rendererHealth.ts
  function canvasOf(renderer) {
    return renderer?.canvas || renderer?.view?.canvas || renderer?.view || null;
  }
  function watchRendererHealth(state5, hooks2) {
    const pageWin = pageWindow;
    let staleStreak = 0;
    let needsCtorsRederive = false;
    const debugState3 = {
      checks: 0,
      staleStreak: 0,
      swaps: [],
      ctorsRederiveAttempts: 0,
      lastCtorsRederiveError: null
    };
    pageWin.__SNAIL_SKINS_RENDERER_HEALTH_DEBUG__ = debugState3;
    pageWin.setInterval(() => {
      try {
        debugState3.checks += 1;
        if (needsCtorsRederive) {
          debugState3.ctorsRederiveAttempts += 1;
          try {
            state5.ctors = getCtors(state5.app ?? state5.renderer);
            needsCtorsRederive = false;
            debugState3.lastCtorsRederiveError = null;
            console.info("[Snail with Skins] re-derived ctors from the new renderer");
          } catch (error) {
            debugState3.lastCtorsRederiveError = String(error?.message ?? error);
          }
        }
        const canvas = canvasOf(state5.renderer);
        const canvasHealthy = !!canvas && typeof document !== "undefined" && document.contains(canvas);
        if (canvasHealthy) {
          staleStreak = 0;
          debugState3.staleStreak = 0;
          return;
        }
        staleStreak += 1;
        debugState3.staleStreak = staleStreak;
        if (staleStreak < REQUIRED_STALE_STREAK) return;
        const freshRenderer = hooks2.renderer;
        if (!freshRenderer || freshRenderer === state5.renderer) return;
        const freshCanvas = canvasOf(freshRenderer);
        if (!freshCanvas || typeof document === "undefined" || !document.contains(freshCanvas)) return;
        console.info("[Snail with Skins] renderer canvas went stale, re-resolved a fresh one");
        debugState3.swaps.push({ at: Date.now(), fromCanvasInDoc: canvasHealthy });
        state5.renderer = freshRenderer;
        if (hooks2.app) state5.app = hooks2.app;
        needsCtorsRederive = true;
        staleStreak = 0;
        debugState3.staleStreak = 0;
      } catch (error) {
        console.warn("[Snail with Skins] renderer health check failed", error);
      }
    }, RENDERER_HEALTH_CHECK_MS);
  }
  var RENDERER_HEALTH_CHECK_MS, REQUIRED_STALE_STREAK;
  var init_rendererHealth = __esm({
    "src/game/sprites/pixi/rendererHealth.ts"() {
      "use strict";
      init_pageContext();
      init_pixi();
      RENDERER_HEALTH_CHECK_MS = 1e3;
      REQUIRED_STALE_STREAK = 3;
    }
  });

  // src/game/sprites/utils/path.ts
  function normalizeSegments(path) {
    const out = [];
    for (const part2 of path.split("/")) {
      if (part2 === "" || part2 === ".") continue;
      if (part2 === "..") {
        out.pop();
        continue;
      }
      out.push(part2);
    }
    return out.join("/");
  }
  function animParse(key2) {
    const parts = splitKey(key2);
    const last = parts[parts.length - 1];
    const match = last && last.match(/^(.*?)(?:[_-])(\d{1,6})(\.[a-z0-9]+)?$/i);
    if (!match) return null;
    const baseName = (match[1] || "") + (match[3] || "");
    const idx = Number(match[2]);
    if (!baseName || !Number.isFinite(idx)) return null;
    return { baseKey: parts.slice(0, -1).concat(baseName).join("/"), idx, frameKey: key2 };
  }
  var splitKey, joinPath, dirOf, relPath;
  var init_path = __esm({
    "src/game/sprites/utils/path.ts"() {
      "use strict";
      splitKey = (key2) => String(key2 || "").split("/").filter(Boolean);
      joinPath = (base, path) => base.replace(/\/?$/, "/") + String(path || "").replace(/^\//, "");
      dirOf = (path) => path.lastIndexOf("/") >= 0 ? path.slice(0, path.lastIndexOf("/") + 1) : "";
      relPath = (base, path) => typeof path === "string" ? normalizeSegments(path.startsWith("/") ? path.slice(1) : dirOf(base) + path) : path;
    }
  });

  // src/platform/environment.ts
  function isDiscordActivityContext() {
    try {
      return window.location.hostname.endsWith("discordsays.com");
    } catch {
      return false;
    }
  }
  function isInIframe() {
    try {
      return window.top !== window.self;
    } catch {
      return true;
    }
  }
  function hostOf(url) {
    if (!url) return null;
    try {
      return new URL(url).hostname;
    } catch {
      return null;
    }
  }
  function detectEnvironment() {
    const framed = isInIframe();
    const referrerHost = hostOf(document.referrer);
    const embeddedInDiscord = framed && !!referrerHost && /(^|\.)discord(app)?\.com$/i.test(referrerHost);
    return {
      surface: isDiscordActivityContext() || embeddedInDiscord ? "discord" : "web",
      host: location.hostname,
      origin: location.origin,
      isInIframe: framed,
      platform: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "mobile" : "desktop"
    };
  }
  function isDiscordSurface() {
    return detectEnvironment().surface === "discord";
  }
  var init_environment = __esm({
    "src/platform/environment.ts"() {
      "use strict";
    }
  });

  // src/platform/http.ts
  function hasGm() {
    return typeof GM_xmlhttpRequest === "function";
  }
  function gmRequest(req, kind) {
    return new Promise((resolve, reject2) => {
      if (!hasGm()) {
        reject2(new Error("GM_xmlhttpRequest not available"));
        return;
      }
      let deadline;
      if (req.timeoutMs) {
        deadline = setTimeout(
          () => reject2(new Error(`Hard timeout for ${req.url}`)),
          req.timeoutMs + HARD_DEADLINE_GRACE_MS
        );
      }
      const settle = () => clearTimeout(deadline);
      const details2 = {
        method: req.method ?? "GET",
        url: req.url,
        onload: (res) => {
          settle();
          const body = kind === "text" ? res.responseText : res.response;
          resolve({ status: res.status, ok: isOk(res.status), body: body ?? null });
        },
        onerror: () => {
          settle();
          reject2(new Error(`Network error for ${req.url}`));
        },
        ontimeout: () => {
          settle();
          reject2(new Error(`Timeout for ${req.url}`));
        }
      };
      if (kind !== "text") details2.responseType = kind;
      if (req.headers) details2.headers = req.headers;
      if (req.body !== void 0) details2.data = req.body;
      if (req.noCache) details2.nocache = true;
      if (req.timeoutMs) details2.timeout = req.timeoutMs;
      GM_xmlhttpRequest(details2);
    });
  }
  async function fetchRequest(req, kind) {
    const res = await fetch(req.url, {
      method: req.method ?? "GET",
      headers: req.headers,
      body: req.body,
      cache: req.noCache ? "no-store" : void 0
    });
    const body = kind === "blob" ? await res.blob() : kind === "arraybuffer" ? await res.arrayBuffer() : await res.text();
    return { status: res.status, ok: res.ok, body };
  }
  async function request(req, kind) {
    if (req.preferGm) {
      if (hasGm()) {
        try {
          const res = await gmRequest(req, kind);
          if (res.ok) return res;
        } catch {
        }
      }
      return fetchRequest(req, kind);
    }
    if (isDiscordActivityContext()) return gmRequest(req, kind);
    try {
      return await fetchRequest(req, kind);
    } catch (error) {
      if (!hasGm()) throw error;
      return gmRequest(req, kind);
    }
  }
  async function getOk(url, kind, options2) {
    const res = await request({ ...options2, url }, kind);
    if (!res.ok || res.body == null) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.body;
  }
  async function getJSON(url, options2) {
    return JSON.parse(await getText(url, options2));
  }
  var HARD_DEADLINE_GRACE_MS, isOk, getText, getBlob;
  var init_http = __esm({
    "src/platform/http.ts"() {
      "use strict";
      init_environment();
      HARD_DEADLINE_GRACE_MS = 2e3;
      isOk = (status2) => status2 >= 200 && status2 < 300;
      getText = (url, options2) => getOk(url, "text", options2);
      getBlob = (url, options2) => getOk(url, "blob", options2);
    }
  });

  // src/game/sprites/data/assetFetcher.ts
  function blobToImage(blob) {
    return new Promise((resolve, reject2) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject2(new Error("decode fail"));
      };
      img.src = url;
    });
  }
  function isKtx2Path(path) {
    return typeof path === "string" && path.toLowerCase().endsWith(".ktx2");
  }
  function matchesManagedTexture(bt, imgName) {
    if (!bt) return false;
    const needle = imgName.toLowerCase();
    if (typeof bt.label === "string" && bt.label.toLowerCase().includes(needle)) return true;
    if (typeof bt.cacheId === "string" && bt.cacheId.toLowerCase().includes(needle)) return true;
    const resUrl = bt.resource?.url || bt.resource?.src || bt.source?.url || bt.source?.src || "";
    if (typeof resUrl === "string" && resUrl.toLowerCase().includes(needle)) return true;
    if (Array.isArray(bt.textureCacheIds)) {
      for (const id of bt.textureCacheIds) {
        if (typeof id === "string" && id.toLowerCase().includes(needle)) return true;
      }
    }
    return false;
  }
  function getManagedTextures(renderer) {
    const candidates = [
      renderer?.textureGC?.managedTextures,
      renderer?.texture?.managedTextures,
      renderer?.texture?._managedTextures,
      renderer?.textureSystem?.managedTextures
    ];
    for (const list of candidates) {
      if (Array.isArray(list) && list.length) return list;
    }
    return [];
  }
  async function loadKtx2AsTexture(imgName, renderer, ctors, timeoutMs = 3e3) {
    const root4 = pageWindow;
    const PIXI = root4.PIXI;
    if (PIXI?.Assets?.load) {
      try {
        return await PIXI.Assets.load({ src: imgName, loadParser: "loadTextures" });
      } catch {
      }
    }
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const managed = getManagedTextures(renderer);
      for (const bt of managed) {
        if (matchesManagedTexture(bt, imgName)) {
          if (ctors?.Texture && typeof bt.frame === "undefined" && typeof bt.width === "number") {
            try {
              return new ctors.Texture(bt);
            } catch {
            }
          }
          return bt;
        }
      }
      await new Promise((r) => root4.setTimeout(r, 250));
    }
    if (ctors?.Texture?.from) {
      for (const alias of [imgName, imgName.replace(/^.*\//, "")]) {
        try {
          const cached2 = ctors.Texture.from(alias);
          if (cached2 && cached2 !== ctors.Texture.EMPTY) return cached2;
        } catch {
        }
      }
    }
    throw new Error(`KTX2 base texture not found in renderer for "${imgName}"`);
  }
  function srcPath(entry) {
    if (typeof entry === "string") return entry;
    return typeof entry?.src === "string" && entry.src ? entry.src : null;
  }
  function srcResolution(entry) {
    if (typeof entry === "string") return 1;
    const value = Number(entry?.resolution);
    return Number.isFinite(value) && value > 0 ? value : 1;
  }
  function isAtlasJsonPath(path) {
    return path.endsWith(".json") && path !== "manifest.json" && !path.startsWith("audio/");
  }
  function extractAtlasJsons(manifest) {
    const jsons = /* @__PURE__ */ new Set();
    for (const bundle of manifest.bundles || []) {
      for (const asset of bundle.assets || []) {
        let best = null;
        for (const entry of asset.src || []) {
          const path = srcPath(entry);
          if (!path || !isAtlasJsonPath(path)) continue;
          const resolution = srcResolution(entry);
          if (!best || resolution > best.resolution) best = { path, resolution };
        }
        if (best) jsons.add(best.path);
      }
    }
    return jsons;
  }
  async function loadAtlasJsons(base, manifest) {
    const jsons = extractAtlasJsons(manifest);
    const seen = /* @__PURE__ */ new Set();
    const data = {};
    const loadOne = async (path) => {
      if (seen.has(path)) return;
      seen.add(path);
      const json = await getJSON2(joinPath(base, path));
      data[path] = json;
      if (json?.meta?.related_multi_packs) {
        for (const rel of json.meta.related_multi_packs) {
          await loadOne(relPath(path, rel));
        }
      }
    };
    for (const p of jsons) {
      await loadOne(p);
    }
    return data;
  }
  var ASSET_REQUEST, getJSON2, getBlob2;
  var init_assetFetcher = __esm({
    "src/game/sprites/data/assetFetcher.ts"() {
      "use strict";
      init_path();
      init_http();
      init_pageContext();
      ASSET_REQUEST = { preferGm: true, timeoutMs: 5e3 };
      getJSON2 = (url) => getJSON(url, ASSET_REQUEST);
      getBlob2 = (url) => getBlob(url, ASSET_REQUEST);
    }
  });

  // src/game/sprites/pixi/atlasToTextures.ts
  function mkRect(Rectangle, x, y, w, h2) {
    return new Rectangle(x, y, w, h2);
  }
  function mkSubTex(Texture, baseTex, frame, orig, trim, rotate, anchor) {
    let t;
    const src = baseTex?.source ?? baseTex?.baseTexture ?? baseTex;
    try {
      t = new Texture({ source: src, frame, orig, trim: trim || void 0, rotate: rotate || 0 });
    } catch {
      try {
        t = new Texture(src, frame, orig, trim || void 0, rotate || 0);
      } catch {
        t = new Texture(baseTex, frame, orig, trim || void 0, rotate || 0);
      }
    }
    try {
      if (t && !t.label) t.label = frame?.width && frame?.height ? `sub:${frame.width}x${frame.height}` : "subtex";
    } catch {
    }
    if (anchor) {
      const target = t;
      if (target.defaultAnchor?.set) {
        try {
          target.defaultAnchor.set(anchor.x, anchor.y);
        } catch {
        }
      }
      if (target.defaultAnchor && !target.defaultAnchor.set) {
        target.defaultAnchor.x = anchor.x;
        target.defaultAnchor.y = anchor.y;
      }
      if (!target.defaultAnchor) {
        target.defaultAnchor = { x: anchor.x, y: anchor.y };
      }
    }
    try {
      t?.updateUvs?.();
    } catch {
    }
    return t;
  }
  function buildAtlasTextures(data, baseTex, texMap, atlasBases, ctors) {
    const { Texture, Rectangle } = ctors;
    try {
      if (baseTex && !baseTex.label) baseTex.label = data?.meta?.image || "atlasBase";
    } catch {
    }
    rememberBaseTex(baseTex, atlasBases);
    for (const [k, fd] of Object.entries(data.frames)) {
      const fr = fd.frame;
      const rot = fd.rotated ? 2 : 0;
      const w = fd.rotated ? fr.h : fr.w;
      const h2 = fd.rotated ? fr.w : fr.h;
      const frame = mkRect(Rectangle, fr.x, fr.y, w, h2);
      const ss = fd.sourceSize || { w: fr.w, h: fr.h };
      const orig = mkRect(Rectangle, 0, 0, ss.w, ss.h);
      let trim = null;
      if (fd.trimmed && fd.spriteSourceSize) {
        const s = fd.spriteSourceSize;
        trim = mkRect(Rectangle, s.x, s.y, s.w, s.h);
      }
      const t = mkSubTex(Texture, baseTex, frame, orig, trim, rot, fd.anchor || null);
      try {
        t.label = k;
      } catch {
      }
      rememberBaseTex(t, atlasBases);
      texMap.set(k, t);
    }
  }
  var isAtlas;
  var init_atlasToTextures = __esm({
    "src/game/sprites/pixi/atlasToTextures.ts"() {
      "use strict";
      init_pixi();
      isAtlas = (j) => j && typeof j === "object" && j.frames && j.meta && typeof j.meta.image === "string";
    }
  });

  // src/game/gameVersion.ts
  function fromUrls(urls) {
    for (const url of urls) {
      const match = url && url.match(VERSION_IN_URL);
      if (match?.[1]) return match[1];
    }
    return null;
  }
  function fromGlobals() {
    const root4 = pageWindow;
    const gv = root4.gameVersion || root4.MG_gameVersion || root4.__SNAIL_SKINS_GAME_VERSION__;
    if (!gv) return null;
    try {
      if (typeof gv.getVersion === "function") return gv.getVersion() ? String(gv.getVersion()) : null;
      if (typeof gv.get === "function") return gv.get() ? String(gv.get()) : null;
      if (typeof gv === "string") return gv;
    } catch {
    }
    return null;
  }
  function detectGameVersion(doc) {
    if (gameVersion) return gameVersion;
    const d = doc ?? (typeof document !== "undefined" ? document : null);
    const scripts = d ? Array.from(d.scripts, (s) => s.src) : [];
    const links = d ? Array.from(d.querySelectorAll("link[href]"), (l) => l.href) : [];
    const found = fromUrls(scripts) ?? fromGlobals() ?? fromUrls(links);
    if (found) gameVersion = found;
    return found;
  }
  var gameVersion, VERSION_IN_URL;
  var init_gameVersion = __esm({
    "src/game/gameVersion.ts"() {
      "use strict";
      init_pageContext();
      gameVersion = null;
      VERSION_IN_URL = /\/(?:r\/\d+\/)?version\/([^/]+)/;
    }
  });

  // src/game/sprites/index.ts
  function whenAtlasBundleReady() {
    return atlasBundleReady;
  }
  function getAtlasBundle() {
    return atlasBundle;
  }
  async function waitForGameVersion(timeoutMs = 12e3) {
    const deadline = Date.now() + timeoutMs;
    for (; ; ) {
      const version = detectGameVersion();
      if (version) return version;
      if (Date.now() >= deadline) throw new Error("Game version not found.");
      await sleep(120);
    }
  }
  async function prefetchAtlas(base) {
    try {
      const manifest = await getJSON2(joinPath(base, "manifest.json"));
      const atlasJsons = await loadAtlasJsons(base, manifest);
      const blobs = /* @__PURE__ */ new Map();
      for (const [path, data] of Object.entries(atlasJsons)) {
        if (!isAtlas(data) || !Object.keys(data.frames).some(key => categoryFor(key))) continue;
        const imgPath = relPath(path, data.meta.image);
        if (isKtx2Path(imgPath)) continue;
        try {
          blobs.set(imgPath, await getBlob2(joinPath(base, imgPath)));
        } catch {
        }
      }
      return { base, atlasJsons, blobs };
    } catch {
      // Modern releases moved hashed KTX2 pages out of /version/.../assets.
      // The public API supplies the same frame keys/coordinates. No whole atlas
      // download/decompression is necessary to hide an existing GPU texture.
      const data=await getJSON2('https://mg-api.ariedam.fr/assets/sprite-data?full=1');
      return bundleFromSpriteData(data,base);
    }
  }
  async function loadTextures(base, prefetched) {
    const usePrefetched = prefetched && prefetched.base === base ? prefetched : null;
    if(usePrefetched?.apiCatalog){atlasBundle=usePrefetched;atlasBundleResolve?.(atlasBundle);atlasBundleResolve=null;ctx.state.loaded=true;return;}
    const atlasJsons = usePrefetched?.atlasJsons ?? await loadAtlasJsons(base, await getJSON2(joinPath(base, "manifest.json")));
    atlasBundle = usePrefetched ?? { base, atlasJsons, blobs: /* @__PURE__ */ new Map() };
    atlasBundleResolve?.(atlasBundle);
    atlasBundleResolve = null;
    const ctors = ctx.state.ctors;
    if (!ctors?.Texture || !ctors?.Rectangle) throw new Error("PIXI constructors missing");
    for (const [path, data] of Object.entries(atlasJsons)) {
      if (!isAtlas(data) || !Object.keys(data.frames).some(key => categoryFor(key))) continue;
      if (SKIPPED_ATLAS_PATTERNS.some((re) => re.test(path))) continue;
      const imgPath = relPath(path, data.meta.image);
      try {
        let baseTex;
        if (isKtx2Path(imgPath)) {
          baseTex = await loadKtx2AsTexture(imgPath, ctx.state.renderer, ctors);
        } else {
          const blob = usePrefetched?.blobs.get(imgPath) ?? await getBlob2(joinPath(base, imgPath));
          baseTex = ctors.Texture.from(await blobToImage(blob));
        }
        buildAtlasTextures(data, baseTex, ctx.state.tex, ctx.state.atlasBases, {
          Texture: ctors.Texture,
          Rectangle: ctors.Rectangle
        });
      } catch (error) {
        console.warn("[Snail with Skins] skipping atlas (texture load failed)", { path, imgPath, error });
      }
    }
    ctx.state.loaded = true;
  }
  function ensureDocumentReady() {
    if (document.readyState !== "loading") return Promise.resolve();
    return new Promise((resolve) => {
      document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
    });
  }
  async function start() {
    if (ctx.state.started) return;
    ctx.state.started = true;
    let version;
    try {
      version = await waitForGameVersion();
      console.info("[Snail with Skins] game version resolved", version);
    } catch (err) {
      console.error("[Snail with Skins] failed to resolve game version", err);
      throw err;
    }
    const base = `${ctx.cfg.origin.replace(/\/$/, "")}/version/${version}/assets/`;
    if (!prefetchPromise) prefetchPromise = prefetchAtlas(base).then(value=>({value}),error=>({error}));
    const { app, renderer: resolvedRenderer, version: pixiVersion } = await resolvePixiFast(hooks);
    await ensureDocumentReady();
    const renderer = resolvedRenderer || app?.renderer || app?.render || null;
    ctx.state.ctors = await waitForCtors(app, renderer);
    ctx.state.app = hooks.app || app;
    ctx.state.renderer = renderer;
    ctx.state.version = pixiVersion ?? version;
    ctx.state.base = base;
    watchRendererHealth(ctx.state, hooks);
    pageWindow.__SNAIL_SKINS_SPRITE_STATE__ = ctx.state;
    const prefetched=await prefetchPromise;
    if(prefetched.error){prefetchPromise=null;throw prefetched.error;}
    await loadTextures(ctx.state.base,prefetched.value);
    console.log("[Snail with Skins] ready", {
      version: ctx.state.version,
      pixi: version,
      textures: ctx.state.tex.size
    });
  }
  async function startWithRetry() {
    let retryDelay = 5e3;
    for (; ; ) {
      try {
        await start();
        return;
      } catch (err) {
        console.error("[Snail with Skins] failed, retrying", err);
        pageWindow.dispatchEvent(new pageWindow.CustomEvent('snail-with-skins:load-error',{detail:{message:err.message || String(err)}}));
        ctx.state.started = false;
        await sleep(retryDelay);retryDelay=Math.min(30000,retryDelay*2);
      }
    }
  }
  var ctx, hooks, prefetchPromise, atlasBundle, atlasBundleResolve, atlasBundleReady, SKIPPED_ATLAS_PATTERNS;
  var init_sprites = __esm({
    "src/game/sprites/index.ts"() {
      "use strict";
      init_pageContext();
      init_context();
      init_hooks();
      init_resolvePixi();
      init_rendererHealth();
      init_async();
      init_assetFetcher();
      init_atlasToTextures();
      init_path();
      init_gameVersion();
      ctx = spriteContext;
      hooks = createPixiHooks();
      setPixiHooks(hooks);
      prefetchPromise = null;
      atlasBundle = null;
      atlasBundleResolve = null;
      atlasBundleReady = new Promise((resolve) => {
        atlasBundleResolve = resolve;
      });
      SKIPPED_ATLAS_PATTERNS = [/(^|\/)weather(-\d+x)?\.json$/i];
      void startWithRetry();
    }
  });


const APP_NAME = 'Snail with Skins';
const CONFIG_KEY = 'snail-with-skins.v1';
const DEFAULT_RULE = Object.freeze({ hidden:false });
const CATEGORIES = ['plant', 'mutation', 'mutation-overlay'];
const ownKey = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
const copy = value => JSON.parse(JSON.stringify(value));
function categoryFor(key) {
  const parts = String(key).split('/').filter(Boolean);
  if (['sprite','sprites'].includes(parts[0])) parts.shift();
  if (['plant','tall-plant','crop'].includes(parts[0])) return 'plant';
  return ['mutation','mutation-overlay'].includes(parts[0]) ? parts[0] : null;
}
function objectFor(key) {
  return String(key).replace(/[_-]\d{1,6}(?=(?:\.[a-z0-9]+)?$)/i, '');
}
function newConfig() { return { version:1, enabled:true, groups:{}, objects:{}, frames:{} }; }
function validRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('잘못된 스킨 설정입니다.');
  const rule = {};
  if (ownKey(raw,'hidden')) {
    if (typeof raw.hidden !== 'boolean') throw Error('숨기기 값이 잘못되었습니다.');
    rule.hidden = raw.hidden;
  }
  // Prior releases also saved opacity, scale and uploaded image IDs.
  return rule;
}
function readConfig(raw) {
  const out = newConfig();
  if (!raw || raw.version !== 1 || typeof raw.enabled !== 'boolean') throw Error('지원하지 않는 설정입니다.');
  out.enabled = raw.enabled;
  for (const scope of ['groups','objects','frames']) {
    if (!raw[scope] || typeof raw[scope] !== 'object' || Array.isArray(raw[scope])) throw Error('설정 목록이 잘못되었습니다.');
    for (const [key,value] of Object.entries(raw[scope])) {
      if (scope === 'groups' ? !CATEGORIES.includes(key) : !categoryFor(key)) continue;
      const rule=validRule(value);
      if(ownKey(rule,'hidden'))Object.defineProperty(out[scope],key,{value:rule,enumerable:true,configurable:true,writable:true});
    }
  }
  return out;
}
function resolveRule(config, frameKey) {
  const category = categoryFor(frameKey);
  if (!category || !config.enabled) return { ...DEFAULT_RULE };
  return { ...DEFAULT_RULE, ...config.groups[category], ...config.objects[objectFor(frameKey)], ...config.frames[frameKey] };
}
function rectOf(texture) { return texture?.frame ?? texture?._frame; }
function sourceOfTexture(texture) { return texture?.source ?? texture?._source ?? texture?.baseTexture; }
function rectSignature(rect) { return rect && [rect.x,rect.y,rect.width,rect.height].join('|'); }
function atlasName(value) {
  const name=String(value || '').split(/[?#]/)[0].split('/').pop().replace(/\.(?:png|webp|ktx2|jpg|json)$/i,'').toLowerCase();
  return /^(sprites-\d+)(?:\.|$)/.exec(name)?.[1] || name;
}
function atlasHints(source) {
  return [source?.label,source?.cacheId,source?.resource?.url,source?.resource?.src,source?.resource?._url,source?.resource?.source?.src,source?.resource?.src,source?.source?.src,...(source?.textureCacheIds || [])].map(atlasName).filter(Boolean);
}
function assignTextureSource(texture, source) {
  try { texture.source = source; } catch (_) {}
  if (sourceOfTexture(texture) === source) return true;
  for (const field of ['_source','baseTexture','_baseTexture']) {
    try { texture[field] = source; } catch (_) {}
    if (sourceOfTexture(texture) === source) return true;
  }
  return false;
}
function updateTexture(texture) {
  texture.updateUvs?.();
  texture.update?.();
  texture.emit?.('update', texture);
}
function patchTexture(texture, source, canvas, scale) {
  const frame = rectOf(texture);
  if (!frame || !source) return null;
  const snapshot = { texture, source:sourceOfTexture(texture), frame:{...frame}, orig:texture.orig && {...texture.orig}, trim:texture.trim && {...texture.trim}, rotate:texture.rotate, dynamic:texture.dynamic };
  if (!assignTextureSource(texture,source)) throw Error('게임 텍스처를 변경할 수 없습니다.');
  try {
    frame.x=0; frame.y=0; frame.width=canvas.width; frame.height=canvas.height;
    // Scale the logical bounds as well, so enlarging does not crop the image.
    if (texture.orig) {
      texture.orig.width = snapshot.orig.width * scale;
      texture.orig.height = snapshot.orig.height * scale;
    }
    if (texture.trim) {
      texture.trim.x = snapshot.trim.x * scale; texture.trim.y = snapshot.trim.y * scale;
      texture.trim.width=canvas.width; texture.trim.height=canvas.height;
    }
    texture.rotate=0;
    texture.dynamic=true;
    updateTexture(texture);
    return snapshot;
  } catch (error) { restoreTexture(snapshot); throw error; }
}
function restoreTexture(snapshot) {
  const {texture,source,frame,orig,trim,rotate,dynamic} = snapshot;
  if (texture.destroyed) return;
  if (!assignTextureSource(texture,source)) throw Error('원본 텍스처 복구에 실패했습니다.');
  Object.assign(rectOf(texture),frame);
  if (orig && texture.orig) Object.assign(texture.orig,orig);
  if (trim && texture.trim) Object.assign(texture.trim,trim);
  texture.rotate=rotate;
  updateTexture(texture);
  texture.dynamic=dynamic;
}
function targetsFrom(bundle) {
  const targets = new Map();
  for (const [path,data] of Object.entries(bundle.atlasJsons)) {
    for (const [key,fd] of Object.entries(data?.frames || {})) {
      if (!categoryFor(key) || !(fd.frame?.w>0 && fd.frame?.h>0)) continue;
      const fr=fd.frame;
      targets.set(key,{key,object:objectFor(key),category:categoryFor(key),atlas:atlasName(data.meta.image),width:fr.w,height:fr.h,apiImage:fd.apiImage || '',rect:{x:fr.x,y:fr.y,width:fd.rotated?fr.h:fr.w,height:fd.rotated?fr.w:fr.h}});
    }
  }
  return targets;
}
function bundleFromSpriteData(data,base) {
  if(!data || !Array.isArray(data.categories))throw Error('최신 이미지 목록 형식 오류');
  const version=String(base).match(/\/version\/([^/]+)\//)?.[1],apiVersion=String(data.baseUrl || '').match(/\/version\/([^/]+)\//)?.[1];
  if(version&&apiVersion&&version!==apiVersion)throw Error('게임과 이미지 API 버전이 달라 갱신을 기다립니다.');
  const atlasJsons={};let count=0;
  for(const group of data.categories)for(const item of Array.isArray(group.items)?group.items:[]) {
    const key=item.key || item.id,fr=item.frame;
    if(typeof key!=='string'||!categoryFor(key)||!fr||![fr.x,fr.y,fr.w,fr.h].every(Number.isFinite)||fr.x<0||fr.y<0||fr.w<=0||fr.h<=0||fr.w>32768||fr.h>32768)continue;
    let url;try{url=new URL(item.url);if(url.protocol!=='https:'||!['magicgarden.gg','mg-api.ariedam.fr'].includes(url.hostname))continue;}catch{continue;}
    const path=url.pathname.split('/').pop()+'.json';
    if(!atlasJsons[path])atlasJsons[path]={frames:{},meta:{image:url.href}};
    const cat=typeof item.cat==='string'?item.cat:group.cat,name=typeof item.name==='string'?item.name:key.split('/').pop();
    atlasJsons[path].frames[key]={...item,frame:{...fr},apiImage:`https://mg-api.ariedam.fr/assets/sprites/${encodeURIComponent(cat)}/${encodeURIComponent(name)}.png${apiVersion?`?v=${encodeURIComponent(apiVersion)}`:''}`};
    if(++count>20000)throw Error('이미지 목록이 너무 큽니다.');
  }
  if(!count)throw Error('최신 API에서 작물·변이 이미지를 찾지 못했습니다.');
  return {base,atlasJsons,blobs:new Map(),apiCatalog:true};
}
function createMatcher(targets, cachedTextures, snapshots = new Map()) {
  const identities=new Map(), byRect=new Map(), sourceAtlases=new Map();
  for (const target of targets.values()) {
    const texture=cachedTextures.get(target.key);
    if (texture) {
      identities.set(texture,target);
      const source=snapshots.get(texture)?.source ?? sourceOfTexture(texture);
      if (source) {
        if (!sourceAtlases.has(source)) sourceAtlases.set(source,new Set());
        sourceAtlases.get(source).add(target.atlas);
      }
    }
    const sig=rectSignature(target.rect);
    if (!byRect.has(sig)) byRect.set(sig,[]);
    byRect.get(sig).push(target);
  }
  return texture => {
    if (identities.has(texture)) return identities.get(texture);
    const label=texture?.label;
    if (targets.has(label)) return targets.get(label);
    const original=snapshots.get(texture);
    const source=original?.source ?? sourceOfTexture(texture);
    const names=new Set([...(sourceAtlases.get(source) || []),...atlasHints(source)]);
    const matches=(byRect.get(rectSignature(original?.frame ?? rectOf(texture))) || []).filter(t=>names.has(t.atlas));
    // Never guess from rectangle alone: pets/decor may use the same coordinates.
    return matches.length===1 ? matches[0] : null;
  };
}
// Keep pure configuration and texture operations directly testable in Node.
if (typeof module !== 'undefined' && module.exports) {
  module.exports={newConfig,readConfig,resolveRule,categoryFor,objectFor,createMatcher,patchTexture,restoreTexture,bundleFromSpriteData,targetsFrom,atlasName};
} else {
  void bootSkins();
}

async function bootSkins() {
  const root=typeof unsafeWindow!=='undefined' && unsafeWindow ? unsafeWindow : window;
  if (root.__SNAIL_WITH_SKINS__) return;
  const api={version:'1.0.0'};
  root.__SNAIL_WITH_SKINS__=api;
  let config=newConfig(), targets=new Map(), selectedCategory='plant';
  let ui, lastRenderer, revision=0, work=Promise.resolve(), applying=false;
  const snapshots=new Map(),appliedNodes=new Set(),hiddenBaked=new Map();
  let hiddenFrames=new Set(),transparent=null,catalog=null,plantRanks=new Map(),mutationOrder=[];
  let status='게임과 이미지 목록을 기다리는 중…', error='', cacheNotice='';
  try { const stored=localStorage.getItem(CONFIG_KEY); if (stored) config=readConfig(JSON.parse(stored)); }
  catch (e) { error=`저장된 설정을 불러오지 못했습니다: ${e.message}`; }
  root.addEventListener('snail-with-skins:load-error',event=>{status='게임 이미지 연결 재시도 대기';report(Error(event.detail?.message || '이미지 연결 실패'));});
  init_sprites();
  // Frames can be decoded before the sprite bridge finishes its atlas pass.
  api.ready=false;
  api.getConfig=()=>copy(config);
  api.setEnabled=on=>{config.enabled=!!on;change();render();return work;};
  api.refresh=()=>queueApply();
  let panelOpen=false,publishedEnabled=config.enabled;
  api.setPanelOpen=on=>{panelOpen=!!on;if(ui){ui.panel.hidden=!panelOpen;if(panelOpen)render();}};
  root.dispatchEvent(new Event('snail-with-skins:config-change'));
  api.setCatalog=(data,orderedPlants)=>{
    if(!data?.plants||data===catalog)return;
    catalog=data;
    plantRanks=new Map();
    for(const [rank,id] of orderedPlants.entries()) {
      const item=data.plants[id];
      for(const url of [item?.crop?.sprite,item?.plant?.sprite,item?.plant?.immatureSprite,item?.plant?.activeState?.sprite]) {
        if(!url)continue;
        const frame=url.split('/').pop().split('?')[0].replace(/\.png$/i,'');
        if(!plantRanks.has(frame))plantRanks.set(frame,rank);
      }
    }
    mutationOrder=[...new Set(['Gold','Rainbow',...(data.enums?.mutationTierOrder || []),...Object.keys(data.mutations || {})])].reverse();
    if(ui&&!ui.panel.hidden)render();
  };
  function save() {
    try { localStorage.setItem(CONFIG_KEY,JSON.stringify(config)); }
    catch (e) { throw Error(`설정을 저장하지 못했습니다: ${e.message}`); }
  }
  function change() {
    if(publishedEnabled!==config.enabled){publishedEnabled=config.enabled;root.dispatchEvent(new Event('snail-with-skins:config-change'));}
    revision++;
    try { save(); } catch (e) { report(e); }
    queueApply();
  }
  function report(e) { error=e.message || String(e); renderStatus(); console.warn(`[${APP_NAME}]`,e); }
  function queueApply() {
    const version=revision;
    work=work.then(()=>applyAll(version)).catch(report);
    return work;
  }
  function cacheTexture(key) {
    const Texture=getSpriteState().ctors?.Texture;
    try { const t=Texture?.from(key); if (t && t!==Texture.EMPTY && rectOf(t)) return t; } catch (_) {}
    for (const cache of [root.PIXI?.Assets,root.PIXI?.Cache]) {
      try { const t=cache?.get?.(key); if (t && rectOf(t)) return t; } catch (_) {}
    }
    return null;
  }
  function walkSprites() {
    const state=getSpriteState(), nodes=[], seen=new Set();
    const stack=[state.app?.stage,state.renderer?.lastObjectRendered,state.renderer?.stage];
    while (stack.length && seen.size<40000) {
      const node=stack.pop();
      if (!node || seen.has(node) || node.destroyed) continue;
      seen.add(node);
      if (node.texture && rectOf(node.texture)) nodes.push(node);
      if (Array.isArray(node.children)) for (const child of node.children) stack.push(child);
    }
    return nodes;
  }
  function poke(node) {
    if (!node || node.destroyed) return;
    try {
      const t=node.texture, empty=getSpriteState().ctors?.Texture?.EMPTY;
      if (empty && t && t!==empty) {node.texture=empty;node.texture=t;}
      else node.onViewUpdate?.();
    } catch (_) {}
  }
  function renderCache() {
    const state=getSpriteState();
    return [getPixiApp(),state.app,state.renderer].find(holder=>holder?.renderTextureCache)?.renderTextureCache;
  }
  function rebake() {
    const cache=renderCache(),update=cache?.rebakeAll || cache?.evictIdleAndRebake;
    if(typeof update==='function'){update.call(cache);cacheNotice='';}
    else cacheNotice='합성된 이미지의 갱신이 늦을 수 있습니다.';
  }
  function applyBakedColors(nodes) {
    const colors=['Gold','Rainbow'].filter(id=>resolveRule(config,'sprite/mutation/'+id).hidden);
    const textures=new Set();
    if(colors.length)for(const entry of renderCache()?.snapshotEntries?.() || []) {
      const match=/^sprite\/(?:plant|tall-plant|crop)\/[^,]+-([a-z,]+)$/i.exec(entry.key);
      if(match && match[1].split(',').some(id=>colors.includes(id)))textures.add(entry.texture);
    }
    const activeNodes=new Set(nodes);
    for(const [node,visible] of hiddenBaked)if(node.destroyed||!activeNodes.has(node)||!textures.has(node.texture)){
      if(!node.destroyed)node.visible=visible;
      hiddenBaked.delete(node);
    }
    for(const node of nodes)if(textures.has(node.texture)){
      if(!hiddenBaked.has(node))hiddenBaked.set(node,node.visible);
      node.visible=false;
    }
  }
  function restoreAll() {
    const failed=[];
    for (const [texture,snapshot] of snapshots) {
      try { restoreTexture(snapshot);snapshots.delete(texture); } catch (e) {failed.push(e);}
    }
    for (const node of appliedNodes) poke(node);
    appliedNodes.clear();
    if (failed.length) throw failed[0];
    for(const [node,visible] of hiddenBaked)if(!node.destroyed)node.visible=visible;
    hiddenBaked.clear();
    api.appliedTextures=0;
    transparent?.destroy?.(true);transparent=null;
  }
  async function applyAll(version) {
    if (!api.ready || version!==revision) return;
    applying=true;error='';renderStatus();
    try {
      restoreAll();
      if(!config.enabled){rebake();status='전체 적용 OFF · 원래 모습으로 표시합니다.';return;}
      hiddenFrames=new Set([...targets.keys()].filter(key=>resolveRule(config,key).hidden));
      if(hiddenFrames.size) {
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        transparent=getSpriteState().ctors.Texture.from(canvas);
      }
      // Restore the baked images even when the last hidden frame was cleared.
      status='전체 적용 ON · 숨김 적용 0개';
      const updated=applyDiscovered();if(!updated)rebake();
    } finally {applying=false;renderStatus();}
  }
  function applyDiscovered() {
    if(!config.enabled)return false;
    if(!hiddenFrames.size&&!resolveRule(config,'sprite/mutation/Gold').hidden&&!resolveRule(config,'sprite/mutation/Rainbow').hidden)return false;
    const nodes=walkSprites(),cached=new Map();
    for(const key of hiddenFrames){const texture=cacheTexture(key);if(texture)cached.set(key,texture);}
    const match=createMatcher(targets,cached,snapshots);
    const candidates=new Set([...cached.values(),...nodes.map(n=>n.texture)]);
    const catalogTextures=new Set(getSpriteState().tex.values());
    let changed=false;
    for(const texture of candidates) {
      if(snapshots.has(texture)||catalogTextures.has(texture)||texture.destroyed)continue;
      const target=match(texture);
      if(!target||!hiddenFrames.has(target.key)||!transparent)continue;
      const snapshot=patchTexture(texture,sourceOfTexture(transparent),{width:1,height:1},1);
      if(snapshot){snapshots.set(texture,snapshot);changed=true;}
    }
    for(const node of nodes)if(snapshots.has(node.texture)){if(!appliedNodes.has(node))poke(node);appliedNodes.add(node);}
    for(const node of appliedNodes)if(node.destroyed||!node.parent)appliedNodes.delete(node);
    for(const texture of snapshots.keys())if(texture.destroyed)snapshots.delete(texture);
    if(changed)rebake();
    applyBakedColors(nodes);
    api.appliedTextures=snapshots.size+hiddenBaked.size;
    status='전체 적용 ON · 숨김 적용 '+api.appliedTextures+'개';
    renderStatus();return changed;
  }
  async function connect() {
    try {
      status='게임 이미지 목록을 불러오는 중…';renderStatus();
      const bundle=await whenAtlasBundleReady();
      // Atlas metadata is published before its textures finish loading.
      while (!getSpriteState().loaded) await new Promise(r=>setTimeout(r,150));
      targets=targetsFrom(bundle);
      if (!targets.size) throw Error('지원하는 Plant / Mutation 이미지를 찾지 못했습니다.');
      api.ready=true;api.targetCount=targets.size;lastRenderer=getSpriteState().renderer;
      render();await queueApply();
    } catch(e) {report(e);}
  }
  await new Promise(resolve=>{if (document.body) resolve();else document.addEventListener('DOMContentLoaded',resolve,{once:true});});
  mountUI();
  void connect();
  setInterval(()=>{
    if (!api.ready || applying) return;
    const current=getSpriteState().renderer;
    if (current && current!==lastRenderer) {
      lastRenderer=current;revision++;queueApply();
    } else {
      try {applyDiscovered();} catch(e) {report(e);}
    }
  },1500);

  function element(tag,text,className) {
    const el=document.createElement(tag);if (text!==undefined) el.textContent=text;if (className) el.className=className;return el;
  }
  function button(text,fn,className) {
    const el=element('button',text,className);el.type='button';
    el.onclick=()=>Promise.resolve().then(fn).catch(report);return el;
  }
  function mountUI() {
    const host=element('div');host.id='snail-with-skins';document.body.append(host);
    const shadow=host.attachShadow({mode:'open'});
    const style=element('style');style.textContent=SKINS_CSS;shadow.append(style);

    const panel=element('section',undefined,'panel');panel.hidden=!panelOpen;panel.setAttribute('aria-label',APP_NAME);
    const header=element('header');header.append(element('strong',APP_NAME),button('닫기',()=>api.setPanelOpen(false)));
    const toggle=button('',()=>api.setEnabled(!config.enabled),'master');toggle.setAttribute('role','switch');
    const tabs=element('nav');
    for (const c of CATEGORIES) tabs.append(button(c==='plant'?'작물':c==='mutation'?'변이':'변이 효과',()=>{selectedCategory=c;list.scrollTop=0;render();}));
    const global=element('div',undefined,'global'),list=element('div',undefined,'list');
    const statusEl=element('div',undefined,'status');statusEl.setAttribute('role','status');statusEl.setAttribute('aria-live','polite');
    const footer=element('footer');footer.append(button('다시 적용',()=>{revision++;queueApply();}),button('전체 설정 초기화',()=>{
      if (!window.confirm('전체 스킨 설정을 초기화할까요?')) return;
      config=newConfig();change();render();
    }));
    panel.append(header,toggle,tabs,global,list,statusEl,footer);shadow.append(panel);
    ui={host,shadow,panel,toggle,tabs,global,list,statusEl};
    enableDrag(panel,header);render();
    shadow.addEventListener('keydown',event=>{if (event.key==='Escape') {api.setPanelOpen(false);document.querySelector('#snail-in-cherry')?.shadowRoot?.querySelector('.menu-link')?.focus();}});
  }
  function renderStatus() {
    if (!ui) return;
    ui.statusEl.textContent=[error,applying?'변경 사항을 적용하는 중…':status,cacheNotice].filter(Boolean).join('\n');
    ui.statusEl.classList.toggle('error',!!error);
    ui.toggle.textContent=`전체 적용 ${config.enabled?'ON':'OFF'}`;
    ui.toggle.setAttribute('aria-checked',String(config.enabled));
    ui.toggle.classList.toggle('on',config.enabled);

  }
  function enableDrag(panel,header) {
    let position=null,drag=null;
    function place() {
      if(panel.hidden)return;
      const rect=panel.getBoundingClientRect(),p=position || {left:innerWidth-rect.width-12,top:12};
      panel.style.left=Math.max(8,Math.min(innerWidth-rect.width-8,p.left))+'px';
      panel.style.top=Math.max(8,Math.min(innerHeight-rect.height-8,p.top))+'px';
    }
    header.onpointerdown=event=>{
      if(event.button!==0||event.target.closest('button'))return;
      const rect=panel.getBoundingClientRect();
      drag={id:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
      header.setPointerCapture(event.pointerId);
    };
    header.onpointermove=event=>{
      if(!drag||event.pointerId!==drag.id)return;
      position={left:event.clientX-drag.x,top:event.clientY-drag.y};place();
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])header.addEventListener(type,()=>{drag=null;});
    window.addEventListener('resize',place);ui.place=place;
  }
  const imageName=key=>key.split('/').pop().replace(/[_-]\d+$/,'');
  function previews() {
    const entries=new Map();
    for(const target of targets.values())if(target.category===selectedCategory) {
      if(!entries.has(target.object))entries.set(target.object,[]);
      entries.get(target.object).push(target);
    }
    if(selectedCategory==='mutation')for(const id of ['Gold','Rainbow'])entries.set('sprite/mutation/'+id,[]);
    const rank=key=>{
      const art=imageName(key);
      if(selectedCategory==='plant')return plantRanks.get(art)??Infinity;
      const id=art.replace(/(?:TallPlant|Ground)$/,'').replace('Amberlit','Ambershine');
      const index=mutationOrder.indexOf(id);return index<0?Infinity:index;
    };
    return [...entries].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,undefined,{numeric:true}));
  }
  function renderList(entries,updateGroup) {
    ui.list.replaceChildren();
    if(!api.ready){ui.list.append(element('p','게임 이미지 대기 중…','hint'));return;}
    const enabled={...config,enabled:true};
    for(const [key,frames] of previews()) {
      const id=imageName(key),label=catalog?.mutations?.[id]?.name || id;
      const colorImage=['Gold','Rainbow'].includes(id)?'https://mg-api.ariedam.fr/assets/sprites/ui/Mutation'+id+'.png':'';
      const imageUrl=frames.find(frame=>frame.apiImage)?.apiImage || catalog?.mutations?.[id]?.sprite || colorImage ||
        'https://mg-api.ariedam.fr/assets/sprites/'+(selectedCategory==='plant'?'plants':'mutations')+'/'+encodeURIComponent(id)+'.png';
      const hidden=(frames.length?frames:[{key}]).every(frame=>resolveRule(enabled,frame.key).hidden);
      const control=button('',()=>{
        const next=control.getAttribute('aria-pressed')!=='true';
        config.objects[key]={hidden:next};
        for(const frame of frames)delete config.frames[frame.key];
        change();updateGroup();
        control.classList.toggle('selected',next);
        control.setAttribute('aria-pressed',String(next));
      },hidden?'selected':'');
      control.setAttribute('aria-label',label+' 숨기기');
      control.setAttribute('aria-pressed',String(hidden));
      control.title=label;
      const img=element('img');img.src=imageUrl;img.alt=label;img.loading='lazy';
      img.onerror=()=>{img.replaceWith(element('span',label,'missing-image'));};
      control.append(img);ui.list.append(control);
    }
  }
  function render() {
    if(!ui)return;
    [...ui.tabs.children].forEach((node,i)=>{
      const active=CATEGORIES[i]===selectedCategory;
      node.classList.toggle('selected',active);node.setAttribute('aria-pressed',String(active));
    });
    const check=element('input');check.type='checkbox';
    const entries=previews();
    const total=entries.flatMap(([key,frames])=>frames.length?frames.map(frame=>frame.key):[key]);
    const updateGroup=()=>{
      const enabled={...config,enabled:true};
      const hidden=total.filter(key=>resolveRule(enabled,key).hidden).length;
      check.checked=total.length>0 && hidden===total.length;
      check.indeterminate=hidden>0 && !check.checked;
    };
    updateGroup();
    check.onchange=()=>{
      config.groups[selectedCategory]={hidden:check.checked};
      for(const [key,frames] of entries){delete config.objects[key];for(const frame of frames)delete config.frames[frame.key];}
      change();render();
    };
    const label=element('label',undefined,'check');label.append(check,'이 범주 모두 숨기기');
    ui.global.replaceChildren(label);
    if(selectedCategory==='mutation')ui.global.append(element('p','Gold·Rainbow는 해당 변이 작물 전체를 숨깁니다.','hint'));
    renderList(entries,updateGroup);renderStatus();ui.place();
  }
}

const SKINS_CSS = `
:host{all:initial;font:13px/1.4 system-ui,sans-serif;color:#e8ecf1;position:fixed;right:12px;bottom:12px;z-index:2147483646;color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}
button,input{font:inherit;color:inherit}button{cursor:pointer;border:1px solid #ffffff2b;border-radius:5px;padding:5px 8px;background:#ffffff0a}button:hover{background:#ffffff1a}button:focus-visible,input:focus-visible{outline:2px solid #b5e79f;outline-offset:2px}
.panel{position:fixed;width:min(450px,calc(100vw - 16px));max-height:calc(100dvh - 16px);display:flex;flex-direction:column;gap:8px;overflow:auto;background:#242b25;border:1px solid #ffffff2b;border-radius:8px;padding:10px;box-shadow:0 12px 42px #0008}
header{display:flex;align-items:center;justify-content:space-between;cursor:move;touch-action:none;user-select:none}header strong{font-size:14px}
.master.on,.selected{background:#42674b;border-color:#98c8a5}nav,footer{display:flex;gap:6px;flex-wrap:wrap}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(47px,1fr));gap:5px;max-height:min(52dvh,380px);overflow:auto;padding:3px}
.list button{display:grid;place-items:center;aspect-ratio:1;padding:3px;position:relative;min-width:0}.list button.selected:after{content:'✓';position:absolute;right:3px;bottom:0;color:#d6ffd8}
.list img{width:100%;height:38px;object-fit:contain;image-rendering:pixelated}.missing-image{font-size:8px;overflow-wrap:anywhere}
.hint,.status{color:#b8c5b9;font-size:11px}.status.error{color:#ffc1ab}.status{white-space:pre-line}.check{display:flex;align-items:center;gap:6px}
`;

})();

}
// END embedded Snail with Skins
