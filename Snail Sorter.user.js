// ==UserScript==
// @name         Snail Sorter
// @namespace    Snail Sorter
// @author       0_"
// @version      1.2.1
// @description  펫 이름 네 구간 설정·새 펫 자동 작명·인벤토리 및 보관함별 맞춤 정렬 · Alt+X 아이콘 표시 전환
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
// @connect      mg-api.ariedam.fr
// @updateURL    https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Sorter.user.js
// @downloadURL  https://raw.githubusercontent.com/migm-user/cg/main/Snail%20Sorter.user.js
// ==/UserScript==

(function () {
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const finite=Number.isFinite;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const BOXES={inventory:'인벤토리',PetHutch:'펫 보관함',SeedSilo:'씨앗 보관함',DecorShed:'장식 보관함',ToolShack:'도구 보관함',FeedingTrough:'먹이통'};
  const TYPES={Seed:'씨앗',Egg:'알',Pet:'펫',Produce:'작물',Plant:'화분',Tool:'도구',Decor:'장식'};
  const CATEGORIES={ability:'능력',Pet:'종류',max:'최대 레벨',number:'번호',level:'현재 레벨',rarity:'희귀도',mutation:'변이',Egg:'출신 알',text:'직접 입력',none:'비우기'};
  const RULES={type:'종류',journal:'도감',price:'가격',species:'품목명',name:'이름',rarity:'희귀도',quantity:'수량',max:'최대 레벨',level:'현재 레벨',ability:'능력',mutation:'변이',locked:'잠금'};
  const STORAGE_TYPE={PetHutch:'Pet',SeedSilo:'Seed',DecorShed:'Decor',ToolShack:'Tool',FeedingTrough:'Produce'};
  const icons={
    Worm:'🪱',Snail:'🐌',Bee:'🐝',Chicken:'🐔',Bunny:'🐰',Dragonfly:'🪰',Pig:'🐷',Cow:'🐮',Turkey:'🦃',
    Squirrel:'🐿️',Turtle:'🐢',Goat:'🐐',SnowFox:'❄️🦊',Stoat:'🦦',WhiteCaribou:'🦌',Pony:'🐎',Sheep:'🐑',
    Horse:'🟣🐎',Ostrich:'🪶',FireHorse:'🟠🐎',Rooster:'🐓',RedFox:'🦊',Phoenix:'🐦‍🔥',Butterfly:'🦋',
    Peacock:'🦚',Capybara:'🦫',Bat:'🦇',Platypus:'🦆',ThunderWolf:'🐺',Moth:'🧊🦋',Snake:'🐍',Toad:'🐸',
    Hedgehog:'🦔',Puffin:'🐧',MuskOx:'🐂'
  };
  const marks={
    'Rainbow Granter':'🌈','Gold Granter':'🟡','Crop Size Boost':'성장','Snow Crop Size Boost':'❄️성장',
    'Coin Finder':'🪙','Seed Finder':'🌱','Snow Coin Finder':'❄️🪙','Dawn Coin Finder':'🌅🪙','Thunder Coin Finder':'⚡🪙',
    'Dawn Capture':'🌅','Amber Capture':'🟠','Frost Capture':'❄️','Copycat':'복제','Rebirth':'부활',
    'Rain Granter':'💧','Snow Granter':'🌨️','Frost Granter':'🧊','Dawnlit Granter':'☀️','Amberlit Granter':'🟧',
    'Thunderstruck Granter':'⚡','Thundercharger':'⚡충전','Dawnbinder Boost':'🌅강화',
    'Egg Growth Boost':'🥚','Plant Growth Boost':'🌿','Double Hatch':'쌍둥','Pet Refund':'펫환급',
    'Weather Mutation Boost':'변이','Pet Mutation Boost':'펫변이','Hatch XP Boost':'부화','Max Strength Boost':'최대',
    'Hunger Boost':'포만','Hunger Restore':'회복','Sell Boost':'판매','Dust Boost':'가루','Double Harvest':'풍작',
    'Crop Refund':'환급','Crop Eater':'먹보','XP Boost':'XP','Snow Boost':'눈','Dawn Boost':'새벽','Amber Moon Boost':'호박','Thunder Boost':'번개'
  };

  function compact(d) {
    const out={rarities:d.enums?.rarity || ['Common','Uncommon','Rare','Legendary','Mythical','Divine','Celestial']};
    const overrides=new Map();
    for(const [id,plant] of Object.entries(d.plants||{})){
      for(const slot of plant.plant?.growSlots||[])if(slot?.speciesOverride)overrides.set(slot.speciesOverride,id);
    }
    for(const [type,table] of Object.entries({Seed:'plants',Produce:'plants',Plant:'plants',Pet:'pets',Tool:'items',Egg:'eggs',Decor:'decor',ability:'abilities',mutation:'mutations'})) {
      out[type]={};
      for(const [id,entry] of Object.entries(d[table]||{})) {
        const v=entry.seed || entry;
        const name=({Seed:entry.seed,Produce:entry.crop,Plant:entry.plant})[type]?.name || entry.name || id;
        const price=type==='Produce'?entry.crop?.baseSellPrice:type==='Pet'?entry.maturitySellPrice:v.coinPrice;
        out[type][id]={name,rarity:v.rarity,price,maxScale:entry.maxScale,hours:entry.hoursToMature,parent:entry.rareCropOf};
        const sprite=({Seed:entry.seed,Produce:entry.crop,Plant:entry.crop})[type]?.sprite||entry.sprite;
        if(typeof sprite==='string'&&sprite.startsWith('https://mg-api.ariedam.fr/assets/sprites/'))out[type][id].sprite=sprite;
        if(type==='Seed'){
          const seed=out.Seed[id];
          seed.parent??=overrides.get(id);
          seed.shop=v.eligibleShops?.[0];
          if(v.expiryDate!=null)seed.limited=true;
        }
        if(type==='Egg')out.Egg[id].weights=entry.faunaSpawnWeights;
      }
    }
    return out;
  }
  // Local catalog snapshot (2026-12-23). Journal input checked against game v2540.
  const builtin={
    rarities:["Common","Uncommon","Rare","Legendary","Mythical","Divine","Celestial"],
    Seed:{"Carrot":{"name":"Carrot Seed","rarity":"Common","price":10,"shop":"Seed"},"Cabbage":{"name":"Cabbage Seed","rarity":"Common","price":30,"shop":"Seed"},"Strawberry":{"name":"Strawberry Seed","rarity":"Common","price":50,"shop":"Seed"},"Aloe":{"name":"Aloe Seed","rarity":"Common","price":135,"shop":"Seed"},"Beet":{"name":"Beet Seed","rarity":"Common","price":210,"shop":"Seed"},"Daisy":{"name":"Daisy Seed","rarity":"Uncommon","price":100,"shop":"Dawn"},"PurpleDaisy":{"name":"Purple Daisy Seed","rarity":"Legendary","price":0,"parent":"Daisy"},"Clover":{"name":"Clover Seed","rarity":"Uncommon","price":170,"shop":"Rain"},"FourLeafClover":{"name":"Four-Leaf Clover Seed","rarity":"Legendary","price":170,"parent":"Clover"},"Rose":{"name":"Rose Seed","rarity":"Uncommon","price":229,"shop":"Seed","limited":true},"FavaBean":{"name":"Fava Bean","rarity":"Uncommon","price":250,"shop":"Seed"},"Delphinium":{"name":"Delphinium Seed","rarity":"Uncommon","price":300,"shop":"Rain"},"Snowdrop":{"name":"Snowdrop Seed","rarity":"Uncommon","price":300,"shop":"Snow"},"SnowdropDouble":{"name":"Double Snowdrop Seed","rarity":"Legendary","price":0,"parent":"Snowdrop"},"Blueberry":{"name":"Blueberry Seed","rarity":"Uncommon","price":400,"shop":"Seed"},"Apple":{"name":"Apple Seed","rarity":"Uncommon","price":500,"shop":"Seed"},"OrangeTulip":{"name":"Tulip Seed","rarity":"Uncommon","price":600,"shop":"Seed"},"Tomato":{"name":"Tomato Seed","rarity":"Uncommon","price":800,"shop":"Seed"},"Daffodil":{"name":"Daffodil Seed","rarity":"Rare","price":1000,"shop":"Seed"},"Corn":{"name":"Corn Kernel","rarity":"Rare","price":1300,"shop":"Seed"},"Watermelon":{"name":"Watermelon Seed","rarity":"Rare","price":2500,"shop":"Seed"},"Echeveria":{"name":"Echeveria Cutting","rarity":"Rare","price":2500,"shop":"Seed"},"Pumpkin":{"name":"Pumpkin Seed","rarity":"Rare","price":3000,"shop":"Seed"},"Cattail":{"name":"Cattail Seed","rarity":"Rare","price":4000,"shop":"Thunder"},"VariegatedCattail":{"name":"Variegated Cattail Seed","rarity":"Legendary","price":0,"parent":"Cattail"},"Pear":{"name":"Pear Seed","rarity":"Rare","price":6000,"shop":"Seed"},"Gentian":{"name":"Gentian Seed","rarity":"Rare","price":9000,"shop":"Seed"},"Lavender":{"name":"Lavender Seed","rarity":"Rare","price":10000,"shop":"Dawn"},"Coconut":{"name":"Coconut Seed","rarity":"Legendary","price":10000,"shop":"Seed"},"PineTree":{"name":"Pinecone","rarity":"Legendary","price":12000,"shop":"Snow"},"Banana":{"name":"Banana Seed","rarity":"Legendary","price":15000,"shop":"Seed"},"Leek":{"name":"Leek Seed","rarity":"Legendary","price":15000,"shop":"Snow"},"Lily":{"name":"Lily Seed","rarity":"Legendary","price":20000,"shop":"Seed"},"Saffron":{"name":"Saffron Seed","rarity":"Legendary","price":30000,"shop":"Dawn"},"Cardoon":{"name":"Cardoon Seed","rarity":"Legendary","price":30000,"shop":"Thunder"},"Camellia":{"name":"Camellia Seed","rarity":"Legendary","price":55000,"shop":"Seed"},"Squash":{"name":"Squash Seed","rarity":"Legendary","price":55000,"shop":"Snow"},"Peach":{"name":"Peach Seed","rarity":"Legendary","price":85000,"shop":"Seed"},"BurrosTail":{"name":"Burro's Tail Cutting","rarity":"Legendary","price":93000,"shop":"Seed"},"Persimmon":{"name":"Persimmon Seed","rarity":"Legendary","price":120000,"shop":"Amber"},"Mushroom":{"name":"Mushroom Spore","rarity":"Mythic","price":150000,"shop":"Rain"},"Cactus":{"name":"Cactus Seed","rarity":"Mythic","price":200000,"shop":"Seed"},"Bamboo":{"name":"Bamboo Seed","rarity":"Mythic","price":400000,"shop":"Seed"},"Eggplant":{"name":"Eggplant Seed","rarity":"Mythic","price":500000,"shop":"Dawn"},"PricklyPear":{"name":"Prickly Pear Seed","rarity":"Mythic","price":700000,"shop":"Thunder"},"VioletCort":{"name":"Violet Cort Spore","rarity":"Mythic","price":520000,"shop":"Rain"},"Chrysanthemum":{"name":"Chrysanthemum Seed","rarity":"Mythic","price":670000,"shop":"Seed"},"Date":{"name":"Date Seed","rarity":"Mythic","price":750000,"shop":"Seed","limited":true},"Grape":{"name":"Grape Seed","rarity":"Mythic","price":850000,"shop":"Seed"},"Poinsettia":{"name":"Poinsettia Seed","rarity":"Mythic","price":900000,"shop":"Snow"},"Habanero":{"name":"Habanero Seed","rarity":"Mythic","price":700000,"shop":"Amber"},"Pepper":{"name":"Pepper Seed","rarity":"Divine","price":1000000,"shop":"Seed"},"Ube":{"name":"Ube Seed","rarity":"Divine","price":1000000,"shop":"Dawn"},"Milkcap":{"name":"Milkcap Spore","rarity":"Divine","price":1000000,"shop":"Thunder"},"Lemon":{"name":"Lemon Seed","rarity":"Divine","price":2000000,"shop":"Seed"},"PassionFruit":{"name":"Passion Fruit Seed","rarity":"Divine","price":2750000,"shop":"Seed"},"DragonFruit":{"name":"Dragon Fruit Seed","rarity":"Divine","price":5000000,"shop":"Seed"},"Cacao":{"name":"Cacao Bean","rarity":"Divine","price":10000000,"shop":"Seed"},"Lychee":{"name":"Lychee Pit","rarity":"Divine","price":25000000,"shop":"Seed"},"Sunflower":{"name":"Sunflower Seed","rarity":"Divine","price":100000000,"shop":"Seed"},"Marigold":{"name":"Marigold Seed","rarity":"Divine","price":250000000,"shop":"Amber"},"Dawnbreaker":{"name":"Dawnbreaker Spore","rarity":"Celestial","price":10000000,"shop":"Dawn"},"Emberbloom":{"name":"Emberbloom Pod","rarity":"Celestial","price":25000000,"shop":"Amber"},"Embercrown":{"name":"Embercrown Pod","rarity":"Celestial","price":0,"parent":"Emberbloom"},"Starweaver":{"name":"Starweaver Pod","rarity":"Celestial","price":1000000000,"shop":"Seed"},"ThunderCelestial":{"name":"Thunderspire Pod","rarity":"Celestial","price":3000000000,"shop":"Thunder"},"ThunderCelestialShroomPlant":{"name":"Stormcap Pod","rarity":"Celestial","price":3000000000,"parent":"ThunderCelestial"},"DawnCelestial":{"name":"Dawnbinder Pod","rarity":"Celestial","price":10000000000,"shop":"Dawn"},"MoonCelestial":{"name":"Moonbinder Pod","rarity":"Celestial","price":50000000000,"shop":"Amber"},"GhostPlant":{"name":"Ghost Plant Cutting","rarity":"Legendary","price":25000,"shop":"Spooky","limited":true},"Foxfire":{"name":"Foxfire Spore","rarity":"Mythic","price":400000,"shop":"Spooky","limited":true},"Witchfire":{"name":"Witchfire Spore","rarity":"Divine","price":0,"parent":"Foxfire"},"DeadlyNightshade":{"name":"Deadly Nightshade Seed","rarity":"Divine","price":5000000,"shop":"Spooky","limited":true},"Potato":{"name":"Potato Seed","rarity":"Uncommon","price":400,"shop":"Snow","limited":true},"ScrubFir":{"name":"Scrub Fir Cone","rarity":"Rare","price":5000,"shop":"Snow","limited":true},"ScrubFirDecorated":{"name":"Decorated Scrub Fir Cone","rarity":"Legendary","price":0,"parent":"ScrubFir"},"BlackTruffle":{"name":"Black Truffle Spore","rarity":"Legendary","price":45000,"shop":"Snow","limited":true},"DouglasFir":{"name":"Douglas Fir Cone","rarity":"Legendary","price":30000,"shop":"Snow","limited":true},"Holly":{"name":"Holly Seed","rarity":"Divine","price":10000000,"shop":"Snow","limited":true},"Enoki":{"name":"Enoki Spore","rarity":"Mythic","price":900000,"shop":"Snow","limited":true},"VelvetEnoki":{"name":"Velvet Enoki Spore","rarity":"Divine","price":0,"parent":"Enoki"}},
    Produce:{"Carrot":{"name":"Carrot","rarity":"Common","price":20},"Cabbage":{"name":"Cabbage","rarity":"Common","price":42},"Strawberry":{"name":"Strawberry","rarity":"Common","price":14},"Aloe":{"name":"Aloe","rarity":"Common","price":310},"Beet":{"name":"Beet","rarity":"Common","price":350},"Daisy":{"name":"Daisy","rarity":"Uncommon","price":130},"PurpleDaisy":{"name":"Purple Daisy","rarity":"Legendary","price":9999,"parent":"Daisy"},"Clover":{"name":"Clover","rarity":"Uncommon","price":30},"FourLeafClover":{"name":"Four-Leaf Clover","rarity":"Legendary","price":7777,"parent":"Clover"},"Rose":{"name":"Rose","rarity":"Uncommon","price":300},"FavaBean":{"name":"Fava Bean Pod","rarity":"Uncommon","price":30},"Delphinium":{"name":"Delphinium","rarity":"Uncommon","price":530},"Snowdrop":{"name":"Snowdrop","rarity":"Uncommon","price":250},"SnowdropDouble":{"name":"Double Snowdrop","rarity":"Legendary","price":8888,"parent":"Snowdrop"},"Blueberry":{"name":"Blueberry","rarity":"Uncommon","price":23},"Apple":{"name":"Apple","rarity":"Uncommon","price":800},"OrangeTulip":{"name":"Tulip","rarity":"Uncommon","price":767},"Tomato":{"name":"Tomato","rarity":"Uncommon","price":27},"Daffodil":{"name":"Daffodil","rarity":"Rare","price":1090},"Corn":{"name":"Corn","rarity":"Rare","price":36},"Watermelon":{"name":"Watermelon","rarity":"Rare","price":2708},"Echeveria":{"name":"Echeveria","rarity":"Rare","price":3200},"Pumpkin":{"name":"Pumpkin","rarity":"Rare","price":3700},"Cattail":{"name":"Cattail","rarity":"Rare","price":1800},"VariegatedCattail":{"name":"Variegated Cattail","rarity":"Legendary","price":11111,"parent":"Cattail"},"Pear":{"name":"Pear","rarity":"Rare","price":3000},"Gentian":{"name":"Gentian","rarity":"Rare","price":10000},"Lavender":{"name":"Lavender","rarity":"Rare","price":20000},"Coconut":{"name":"Coconut","rarity":"Legendary","price":12000},"PineTree":{"name":"Pine Tree","rarity":"Legendary","price":75000},"Banana":{"name":"Banana","rarity":"Legendary","price":1750},"Leek":{"name":"Leek","rarity":"Legendary","price":35000},"Lily":{"name":"Lily","rarity":"Legendary","price":20123},"Saffron":{"name":"Saffron","rarity":"Legendary","price":50000},"Cardoon":{"name":"Cardoon","rarity":"Legendary","price":50000},"Camellia":{"name":"Camellia","rarity":"Legendary","price":4875},"Squash":{"name":"Squash","rarity":"Legendary","price":7000},"Peach":{"name":"Peach","rarity":"Legendary","price":9000},"BurrosTail":{"name":"Burro's Tail","rarity":"Legendary","price":6000},"Persimmon":{"name":"Persimmon","rarity":"Legendary","price":25000},"Mushroom":{"name":"Mushroom","rarity":"Mythic","price":160000},"Cactus":{"name":"Cactus","rarity":"Mythic","price":220000},"Bamboo":{"name":"Bamboo Shoot","rarity":"Mythic","price":500000},"Eggplant":{"name":"Eggplant","rarity":"Mythic","price":100000},"PricklyPear":{"name":"Prickly Pear","rarity":"Mythic","price":75000},"VioletCort":{"name":"Violet Cort","rarity":"Mythic","price":600000},"Chrysanthemum":{"name":"Chrysanthemum","rarity":"Mythic","price":18000},"Date":{"name":"Date","rarity":"Mythic","price":15000},"Grape":{"name":"Grape","rarity":"Mythic","price":50000},"Poinsettia":{"name":"Poinsettia","rarity":"Mythic","price":20000},"Habanero":{"name":"Habanero","rarity":"Mythic","price":15000},"Pepper":{"name":"Pepper","rarity":"Divine","price":7000},"Ube":{"name":"Ube","rarity":"Divine","price":2000000},"Milkcap":{"name":"Milkcap","rarity":"Divine","price":3000000},"Lemon":{"name":"Lemon","rarity":"Divine","price":50000},"PassionFruit":{"name":"Passion Fruit","rarity":"Divine","price":200000},"DragonFruit":{"name":"Dragon Fruit","rarity":"Divine","price":30000},"Cacao":{"name":"Cacao Fruit","rarity":"Divine","price":150000},"Lychee":{"name":"Lychee Fruit","rarity":"Divine","price":50000},"Sunflower":{"name":"Sunflower","rarity":"Divine","price":750000},"Marigold":{"name":"Marigold","rarity":"Divine","price":1000000},"Dawnbreaker":{"name":"Dawnbreaker","rarity":"Celestial","price":12000000},"Emberbloom":{"name":"Emberbloom","rarity":"Celestial","price":5000000},"Embercrown":{"name":"Embercrown","rarity":"Celestial","price":15000000,"parent":"Emberbloom"},"Starweaver":{"name":"Starweaver Fruit","rarity":"Celestial","price":10000000},"ThunderCelestial":{"name":"Thunderpeel","rarity":"Celestial","price":100000},"ThunderCelestialShroomPlant":{"name":"Stormcap","rarity":"Celestial","price":1000000},"DawnCelestial":{"name":"Dawnbinder Bulb","rarity":"Celestial","price":11000000},"MoonCelestial":{"name":"Moonbinder Bulb","rarity":"Celestial","price":11000000},"GhostPlant":{"name":"Ghost Plant","rarity":"Legendary","price":100000},"Foxfire":{"name":"Foxfire","rarity":"Mythic","price":100000},"Witchfire":{"name":"Witchfire","rarity":"Divine","price":2500000,"parent":"Foxfire"},"DeadlyNightshade":{"name":"Deadly Nightshade","rarity":"Divine","price":250000},"Potato":{"name":"Potato","rarity":"Uncommon","price":2000},"ScrubFir":{"name":"Scrub Fir","rarity":"Rare","price":7000},"ScrubFirDecorated":{"name":"Decorated Scrub Fir","rarity":"Legendary","price":88888,"parent":"ScrubFir"},"BlackTruffle":{"name":"Black Truffle","rarity":"Legendary","price":150000},"DouglasFir":{"name":"Douglas Fir","rarity":"Legendary","price":200000},"Holly":{"name":"Holly","rarity":"Divine","price":15000},"Enoki":{"name":"Enoki","rarity":"Mythic","price":400000},"VelvetEnoki":{"name":"Velvet Enoki","rarity":"Divine","price":6000000,"parent":"Enoki"}},
    Plant:{"Carrot":{"name":"Carrot Plant","rarity":"Common","price":10},"Cabbage":{"name":"Cabbage Plant","rarity":"Common","price":30},"Strawberry":{"name":"Strawberry Plant","rarity":"Common","price":50},"Aloe":{"name":"Aloe Plant","rarity":"Common","price":135},"Beet":{"name":"Beet Plant","rarity":"Common","price":210},"Daisy":{"name":"Daisy Patch","rarity":"Uncommon","price":100},"PurpleDaisy":{"name":"Purple Daisy","rarity":"Legendary","price":0,"parent":"Daisy"},"Clover":{"name":"Clover Patch","rarity":"Uncommon","price":170},"FourLeafClover":{"name":"Four-Leaf Clover","rarity":"Legendary","price":170,"parent":"Clover"},"Rose":{"name":"Rose Plant","rarity":"Uncommon","price":229},"FavaBean":{"name":"Fava Bean Plant","rarity":"Uncommon","price":250},"Delphinium":{"name":"Delphinium Plant","rarity":"Uncommon","price":300},"Snowdrop":{"name":"Snowdrop Patch","rarity":"Uncommon","price":300},"SnowdropDouble":{"name":"Double Snowdrop","rarity":"Legendary","price":0,"parent":"Snowdrop"},"Blueberry":{"name":"Blueberry Plant","rarity":"Uncommon","price":400},"Apple":{"name":"Apple Tree","rarity":"Uncommon","price":500},"OrangeTulip":{"name":"Tulip Plant","rarity":"Uncommon","price":600},"Tomato":{"name":"Tomato Plant","rarity":"Uncommon","price":800},"Daffodil":{"name":"Daffodil Plant","rarity":"Rare","price":1000},"Corn":{"name":"Corn Plant","rarity":"Rare","price":1300},"Watermelon":{"name":"Watermelon Plant","rarity":"Rare","price":2500},"Echeveria":{"name":"Echeveria Plant","rarity":"Rare","price":2500},"Pumpkin":{"name":"Pumpkin Plant","rarity":"Rare","price":3000},"Cattail":{"name":"Cattail Patch","rarity":"Rare","price":4000},"VariegatedCattail":{"name":"Variegated Cattail","rarity":"Legendary","price":0,"parent":"Cattail"},"Pear":{"name":"Pear Tree","rarity":"Rare","price":6000},"Gentian":{"name":"Gentian Plant","rarity":"Rare","price":9000},"Lavender":{"name":"Lavender Plant","rarity":"Rare","price":10000},"Coconut":{"name":"Coconut Tree","rarity":"Legendary","price":10000},"PineTree":{"name":"Pine Tree","rarity":"Legendary","price":12000},"Banana":{"name":"Banana Plant","rarity":"Legendary","price":15000},"Leek":{"name":"Leek Plant","rarity":"Legendary","price":15000},"Lily":{"name":"Lily Plant","rarity":"Legendary","price":20000},"Saffron":{"name":"Saffron Plant","rarity":"Legendary","price":30000},"Cardoon":{"name":"Cardoon Plant","rarity":"Legendary","price":30000},"Camellia":{"name":"Camellia Hedge","rarity":"Legendary","price":55000},"Squash":{"name":"Squash Plant","rarity":"Legendary","price":55000},"Peach":{"name":"Peach Tree","rarity":"Legendary","price":85000},"BurrosTail":{"name":"Burro's Tail Plant","rarity":"Legendary","price":93000},"Persimmon":{"name":"Persimmon Tree","rarity":"Legendary","price":120000},"Mushroom":{"name":"Mushroom Plant","rarity":"Mythic","price":150000},"Cactus":{"name":"Cactus Plant","rarity":"Mythic","price":200000},"Bamboo":{"name":"Bamboo Plant","rarity":"Mythic","price":400000},"Eggplant":{"name":"Eggplant Plant","rarity":"Mythic","price":500000},"PricklyPear":{"name":"Prickly Pear Cactus","rarity":"Mythic","price":700000},"VioletCort":{"name":"Violet Cort Plant","rarity":"Mythic","price":520000},"Chrysanthemum":{"name":"Chrysanthemum Bush","rarity":"Mythic","price":670000},"Date":{"name":"Date Palm","rarity":"Mythic","price":750000},"Grape":{"name":"Grape Plant","rarity":"Mythic","price":850000},"Poinsettia":{"name":"Poinsettia Bush","rarity":"Mythic","price":900000},"Habanero":{"name":"Habanero Plant","rarity":"Mythic","price":700000},"Pepper":{"name":"Pepper Plant","rarity":"Divine","price":1000000},"Ube":{"name":"Ube Plant","rarity":"Divine","price":1000000},"Milkcap":{"name":"Milkcap Plant","rarity":"Divine","price":1000000},"Lemon":{"name":"Lemon Tree","rarity":"Divine","price":2000000},"PassionFruit":{"name":"Passion Fruit Plant","rarity":"Divine","price":2750000},"DragonFruit":{"name":"Dragon Fruit Plant","rarity":"Divine","price":5000000},"Cacao":{"name":"Cacao Plant","rarity":"Divine","price":10000000},"Lychee":{"name":"Lychee Plant","rarity":"Divine","price":25000000},"Sunflower":{"name":"Sunflower Plant","rarity":"Divine","price":100000000},"Marigold":{"name":"Marigold Plant","rarity":"Divine","price":250000000},"Dawnbreaker":{"name":"Dawnbreaker Plant","rarity":"Celestial","price":10000000},"Emberbloom":{"name":"Emberbloom Patch","rarity":"Celestial","price":25000000},"Embercrown":{"name":"Embercrown","rarity":"Celestial","price":0,"parent":"Emberbloom"},"Starweaver":{"name":"Starweaver Plant","rarity":"Celestial","price":1000000000},"ThunderCelestial":{"name":"Thunderspire","rarity":"Celestial","price":3000000000},"ThunderCelestialShroomPlant":{"name":"Thunderspire","rarity":"Celestial","price":3000000000},"DawnCelestial":{"name":"Dawnbinder","rarity":"Celestial","price":10000000000},"MoonCelestial":{"name":"Moonbinder","rarity":"Celestial","price":50000000000},"GhostPlant":{"name":"Ghost Plant","rarity":"Legendary","price":25000},"Foxfire":{"name":"Foxfire Patch","rarity":"Mythic","price":400000},"Witchfire":{"name":"Witchfire","rarity":"Divine","price":0,"parent":"Foxfire"},"DeadlyNightshade":{"name":"Deadly Nightshade Plant","rarity":"Divine","price":5000000},"Potato":{"name":"Potato Plant","rarity":"Uncommon","price":400},"ScrubFir":{"name":"Scrub Fir Patch","rarity":"Rare","price":5000},"ScrubFirDecorated":{"name":"Decorated Scrub Fir","rarity":"Legendary","price":0,"parent":"ScrubFir"},"BlackTruffle":{"name":"Black Truffle Plant","rarity":"Legendary","price":45000},"DouglasFir":{"name":"Douglas Fir","rarity":"Legendary","price":30000},"Holly":{"name":"Holly Bush","rarity":"Divine","price":10000000},"Enoki":{"name":"Enoki Patch","rarity":"Mythic","price":900000},"VelvetEnoki":{"name":"Velvet Enoki","rarity":"Divine","price":0,"parent":"Enoki"}},
    Pet:{"Worm":{"name":"Worm","rarity":"Common","price":5000,"maxScale":2,"hours":12},"Snail":{"name":"Snail","rarity":"Common","price":10000,"maxScale":2,"hours":12},"Bee":{"name":"Bee","rarity":"Common","price":30000,"maxScale":2.5,"hours":12},"Chicken":{"name":"Chicken","rarity":"Uncommon","price":50000,"maxScale":2,"hours":24},"Bunny":{"name":"Bunny","rarity":"Uncommon","price":75000,"maxScale":2,"hours":24},"Dragonfly":{"name":"Dragonfly","rarity":"Uncommon","price":150000,"maxScale":2.5,"hours":24},"Pig":{"name":"Pig","rarity":"Rare","price":500000,"maxScale":2.5,"hours":72},"Cow":{"name":"Cow","rarity":"Rare","price":1000000,"maxScale":2.5,"hours":72},"Turkey":{"name":"Turkey","rarity":"Rare","price":3000000,"maxScale":2.5,"hours":72},"Squirrel":{"name":"Squirrel","rarity":"Legendary","price":5000000,"maxScale":2,"hours":100},"Turtle":{"name":"Turtle","rarity":"Legendary","price":10000000,"maxScale":2.5,"hours":100},"Goat":{"name":"Goat","rarity":"Legendary","price":20000000,"maxScale":2,"hours":100},"SnowFox":{"name":"Snow Fox","rarity":"Legendary","price":7000000,"maxScale":2,"hours":100},"Stoat":{"name":"Stoat","rarity":"Legendary","price":10000000,"maxScale":2,"hours":100},"WhiteCaribou":{"name":"Caribou","rarity":"Legendary","price":15000000,"maxScale":2.5,"hours":100},"Pony":{"name":"Pony","rarity":"Legendary","price":10000000,"maxScale":2,"hours":72},"Sheep":{"name":"Sheep","rarity":"Legendary","price":20000000,"maxScale":2.5,"hours":100},"Horse":{"name":"Horse","rarity":"Legendary","price":50000000,"maxScale":2.5,"hours":100},"Ostrich":{"name":"Ostrich","rarity":"Mythic","price":100000000,"maxScale":2.5,"hours":144},"FireHorse":{"name":"Fire Horse","rarity":"Mythic","price":150000000,"maxScale":2.5,"hours":144},"Rooster":{"name":"Rooster","rarity":"Mythic","price":75000000,"maxScale":2.5,"hours":144},"RedFox":{"name":"Red Fox","rarity":"Mythic","price":100000000,"maxScale":2.5,"hours":144},"Phoenix":{"name":"Phoenix","rarity":"Divine","price":250000000,"maxScale":2.5,"hours":168},"Butterfly":{"name":"Butterfly","rarity":"Mythic","price":50000000,"maxScale":2.5,"hours":144},"Peacock":{"name":"Peacock","rarity":"Mythic","price":100000000,"maxScale":2.5,"hours":144},"Capybara":{"name":"Capybara","rarity":"Mythic","price":200000000,"maxScale":2.5,"hours":144},"Bat":{"name":"Bat","rarity":"Legendary","price":30000000,"maxScale":2,"hours":100},"Platypus":{"name":"Platypus","rarity":"Legendary","price":70000000,"maxScale":2,"hours":100},"ThunderWolf":{"name":"Thunder Wolf","rarity":"Mythic","price":150000000,"maxScale":2.5,"hours":144},"Moth":{"name":"Moth","rarity":"Mythic","price":100000000,"maxScale":2.5,"hours":144},"Snake":{"name":"Snake","rarity":"Mythic","price":50000000,"maxScale":2.5,"hours":144},"Toad":{"name":"Toad","rarity":"Mythic","price":200000000,"maxScale":2.5,"hours":144},"Hedgehog":{"name":"Hedgehog","rarity":"Mythic","price":50000000,"maxScale":2.5,"hours":144},"Puffin":{"name":"Puffin","rarity":"Mythic","price":100000000,"maxScale":2.5,"hours":144},"MuskOx":{"name":"Muskox","rarity":"Mythic","price":200000000,"maxScale":2.5,"hours":144}},
    Tool:{"WateringCan":{"name":"Watering Can","rarity":"Common","price":5000},"PlanterPot":{"name":"Planter Pot","rarity":"Common","price":25000},"CropCleanser":{"name":"Crop Cleanser","rarity":"Common","price":80000},"HydroCleanser":{"name":"Hydro Cleanser","rarity":"Rare","price":1000000},"LunarCleanser":{"name":"Lunar Cleanser","rarity":"Legendary","price":10000000},"Camera":{"name":"Camera","rarity":"Common","price":1000},"WetPotion":{"name":"Wet Potion","rarity":"Common","price":100000},"ChilledPotion":{"name":"Chilled Potion","rarity":"Uncommon","price":150000},"DawnlitPotion":{"name":"Dawnlit Potion","rarity":"Rare","price":400000},"DawnboundPotion":{"name":"Dawnbound Potion","rarity":"Divine","price":75000000},"Shovel":{"name":"Garden Shovel","rarity":"Uncommon","price":1000000},"CarvingKnife":{"name":"Carving Knife","rarity":"Common","price":10000},"FrozenPotion":{"name":"Frozen Potion","rarity":"Mythic","price":800000},"ThunderstruckPotion":{"name":"Thunderstruck Potion","rarity":"Rare","price":600000},"ThunderchargedPotion":{"name":"Thundercharged Potion","rarity":"Divine","price":70000000},"AmberlitPotion":{"name":"Amberlit Potion","rarity":"Mythic","price":1000000},"AmberboundPotion":{"name":"Amberbound Potion","rarity":"Divine","price":100000000},"GoldPotion":{"name":"Gold Potion","rarity":"Divine","price":250000000},"ReplenishPotion":{"name":"Hunger Potion","rarity":"Rare","price":null},"XPPotion":{"name":"XP Potion","rarity":"Legendary","price":null},"RainbowPotion":{"name":"Rainbow Potion","rarity":"Celestial","price":0},"DawnCapsule":{"name":"Dawn Capsule","rarity":"Mythic","price":0},"FrostCapsule":{"name":"Frost Capsule","rarity":"Mythic","price":0},"AmberCapsule":{"name":"Amber Capsule","rarity":"Mythic","price":0},"RainWardShard":{"name":"Rain Ward Shard","rarity":"Rare","price":500000},"SnowWardShard":{"name":"Snow Ward Shard","rarity":"Rare","price":750000},"ThunderWardShard":{"name":"Thunder Ward Shard","rarity":"Rare","price":1000000},"HungerShard":{"name":"Hunger Shard","rarity":"Rare","price":5000000},"XPShard":{"name":"XP Shard","rarity":"Legendary","price":10000000},"StrengthShard":{"name":"Strength Shard","rarity":"Mythic","price":25000000}},
    Egg:{"CommonEgg":{"name":"Common Egg","rarity":"Common","price":100000,"weights":{"Worm":65,"Snail":30,"Bee":5}},"UncommonEgg":{"name":"Uncommon Egg","rarity":"Uncommon","price":1000000,"weights":{"Chicken":65,"Bunny":30,"Dragonfly":5}},"RareEgg":{"name":"Rare Egg","rarity":"Rare","price":10000000,"weights":{"Pig":65,"Cow":30,"Turkey":5}},"LegendaryEgg":{"name":"Legendary Egg","rarity":"Legendary","price":100000000,"weights":{"Squirrel":65,"Turtle":30,"Goat":5}},"SnowEgg":{"name":"Snow Egg","rarity":"Legendary","price":200000000,"weights":{"SnowFox":65,"Stoat":30,"WhiteCaribou":5}},"DawnEgg":{"name":"Dawn Egg","rarity":"Legendary","price":300000000,"weights":{"Sheep":65,"Horse":30,"Ostrich":5}},"ThunderEgg":{"name":"Thunder Egg","rarity":"Legendary","price":400000000,"weights":{"Bat":65,"Platypus":30,"ThunderWolf":5}},"AmberEgg":{"name":"Amber Egg","rarity":"Mythic","price":2000000000,"weights":{"Rooster":60,"RedFox":33,"FireHorse":5,"Phoenix":2}},"HorseEgg":{"name":"Horse Egg","rarity":"Legendary","price":200000000,"weights":{"Pony":65,"Horse":30,"FireHorse":5}},"MythicalEgg":{"name":"Mythical Egg","rarity":"Mythic","price":1000000000,"weights":{"Butterfly":65,"Peacock":30,"Capybara":5}},"SpookyEgg":{"name":"Spooky Egg","rarity":"Mythic","price":800000000,"weights":{"Snake":65,"Moth":30,"Toad":5}},"FrostlightEgg":{"name":"Frostlight Egg","rarity":"Mythic","price":800000000,"weights":{"Hedgehog":65,"Puffin":30,"MuskOx":5}},"WinterEgg":{"name":"Winter Egg","rarity":"Legendary","price":80000000,"weights":{"SnowFox":65,"Stoat":30,"WhiteCaribou":5}}},
    Decor:{"SmallRock":{"name":"Small Garden Rock","rarity":"Common","price":1000},"MediumRock":{"name":"Medium Garden Rock","rarity":"Common","price":2500},"LargeRock":{"name":"Large Garden Rock","rarity":"Common","price":5000},"HayBale":{"name":"Hay Bale","rarity":"Common","price":6000},"StringLights":{"name":"String Lights","rarity":"Common","price":7000},"ColoredStringLights":{"name":"Colored String Lights","rarity":"Uncommon","price":250000},"GreenStringLights":{"name":"Green String Lights","rarity":"Rare","price":1000000},"BlueStringLights":{"name":"Blue String Lights","rarity":"Rare","price":1000000},"YellowStringLights":{"name":"Yellow String Lights","rarity":"Rare","price":1000000},"PurpleStringLights":{"name":"Purple String Lights","rarity":"Rare","price":1000000},"RedStringLights":{"name":"Pink String Lights","rarity":"Rare","price":1000000},"PaperLantern":{"name":"Paper Lantern","rarity":"Common","price":9000},"FanousLantern":{"name":"Fanous Lantern","rarity":"Common","price":9000},"SmallGravestone":{"name":"Small Gravestone","rarity":"Common","price":8000},"WoodCaribou":{"name":"Wood Caribou","rarity":"Common","price":9000},"WoodBench":{"name":"Wood Bench","rarity":"Common","price":10000},"WoodStoolShort":{"name":"Short Wood Stool","rarity":"Common","price":8000},"WoodStool":{"name":"Tall Wood Stool","rarity":"Common","price":12000},"WoodArch":{"name":"Wood Arch","rarity":"Common","price":20000},"WoodPergola":{"name":"Wood Pergola","rarity":"Common","price":30000},"WoodBridge":{"name":"Wood Bridge","rarity":"Common","price":40000},"WoodLampPost":{"name":"Wood Lamp Post","rarity":"Common","price":80000},"WoodOwl":{"name":"Wood Owl","rarity":"Common","price":90000},"WoodFrog":{"name":"Wood Frog","rarity":"Common","price":95000},"WoodBirdhouse":{"name":"Wood Birdhouse","rarity":"Common","price":100000},"WoodWindmill":{"name":"Wood Windmill","rarity":"Common","price":500000},"MediumGravestone":{"name":"Medium Gravestone","rarity":"Uncommon","price":500000},"StoneCaribou":{"name":"Stone Caribou","rarity":"Uncommon","price":750000},"StoneBench":{"name":"Stone Bench","rarity":"Uncommon","price":1000000},"StoneArch":{"name":"Stone Arch","rarity":"Uncommon","price":4000000},"StoneBridge":{"name":"Stone Bridge","rarity":"Uncommon","price":5000000},"StoneLampPost":{"name":"Stone Lamp Post","rarity":"Uncommon","price":8000000},"StoneGnome":{"name":"Stone Gnome","rarity":"Uncommon","price":9000000},"StoneGnomess":{"name":"Stone Gnomess","rarity":"Uncommon","price":9000000},"StoneBirdbath":{"name":"Stone Birdbath","rarity":"Uncommon","price":10000000},"StonePedestal":{"name":"Stone Pedestal","rarity":"Uncommon","price":12000000},"LargeGravestone":{"name":"Large Gravestone","rarity":"Rare","price":50000000},"MarbleCaribou":{"name":"Marble Caribou","rarity":"Rare","price":50000000},"MarbleBench":{"name":"Marble Bench","rarity":"Rare","price":75000000},"MarbleArch":{"name":"Marble Arch","rarity":"Rare","price":100000000},"MarbleBridge":{"name":"Marble Bridge","rarity":"Rare","price":150000000},"MarblePedestal":{"name":"Marble Pedestal","rarity":"Rare","price":180000000},"MarbleLampPost":{"name":"Marble Lamp Post","rarity":"Rare","price":200000000},"MarbleBlobling":{"name":"Marble Blobling","rarity":"Rare","price":300000000},"MarbleKnight":{"name":"Marble Knight","rarity":"Rare","price":400000000},"MarbleFountain":{"name":"Marble Fountain","rarity":"Rare","price":450000000},"StoneMoonGate":{"name":"Stone Moon Gate","rarity":"Legendary","price":1000000000},"StoneTorch":{"name":"Stone Torch","rarity":"Mythic","price":10000000000},"StoneFirepit":{"name":"Stone Firepit","rarity":"Divine","price":100000000000},"MiniFairyCottage":{"name":"Mini Fairy Cottage","rarity":"Rare","price":500000000},"Cauldron":{"name":"Cauldron","rarity":"Legendary","price":666000000},"HauntLamp":{"name":"Haunt Lamp","rarity":"Uncommon","price":1000000},"WinterDecor1":{"name":"Wreath","rarity":"Legendary","price":500000000},"WinterDecor2":{"name":"Winterstar Lamp","rarity":"Divine","price":100000000000},"WinterDecor3":{"name":"Snow Globe","rarity":"Legendary","price":1000000000},"WinterDecor4":{"name":"Nutcracker","rarity":"Mythic","price":10000000000},"CroakwardenLamp":{"name":"Croakwarden Lamp","rarity":"Mythic","price":10000000000},"HaySheave":{"name":"Hay Sheaf","rarity":"Rare","price":50000000},"Spiderweb":{"name":"Spiderweb","rarity":"Legendary","price":666000000},"StoneGargoyle":{"name":"Stone Gargoyle","rarity":"Mythic","price":10000000000},"WindchimeMoon":{"name":"Moon Windchime","rarity":"Rare","price":100000000},"WindchimeStar":{"name":"Star Windchime","rarity":"Rare","price":100000000},"WindSpinner":{"name":"Wind Spinner","rarity":"Mythic","price":10000000000},"WindTurner":{"name":"Wind Turner","rarity":"Divine","price":100000000000},"StrawScarecrow":{"name":"Straw Scarecrow","rarity":"Legendary","price":1000000000},"MiniFairyForge":{"name":"Mini Fairy Forge","rarity":"Legendary","price":5000000000},"MiniFairyKeep":{"name":"Mini Fairy Keep","rarity":"Mythic","price":25000000000},"MiniWizardTower":{"name":"Mini Wizard Tower","rarity":"Mythic","price":75000000000},"MiniFairyCastle":{"name":"Mini Fairy Castle","rarity":"Divine","price":150000000000},"FeedingTrough":{"name":"Feeding Trough","rarity":"Rare","price":10000000},"DecorShed":{"name":"Decor Shed","rarity":"Divine","price":null},"PetHutch":{"name":"Pet Hutch","rarity":"Divine","price":null},"SeedSilo":{"name":"Seed Silo","rarity":"Divine","price":null},"ToolShack":{"name":"Tool Shack","rarity":"Divine","price":null},"WeatherStation":{"name":"WeatherStation"},"BoobooBooth":{"name":"BoobooBooth"}},
    ability:{"CoinFinderI":{"name":"Coin Finder I"},"CoinFinderII":{"name":"Coin Finder II"},"CoinFinderIII":{"name":"Coin Finder III"},"CoinFinderIV":{"name":"Coin Finder IV"},"SnowyCoinFinder":{"name":"Snow Coin Finder I"},"SnowyCoinFinderII":{"name":"Snow Coin Finder II"},"DawnCoinFinder":{"name":"Dawn Coin Finder"},"ThunderCoinFinder":{"name":"Thunder Coin Finder"},"SeedFinderI":{"name":"Seed Finder I"},"SeedFinderII":{"name":"Seed Finder II"},"SeedFinderIII":{"name":"Seed Finder III"},"SeedFinderIV":{"name":"Seed Finder IV"},"DustBoost":{"name":"Dust Boost"},"Rebirth":{"name":"Rebirth"},"PlantGrowthBoost":{"name":"Plant Growth Boost I"},"PlantGrowthBoostII":{"name":"Plant Growth Boost II"},"PlantGrowthBoostIII":{"name":"Plant Growth Boost III"},"SnowyPlantGrowthBoost":{"name":"Snow Plant Growth Boost"},"DawnPlantGrowthBoost":{"name":"Dawn Plant Growth Boost"},"AmberPlantGrowthBoost":{"name":"Amber Plant Growth Boost"},"ThunderPlantGrowthBoost":{"name":"Thunder Plant Growth Boost"},"ProduceEater":{"name":"Crop Eater"},"ProduceScaleBoost":{"name":"Crop Size Boost I"},"ProduceScaleBoostII":{"name":"Crop Size Boost II"},"ProduceScaleBoostIII":{"name":"Crop Size Boost III"},"SnowyCropSizeBoost":{"name":"Snow Crop Size Boost"},"ProduceMutationBoost":{"name":"Weather Mutation Boost I"},"ProduceMutationBoostII":{"name":"Weather Mutation Boost II"},"ProduceMutationBoostIII":{"name":"Weather Mutation Boost III"},"SnowyCropMutationBoost":{"name":"Snow Boost I"},"SnowyCropMutationBoostII":{"name":"Snow Boost II"},"DawnBoost":{"name":"Dawn Boost"},"AmberMoonBoost":{"name":"Amber Moon Boost"},"ThunderBoost":{"name":"Thunder Boost"},"EggGrowthBoost":{"name":"Egg Growth Boost I"},"EggGrowthBoostII_NEW":{"name":"Egg Growth Boost II"},"EggGrowthBoostII":{"name":"Egg Growth Boost III"},"SnowyEggGrowthBoost":{"name":"Snow Egg Growth Boost"},"ThunderEggGrowthBoost":{"name":"Thunder Egg Growth Boost"},"AmberEggGrowthBoost":{"name":"Amber Egg Growth Boost"},"PetXpBoost":{"name":"XP Boost I"},"PetXpBoostII":{"name":"XP Boost II"},"PetXpBoostIII":{"name":"XP Boost III"},"SnowyPetXpBoost":{"name":"Snow XP Boost I"},"SnowyPetXpBoostII":{"name":"Snow XP Boost II"},"DawnXpBoost":{"name":"Dawn XP Boost"},"ThunderXpBoost":{"name":"Thunder XP Boost"},"AmberXpBoost":{"name":"Amber XP Boost"},"HungerBoost":{"name":"Hunger Boost I"},"HungerBoostII":{"name":"Hunger Boost II"},"HungerBoostIII":{"name":"Hunger Boost III"},"SnowyHungerBoost":{"name":"Snow Hunger Boost"},"HungerRestore":{"name":"Hunger Restore I"},"HungerRestoreII":{"name":"Hunger Restore II"},"HungerRestoreIII":{"name":"Hunger Restore III"},"SnowyHungerRestore":{"name":"Snow Hunger Restore"},"PetMutationBoost":{"name":"Pet Mutation Boost I"},"PetMutationBoostII":{"name":"Pet Mutation Boost II"},"PetMutationBoostIII":{"name":"Pet Mutation Boost III"},"SellBoostI":{"name":"Sell Boost I"},"SellBoostII":{"name":"Sell Boost II"},"SellBoostIII":{"name":"Sell Boost III"},"SellBoostIV":{"name":"Sell Boost IV"},"ProduceRefund":{"name":"Crop Refund"},"DoubleHarvest":{"name":"Double Harvest"},"PetAgeBoost":{"name":"Hatch XP Boost I"},"PetAgeBoostII":{"name":"Hatch XP Boost II"},"PetAgeBoostIII":{"name":"Hatch XP Boost III"},"PetHatchSizeBoost":{"name":"Max Strength Boost I"},"PetHatchSizeBoostII":{"name":"Max Strength Boost II"},"PetHatchSizeBoostIII":{"name":"Max Strength Boost III"},"DoubleHatch":{"name":"Double Hatch I"},"DoubleHatchII":{"name":"Double Hatch II"},"PetRefund":{"name":"Pet Refund I"},"PetRefundII":{"name":"Pet Refund II"},"RainDance":{"name":"Rain Granter"},"SnowGranter":{"name":"Snow Granter"},"FrostGranter":{"name":"Frost Granter"},"DawnlitGranter":{"name":"Dawnlit Granter"},"AmberlitGranter":{"name":"Amberlit Granter"},"GoldGranter":{"name":"Gold Granter"},"RainbowGranter":{"name":"Rainbow Granter"},"DawnbinderBoost":{"name":"Dawnbinder Boost"},"Copycat":{"name":"Copycat"},"DawnCapture":{"name":"Dawn Capture"},"AmberCapture":{"name":"Amber Capture"},"ThunderstruckGranter":{"name":"Thunderstruck Granter"},"Thundercharger":{"name":"Thundercharger"},"FrostCapture":{"name":"Frost Capture"}},
    mutation:{"Gold":{"name":"Gold"},"Rainbow":{"name":"Rainbow"},"Wet":{"name":"Wet"},"Chilled":{"name":"Chilled"},"Frozen":{"name":"Frozen"},"Thunderstruck":{"name":"Thunderstruck"},"Dawnlit":{"name":"Dawnlit"},"Ambershine":{"name":"Amberlit"},"Dawncharged":{"name":"Dawnbound"},"Ambercharged":{"name":"Amberbound"},"Thundercharged":{"name":"Thundercharged"}},
  };

  const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  const chars=value=>Array.from(segmenter.segment(String(value??'').normalize('NFC')),s=>s.segment);
  const short=value=>chars(value).slice(0,3).join('');
  const first=value=>typeof value==='string'?value:value?.abilityId||value?.mutationId||value?.id||'';
  const ability=pet=>first(pet.abilities?.[0]);
  const mutation=pet=>first(pet.mutations?.[0]);
  const label=(db,category,key)=>db[category]?.[key]?.name || key;
  const pretty=key=>String(key).replace(/([a-z])([A-Z])/g,'$1 $2');
  function levels(pet,db){
    const meta=db.Pet[pet.petSpecies],scale=pet.targetScale;
    if(!finite(scale)||scale<=0||!(meta?.maxScale>1))return {};
    const max=scale<=1?80:scale>=meta.maxScale?100:Math.floor(80+20*((scale-1)/(meta.maxScale-1)));
    const level=finite(pet.xp)&&pet.xp>=0&&meta.hours>0?Math.floor(max-30+Math.min(30,(30/meta.hours)*(pet.xp/3600))):undefined;
    return {max,level};
  }
  function defaults(box) {
    const keys=box==='inventory'?['type','journal']:['ToolShack','DecorShed'].includes(box)?['rarity','price']:['journal'];
    return {order:Object.keys(TYPES),front:[],rules:keys.map(key=>({key,desc:false}))};
  }
  function settings(raw={}) {
    const parts=['ability','Pet','max','number'].map((fallback,i)=>{
      const p=raw?.parts?.[i];
      return {kind:own(CATEGORIES,p?.kind)?p.kind:fallback,text:short(p?.text),
        width:[1,2,3].includes(p?.width)?p.width:1,maps:p?.maps&&typeof p.maps==='object'?p.maps:{}};
    });
    const sorts={};
    for(const [box,source] of Object.entries(raw?.sorts||{})){
      if(!Array.isArray(source?.rules)||!Array.isArray(source.order)||!own(BOXES,box))continue;
      const order=[...new Set([...source.order,...Object.keys(TYPES)])].filter(t=>own(TYPES,t));
      let rules=source.rules.filter(r=>own(RULES,r?.key)).map(r=>({key:r.key,desc:r.desc===true}));
      // Older profiles called rarity + price "Journal" even in stores without Journal pages.
      if(['ToolShack','DecorShed'].includes(box)&&rules.some(r=>r.key==='journal')){
        const expanded=rules.flatMap(r=>r.key==='journal'?['rarity','price'].map(key=>({key,desc:r.desc})):[r]);
        rules=expanded.filter((r,i)=>expanded.findIndex(x=>x.key===r.key)===i);
      }
      const front=[];
      for(const pin of Array.isArray(source.front)?source.front:[]){
        if(!own(TYPES,pin?.type)||typeof pin.id!=='string'||!pin.id)continue;
        if(pin.key!=null&&(typeof pin.key!=='string'||!pin.key))continue;
        if(!front.some(v=>samePin(v,pin)))front.push(pin);
      }
      if(rules.length)sorts[box]={order,rules,front};
    }
    return {parts,sorts,auto:raw?.auto===true};
  }
  function symbol(db,kind,key) {
    if(!key)return '';
    const value=label(db,kind,key);
    if(kind==='Pet')return icons[key]||short(value);
    if(kind==='ability'){
      const base=pretty(value).replace(/ (?:I{1,3}|IV)$/,'');
      const weather=base.match(/^(Snow|Dawn|Amber|Thunder) (.+)/);
      if(marks[base])return marks[base];
      if(weather&&marks[weather[2]])return short(({Snow:'❄️',Dawn:'🌅',Amber:'🟠',Thunder:'⚡'})[weather[1]]+marks[weather[2]]);
      return short(base.split(' ').map(w=>w[0]).join(''));
    }
    if(kind==='mutation')return ({Gold:'🟡',Rainbow:'🌈',Wet:'💧',Chilled:'❄️',Frozen:'🧊',Thunderstruck:'⚡',Dawnlit:'🌅',Ambershine:'🟠'})[key]||short(value);
    if(kind==='rarity')return ({Common:'일반',Uncommon:'고급',Rare:'희귀',Legendary:'전설',Mythical:'신화',Divine:'신성',Celestial:'천상'})[key]||short(value);
    return short(value);
  }
  function partKey(kind,pet,db) {
    switch(kind){
      case 'ability':return ability(pet);
      case 'Pet':return pet.petSpecies;
      case 'rarity':return db.Pet[pet.petSpecies]?.rarity;
      case 'mutation':return mutation(pet);
      case 'Egg':return pet.sourceEggId;
      case 'max':case 'level':return levels(pet,db)[kind];
    }
  }
  function matchedAbility(p,pet){
    const map=p.maps.ability;
    return (pet.abilities||[]).map(first).find(id=>id&&own(map,id)&&map[id])||'';
  }
  function fragment(p,pet,db) {
    if(p.kind==='text')return short(p.text);
    if(p.kind==='none'||p.kind==='number')return '';
    const key=p.kind==='ability'?matchedAbility(p,pet):partKey(p.kind,pet,db);
    if(key==null || key==='')return ['mutation','ability'].includes(p.kind)?'':null;
    const map=p.maps[p.kind];
    return own(map,key)?short(map[key]):symbol(db,p.kind,key);
  }
  function pets(data) {
    const list=[];
    const add=(pet,box)=>{
      if(pet?.petSpecies && pet.id && (box==='slot'||pet.itemType==='Pet'))list.push({pet,box});
    };
    for(const pet of data?.petSlots||[])add(pet,'slot');
    for(const pet of data?.inventory?.items||[])add(pet,'inventory');
    for(const box of data?.inventory?.storages||[])for(const pet of box.items||[])add(pet,box.decorId);
    return list;
  }
  const currentName=pet=>String(pet.name||'').trim().normalize('NFC');
  // Keep valid numbers attached to their owners even if the bag was re-sorted.
  // Only a number segment requests unique names. Otherwise pets may share a name.
  function namePlan(list,parts,db,selected) {
    const numbered=parts.some(p=>p.kind==='number');
    const used=new Map();
    const count=(name,delta)=>used.set(name,(used.get(name)||0)+delta);
    if(numbered)for(const {pet} of list)count(currentName(pet),1);
    return list.map(({pet,box})=>{
      const old=currentName(pet),before=old||label(db,'Pet',pet.petSpecies);
      const row={pet,box,before,old,selected:selected.has(pet.id)};
      const base=parts.map(p=>fragment(p,pet,db));
      const build=n=>base.map((s,i)=>parts[i].kind==='number'?String(n).padStart(parts[i].width,'0'):s);
      const join=n=>build(n).join('').trim().normalize('NFC');
      row.bits=build(1);
      if(!row.selected)return row;
      if(base.includes(null))return {...row,error:'펫 정보 부족'};
      const species=label(db,'Pet',pet.petSpecies);
      if(numbered)count(old,-1);
      const available=name=>name && name!==species && !used.get(name);
      let n=1;
      if(numbered && old && available(old)){
        // Digits next to the number may be part of a level or a custom label.
        for(let i=0;i<old.length;i++){
          for(let size=1;size<=3;size++){
            const digits=old.slice(i,i+size);
            if(!/^\d+$/.test(digits))break;
            if(+digits>0&&join(+digits)===old)n=+digits;
          }
        }
      }
      if(numbered)while(n<=999&&!available(join(n)))n++;
      const name=join(n);
      if(n>999||!name||name===species){
        if(numbered)count(old,1);
        return {...row,error:n>999?'번호 소진':!name?'빈 이름':'기본 이름'};
      }
      if(numbered)count(name,1);
      return {...row,bits:build(n),name,numbered,change:name!==old,petId:pet.id};
    });
  }
  function itemKey(item) {
    switch(item?.itemType){
      case 'Seed':return item.species;
      case 'Tool':return item.id??item.toolId;
      case 'Egg':return item.eggId;
      case 'Decor':return item.decorId;
      case 'Plant':case 'Pet':case 'Produce':return item.id;
    }
  }
  function boxItems(data,box){
    const inv=data?.inventory;
    if(box!=='inventory')return inv?.storages?.find(s=>s.decorId===box)?.items;
    const pins=new Set((inv?.toolRing||[]).filter(Boolean).map(p=>p.itemType+':'+p.id));
    return inv?.items?.filter(i=>!pins.has(i?.itemType+':'+itemKey(i)));
  }
  const rank=(values,v)=>{const i=values.indexOf(v);return i>=0?i:undefined;};
  const collator=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
  function compare(a,b,desc=false) {
    if(a==null||b==null)return (a==null)-(b==null);
    return (typeof a==='number'&&typeof b==='number'?a-b:collator.compare(a,b))*(desc?-1:1);
  }
  // Magic Garden v2540: the Journal overview reads two species lists, not shop
  // order or the player's discovery history. Catalog order breaks exact ties.
  const journals=new WeakMap();
  const journalShops=['Seed','Rain','Snow','Thunder','Dawn','Amber'];
  const journalEggs={SnowFox:'SnowEgg',Stoat:'SnowEgg',WhiteCaribou:'SnowEgg',Horse:'DawnEgg',FireHorse:'AmberEgg'};
  const rarityName=value=>value==='Mythic'?'Mythical':value;
  function rarityRank(db,value){
    const index=db.rarities.findIndex(v=>rarityName(v)===rarityName(value));
    return index<0?undefined:index;
  }
  function journalPages(db){
    function ordered(rows){
      rows.sort((a,b)=>{
        for(let i=0;i<a.fields.length;i++){
          const d=compare(a.fields[i],b.fields[i]);
          if(d)return d;
        }
        return 0;
      });
      return new Map(rows.map(({id},i)=>[id,i]));
    }
    const crops=Object.entries(db.Seed).map(([id,meta])=>{
      const seed=db.Seed[meta.parent]||meta;
      const shop=seed.limited?undefined:rank(journalShops,seed.shop);
      return {id,fields:[rarityRank(db,seed.rarity),shop??journalShops.length,seed.price]};
    });
    const eggs=Object.keys(db.Egg);
    const pets=Object.keys(db.Pet).map(id=>{
      const source=journalEggs[id]||eggs.find(key=>own(db.Egg[key].weights,id))||'CommonEgg';
      const egg=db.Egg[source];
      return {id,fields:[rarityRank(db,egg?.rarity),egg?.price,rank(eggs,source),-(egg?.weights?.[id]??0)]};
    });
    return {crops:ordered(crops),pets:ordered(pets)};
  }
  function journal(db,type,id){
    if(!journals.has(db))journals.set(db,journalPages(db));
    const pages=journals.get(db);
    if(type==='Pet')return pages.pets.get(id);
    if(['Seed','Produce','Plant'].includes(type))return pages.crops.get(id);
    return undefined;
  }
  function itemInfo(item,db,order,locks){
    const type=item.itemType,id=item.petSpecies||item.species||item.toolId||item.decorId||item.eggId;
    const meta=db[type]?.[id],key=itemKey(item);
    const species=meta?.name||id;
    return {key,id,itemType:type,species,name:item.name||species,type:rank(order,type),journal:journal(db,type,id),
      price:meta?.price,rarity:rarityRank(db,meta?.rarity),quantity:item.quantity??1,
      ability:label(db,'ability',ability(item))||undefined,mutation:label(db,'mutation',mutation(item))||undefined,
      locked:Number(locks.has(key)||!!(item.locked||item.isLocked)),...levels(item,db)};
  }
  // Leave a longest increasing subsequence in place. Each remaining item moves once.
  function moves(from,to){
    const index=new Map(from.map((id,i)=>[id,i]));
    const prev=[],tails=[],keep=new Set();
    for(const id of to){
      const pos=index.get(id);
      let lo=0,hi=tails.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(tails[mid]<pos)lo=mid+1;else hi=mid;}
      prev[pos]=tails[lo-1];tails[lo]=pos;
    }
    for(let i=tails.at(-1);i!=null;i=prev[i])keep.add(from[i]);
    const steps=[];
    for(let i=to.length-1;i>=0;i--)if(!keep.has(to[i]))steps.push({itemId:to[i],beforeItemId:to[i+1]});
    return steps;
  }
  // These inventory entries have just one slot per catalog ID.
  const singleStack=type=>['Seed','Egg','Decor'].includes(type);
  function samePin(a,b){
    return a.type===b.type&&a.id===b.id&&(a.key===b.key||singleStack(a.type));
  }
  function frontRank(front,row){
    // A single pet or item can have its own position ahead of, or after, its group.
    let group;
    for(let i=0;i<front.length;i++){
      const pin=front[i];
      if(pin.type!==row.itemType||pin.id!==row.id)continue;
      if(pin.key===row.key)return i;
      if(pin.key==null)group=i;
    }
    return group;
  }
  function sortPlan(data,box,profile,db){
    const items=boxItems(data,box);
    if(!items)return {error:'보관함이 없거나 연결 대기 중입니다.'};
    const from=items.map(itemKey);
    if(from.some(k=>typeof k!=='string'||!k)||new Set(from).size!==items.length)return {error:'항목 ID가 없거나 중복되어 정렬할 수 없습니다.'};
    const locks=new Set(data.inventory.favoritedItemIds||[]);
    const rows=items.map(i=>itemInfo(i,db,profile.order,locks));
    for(const row of rows)row.front=frontRank(profile.front||[],row);
    rows.sort((a,b)=>{
      const priority=compare(a.front,b.front);
      if(priority)return priority;
      // As in Excel, only a tie goes on to the next level. Equal rows keep their order.
      for(const {key,desc} of profile.rules){
        if(key==='journal'&&a.journal!=null&&b.journal!=null){
          // The two Journal tabs have independent page numbers.
          const tab=Number(a.itemType==='Pet')-Number(b.itemType==='Pet');
          if(tab)return tab;
        }
        const d=compare(a[key],b[key],desc);
        if(d)return d;
      }
      return 0;
    });
    return {rows,from,steps:moves(from,rows.map(r=>r.key))};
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
  function accountKey(root,selfId) {
    const player=root?.data?.players?.find(p=>String(p?.id)===String(selfId)),slot=mySlot(root,selfId);
    for(const key of ['databaseUserId','discordUserId','userId'])for(const obj of [player,player?.data,slot,slot?.data]) {
      const id=obj?.[key];if((typeof id==='string' && id || finite(id)) && !String(id).startsWith('p_'))return String(id);
    }
    return '';
  }
  // Share the game's command sequence with Original Snail and Snail Gem.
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

  if(typeof module!=='undefined' && module.exports && typeof window==='undefined'){
    module.exports={builtin,compact,settings,defaults,short,chars,levels,pets,namePlan,sortPlan,itemKey,moves,boxItems,symbol,mySlot,applyPatches};
    return;
  }
  const page=typeof unsafeWindow==='undefined'?window:unsafeWindow;
  const read=(key,fallback=null)=>GM_getValue('snail-sorter.'+key,fallback);
  const write=(key,value)=>GM_setValue('snail-sorter.'+key,value);
  const sessions=new WeakMap();
  let socket=null,root=null,self='',data=null,account='',pending=null,job=null,epoch=0;
  let db=builtin,config=settings(read('defaults')),status='게임 연결 대기',failed=false;
  let known=new Set(),incoming=new Set(),autoTimer,paintTimer;
  let panel,icon,head,main,footer,badge,runButton,stopButton,note,summary,listView,segments,preview,shadow;
  let tab='pet',partIndex=0,box='inventory',scope='all',includeNamed=false,excluded=new Set(),focusPet='';
  let editing=false,search='',review=null;
  let sortDetail='',pinFilter='',pinType='all',frontView;
  const profileKey=()=> 'profile.'+account;
  const save=()=>{
    if(account)write(profileKey(),config);
    else {write('defaults',{...config,auto:false});tell('새 계정의 기본 설정으로 저장했습니다.');}
  };
  const connected=()=>!!data&&socket?.readyState===1;
  const profile=()=>config.sorts[box]??=defaults(box);
  function tell(message,error=false){
    status=message;failed=error;
    if(note){note.textContent=message;note.classList.toggle('bad',error);}
  }
  function refresh(){
    if(!panel||panel.hidden||paintTimer)return;
    paintTimer=setTimeout(()=>{
      paintTimer=null;
      if(panel.hidden||job||review)return;
      if(tab==='pet')paintPets();else paintSort();
    },120);
  }
  function reset(message){
    epoch++;pending?.fail(message);
    socket=root=data=null;account='';known.clear();incoming.clear();clearTimeout(autoTimer);autoTimer=null;
    config=settings(read('defaults'));review=null;excluded.clear();includeNamed=false;editing=false;focusPet='';
    tell(message);render();
  }
  function sync(){
    data=mySlot(root,self)?.data;
    if(!Array.isArray(data?.inventory?.items))data=null;
    const id=data?(accountKey(root,self)||self):'';
    const all=pets(data);
    if(id!==account){
      epoch++;pending?.fail('계정이 변경되었습니다.');
      account=id;incoming.clear();known=new Set(all.map(r=>r.pet.id));
      config=settings((id&&read(profileKey()))||read('defaults'));
      if(id===self)config.auto=false;
      review=null;excluded.clear();includeNamed=false;editing=false;focusPet='';
      tell(id?'게임 연결됨':'내 인벤토리 동기화 대기');render();
    }else if(data){
      for(const {pet} of all){
        if(!known.has(pet.id)&&config.auto&&!currentName(pet))incoming.add(pet.id);
        known.add(pet.id);
      }
      pending?.check();refresh();scheduleAuto();
    }
  }
  function receive(ws,m,session){
    if(m.type==='Welcome'&&m.selfPlayerId&&Array.isArray(m.fullState?.child?.data?.userSlots)){
      reset('게임 연결 중');socket=ws;self=m.selfPlayerId;root=m.fullState;
      session.next=Math.max(1,Number(m.executedCommandSequence||0)+1);session.sent.clear();
      sync();return;
    }
    if(ws!==socket||!root)return;
    if(m.type==='QuinoaCommandResult'&&pending&&m.requestId===pending.id){
      if(m.ok===true){pending.ack=true;pending.check();}
      else pending.fail('서버 거절 · '+String(m.message||m.reason||m.code||'조건 확인').slice(0,100));
    }
    const patches=m.type==='RoomFrame'?m.state?.patches:m.type==='PartialState'?m.patches:null;
    if(!Array.isArray(patches)||!patches.length)return;
    root=applyPatches(root,patches);
    // Ignore garden and movement traffic. A slot or identity replacement still
    // requires re-identifying the player even if it touches a different index.
    const relevant=path=>typeof path==='string'&&(
      ['','/data','/child','/child/data','/child/data/userSlots'].includes(path)||
      /^\/data\/players(?:\/\d+(?:\/data)?(?:\/(?:id|userId|discordUserId|databaseUserId|playerId))?)?$/.test(path)||
      /^\/child\/data\/userSlots\/\d+(?:\/data)?(?:\/(?:id|userId|discordUserId|databaseUserId|playerId))?$/.test(path)||
      /^\/child\/data\/userSlots\/\d+\/data\/(?:inventory|petSlots)(?:\/|$)/.test(path));
    if(patches.some(p=>relevant(p.path)||relevant(p.from)))sync();
  }
  function command(command,confirmed){
    return new Promise((resolve,reject)=>{
      if(pending||!connected())return reject(Error('게임 연결을 확인하세요.'));
      const id=page.crypto.randomUUID();
      function finish(error){
        clearTimeout(timer);pending=null;
        if(error)reject(Error(error));else resolve();
      }
      const timer=setTimeout(()=>finish('응답 지연 · 게임 상태를 확인한 뒤 다시 실행하세요.'),12000);
      pending={id,ack:false,fail:finish,check(){
        if(this.ack&&confirmed())finish();
      }};
      try{
        socket.send(JSON.stringify({scopePath:['Room','Quinoa'],type:'QuinoaCommand',requestId:id,
          commandSequence:sessions.get(socket).next,command}));
      }catch{finish('게임 연결을 확인하세요.');}
    });
  }
  function scheduleAuto(){
    if(autoTimer||job||review||!incoming.size||!config.auto||!connected())return;
    autoTimer=setTimeout(()=>{
      autoTimer=null;
      if(job||review||!connected()||!config.auto)return;
      const list=pets(data),ids=new Set(list.filter(r=>incoming.has(r.pet.id)&&!currentName(r.pet)).map(r=>r.pet.id));
      incoming.clear();
      const plan=namePlan(list,config.parts,db,ids);
      const changes=plan.filter(r=>r.change);
      if(changes.length)execute({kind:'auto',changes});
      else if(plan.some(r=>r.error))tell('새 펫 이름을 만들 수 없습니다. 구간 설정을 확인하세요.',true);
    },700);
  }
  function assertActive(task){
    if(task.stop||task.epoch!==epoch||!connected())throw Error('작업 중지');
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const reorderKeys=target=>boxItems(data,target)?.map(itemKey);
  async function execute(task){
    if(job||!connected())return;
    const sorting=task.kind==='sort',ops=sorting?task.steps:task.changes;
    const expected=sorting?[...task.from]:null;
    const action=sorting?'정렬':task.kind==='auto'?'자동 작명':'이름 변경';
    review=null;job=task;task.epoch=epoch;let done=0;
    render();
    try{
      for(const step of ops){
        if(done)await sleep(180);
        assertActive(task);
        tell(action+' 진행 중 · '+done+' / '+ops.length);
        if(sorting){
          const target=task.box;
          if(!same(reorderKeys(target),expected))throw Error('목록이 바뀌었습니다. 다시 확인하세요.');
          expected.splice(expected.indexOf(step.itemId),1);
          const pos=step.beforeItemId===undefined?expected.length:expected.indexOf(step.beforeItemId);
          expected.splice(pos,0,step.itemId);
          await command({type:'MoveItem',from:target,to:target,...step},()=>same(reorderKeys(target),expected));
        }else{
          const id=step.petId,list=pets(data),live=list.find(r=>r.pet.id===id);
          if(!live||currentName(live.pet)!==step.old||live.box!==step.box||
             config.parts.some((p,i)=>p.kind!=='number'&&fragment(p,live.pet,db)!==step.bits[i])||
             (step.numbered&&list.some(r=>r.pet.id!==id&&currentName(r.pet)===step.name)))
            throw Error('펫 정보가 바뀌었습니다. 다시 확인하세요.');
          await command({type:'NamePet',petItemId:id,name:step.name},()=>
            pets(data).some(r=>r.pet.id===id&&currentName(r.pet)===step.name));
        }
        done++;
      }
      tell(action+' 완료 · '+done+(sorting?'회 이동':'마리'));
    }catch(error){
      if(task.epoch===epoch){
        if(task.kind==='auto'){config.auto=false;incoming.clear();save();}
        tell((task.kind==='auto'?'자동 작명 꺼짐 · ':'')+done+'/'+ops.length+' · '+error.message,true);
      }
    }finally{
      job=null;render();scheduleAuto();
    }
  }
  function updateCatalog(){
    if(typeof GM_xmlhttpRequest!=='function')return;
    GM_xmlhttpRequest({method:'GET',url:'https://mg-api.ariedam.fr/data',timeout:12000,anonymous:true,
      onload(r){
        try{
          if(r.status!==200)return;
          const raw=JSON.parse(r.responseText);
          if(!['pets','abilities','plants','items','eggs','decor','mutations'].every(k=>Object.keys(raw[k]||{}).length))return;
          const latest=compact(raw);
          for(const key of Object.keys(builtin))if(key!=='rarities')latest[key]={...builtin[key],...latest[key]};
          db=latest;refresh();
        }catch{ /* The bundled catalog remains usable offline. */ }
      }
    });
  }

  // UI symbols only. Game art and naming strings are kept separate.
  const uiPaths={
    box:'M3 4h18v5H3ZM5 9v11h14V9M10 13h4',
    sort:'M3 6h11M3 11h8M3 16h5M18 4v16m-4-4 4 4 4-4',
    paw:'M12 10.5c-2.6 0-7 4.7-7 7.4C5 22.5 10 20 12 20s7 2.5 7-2.1c0-2.7-4.4-7.4-7-7.4ZM5.6 10c.8 3.1-2.6 3.8-3.5.7C1.4 7.8 4.8 7 5.6 10ZM10.5 5.4c.7 3.6-3.2 4.2-3.8.7C6 2.6 9.8 2 10.5 5.4ZM13.5 5.4c-.7 3.6 3.2 4.2 3.8.7.7-3.5-3.1-4.1-3.8-.7ZM18.4 10c-.8 3.1 2.6 3.8 3.5.7.7-2.9-2.7-3.7-3.5-.7Z',
    close:'M6 6l12 12M6 18 18 6'
  };
  function uiIcon(id,size=18){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    for(const [key,value] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'ui-icon'}))svg.setAttribute(key,value);
    path.setAttribute('d',uiPaths[id]);svg.append(path);return svg;
  }
  function itemPicture(type,id,showSymbol=false){
    const src=db[type]?.[id]?.sprite;
    const fallback=()=>showSymbol?el('span','animal',icons[id]||'🐾'):document.createTextNode('');
    if(!src)return fallback();
    const img=el('img','sprite');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
    img.onerror=()=>img.replaceWith(fallback());img.src=src;return img;
  }
  function el(tag,cls='',text){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!=null)e.textContent=text;
    return e;
  }
  function line(cls,...children){
    const e=el('div',cls);e.append(...children);return e;
  }
  function btn(text,click,cls='',title=''){
    const b=el('button',cls,text);b.type='button';b.onclick=click;
    if(title){b.title=title;b.setAttribute('aria-label',title);}
    return b;
  }
  function select(value,options,label,change){
    const e=el('select');
    for(const [key,text] of Object.entries(options)){
      const opt=el('option','',text);opt.value=key;e.append(opt);
    }
    e.value=value;e.setAttribute('aria-label',label);e.onchange=()=>change(e.value);return e;
  }
  function check(text,checked,change,cls=''){
    const wrap=el('label','check '+cls),input=el('input');
    input.type='checkbox';input.checked=checked;
    input.onchange=()=>change(input.checked);
    wrap.append(input,el('span','',text));return wrap;
  }
  function textInput(value,hint,label,change){
    const e=el('input');e.type='text';e.value=value;e.placeholder=hint;e.autocomplete='off';e.spellcheck=false;
    e.setAttribute('aria-label',label);
    let composing=false;
    function update(){
      if(!e.isConnected||composing)return;
      const clipped=short(e.value);
      if(e.value!==clipped)e.value=clipped;
      change(clipped);save();paintPets();
    }
    let replaceSelection=false;
    e.onpointerdown=()=>{replaceSelection=shadow.activeElement!==e||
      (e.selectionStart===0&&e.selectionEnd===e.value.length);};
    e.onfocus=()=>e.select();
    e.onclick=()=>{if(replaceSelection)e.select();replaceSelection=false;};
    e.oncompositionstart=()=>{composing=true;};
    e.oninput=event=>{if(!event.isComposing)update();};
    e.oncompositionend=()=>{composing=false;update();};
    return e;
  }
  function changeSetting(){
    save();
    if(tab==='sort'&&connected())tell(BOXES[box]+' 기준 저장됨 · 정렬 버튼을 눌러 적용하세요.');
    render();
  }
  function mappingInput(p,key){
    const kind=p.kind,map=p.maps[kind]??={},base=symbol(db,kind,key);
    const input=textInput(map[key]??base,'최대 3자',label(db,kind,key),v=>{
      if(v)map[key]=v;
      else if(kind==='ability')map[key]=base;
      else delete map[key];
    });
    input.onblur=()=>{if(!input.value)input.value=base;};
    return input;
  }
  function resetPart(){
    const index=partIndex;
    config.parts[index]=settings().parts[index];
    editing=false;search='';changeSetting();
    tell((index+1)+'구간을 기본세팅으로 초기화했습니다.');
  }
  function paintAbilities(container,p){
    const map=p.maps.ability??={},registered=Object.keys(map);
    const add=btn(editing?'목록 닫기':'＋ 능력 추가',()=>{
      editing=!editing;search='';render();
      if(editing)main.querySelector('.ability-search')?.focus({preventScroll:true});
    },'soft add-ability');
    container.append(line('row',el('b','grow','사용할 능력 '+registered.length+'개'),add));
    if(editing){
      const filter=el('input','ability-search'),choices=el('div','choices scroll');
      filter.type='search';filter.placeholder='능력 검색';filter.value=search;filter.setAttribute('aria-label','능력 검색');
      const owned=new Set(pets(data).flatMap(({pet})=>(pet.abilities||[]).map(first)).filter(Boolean));
      const ids=[...new Set([...owned,...Object.keys(db.ability)])].filter(id=>!own(map,id));
      ids.sort((a,b)=>Number(owned.has(b))-Number(owned.has(a))||collator.compare(label(db,'ability',a),label(db,'ability',b)));
      function populate(){
        choices.replaceChildren();
        for(const id of ids){
          const name=label(db,'ability',id);
          if(search&&!(name+' '+id).toLowerCase().includes(search.toLowerCase()))continue;
          const pick=btn('',()=>{
            map[id]=symbol(db,'ability',id);
            search='';editing=false;changeSetting();
            const field=main.querySelector('.abilities .mapping:last-child input');
            if(field){field.focus({preventScroll:true});field.scrollIntoView({block:'nearest'});field.select();}
          },'pick','추가 '+name);
          pick.dataset.id=id;
          pick.append(el('span','grow',name),el('small','mint',owned.has(id)?'보유 중  ＋':'＋'));
          choices.append(pick);
        }
        if(!choices.children.length)choices.append(el('small','','추가할 능력이 없습니다.'));
      }
      filter.oninput=()=>{search=filter.value.trim();populate();};
      container.append(filter,choices);populate();
    }
    if(registered.length){
      const list=el('div','abilities scroll');
      for(const key of registered){
        const name=label(db,'ability',key);
        const remove=btn('×',()=>{delete map[key];changeSetting();},'square',name+' 삭제');
        list.append(line('mapping',el('span','grow',name),mappingInput(p,key),remove));
      }
      container.append(list);
    }
    container.append(el('small','',registered.length?'펫의 위쪽 능력부터 등록된 하나만 표시합니다. 없으면 이 구간을 건너뜁니다.':'등록된 능력이 없어 이 구간을 건너뜁니다.'));
  }
  function paintEditor(container){
    const p=config.parts[partIndex],kind=p.kind;
    const row=line('row',el('b','','구간 '+(partIndex+1)),select(kind,CATEGORIES,'구간 카테고리',value=>{
      p.kind=value;search='';editing=false;changeSetting();
    }),btn('기본세팅',resetPart,'end reset-part'));
    container.append(row);
    if(kind==='ability'){paintAbilities(container,p);return;}
    if(kind==='text'){
      container.append(line('row',el('small','grow','직접 입력 · 최대 3자'),textInput(p.text,'최대 3자','직접 입력',v=>p.text=v)));
    }else if(kind==='number'){
      container.append(line('row',el('small','grow','빈 번호부터 사용'),select(p.width,{1:'1, 2, 3',2:'01, 02',3:'001, 002'},'번호 자릿수',v=>{p.width=Number(v);changeSetting();})));
    }else if(kind==='none'){
      container.append(el('small','','이 구간을 건너뜁니다.'));
    }else{
      const quick=el('div','row grow quick');
      container.append(line('row',quick,btn(editing?'접기  ▴':'전체 편집  ▾',()=>{editing=!editing;search='';render();},'soft edit-all')));
      if(!editing)return;
      const filter=el('input'),grid=el('div','map scroll');
      filter.type='search';filter.placeholder='항목 검색';filter.value=search;filter.setAttribute('aria-label','표기 검색');
      const keys=new Set(kind==='rarity'?db.rarities:Object.keys(db[kind]||{}));
      if(kind==='level'||kind==='max')for(let n=kind==='max'?80:50;n<=100;n++)keys.add(String(n));
      for(const {pet} of pets(data)){
        const key=partKey(kind,pet,db);if(key)keys.add(String(key));
      }
      function populate(){
        grid.replaceChildren();
        const names=[...keys].sort((a,b)=>collator.compare(label(db,kind,a),label(db,kind,b)));
        for(const key of names){
          const name=label(db,kind,key),value=p.maps[kind]?.[key]||symbol(db,kind,key);
          if(search&&!(name+' '+key+' '+value).toLowerCase().includes(search.toLowerCase()))continue;
          const entry=el('label','mapping');
          entry.append(el('span','',name),mappingInput(p,key));grid.append(entry);
        }
        if(!grid.children.length)grid.append(el('small','','검색 결과 없음'));
      }
      filter.oninput=()=>{search=filter.value.trim();populate();};
      container.append(line('row',filter,el('small','','최대 3자 · 지우면 기본값')),grid);
      populate();
    }
  }
  function paintQuickEditor(pet){
    const quick=main.querySelector('.quick');
    if(!quick)return;
    const p=config.parts[partIndex],key=partKey(p.kind,pet,db);
    if(editing){quick.textContent='항목별 표기';return;}
    if(quick.dataset.key===String(key))return;
    quick.dataset.key=String(key);
    if(!key){quick.textContent='현재 펫에 정보 없음';return;}
    quick.replaceChildren(el('span','grow clip',label(db,p.kind,key)),mappingInput(p,key));
  }
  const places={all:'전체',slot:'장착 중',inventory:'인벤토리',PetHutch:'펫 보관함'};
  function petRows(){
    const all=pets(data),visible=all.filter(r=>scope==='all'||r.box===scope);
    const ids=new Set(visible.filter(r=>(includeNamed||!currentName(r.pet))&&!excluded.has(r.pet.id)).map(r=>r.pet.id));
    return namePlan(all,config.parts,db,ids).filter(r=>scope==='all'||r.box===scope);
  }
  function example(){
    const pet={petSpecies:'Turtle',id:'sample',targetScale:2.5,abilities:['RainbowGranter'],sourceEggId:'RareEgg',xp:0,mutations:['Gold']};
    return namePlan([{pet}],config.parts,db,new Set([pet.id]))[0];
  }
  function renderNames(){
    preview=el('div','hero');
    segments=el('div','segments');
    config.parts.forEach((p,i)=>{
      const button=btn('',()=>{partIndex=i;editing=false;search='';render();},partIndex===i?'chosen':'','구간 '+(i+1)+' '+CATEGORIES[p.kind]);
      button.append(el('small','',i+1+' · '+CATEGORIES[p.kind]),el('b'));
      segments.append(button);
    });
    const editor=el('div','editor');
    paintEditor(editor);
    const auto=check('새 펫 자동 작명',config.auto,v=>{
      config.auto=v;incoming.clear();save();
      tell(v?'지금부터 새로 얻은 이름 없는 펫에 적용합니다.':'새 펫 자동 작명 꺼짐');
    },'switch');
    auto.title='활성화 후 접속 중 새로 얻은 이름 없는 펫에만 자동 적용';
    auto.firstChild.disabled=!connected();
    const mode=check('기존 이름도 변경',includeNamed,v=>{includeNamed=v;excluded.clear();paintPets();});
    const source=select(scope,places,'펫 위치',v=>{scope=v;excluded.clear();focusPet='';paintPets();});
    const all=btn('전체 선택',()=>{excluded.clear();paintPets();},'text');
    const none=btn('선택 해제',()=>{excluded=new Set(petRows().map(r=>r.pet.id));paintPets();},'text');
    summary=el('b','grow');listView=el('div','results scroll');
    main.append(preview,segments,editor,line('row between options',auto,mode),line('row',source,summary,all,none),listView);
    paintPets();
  }
  function showList(children){
    const y=listView.scrollTop;listView.replaceChildren(...children);listView.scrollTop=y;
  }
  function paintPets(){
    const rows=petRows(),changes=rows.filter(r=>r.change),errors=rows.filter(r=>r.error);
    const target=rows.find(r=>r.pet.id===focusPet)||rows.find(r=>r.selected)||rows[0];
    const sample=target||example(),{pet}=sample;
    paintQuickEditor(pet);
    const name=sample.name||sample.bits.join('').trim()||'—';
    const title=target?sample.before+' · '+(places[sample.box]||sample.box):'예시 · Turtle';
    const matched=config.parts.filter(p=>p.kind==='ability').map(p=>matchedAbility(p,pet)).find(Boolean);
    const hint=target&&!target.selected?'미리보기만':matched?label(db,'ability',matched):'이름 미리보기';
    preview.replaceChildren(el('small','',title),line('ornament',el('b','',name)),
      el('small',sample.error?'bad':'',sample.error||(hint+'  ·  '+chars(name).length+' / 12자')));
    [...segments.children].forEach((b,i)=>b.lastChild.textContent=sample.bits[i]||'—');
    summary.textContent='변경 '+changes.length+(errors.length?' · 제외 '+errors.length:'');
    runButton.textContent='이름 적용 · '+changes.length+'마리';
    runButton.disabled=!connected()||!changes.length||!!job;
    // Keep the same checkbox nodes while unrelated room patches arrive.
    const signature=JSON.stringify([db===builtin,rows.map(r=>[r.pet.id,r.box,r.before,r.selected,r.name,r.error,ability(r.pet),includeNamed])]);
    if(listView.lastRows===signature)return;
    listView.lastRows=signature;
    const entries=rows.map(r=>{
      const enabled=includeNamed||!r.old;
      const selectPet=check('',r.selected,v=>{
        if(v)excluded.delete(r.pet.id);else excluded.add(r.pet.id);
        focusPet=r.pet.id;paintPets();
      });
      selectPet.firstChild.disabled=!enabled;selectPet.firstChild.setAttribute('aria-label',r.before+' 선택');
      const before=btn(r.before,()=>{focusPet=r.pet.id;paintPets();},'name grow',r.before+' · '+(places[r.box]||r.box)+' · '+(label(db,'ability',ability(r.pet))||'능력 없음'));
      const result=r.error||(!enabled?'기존 이름 유지':!r.selected?'선택 안 함':r.change?r.name:'동일');
      return line('entry',selectPet,itemPicture('Pet',r.pet.petSpecies,true),before,el('small','',r.change?'→':''),el('b',r.error?'bad':r.change?'mint':'muted',result));
    });
    showList(entries.length?entries:[el('div','empty',connected()?'이 위치에 펫이 없습니다.':'게임에 연결되면 내 펫이 표시됩니다.')]);
  }
  function moveRank(array,from,to){
    if(from===to||to<0||to>=array.length)return;
    array.splice(to,0,array.splice(from,1)[0]);changeSetting();
  }
  function arrows(i,count,title,move){
    const up=btn('↑',()=>move(i-1),'square',title+' 올리기');
    const down=btn('↓',()=>move(i+1),'square',title+' 내리기');
    up.disabled=!i;down.disabled=i===count-1;
    return [up,down];
  }
  function detailButton(key,title,detail){
    const open=sortDetail===key;
    const b=btn('',()=>{sortDetail=open?'':key;render();},'detail-button');
    b.setAttribute('aria-expanded',String(open));b.dataset.detail=key;
    b.append(el('b','',title),el('small','grow clip',detail),el('span','',open?'▴':'▾'));
    return b;
  }
  function typeOrder(p,desc){
    const order=desc?[...p.order].reverse():p.order;
    const root=el('div','type-order');
    root.append(detailButton('types','종류 상세 설정',order.map(k=>TYPES[k]).join(' › ')));
    if(sortDetail!=='types')return root;
    const ranks=Object.fromEntries(order.map((_,i)=>[i,i+1+'순위']));
    root.append(el('small','','순위 번호를 선택하거나 화살표로 옮기세요.'));
    order.forEach((type,i)=>{
      const index=n=>desc?order.length-1-n:n;
      const move=to=>moveRank(p.order,index(i),index(to));
      const row=line('row',select(i,ranks,TYPES[type]+' 순위',v=>move(Number(v))),
        el('b','grow',TYPES[type]),...arrows(i,order.length,TYPES[type],move));
      row.dataset.type=type;root.append(row);
    });
    return root;
  }
  function pinEditor(p){
    const wrap=el('div','pin-editor');
    const hint=p.front.length?p.front.length+'개 · 순서 편집':'미리보기의 ☆로 개별 고정';
    wrap.append(detailButton('front','★ 맨 앞 고정',hint));
    if(sortDetail!=='front')return wrap;
    frontView=el('div','front-list scroll');
    wrap.append(frontView,el('small','','미리보기의 ☆는 한 항목만, 아래 품목 추가는 같은 품목 전체를 고정합니다.'));
    const allTypes=box==='inventory'?{all:'모든 종류',...TYPES}:{[STORAGE_TYPE[box]]:TYPES[STORAGE_TYPE[box]]};
    if(!own(allTypes,pinType))pinType=Object.keys(allTypes)[0];
    const filter=el('input','pin-filter'),choices=el('div','choices scroll');
    filter.type='search';filter.placeholder='고정할 품목 검색';filter.value=pinFilter;
    filter.setAttribute('aria-label','고정할 품목 검색');
    const picker=select(pinType,allTypes,'고정할 종류',value=>{pinType=value;populate();});
    function populate(){
      const search=pinFilter.toLowerCase().trim();
      choices.replaceChildren();
      for(const type of p.order){
        if(pinType!=='all'&&pinType!==type)continue;
        for(const [id,meta] of Object.entries(db[type]||{})){
          const pin={type,id};
          if(p.front.some(x=>samePin(x,pin)))continue;
          if(search&&!(TYPES[type]+' '+meta.name+' '+id).toLowerCase().includes(search))continue;
          const pick=btn('',()=>{p.front.push(pin);pinFilter='';changeSetting();},'pick','품목 고정 '+TYPES[type]+' '+meta.name);
          pick.dataset.type=type;pick.dataset.id=id;
          pick.append(itemPicture(type,id),el('small','mint',TYPES[type]),el('span','grow',meta.name),el('span','','＋'));
          choices.append(pick);
        }
      }
      if(!choices.children.length)choices.append(el('small','','추가할 품목이 없습니다.'));
    }
    filter.oninput=()=>{pinFilter=filter.value;populate();};
    wrap.append(line('row',picker,filter),choices);populate();
    return wrap;
  }
  function paintFront(p,rows){
    if(!frontView)return;
    const scroll=frontView.scrollTop;
    const entries=p.front.map((pin,i)=>{
      const match=rows.find(row=>row.front===i);
      const label=match?.name||pin.name||db[pin.type]?.[pin.id]?.name||pin.id;
      const text=pin.key?label:(db[pin.type]?.[pin.id]?.name||pin.id);
      const info=TYPES[pin.type]+(singleStack(pin.type)?'':pin.key?' · 개별':' · 전체')+(match?'':' · 대상 없음');
      const title=line('grow',el('b','clip',text),el('small','',info));
      title.title=text;
      return line('row',el('b','rank',i+1),title,...arrows(i,p.front.length,text,to=>moveRank(p.front,i,to)),
        btn('×',()=>{p.front.splice(i,1);changeSetting();},'square',text+' 고정 해제'));
    });
    frontView.replaceChildren(...entries);
    frontView.hidden=!entries.length;
    frontView.scrollTop=scroll;
  }
  function renderSort(){
    const p=profile(),rules=p.rules;
    const fields=Object.entries(RULES).filter(([key])=>key!=='journal'||!['ToolShack','DecorShed'].includes(box));
    const selectBox=select(box,BOXES,'정렬 위치',value=>{
      box=value;sortDetail='';pinFilter='';pinType='all';main.scrollTop=0;
      if(connected())tell(BOXES[box]+' · 정렬할 순서를 확인하세요.');
      render();
    });
    summary=el('b','end mint');frontView=null;
    main.append(line('row box',selectBox,summary),pinEditor(p));
    const editor=el('div','rules');
    editor.append(line('row',el('b','grow','정렬 기준'),el('small','','앞 기준이 같을 때만 다음 기준 적용')));
    rules.forEach((r,i)=>{
      const available=Object.fromEntries(fields.filter(([k])=>r.key===k||!rules.some(s=>s.key===k)));
      const name=r.key==='type'?(r.desc?'역순':'지정 순서'):(r.desc?'내림차순':'오름차순');
      const dir=btn((r.desc?'↓ ':'↑ ')+name,()=>{r.desc=!r.desc;changeSetting();},'soft direction','방향 '+(i+1));
      const remove=btn('×',()=>{rules.splice(i,1);changeSetting();},'square','기준 삭제 '+(i+1));remove.disabled=rules.length===1;
      const field=select(r.key,available,'정렬 기준 '+(i+1),key=>{
        r.key=key;r.desc=false;
        if(key==='type')sortDetail='types';
        changeSetting();
      });
      const level=line('row level',el('b','rank',i+1),field,dir,
        ...arrows(i,rules.length,'기준 '+(i+1),to=>moveRank(rules,i,to)),remove);
      editor.append(level);
      if(r.key==='type')editor.append(typeOrder(p,r.desc));
    });
    const add=btn('＋ 기준 추가',()=>{
      const key=fields.find(([k])=>!rules.some(r=>r.key===k))?.[0];
      if(key){rules.push({key,desc:false});changeSetting();}
    },'grow add-rule');
    add.disabled=rules.length>=fields.length;
    editor.append(line('row',add,btn('기준 초기화',()=>{
      config.sorts[box]={...defaults(box),front:p.front};sortDetail='';changeSetting();
    })));
    main.append(editor);
    if(rules.some(r=>r.key==='price'))main.append(el('small','','기본 코인 가격 기준 · 작물은 기본 판매가, 펫은 성체 판매가, 화분은 씨앗 가격입니다.'));
    if(rules.some(r=>r.key==='journal')){
      const tab=box==='PetHutch'?'펫':box==='inventory'?'작물·펫':'작물';
      main.append(el('small','','Journal '+tab+' 탭 기준 · 게임 내 정렬을 기본(Default) 정방향으로 두면 적용한 순서가 보입니다.'));
    }
    listView=el('div','results sort scroll');
    main.append(line('row',el('b','grow','정렬 미리보기'),el('small','',box==='inventory'?'퀵슬롯 제외 · 잠금 유지':'보관함 안에서만 이동')),listView);
    paintSort();
  }
  function paintSort(){
    const p=profile(),plan=sortPlan(data,box,p,db);
    const n=plan.steps?.length||0;
    summary.textContent=plan.error?'미연결':plan.rows.length+'칸 · '+(n?n+'회 이동':'정렬됨');
    runButton.disabled=!connected()||!n||!!job;
    runButton.textContent=BOXES[box]+' 정렬'+(n?' · '+n+'회':'');
    const signature=JSON.stringify([db===builtin,plan.rows,plan.from,plan.error]);
    if(listView.lastRows===signature)return;
    listView.lastRows=signature;
    paintFront(p,plan.rows||[]);
    const entries=plan.rows?.map((item,i)=>{
      const values={type:TYPES[item.itemType],rarity:db.rarities[item.rarity],locked:item.locked?'잠금':'일반',price:item.price?.toLocaleString(),journal:item.journal==null?'도감 외':'#'+(item.journal+1)};
      const info=p.rules.filter(r=>r.key!=='name').map(({key})=>(own(values,key)?values[key]:item[key])??'–').join(' · ');
      const from=plan.from.indexOf(item.key);
      const pinned=p.front[item.front],single=!!pinned&&(!!pinned.key||singleStack(pinned.type));
      const star=btn(single?'★':'☆',()=>{
        if(single)p.front.splice(item.front,1);
        else p.front.push({type:item.itemType,id:item.id,key:item.key,name:item.name});
        changeSetting();
      },'star'+(single?' chosen':''),item.name+(single?' 개별 고정 해제':' 개별 고정'));
      star.setAttribute('aria-pressed',String(single));star.dataset.key=item.key;
      const row=line('entry',star,el('small',from===i?'':'mint',String(i+1).padStart(2,'0')),itemPicture(item.itemType,item.id),el('span','grow clip',item.name),el('small','clip',info));
      if(pinned){
        row.classList.add('pinned');
        if(!single)row.insertBefore(el('small','group-pin','품목'),row.lastChild);
      }
      row.title=item.name+' · '+(from+1)+' → '+(i+1)+' · '+info;
      return row;
    });
    showList(entries?.length?entries:[el('div','empty',plan.error||'비어 있습니다.')]);
  }


  const positions=new Map();
  function position(node,p=positions.get(node)){
    if(!node||node.hidden)return;
    const w=node.offsetWidth,h=node.offsetHeight;
    const left=finite(p?.left)?p.left:node===icon?innerWidth-60:innerWidth-w-(innerWidth<520?12:76);
    const top=finite(p?.top)?p.top:node===icon?innerHeight*.35+162:Math.min(68,innerHeight*.08);
    node.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';
    node.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';
  }
  function draggable(node,handle,key){
    let drag=null,suppress=false;
    positions.set(node,read(key));
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0 || drag || node===panel && event.target.closest('button'))return;
      suppress=false;
      const {left,top}=node.getBoundingClientRect();
      drag={id:event.pointerId,left,top,x:event.clientX,y:event.clientY};
      event.target.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      const pos={left:drag.left+dx,top:drag.top+dy};
      positions.set(node,pos);position(node,pos);
    });
    function finish(e){
      if(!drag||drag.id!==e.pointerId)return;
      if(drag.moved && !node.hidden){
        suppress=true;
        const {left,top}=node.getBoundingClientRect();
        positions.set(node,{left,top});write(key,{left,top});
      }
      drag=null;
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finish);
    handle.addEventListener('click',e=>{
      if(suppress && e.detail){e.preventDefault();e.stopImmediatePropagation();suppress=false;}
    },true);
  }
  function start(){
    if(!connected()||job)return;
    if(review){
      execute(review);return;
    }
    if(tab==='sort'){
      const plan=sortPlan(data,box,profile(),db);
      if(plan.steps?.length)execute({kind:'sort',box,...plan});
      return;
    }
    const changes=petRows().filter(r=>r.change);
    if(!changes.length)return;
    review={kind:'name',changes};
    render();
  }
  function cancelReview(){
    review=null;render();scheduleAuto();
  }
  let tabs;
  function render(){
    if(!panel||panel.hidden)return;
    const scroll=main.scrollTop;
    badge.textContent=connected()?'연결됨':'연결 대기';
    badge.classList.toggle('online',connected());
    const busy=!!job;
    tabs.hidden=!!review;
    for(const b of tabs.children){
      b.setAttribute('aria-pressed',String(b.dataset.tab===tab));b.disabled=busy;
    }
    main.replaceChildren();main.inert=busy;
    runButton.hidden=busy;stopButton.hidden=!busy&&!review;
    stopButton.textContent=busy?'중지':'취소';
    if(review){
      const changes=review.changes,over=changes.filter(r=>r.old).length;
      main.append(el('b','','이름을 변경할 펫 '+changes.length+'마리'),
        el('small',over?'bad':'',over?'기존 이름 '+over+'개를 덮어씁니다.':'선택한 펫에 아래 이름을 적용합니다.'));
      for(const r of changes)main.append(line('entry',itemPicture('Pet',r.pet.petSpecies,true),
        el('span','grow clip',r.before),el('small','','→'),el('b','mint',r.name)));
      runButton.textContent='변경 확정 · '+changes.length+'마리';runButton.disabled=false;
    }else if(tab==='pet')renderNames();else renderSort();
    main.scrollTop=review?0:scroll;
    tell(status,failed);position(panel);
  }
  function mount(){
    const host=el('div');host.id='snail-sorter';
    document.documentElement.append(host);shadow=host.attachShadow({mode:'open'});
    function hide(){
      panel.hidden=true;review=null;scheduleAuto();
    }
    icon=btn('',()=>{if(panel.hidden){panel.hidden=false;render();}else hide();},'icon','Snail Sorter 열기');
    icon.append(uiIcon('box',22));
    icon.title+=' · Alt+X 아이콘 숨기기/표시';
    icon.setAttribute('aria-keyshortcuts','Alt+X');
    panel=el('section','panel');panel.hidden=true;panel.setAttribute('aria-label','Snail Sorter');
    head=el('header');badge=el('span','badge');
    const close=btn('',hide,'close','닫기');close.append(uiIcon('close',16));
    head.append(uiIcon('box',20),el('strong','','Snail Sorter'),el('small','version','v1.2.1'),close);
    function navigate(to){
      tab=to;main.scrollTop=0;
      if(connected()&&!failed)tell(to==='sort'?BOXES[box]+' · 정렬할 순서를 확인하세요.':'게임 연결됨');
      render();
    }
    tabs=el('nav','tabs');tabs.setAttribute('aria-label','Sorter 메뉴');
    for(const [key,label,glyph] of [['sort','정렬','sort'],['pet','펫 이름','paw']]){
      const button=btn(label,()=>navigate(key));
      button.dataset.tab=key;button.prepend(uiIcon(glyph,19));tabs.append(button);
    }
    main=el('main','scroll');footer=el('footer');
    note=el('div','status');note.setAttribute('aria-live','polite');
    runButton=btn('',start,'primary grow');
    stopButton=btn('중지',()=>{
      if(job){job.stop=true;tell('현재 요청 확인 후 중지합니다.');}else cancelReview();
    },'stop');
    footer.append(badge,note);
    const workArea=line('work-area',main,line('row commands',stopButton,runButton));
    panel.append(head,line('workspace',tabs,workArea),footer);
    const style=el('style');
    style.textContent=`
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
    .icon{position:fixed;z-index:2147483644}
    .panel{width:398px;right:76px;top:68px}
    .workspace{display:flex;min-height:0}
    .work-area{flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden}
    .row,.entry,.check,.mapping,.detail-button,footer{display:flex;align-items:center;gap:7px}
    header>.ui-icon{color:var(--blue)}.close{margin-left:auto}
    small,.muted,.status,.badge{color:var(--sub);font-size:11px;font-weight:500}
    .badge{flex:none}b{font-weight:600}
    button{white-space:nowrap}
    .soft,.chosen,.add-rule,.add-ability{color:var(--blue);background:var(--soft);border-color:transparent}
    .chosen{border-color:#5578ad}
    button.primary{background:var(--accent);border-color:transparent;font-weight:650;padding:7px}
    button.primary:enabled:hover{background:#4b70ce}
    .square{padding:0;width:24px;height:26px;font-size:15px;line-height:1;color:var(--sub);background:none;border:none}
    .grow{flex:1;min-width:0}.between{justify-content:space-between}.end{margin-left:auto}
    .mint{color:var(--blue)}.bad,.stop{color:#ffb5b7}.stop{border-color:#633b43;background:#302328}
    .scroll{overflow:auto;overscroll-behavior:contain}
    main{min-height:0;flex:1;padding:11px 12px 0;display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:max-content;gap:10px}
    main[inert]{opacity:.7}
    .hero{text-align:center;padding:12px 8px;background:var(--bar);margin:-11px -12px 0;border-bottom:1px solid var(--line)}
    .hero small{display:block}
    .ornament{color:#ffd192;font-size:21px;line-height:1.75;overflow-wrap:anywhere}
    .segments{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
    .segments button{padding:6px 0;white-space:normal}.segments b{display:block;font-size:14px;color:var(--ink);line-height:1.7;overflow-wrap:anywhere}
    .chosen small{color:var(--blue)}
    .editor{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:0 0 9px;border-bottom:1px solid var(--line)}
    .reset-part{color:var(--sub);font-size:11px}
      .abilities,.choices{display:grid;gap:5px;max-height:148px;grid-template-columns:minmax(0,1fr);padding:2px 3px}
      .abilities .mapping{font-size:12px;gap:8px}
      .abilities .mapping input[type=text]{width:76px}
      .pick{display:flex;align-items:center;text-align:left;gap:6px;white-space:normal}
      .editor input,.editor select{user-select:text;-webkit-user-select:text;pointer-events:auto}
      .editor input{cursor:text}
    .editor input:focus{border-color:var(--blue);background:#18263b}
      .quick input[type=text]{width:76px;color:var(--blue)}
      .mapping span{overflow-wrap:anywhere}
    select,input:not([type=checkbox]){padding:5px 6px;border-radius:5px;border:1px solid #364150;background:var(--slot);min-width:0}
    select{cursor:pointer;max-width:100%}
    input[type=text]{width:82px;text-align:center}input::placeholder{color:var(--sub);opacity:.9}
    input[type=search]{flex:1}
    .map{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;max-height:160px;gap:5px 9px}
      .mapping{font-size:11px;justify-content:space-between;gap:4px;line-height:1.18}
      .mapping input[type=text]{width:56px;font-size:12px;padding:5px 1px;flex-shrink:0;color:var(--blue)}
      .options{padding:2px 0 9px;border-bottom:1px solid var(--line)}
      .check{cursor:pointer;gap:5px}
    .check{flex:none}.check input{cursor:pointer}.check:not(.switch) input{margin:0;width:14px;height:14px}
    .check.switch{flex-direction:row-reverse}
      .text,.name{background:none;border-color:transparent;font-size:11px;padding:2px;color:var(--blue)}
      .name{text-align:left;color:inherit;font-size:12px}.name:disabled{opacity:.85}
      .entry{border-bottom:1px solid var(--line);min-height:30px;padding:4px 1px}
      .clip,.name{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .entry b{overflow-wrap:anywhere;max-width:60%;text-align:right}
      .animal{font-size:15px}.results{max-height:170px}.results.sort{max-height:228px}
      @media(max-height:660px){.results,.results.sort{max-height:none;overflow:visible}}
      .sort small:last-child{max-width:52%}
      .empty{text-align:center;padding:14px 4px;color:var(--sub)}
    .entry{min-height:34px}.entry .mint{font-variant-numeric:tabular-nums}
    .sprite{display:block;flex:none;width:20px;height:20px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
    .box{padding:0 0 10px;border-bottom:1px solid var(--line)}
    .rank{color:var(--blue);min-width:12px;text-align:center}
    .rules,.type-order,.pin-editor,.front-list{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}
    .rules{border-block:1px solid var(--line);padding:10px 0 12px}
      .detail-button{width:100%;text-align:left;padding:5px 6px;gap:10px}
      .detail-button small{text-align:right}
      .detail-button[aria-expanded=true]{background:#ffffff0d}
      .pin-editor>.detail-button{border:none;background:none;padding:2px 3px;color:var(--warm)}
      .front-list{max-height:146px;padding:1px 4px}
      .front-list .grow>*{display:block}
      .front-list .row{padding-bottom:4px;border-bottom:1px solid var(--line)}
      .type-order{padding:0 0 4px 19px}
    .type-order .detail-button{color:var(--blue);background:#1d2a3d;border:0}
    .type-order .row{padding:0 3px}
    .rules .type-order select{flex:none;padding:3px 5px}
    .level .direction{min-width:80px;font-size:11px}
    .sort .entry{gap:5px;min-height:36px}
    .sort .pinned{background:#ffc58c0b}
    .star{width:22px;height:25px;flex:none;font-size:16px;line-height:1;padding:0;background:none;border:0;color:var(--sub)}
    .star.chosen,.group-pin,.star:enabled:hover{color:var(--warm)}
    .rules select{flex:1}.rules .row{gap:4px}
    .commands{padding:11px 12px;flex:none}
    footer{padding:8px 13px;flex:none;min-height:35px;border-top:1px solid var(--line)}
    .status{margin-left:auto;text-align:right;overflow-wrap:anywhere;max-height:3em;overflow:auto}
    @media(max-width:405px),(max-height:430px){
      .workspace{flex-direction:column}
    .tabs{width:auto;flex-direction:row;padding:5px 10px}
    .tabs button{flex:1;flex-direction:row;height:31px}
    .tabs svg{width:15px}
    }
    @media(max-width:370px){
      .row{gap:4px}.square{width:22px}.map{grid-template-columns:1fr}
      .rules .row{gap:3px}.soft{padding:5px}.segments small{font-size:10px}
      .level .direction{min-width:72px;font-size:11px}.level select{padding:4px 1px}
      .level .square{width:24px}.rules .rank{min-width:10px}
      .options,.text{font-size:11px}main{padding:8px 8px 0}.hero{margin:-8px -8px 0}
      .commands{padding:9px 8px}
    }
    @media(max-height:305px){.panel{overflow:auto}.workspace{flex:none}.work-area{overflow:visible}main.scroll{overflow:visible}}
    `;
    shadow.append(style,icon,panel);
    draggable(icon,icon,'icon');draggable(panel,head,'panel');position(icon);
    page.addEventListener('keydown',event=>{
      if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return;
      if(event.code!=='KeyX'&&(event.code||event.key?.toLowerCase()!=='x'))return;
      const target=event.composedPath()[0];
      if(target?.isContentEditable||target?.closest?.('textarea,select,input:not([type=checkbox]),[role="textbox"]'))return;
      // Gem checks defaultPrevented. Let it consume the shared shortcut in either load order.
      if(!document.getElementById('snail-gem')){
        if(event.defaultPrevented)return;
        event.preventDefault();event.stopPropagation();
      }
      if(event.repeat)return;
      icon.hidden=!icon.hidden;
      if(!icon.hidden)position(icon);
    },true);
    window.addEventListener('resize',()=>{position(icon);position(panel);});
    for(const event of ['keydown','keypress','keyup'])panel.addEventListener(event,e=>{
      e.stopPropagation();
      if(event==='keydown'&&e.key==='Escape'&&!e.isComposing)review?cancelReview():hide();
    });
  }
  // Protect native typing and IME defaults before the game sees the key.
  function shieldEditor(event){
    if(!shadow||event.target!==shadow.host)return;
    const target=event.composedPath()[0];
    if(target?.matches?.('input:not([type=checkbox]),select')&&event.key!=='Escape')event.stopImmediatePropagation();
  }
  for(const type of ['keydown','keypress','keyup','paste','copy','cut'])page.addEventListener(type,shieldEditor,true);
  connect();
  if(document.documentElement)mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});
  updateCatalog();
})();
