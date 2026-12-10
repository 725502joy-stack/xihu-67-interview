const MEMBERS = [
  { name: "張景晹", nick: "狗哥", bio: "67製造者", sound: "mem_dog" },
  { name: "李海睿", nick: "IPAD8GOOD", bio: "RACIST", sound: "mem_ipad" },
  { name: "黃亮維", nick: "亮亮", bio: "87", sound: "mem_87" },
  { name: "蔣知衡", nick: "Baloo", bio: "愛騎腳踏車", sound: "mem_bike" },
  { name: "劉羿樂", nick: "Doji", bio: "愛亂吼", sound: "mem_roar" }
];

const INTRO = {
  title: "高中生了沒？",
  sub: "國三屁孩 × 溪湖學長｜67採訪",
  lines: [
    "再過幾個月，我們就要被丟去選高中了。",
    "高中到底長怎樣？課會不會難到67？選錯是不是就完了？",
    "與其在那邊亂猜，不如隨便抓一個高中生來問。",
    "結果找到一個溪湖學長，問了他 11 題。"
  ]
};

const PROFILE = {
  name: "阿呈學長",
  avatar: "阿呈\n學長",
  anon: "學長說不要被找到，所以匿名",
  tags: [
    { icon: "🏫", text: "國立溪湖高級中學　高二" },
    { icon: "🍝", text: "餐飲學程" },
    { icon: "🎸", text: "熱音社吉他手" },
    { icon: "🚲", text: "住埔鹽，騎車 20 分鐘上學" },
    { icon: "❤️", text: "最愛：西餐實習課" },
    { icon: "💀", text: "最怕：數學" }
  ],
  stats: [
    { k: "等級", v: "Lv.67", count: 67, prefix: "Lv." },
    { k: "稀有度", v: "SSR" },
    { k: "HP", v: "100 / 100", count: 100, suffix: " / 100" },
    { k: "特殊技能", v: "把白醬煮焦" },
    { k: "弱點", v: "數學" }
  ]
};

const SCHOOL = [
  { big: "綜合高中", small: "高一先隨便選，\n高二再決定要幹嘛", icon: "🎒" },
  { big: "民國 87 年", small: "收了第一屆學生", icon: "🎂" },
  { big: "好多學程", small: "社會、自然、商業、\n外語、餐飲，隨便挑", icon: "🍳" }
];

const QUESTIONS = [
  {
    id: 1, short: "選學校\n在意啥？",
    q: "當初選擇這間學校時，你最在意的是什麼？",
    a: "呃……[[近吧|zoomPop@vineBoom]]（笑）。我住埔鹽，騎車二十分鐘就到了。\n然後我那時候也不知道要讀什麼，溪湖是[[綜高|highlight]]，可以高二再選，就……還不錯啊。"
  },
  {
    id: 2, short: "老師\n管很嚴嗎？",
    q: "學校的校風如何？老師的管理跟國中有什麼不同？",
    a: "嗯……比較自由啦。作業沒交老師也不會一直追你，就直接扣分。\n我高一就想說[[好爽喔|sparkle]]，結果期中考直接[[紅字|redShake:honour]]，[[靠北|bigShake]]（笑）。"
  },
  {
    id: 3, short: "上課\n差在哪？",
    q: "高中的上課方式，跟國中最大的差別是什麼？",
    a: "我們有實作課啊，要穿[[廚師服|chefHat]]進教室煮東西。國中都在抄筆記，差很多。\n然後其他科上很快，[[恍神|wobble@huh]]一下就[[下一章了|zoomAway@scratch]]。"
  },
  {
    id: 4, short: "最愛＆\n最怕的課",
    q: "一週當中，你最喜歡和最不喜歡的課是什麼？",
    a: "最喜歡西餐課啊，做完可以自己吃，哈哈。\n不過我第一次做白醬[[燒焦|smoke@smokeAlarm]]，整間都焦味，老師[[臉超臭|sticker:😑@bruh]]。\n最不喜歡……[[數學|drift@emoDamage]]吧，我跟它不熟（笑）。"
  },
  {
    id: 5, short: "聽不懂\n怎麼辦？",
    q: "如果聽不懂、跟不上進度，你通常怎麼辦？",
    a: "就……下課問同學啊，或問老師。\n以前我都想說之後再看，結果就[[沒有之後了|fallDown@pipe]]（笑）。所以現在不太敢拖。"
  },
  {
    id: 6, short: "壓力\n從哪來？",
    q: "你目前最大的壓力來自哪裡？",
    a: "嗯……應該是未來吧，高二了要開始想升學。\n然後還有考[[丙級證照|stamp]]，術科考的時候[[手會抖欸|tremble]]。\n人際的話……還好啦，可能不會吧。"
  },
  {
    id: 7, short: "考爛了\n怎麼辦？",
    q: "考試考不好的時候，你怎麼調整自己？",
    a: "[[先難過一下|sad]]啊（笑）。\n然後去社辦[[彈吉他|notes]]，或跟朋友去吃[[羊肉爐|steam]]。心情好一點再看哪裡錯。"
  },
  {
    id: 8, short: "未來有\n方向了嗎？",
    q: "讀了這間學校之後，你對未來有變得更清楚嗎？",
    a: "有欸。高一什麼都上一點，才發現我上餐飲課[[不會想睡覺|zzzCross]]，哈哈。\n現在大概想考餐旅的科大吧。"
  },
  {
    id: 9, short: "還好\n選了這裡！",
    q: "有沒有哪件事讓你覺得：「還好我當初選了這裡！」？",
    a: "熱音社吧。高一看學長在台上彈，就覺得，[[幹，好帥|flash@animeWow]]（笑）。\n我本來完全不會，去年成果發表還上台了，雖然有[[彈錯|flipChar@losingHorn]]啦。"
  },
  {
    id: 10, short: "給學弟妹\n一句話",
    q: "如果只能給國三學弟妹一句升學建議，你會說什麼？",
    a: "呃……一句喔……\n[[「選一間你每天願意去的學校」|goldenLine]]吧。\n不知道自己要幹嘛也沒關係，我也是進來才知道的。"
  }
];

const UNLOCK = {
  lines: ["第 11 題解鎖！", "猜猜我們問了啥？"],
  tag: "（無獎徵答）",
  countdownLabel: "給你 6.7 秒，快猜",
  pick: "哪一題是真的？選錯會死喔",
  choices: [
    "如果大家都說「這條路比較好」，但你心裡想走的是另一條，你會怎麼選？",
    "如果爸媽都說「這條路比較穩」，但你心裡想走的是另一條，你會怎麼選？",
    "如果大家都說「這條路比較穩」，但你心裡想走的是另一條，你會怎麼選？",
    "如果大家都說「這條路比較穩」，但你心裡想走的也是這條，你會怎麼選？"
  ],
  answer: 2,
  wrong: "WASTED"
};

const Q11 = {
  q: "如果大家都說「這條路比較穩」，但你心裡想走的是另一條，你會怎麼選？",
  a: "呃……這題好難喔（笑）。\n" +
     "我自己就是啊。我爸媽想要我讀自然組，說比較穩。\n" +
     "可是我上理化是在撐，上餐飲課是開心的。\n" +
     "後來我想說……穩是穩啦，可是每天都在撐，三年也太久了吧。\n" +
     "所以我就去問老師、自己查資料，再回去跟我爸媽講。\n" +
     "講了好幾次欸，不是吵喔，是講（笑）。\n" +
     "最後他們說好啦，但自己選的自己負責。\n" +
     "所以我覺得喔……\n" +
     "[[別人說的可以聽，但最後每天去上課的是你，不是他們。|goldenLine]]\n" +
     "還有，不知道要選什麼也沒關係，先去試，試錯了也沒差啦。",
  golden: ["別人說的可以聽，", "但最後每天去上課的是你，", "不是他們。"]
};

const ENDING = {
  thanks: ["謝謝收看，", "採訪結束"],
  credits: [
    { h: "幕後黑手" },
    ...MEMBERS.map(m => ({ n: m.name, s: m.nick })),
    { gap: true },
    { h: "受害者" },
    { n: PROFILE.name, s: "本人演出，沒有替身" },
    { gap: true },
    { h: "特別感謝" },
    { n: "國立溪湖高級中學" },
    { n: "輔導老師" },
    { n: "在座的各位" },
    { n: "學長燒焦的白醬", s: "R.I.P." }
  ],
  finale: { wait: "等等……", ask: "下一站要去哪裡？", answer: "下一站，換你了。",
    stops: ["溪湖高中", "彰化高中", "員林高中", "鹿港高中", "？？？？"] },
  lyrics: [
    [29.9, 33.1, "Only love never hesitates", "真心想要的，從來不用猶豫"],
    [33.6, 36.7, "Only trust has a price to pay", "相信自己，總要付出一點代價"],
    [37.2, 40.4, "Like a flower in a hurricane", "像暴風雨裡，還是硬要開的那朵花"],
    [40.6, 44.6, "We see the sun rise into another day", "撐過這一夜，太陽還是會升起來"],
    [44.8, 48.1, "Only love never hesitates", "喜歡的路，就別再猶豫了"],
    [49.1, 52.1, "Only trust has a price to pay", "自己選的，就自己扛"],
    [52.7, 55.5, "Like a flower in a hurricane", "風再大，也要開成自己的樣子"],
    [55.9, 61.9, "I will die before I walk away, walk away", "就算會痛，我也不會轉身就走"],
    [62.1, 63.9, "Thunder crashes", "雷聲在耳邊炸開"],
    [64.0, 66.6, "Floods and flashes", "大雨、閃電一起砸下來"],
    [67.2, 70.5, "And my heart is aching", "心痛到不行"],
    [70.8, 76.5, "'Til I'm washed away once more", "好像又要被整個沖走"],
    [90.7, 93.7, "Let's take it fast, just like a flash", "那就衝吧，快得像一道閃電"],
    [93.9, 97.3, "And in a moment, we'll be gone like a second chance", "一轉眼就沒了，像錯過就不會再來的機會"],
    [97.4, 101.6, "You and me, we don't let this life go rushing past", "你跟我，不會讓這輩子就這樣溜走"],
    [102.0, 107.0, "I'll live it to the very last breath", "我要活到最後一口氣，一秒都不浪費"],
    [113.3, 116.6, "Only love never hesitates", "真正想要的，就不要再等了"],
    [117.5, 120.8, "Only trust has a price to pay", "相信是要付出的，但值得"],
    [121.4, 124.4, "Like a flower in a hurricane", "就算在颶風裡，也要開出一朵花"],
    [124.6, 128.2, "We see the sun rise into another day", "天會亮，我們會看到明天"],
    [128.3, 132.5, "Only love never hesitates", "喜歡什麼，就勇敢去選"],
    [132.7, 136.3, "Only trust has a price to pay", "路是自己選的，就自己走完"],
    [136.7, 139.6, "Like a flower in a hurricane", "像那朵花，風再大也不低頭"],
    [139.7, 147.0, "I will die before I walk away, walk away", "我寧可撐到最後，也不會轉身離開"]
  ]
};
