// Presentation-only localization. English catalog IDs, server receipts and
// user-authored names/messages remain unchanged. No network or frame callback.
const KEY='temple-ui-language-v1';
export function loadUiLanguage(storage){try{return (storage??globalThis.localStorage).getItem(KEY)==='en'?'en':'zh-Hant';}catch{return 'zh-Hant';}}
let language=loadUiLanguage();
export const uiLanguage=()=>language;
const pairs=`Language|介面語言
Interface language|介面語言
Focus mode|專心模式
Test Art Master spawned|已召喚測試 Art Master
GM test Art Master limit reached|測試 Art Master 已達數量上限
Enter the Temple as a living fighter first|請先以存活的玩家角色進入遊戲
Invalid GM position|無效的 GM 位置
Browse and install artworks without combat. You cannot attack or be harmed. Turn off to return to normal combat.|專心看展與布展，不會受到傷害，也無法攻擊。關閉後恢復正常戰鬥。
Focus mode enabled|專心模式已開啟
Focus mode disabled|專心模式已關閉
Combat is disabled in Focus mode|專心模式下無法戰鬥
Invalid focus mode setting|無效的專心模式設定
Artwork damage setting has been replaced by Focus mode|作品編輯免傷設定已由專心模式取代
GRAPHICS SETTINGS|顯示設定
Graphics settings|顯示設定
Render quality|畫質與場景細節
Low: ground texture only, no 3D grass or flowers, no ambient city props or wires. Medium: central grass only, no flowers or ambient city props. Standard: original scene. High: original scene at higher resolution. Artwork, player graffiti, buildings, skills and gameplay remain unchanged. Saved on this device.|低：保留地面材質，關閉立體草葉、花朵、城市環境物件及電線。中：保留中央草地，關閉花朵及城市環境物件。標準：原始場景。高：原始場景及較高解析度。作品、玩家塗鴉、建築、技能及遊戲機制不變。僅儲存在本機。
Low — 50%|低 — 50%
Medium — 75%|中 — 75%
Standard — 100% (Original)|標準 — 100%（原始）
High — 125%|高 — 125%
Lower resolution reduces GPU work. Standard preserves the original graphics. High uses additional GPU memory. Changes apply immediately and are saved on this device only. Gameplay and UI are unchanged.|降低解析度只減少像素渲染負擔。標準保留原始畫質；高解析度會增加 GPU 記憶體使用量。設定立即生效並僅儲存在此裝置，不改變遊戲機制或介面。
Continue with Google|使用 Google 登入
Choose Google Account|選擇 Google 帳號
Preparing sign-in…|正在準備登入…
Play as Guest|以訪客身分遊玩
You have been removed from the game by a GM.|你已被 GM 踢出遊戲。
Your previous session has ended. Please sign in again.|先前的登入工作階段已結束，請重新登入。
Game updated. Reload before signing in.|遊戲已更新，請重新整理頁面後再登入。
Select an online player first.|請先選擇在線玩家。
Selected player session is no longer online. Refresh and select again.|玩家已離線，請重新整理並選擇。
Guest entry is temporarily closed. Please sign in with Google.|訪客登入暫時關閉，請使用 Google 帳號登入。
Google sign-in is used to save and restore character progress. Only the basic account information needed for sign-in is used; Gmail, Contacts, and Google Drive are not accessed.|Google 登入用於儲存及恢復角色進度；僅使用 Google 登入驗證所需的基本帳號資訊，不會讀取 Gmail、聯絡人或雲端硬碟內容。
Guests can play without a Google account, but cannot restore character progress.|訪客無須 Google 帳號即可遊玩，但無法恢復角色進度。
GGTEMPLE Sign In|GGTEMPLE 登入
Google Account Sign In|Google 帳號登入
Guest outfit color|訪客服裝顏色
Retry connection|重新連線
Choose an account to continue.|選擇帳號以繼續。
Google sign-in is unavailable.|目前無法使用 Google 登入。
Account verified. Enter your character.|帳號已驗證。請確認角色並進入遊戲。
Account verified. Create your character.|帳號已驗證。請建立角色。
Confirm Character|確認角色
Enter Game|進入遊戲
Connecting…|連線中…
Verifying Google account…|正在驗證 Google 帳號…
Account verified. Loading your character…|帳號已驗證，正在載入角色…
Account verified. Connecting to room…|帳號已驗證，正在連線至房間…
Account verified. Preparing room…|帳號已驗證，正在準備房間…
Character Name|角色名稱
Enter a name|輸入名稱
Outfit Color|服裝顏色
Enter as Guest|訪客登入
Create Character|建立角色
Create & Enter|建立並進入
GGTEMPLE — Sign In|GGTEMPLE — 登入
Loading GGTemple…|正在載入 GGTemple…
Preparing arena|正在準備場景
Building arena|正在建立場景
All models loaded|模型載入完成
FIGHTER|玩家
SPECTATOR|觀眾
FIGHTER · GM|玩家 · GM
SPECTATOR · GM|觀眾 · GM
MONSTER|怪物
Choose monster|選擇怪物
Monster unavailable|怪物已不在場上或無法評論
Invalid comment request|無效的評論請求
Comment request already used|這次評論請求已使用
Monster scroll|怪物繪卷
Monster drawing scroll|怪物繪卷
Wing canvas|翅膀繪卷
Wing drawing scroll|翅膀繪卷
Mask scroll|頭飾繪卷
Mask drawing scroll|頭飾繪卷
Headwear drawing scroll|頭飾繪卷
BOSS scroll|BOSS繪卷
BOSS drawing scroll|BOSS繪卷
Picked up Headwear drawing scroll|已拾取頭飾繪卷
Picked up Mask drawing scroll|已拾取頭飾繪卷
No mask drawing scroll available|沒有可用的頭飾繪卷
Mask scrolls are for players|頭飾繪卷僅供玩家使用
Invalid mask scroll|無效的頭飾繪卷
You can summon up to 3 guardian monsters. Stow one first.|最多同時召喚 3 隻守護怪物，請先收回一隻。
Only 3 guardian monsters may be summoned. New monster saved to your bag.|目前已有 3 隻守護怪物，新怪物已儲存至背包。
No summoned guardian monsters.|尚未召喚守護怪物。
Guardians: attack mode.|守護怪物：攻擊模式。
Guardians: retreat.|守護怪物：撤退。
Art Master|藝術大師
Collector|收藏家
COLLECTOR · APPRAISAL|收藏家 · 鑑賞
Collector appraisal|收藏家鑑賞
TAP ANYWHERE TO CLOSE|點擊任意位置關閉
JUMP|跳躍
BAG|背包
SUPPORT|贊助
BUILD|佈展
PAINT|塗鴉
SHOP|商店
SOCIAL|社交
WRITE|留言
CHAT|聊天
Collect|蒐集作品
Collection milestone completed|作品蒐集里程碑達成
Wanted List|藝術家名錄
Wanted List.exe|藝術家名錄.exe
PANEL|選單
TEMPLE SHOP|神殿商店
MESSAGE PLANT|留言植物
SAVE / MEMORY CODE|儲存／記憶碼
Photo mode|拍照模式
Open functions|開啟功能
Minimap|小地圖
Expand chat|展開聊天
Chat message|聊天訊息
Send chat|送出訊息
BUILD PREVIEW|佈展預覽
RANDOM SEED|隨機種子
CONTINUOUS RANDOM|隨機連續
Minimize build preview|縮小建造預覽
Expand build preview|展開建造預覽
STRUCTURE|結構
R · ROTATE|R · 旋轉
E · PLACE|E · 放置
ESC · CANCEL|ESC · 取消
A · PLACE|A · 放置
E · PLACE  R · ROTATE  ESC · CANCEL|E · 放置  R · 旋轉  ESC · 取消
HOLD A · CHARGE THROW|長按 A · 蓄力投擲
A · TAKE ARTWORK|A · 拿起作品
ATTACK · DAMAGE STRUCTURE|攻擊 · 破壞結構
Brush|畫筆
Eraser|橡皮擦
Color|顏色
Size|尺寸
3D PAINT|3D 繪畫
Eyedropper|滴管
Undo|復原
Redo|重做
Thickness|厚度
Connect|連接
Distance|距離
Done|完成
3D MOVE|3D 移動
FWD|前進
UP|上升
DOWN|下降
LEFT|左
RIGHT|右
BACK|返回
Close|關閉
Minimize|最小化
Resize|調整大小
Click the GGTEMPLE logo to exit Photo Mode.|點擊 GGTEMPLE 標誌離開拍照模式。
Tap anywhere to hide this message.|點擊任意位置隱藏提示。
YOU FELL|你倒下了
Equipment kept. 20% of coins dropped where you fell.|裝備保留，20% 金幣掉落於倒下的位置。
Items|物品
Equip|裝備
Equipment|裝備
Weapons|武器
Weapon|武器
Near|近距
Mid|中距
Far|遠距
Close Range|近距
Mid Range|中距
Long Range|遠距
Close-Range Weapon|近距武器
Mid-Range Weapon|中距武器
Long-Range Weapon|遠距武器
Special Weapon|特殊武器
Headwear|頭飾
ARTIST STUFF|藝術家商品
LIST ITEM|上架物品
Head|頭部
Outfits|服裝
Outfit|服裝
Wings|翅膀
Shields|護盾
Shield|護盾
Armor|護甲
Comfort|補給
Comfort for the Soul|心靈慰藉
Comfort Cash|慰藉現金
Give me more!|再多給我一些！
Mystery Weapons|神秘武器
Empty|空
UNARMED|未裝備武器
NEW|新
SORT|排序
Newest first|最新優先
Quality ↓|品質 ↓
Manual order|手動排序
FUSION: ON|融合：開
FUSION: OFF|融合：關
SELL|出售
BUY|購買
BUY ×|購買 ×
BUYING…|購買中…
BAG FULL|背包已滿
NOT ENOUGH COINS|金幣不足
QUANTITY|數量
QUANTITY 1–99|數量 1–99
UNIT PRICE|單價
TOTAL|總計
COINS|金幣
COIN|金幣
Common|普通
Uncommon|非普通
Rare|稀有
Epic|史詩
Relic|傳說
White|白色
Green|綠色
Blue|藍色
Gold|金色
Purple|紫色
OUTFIT VARIANT / PRICE|服裝款式／價格
WEAPON QUALITY / PRICE|武器品質／價格
Tap to inspect · Double tap to equip / remove|點擊查看 · 雙擊裝備／卸除
Drag same-category gear to fuse.|拖曳同類裝備進行融合。
Double tap to assign|雙擊指定快捷欄
Equipped · Double tap to remove|已裝備 · 雙擊卸除
Double tap to equip|雙擊裝備
Double tap to draw wings|雙擊繪製翅膀
WING CANVAS · Double tap to design your own wings|翅膀繪卷 · 雙擊設計自己的翅膀
Wing drawing scroll · Double tap to design your own wings|翅膀繪卷 · 雙擊設計自己的翅膀
Fixed shop stats. Random 3–15% affixes are exclusive to ground loot.|商店裝備為固定數值。隨機 3–15% 詞條僅出現在地面掉落物。
SHOP ITEMS|商店商品
UPLOAD|上傳
Stuff|Stuff 建造
BLOCK|方塊
HOUSE|房屋
House seed|房屋種子
Random|隨機
Ruins|殘骸
Enter 1–9 digits|請輸入 1 至 9 位數字
No ruins yet|目前還沒有殘骸
Both can be destroyed.|方塊和房屋都可被破壞。
MY ART|我的作品
My Art|我的作品
Upload Artwork|上傳作品
Upload|上傳
Artwork|作品
Artwork name|作品名稱
Artwork title|作品標題
Title|標題
Author|作者
Artist|藝術家
Artist name|藝術家名稱
Author name|作者姓名
Website|網站
Name|名稱
Quote|短句
Description|描述
Image|圖片
Video|影片
Preview|預覽
Edit|編輯
Delete|刪除
Save|儲存
Cancel|取消
Apply|套用
Reset|重設
Confirm|確認
Register|登記
Go to artwork|前往作品
Previous artwork|上一件作品
Next artwork|下一件作品
Artwork selection|作品選擇
Move up|上移
Move down|下移
COMMENTS|留言
Previous|上一頁
Next|下一頁
Refresh|重新整理
POST|發布
Leave a comment|留下留言
No comments yet.|尚無留言。
Loading…|載入中…
Loading artists…|正在載入藝術家…
Loading character…|正在載入角色…
CHARACTER|角色
FRIENDS|好友
MESSAGE|訊息
SEND|寄送
OPEN|開啟
OLDER|更早
LATEST|最新
New messages|新訊息
Write a message|輸入訊息
Message sent|訊息已寄送
Sent by GM|由 GM 代寄
All messages|全部訊息
Unread messages|未讀訊息
No messages|沒有訊息
Loading messages…|讀取訊息中…
TEAM|隊伍
TEAM INVITE|組隊邀請
TEAM UP|組隊
FRIEND ✓|好友 ✓
+ FRIEND|＋ 好友
TEAM ✓|隊友 ✓
INVITED|已邀請
INFO|資訊
Online|在線
Offline|離線
Accept|接受
Decline|拒絕
Team invitation|組隊邀請
Reject invitation|拒絕邀請
LEAVE TEAM|離開隊伍
No friends yet. Select a character to add.|尚無好友，點選角色即可加入好友。
No team. Select a character to invite.|尚未組隊，點選角色即可發出邀請。
Invitation sent · 15s|已發送邀請 · 15 秒
Social request failed|社交請求失敗
Not enough mana|魔力不足
Insufficient mana|魔力不足
THANK YOU FOR YOUR SUPPORT|感謝您的贊助
Make your own wings.|製作自己的翅膀。
Draw your own wings|繪製自己的翅膀
Wing drawing canvas|翅膀繪圖畫布
Untitled|未命名
Select artworks first|請先選擇作品
Register in the Wanted List before uploading artwork.|請先登記藝術家名錄，再上傳作品。
You can only edit your own uploads|只能編輯自己上傳的作品
Wait for the artwork to return before editing|請等待作品返回後再編輯
Save or cancel the current edit first|請先儲存或取消目前的編輯
An interesting idea, though it has yet to win me over.|想法有趣，但尚未打動我。
There is something genuinely compelling about this piece.|這件作品確實有令人著迷的地方。
Extraordinary! This work has completely captured my imagination.|非凡之作！這件作品完全攫住了我的想像力。
A flawless work of art. I would be proud to add it to my collection.|毫無瑕疵的藝術品。我很榮幸將它納入收藏。
A legendary masterpiece. This belongs among the greatest treasures of art.|傳奇傑作。它理應名列藝術史最偉大的珍寶之中。
Empty-handed? How embarrassingly predictable.|空手而來？真是令人難堪地毫無意外。
You brought nothing. Not even a decent excuse?|你什麼也沒帶，連個像樣的藉口都沒有？
This is a collection, not a waiting room.|這裡是收藏場所，不是候車室。
I collect art, not wandering disappointments.|我收藏藝術，不收藏四處遊蕩的失望。
Come back when your hands have better taste.|等你的雙手更有品味再回來。
No masterpiece? Then stop wasting my oxygen.|沒有傑作？那就別浪費我的氧氣。
An empty hand is a very poor introduction.|空手而來可不是什麼好的開場。
Did you mistake my gallery for a charity?|你把我的藝廊當成慈善機構了嗎？
Your audacity is the only thing on display.|你唯一展示的只有厚顏無恥。
Bring me art next time. I am not buying your presence.|下次帶藝術來。我不會為你的出現付錢。
I already bought this work from you. Do you think I have no memory?|我已向你買過這件作品。你以為我沒有記憶嗎？
Again? The same artwork? You insult my collection.|又來了？同一件作品？你在侮辱我的收藏。
You sold me this exact piece. Stop trying to deceive me.|你賣過我這一件。別再試圖欺騙我。
I remember every acquisition. This one is already mine.|我記得每筆收藏。這件已經是我的了。
Your recycled masterpiece is not getting a second cheque.|你的回收傑作換不到第二張支票。
Garden Water|庭園之水
Seed|種子
Dawn|晨曦
Radiant|輝耀
Celestial|天界
Eternal|永恆
Tide|潮汐
Glacier|冰川
Ember|餘燼
Storm|雷暴
Prism|稜鏡
Bloom|花冠
Nova|新星
Starlight|星光劍
Thornweave|荊棘鞭
Fly Swatter|蒼蠅拍
Frying Pan|平底鍋
Potted Plant|盆栽
Coconut Palm|椰子樹
Dew Veil|露水之幕
Petal Guard|花瓣守衛
Moon Shell|月之殼
Crystal Ward|水晶屏障
Aurora Aegis|極光護盾
Tidal Bastion|潮汐壁壘
Star Sanctuary|星之庇護
Prismatic Halo|稜鏡光環
Celestial Dome|天穹
Eternal Garden|永恆花園
Giraffe Boomerang|長頸鹿迴旋鏢
Goldfish Water Cannon|金魚水砲
Giant Clam|巨型蛤蜊
White Cat SMG|白貓衝鋒槍
Black Cat Sniper Rifle|黑貓狙擊槍
Calico Cat Shotgun|三花貓散彈槍
Red Accordion|紅色手風琴
Rampaging Electric Fan|暴走電風扇
Screaming Telephone|尖叫電話
Jellyfish Umbrella|水母傘
Chiang Family Token|蔣氏令牌
Dinosaur Hood|恐龍頭套
Royal Poop|皇家便便
Angel Wings|天使翅膀
Hockey Mask|曲棍球面具
Masked Rider|假面騎士
Cactus Pot|仙人掌盆栽
Teapot Crown|茶壺皇冠
Cat Hood|貓咪頭套
Shark Bite|鯊魚咬頭
Squid Cap|魷魚帽
Mimic Crown|擬態皇冠
Pumpkin King|南瓜王
Moon Mushroom|月光蘑菇
Jellyfish Veil|水母面紗
Boo Hood|幽靈頭套
Frog Hood|青蛙頭套
Rabbit Ears|兔耳
Bear Hood|熊頭套
Fox Mask|狐狸面具
Crab Crown|螃蟹皇冠
Snail Shell|蝸牛殼
UFO Abduction|幽浮綁架
Saturn Halo|土星光環
Toast Machine|烤麵包機
Static Television|雪花電視
Loaded Dice|作弊骰子
Forbidden Book|禁忌之書
Ramen Bowl|拉麵碗
Sunflower Face|向日葵臉
Windmill Cap|風車帽
Clockwork Head|發條頭
Ghost Lantern|鬼燈籠
Bat Wings|蝙蝠翅膀
Bee Bonnet|蜜蜂帽
Forest Antlers|森林鹿角
Ram Horns|公羊角
Unicorn Horn|獨角獸角
Dragon Helm|龍盔
Space Helmet|太空頭盔
Diving Bell|潛水鐘
Plague Doctor|瘟疫醫生
Wizard Hat|巫師帽
Knight Helm|騎士頭盔
Jester Crown|小丑皇冠
Pirate Hat|海盜帽
Stag Kabuto|鹿角武士盔
Lotus Bloom|蓮花
Banana Peel|香蕉皮
Salmon Sushi|鮭魚壽司
Rain Cloud|雨雲
Elephant Trunk Hood|象鼻頭套
Rooster Sunrise Crest|公雞雞冠
Anteater Snout|食蟻獸長嘴
Guinea Pig Bonnet|天竺鼠帽
Penguin Hood|企鵝頭套
Polar Bear Hood|北極熊頭套
Jellyfish Bell|水母鐘
Crab Claw Crown|蟹螯皇冠
Lion Mane|獅子鬃毛
Banana Bunch|香蕉串
Eggplant Crown|茄子皇冠
Three-Headed Fire Dragon|三頭火龍
Ram Skull Mask|羊頭骨面具
Trump Mask|川普面具
Jensen Huang Mask|黃仁勳面具
Elon Musk Mask|馬斯克面具
Xi Jinping Mask|習近平面具
Vladimir Putin Mask|普丁面具
Kim Jong-un Mask|金正恩面具
Candy Stripe|糖果條紋
Moon Stars|月亮星星
Cloud Nap|雲朵午睡
Teddy Dreams|泰迪熊夢
Midnight Constellation|午夜星座
Cherry Picnic|櫻桃野餐
Garden Silk|花園絲綢
Mint Tartan|薄荷格紋
Rainbow Slumber|彩虹沉眠
Koi Dreams|錦鯉之夢
Marshmallow Feet|棉花糖腳
Alpaca Hug|羊駝擁抱
Lynx Paws|猞猁爪
Yeti Snow|雪人之雪
Aurora Fur|極光毛皮
Peach Piglet|蜜桃小豬
Bubble Pig|泡泡豬
Truffle Pig|松露豬
Royal Pig|皇家豬
Dream Boar|夢境野豬
Little Cherub|小天使
Dawn Wings|晨曦翅膀
Moon Seraph|月光熾天使
Solar Angel|太陽天使
Celestial Choir|天界合唱團
Moss Visitor|苔蘚訪客
Lunar Centaur|月光半人馬
Coral Voyager|珊瑚旅人
Nebula Runner|星雲奔跑者
Astral Stallion|星界駿馬
Fern Raptor|蕨類迅猛龍
Peach Triceratops|蜜桃三角龍
Lake Stegosaur|湖畔劍龍
Amber Dragon|琥珀龍
Violet Tyrant|紫色暴君
Sidewalk Kid|街頭小孩
Mint Kickflip|薄荷滑板
Sunset Street|夕陽街道
Neon Halfpipe|霓虹滑板場
Starlight Pro|星光職人
Herbal Apprentice|草藥學徒
Rose Spell|玫瑰咒語
Tidal Oracle|潮汐神諭
Golden Coven|黃金女巫會
Dream Sorcerer|夢境術士
Milk Rocket|牛奶火箭
Sea Explorer|海洋探險家
Mars Walker|火星漫步者
Golden Orbit|黃金軌道
Void Pioneer|虛空先鋒
Elephant Parade Suit|大象遊行裝
Rooster Parade Suit|公雞遊行裝
Anteater Forager Suit|食蟻獸覓食裝
Guinea Pig Fleece Suit|天竺鼠毛絨裝
Penguin Tuxedo Suit|企鵝燕尾服
Polar Bear Winter Suit|北極熊冬裝
Jellyfish Drift Suit|水母漂流裝
Crab Armour Suit|螃蟹盔甲
Lion Pride Suit|獅子套裝
Banana Peel Suit|香蕉皮套裝
Eggplant Garden Suit|茄子花園裝
Leather Jacket Set|皮衣套裝
Formal Suit|正式西裝
Eight-Legged Spider Suit|八腳蜘蛛裝
Caterpillar Suit|毛毛蟲裝
Tree Disguise|樹木偽裝
Rock Disguise|岩石偽裝
Doghouse Disguise|狗屋偽裝
Towering Chimney Disguise|巨型煙囪
Battered Cardboard Box|破舊紙箱
Torn Black Garbage Bag|破損黑色垃圾袋
Rusty Metal Trash Can|生鏽金屬垃圾桶
Chunghwa Post Mailboxes|中華郵政郵筒
Giant Wooden Horse|巨型木馬
Giant Water Tower|巨型水塔
Towering Utility Pole|巨型電線桿
Giant Flexible Tin Pipe|巨型伸縮鐵管
Taiwan Braised Pork Rice Lightbox|台灣滷肉飯燈箱
Giant Braised Pork Rice Bowl|巨型滷肉飯
NOTOK Convenience Store Sign|NOTOK 便利商店招牌
987 Convenience Store Sign|987 便利商店招牌
Giant Bubble Milk Tea|巨型珍珠奶茶
Giant Taiwanese Fried Chicken Cutlet|巨型台灣雞排
Old Home Mutton Hot Pot Sign|老家羊肉爐招牌
GGcola Bottle|GG 可樂瓶
Bei 7th Rd. Sign|北七路路牌
Traffic Light|紅綠燈
Taiwan Power Utility Box|台電變電箱
Winnie the Pooh Plush Suit|小熊維尼玩偶裝
Round Goldfish Bowl|圓形金魚缸
NHI Pharmacy Medicine Bag|健保藥局藥袋
GG Fried Sauce Noodles|GG 炸醬麵
Blue Wheelchair|藍色輪椅
Joss Paper Burner|金爐
GG Betel Nut Sign|GG檳榔
Claw Machine|夾娃娃機
Portable Toilet|流動廁所
Rough Wooden Plank Wings|粗木板翅膀
Triple Balloon Wings|三氣球翅膀
Tattered Rag Wings|破布翅膀
Patchwork Scrap Metal Wings|廢金屬拼接翅膀
Adhesive Tape Wings|膠帶翅膀
Peacock Ocellus Fan|孔雀眼扇
Swan Feather Mantle|天鵝羽披風
Cyberpunk Neon Wings|賽博龐克霓虹翅膀
Steampunk Brass Wings|蒸汽龐克黃銅翅膀
Monster Eyes Membrane|怪物眼膜
Chicken Feather Wings|雞毛翅膀
Plastic Sheet Wings|塑膠布翅膀
Fluffy Fur Wings|毛絨翅膀
Koinobori Streamer Wings|鯉魚旗翅膀
Pedal-Powered Wooden Helicopter|腳踏木製直升機
Mini Zeppelin|迷你飛船
Bamboo Copter|竹蜻蜓
Brutal|殘暴
Stalwart|堅毅
Mighty|強力
Ferocious|兇猛
Surging|湧動
Swift|迅捷
Vital|活力
Fleet|疾行
Aerial|凌空
Searing|灼燒
Glacial|冰寒
Thunderous|雷鳴
Vampiric|吸血
Farseeing|遠見
Vast|廣域
Sundering|破甲
Venomous|劇毒
Resonant|共鳴
Featherlight|輕盈
Binding|束縛
Exultant|亢奮
Flame|火焰
Frost|冰霜
Thunder|雷電
Radiance|光耀
Swordsmanship|劍術
Venom|毒素
Impact|衝擊
Botany|植物
Musical|音樂
Normal: launch a water projectile toward the reticle. Ultimate: unleash a tidal blast forward.|普攻：朝準心發射水彈。大絕：向前釋放潮汐衝擊。
Normal: fire an ice crystal. Ultimate: summon Ice Shatter inside a forward magic circle, freezing enemies for 3 seconds (6-second activation interval).|普攻：發射冰晶。大絕：在前方魔法陣召喚冰碎，凍結敵人 3 秒（6 秒觸發間隔）。
Normal: spray fire forward. Ultimate: maintain a burning field that ignites targets on contact.|普攻：向前噴火。大絕：維持燃燒區域，點燃接觸的目標。
Normal: strike with an electric arc. Ultimate: channel a stream of lightning that locks onto and tracks an enemy.|普攻：以電弧攻擊。大絕：持續引導追蹤敵人的雷電。
Normal: attack with a beam. Ultimate: focus on one enemy, increasing damage through continuous hits.|普攻：光束攻擊。大絕：鎖定一名敵人，持續命中提高傷害。
Normal: release a wave. Ultimate: summon a homing vortex that damages enemies along its path.|普攻：釋放波動。大絕：召喚追蹤漩渦，傷害路徑上的敵人。
Normal: chain close-range sword slashes. Ultimate: send a blade fissure toward the reticle.|普攻：近距連續斬擊。大絕：向準心發出劍氣裂隙。
Normal: perform successive whip strikes. Ultimate: hit enemies in front and pull them closer.|普攻：連續鞭擊。大絕：攻擊前方敵人並將其拉近。
Normal: deliver quick fly-swatter strikes. Ultimate: create a wide frontal whirlwind.|普攻：快速拍擊。大絕：在前方產生大範圍旋風。
Normal: perform a close-range smash. Ultimate: trigger an explosion that knocks back nearby characters.|普攻：近距砸擊。大絕：引發爆炸，擊退附近角色。
Normal: swing a potted plant. Ultimate: call down three waves of luminous green chains over the targeted area, striking enemies caught in the chain rain.|普攻：揮舞盆栽。大絕：在指定區域降下三波綠色發光鎖鏈，攻擊鏈雨中的敵人。
Normal: swing a coconut palm. Ultimate: summon a green lightning-fire tornado for 6 seconds, damaging enemies inside once every 2 seconds (up to 3 hits). Warning, damage radius and tornado size grow together with weapon quality.|普攻：揮舞椰子樹。大絕：召喚持續 6 秒的綠色雷火龍捲風，每 2 秒造成一次傷害（最多 3 次）。預警、傷害半徑與龍捲風尺寸隨武器品質提升。
Red Accordion — Normal: colorful notes spin around the wielder. Ultimate: a dense note tornado travels forward at triple rotation speed; each target in its path can be hit once per second.|紅色手風琴 — 普攻：彩色音符圍繞持有者旋轉。大絕：密集音符龍捲風以三倍旋轉速度向前移動，每個目標每秒最多命中一次。
Giraffe Boomerang — Normal: swing a flexible giraffe club. Ultimate: throw a wobbling boomerang that damages targets on outbound and return contact.|長頸鹿迴旋鏢 — 普攻：揮舞柔軟的長頸鹿棍棒。大絕：投出搖晃的迴旋鏢，往返接觸皆造成傷害。
Goldfish Water Cannon — Normal: launch water jets. Ultimate: summon a three-dimensional school of goldfish that swim forward and damage enemies on contact.|金魚水砲 — 普攻：噴射水柱。大絕：召喚向前游動的立體金魚群，接觸敵人時造成傷害。
Giant Clam — Normal: swing a snapping shell. Ultimate: fire spinning clams forward.|巨型蛤蜊 — 普攻：揮舞開闔的蛤蜊。大絕：向前發射旋轉蛤蜊。
White Cat SMG — Rapid-fire colorful bullets using the first-person reticle. Charge for a continuous rainbow barrage.|白貓衝鋒槍 — 使用第一人稱準心快速射出彩色子彈，蓄力後連續射出彩虹彈幕。
Black Cat Sniper Rifle — Scope-only single shots. Verified headshots are lethal. No charge or ultimate.|黑貓狙擊槍 — 僅能開鏡單發射擊。經驗證的爆頭為致命傷害。沒有蓄力或大絕。
Calico Cat Shotgun — Scatter independently colliding pellets. Ultimate: increase the spread and power.|三花貓散彈槍 — 發射獨立碰撞判定的散彈。大絕：提高擴散範圍與威力。
Rampaging Electric Fan — Normal: swing to generate gusts. Ultimate: unleash moving tornadoes that slow enemies.|暴走電風扇 — 普攻：揮動產生陣風。大絕：釋放使敵人減速的移動龍捲風。
Screaming Telephone — Normal: swing the coiled handset cord. Ultimate: emit weakening rings of sound.|尖叫電話 — 普攻：揮舞捲曲電話線。大絕：發出使敵人虛弱的音波。
Jellyfish Umbrella — Normal: swing the umbrella. Ultimate: summon a wide rotating cloud of luminous jellyfish that slows enemies.|水母傘 — 普攻：揮舞傘身。大絕：召喚大範圍旋轉發光水母群，使敵人減速。
Hold the attack button to charge an ultimate with a different range and damage profile.|長按攻擊鍵蓄力，釋放具有不同範圍與傷害的大絕。
Fusion affixes inherit 30% of each ingredient affix in acquisition order; repeated names are preserved|融合按取得順序繼承每件材料詞條的 30%，保留重複詞條名稱
Cosmetic headwear|外觀頭飾
Cosmetic outfit|外觀服裝
Headgear|頭飾
Critical Chance|暴擊率
Damage Reduction|傷害減免
Attack Power|攻擊力
Weapon Damage|武器傷害
Ultimate Damage|大絕傷害
Attack Speed|攻擊速度
Maximum HP|最大生命值
Movement Speed|移動速度
Jump Height|跳躍高度
Fusion Success Chance|融合成功率
Attack Cooldown|攻擊冷卻
Random affixes|隨機詞條
Fusion damage|融合傷害
Charged Damage|蓄力傷害
Area Radius|範圍半徑
Additional Ultimate|附加大絕
Fusion Level|融合等級
Normal effective range|普攻有效距離
Approximate PvP base damage per hit|PvP 每次命中約略基礎傷害
Approximate PvP base damage|PvP 約略基礎傷害
Base normal DPS|普攻基礎每秒傷害
base channel DPS|持續施法基礎每秒傷害
ultimate HP/hit|大絕每次命中傷害
Full charge|完整蓄力
Attack interval|攻擊間隔
Ultimate preview|大絕預覽
Ultimate collision corridor|大絕碰撞走廊
Next Fusion|下次融合
Success Chance|成功機率
Failure consumes the ingredient but does not increase fusion level or lower future odds|失敗消耗材料，但不增加融合等級或降低後續成功率
MAX HP|最大生命值
MAX MP|最大魔力
HP|HP
MP|MP
ATK|攻擊
DEF|防禦
SPD|速度
CD|冷卻
CHARGE|蓄力
SCOPE ONLY|僅限開鏡
HIT|命中
RECOVER|恢復
Range|範圍
Damage|傷害
STOCK|庫存
Element|元素
Physical/material wing · quality does not determine its hue.|物理材質翅膀，品質不決定色調。
MY ARTWORK|我的作品
MY ARTWORKS|我的作品
MY ART|我的作品
No uploaded artworks.|尚未上傳作品。
REGISTER IN WANTED LIST|登記藝術家名錄
YOUR ARTWORK|你的作品
Enable video sound (video only)|啟用影片聲音（僅影片）
Initial size|初始尺寸
UPLOAD → PLACE|上傳 → 放置
8 MB · 4 placed works|8 MB · 4 件已放置作品
BUILD functions|佈展功能
Edit my profile|編輯我的個人資料
Create my profile|建立我的個人資料
My artwork order|我的作品排序
Cancel order|取消排序
Save order|儲存排序
Saving…|儲存中…
Saved · synced to all players|已儲存 · 同步至所有玩家
Artwork order saved|作品排序已儲存
Artwork order save was not confirmed|尚未確認作品排序已儲存
Avatar|頭像
Use artist name as character name|使用藝術家名稱作為角色名稱
One sentence|一句話
Save profile|儲存個人資料
Stats|數值
Hide profile|隱藏個人資料
Drag to position avatar|拖曳調整頭像位置
Recommended 512 × 512 px · 5 MB max · PNG, JPEG, WebP, GIF, AVIF, BMP. Drag image to adjust crop.|建議 512 × 512 px，最多 5 MB；支援 PNG、JPEG、WebP、GIF、AVIF、BMP。拖曳圖片調整裁切。
WRITE / PLANT|留言／種植
PLANT MESSAGE|種下留言
Leave a message in the garden|在庭園留下訊息
Reply to this plant|回覆此植物
REPLY|回覆
No messages yet.|尚無留言。
Position XYZ|位置 XYZ
Rotation (deg) XYZ|旋轉（度）XYZ
Scale XYZ|縮放 XYZ
Position|位置
Scale|縮放
Rotate|旋轉
Rotation (deg)|旋轉（度）
Hold to Move|長按移動
Resize Label|縮放標籤
Center Label|標籤置中
Hide|隱藏
Show|顯示
Depth|厚度
Brightness|亮度
Contrast|對比
Saturation|飽和度
Black Point|黑點
Disc Radius|圓盤半徑
Surface Properties|表面屬性
Tint|染色
Label Background|標籤背景
Label Text Color|標籤文字顏色
Text Color|文字顏色
Font Size|字體大小
Font Size (px)|字體大小（px）
Label Width|標籤寬度
Label Height|標籤高度
Reveal Distance (m)|顯示距離（公尺）
Near Fade (m)|近距淡出（公尺）
Min. Opacity|最低不透明度
Selected · No changes|已選取 · 無變更
Follow GM|跟隨 GM
Save Layout|儲存配置
Apply label style to all my artworks|套用標籤樣式至我所有作品
Cancel / Close|取消／關閉
Export Layout|匯出配置
Reset Window|重設視窗
Save Appearance|儲存外觀
Shift+T Scale / Shift+R Rotate / Shift+G Move; Esc Cancel|Shift+T 縮放／Shift+R 旋轉／Shift+G 移動；Esc 取消
Select Resize Label to use eight handles. On mobile, hold the label for 0.6 s, then drag to reposition it. Moving the label does not move the artwork.|選擇縮放標籤以使用八個控制點。手機長按標籤 0.6 秒後拖曳即可移動。移動標籤不會移動作品。
The label fades in at a distance and fades out up close. Set near fade to 0 m to disable it; 0% minimum opacity is fully transparent. Labels remain visible during GM editing.|標籤在遠處淡入，近處淡出。近距淡出設定為 0 公尺即可關閉；最低不透明度 0% 為完全透明。GM 編輯期間標籤保持顯示。
Preview colours live in 3D. Unsaved changes are reverted when you close the panel.|即時預覽 3D 色彩。關閉面板時會還原未儲存的變更。
Drag to move artwork editor|拖曳移動作品編輯器
Expand or collapse editor|展開或收合編輯器
Save artwork layout|儲存作品配置
Cancel and close artwork editor|取消並關閉作品編輯器
Drag to resize editor|拖曳縮放編輯器
Hold and drag artwork|長按並拖曳作品
Hold and drag artwork label|長按並拖曳作品標籤
Hold for 0.6 s, then drag label|長按 0.6 秒後拖曳標籤
Label fade-in distance in metres|標籤淡入距離（公尺）
Label near fade-out distance in metres|標籤近距淡出距離（公尺）
Minimum label opacity up close|近距標籤最低不透明度
Shop items|商店商品
Game functions|遊戲功能
Wall painting tools|牆面繪畫工具
Paint the walls of nearby buildings|在附近建築的牆面繪畫
Paint colour|畫筆顏色
Paint color|畫筆顏色
Brush width|畫筆寬度
Brush size|畫筆尺寸
Exit painting|離開塗鴉
Jump (Space)|跳躍（空白鍵）
Spectator camera elevation|觀眾視角高度
END SPECTATOR TEST · RETURN TO GM|結束觀眾測試 · 返回 GM
Fly up|向上飛
Fly down|向下飛
Mana|魔力
Online players and health|在線玩家與生命值
Forward|前進
Backward|後退
Paint movement and rotation|繪畫移動與旋轉
Shortcut|快捷欄
New item|新物品
Select a quick slot (1 / 2 / 3).|選擇快捷欄（1／2／3）。
Double tap a consumable, then choose shortcut 1, 2 or 3 in the popup. Restock at SHOP.|雙擊補品，再於視窗選擇快捷欄 1、2 或 3。可到商店補充。
Double tap to choose shortcut 1, 2 or 3.|雙擊選擇快捷欄 1、2 或 3。
Comfort Cash · HP 50%|靈魂慰藉 · 生命 50%
Comfort Cash · MP 100%|靈魂慰藉 · 魔力 100%
Double tap a consumable to assign|雙擊補給品以指定
Front-facing full 3D character wearing current equipment|正面全身 3D 角色及目前裝備
Equipped character|已裝備角色
Weapon quality|武器品質
Close range|近距
Mid range|中距
Long range|遠距
Direct damage reduction|直接傷害減免
Attack|攻擊
Bleed|流血
Burn|燃燒
Poison|中毒
Stun|暈眩
Slow|減速
Fear|恐懼
Root|定身
Weak|虛弱
Exposed|破綻
Mana cost|魔力消耗
Normal mana|普攻魔力
Ultimate mana|大絕魔力
Normal|普攻
Ultimate|大絕
per second|每秒
per hit|每次命中
seconds|秒
second|秒
Damage reduction|傷害減免
Fusion chance multiplier|融合機率倍率
attack power|攻擊力
No items|尚無物品
No items yet.|尚無物品。
Pajamas|睡衣
Silk|絲綢
Fuzzy|毛絨
Pig|豬
Angel|天使
Centaur|半人馬
Dinosaur|恐龍
Skater|滑板手
Witch|女巫
Astronaut|太空人
Pedal the wooden rotorcraft into the sky.|踩踏木製旋翼飛行器升空。
Float in a miniature airship.|搭乘迷你飛船漂浮。
A spinning bamboo rotor lifts you into the air.|旋轉的竹蜻蜓帶你升空。
Extra 25% critical chance; critical hits deal 1.8x direct damage|額外 25% 暴擊率；暴擊造成 1.8 倍直接傷害
Burn: 2 damage per second for 5 seconds|燃燒：每秒 2 點傷害，持續 5 秒
Chill: reduce target movement by 50% for 4 seconds|冰寒：降低目標移動速度 50%，持續 4 秒
Reduce attack cooldown by 30%|攻擊冷卻縮短 30%
Stun on hit for 0.65 seconds; 4-second cooldown|命中暈眩 0.65 秒；冷卻 4 秒
Restore 0.35 HP on hit; 2-second cooldown|命中恢復 0.35 HP；冷卻 2 秒
Weapon range +35%|武器範圍 +35%
Ability radius +50%|技能半徑 +50%
Target takes +20% damage for 5 seconds|目標受到的傷害增加 20%，持續 5 秒
Poison: 0.8 damage per second for 14 seconds|中毒：每秒 0.8 點傷害，持續 14 秒
Consecutive hits increase damage by 8% per stack, up to 5 stacks|連續命中每層增加 8% 傷害，最多 5 層
Incoming damage -25%|承受傷害 -25%
Attack +30%; movement speed -10%|攻擊 +30%；移動速度 -10%
Jump height +35%; movement speed +10%|跳躍高度 +35%；移動速度 +10%
Root the target for 1.2 seconds|定身目標 1.2 秒
Movement speed +55%|移動速度 +55%
Ultimate: note tornado moves forward, hitting each target it touches once per second|大絕：音符龍捲風向前移動，每秒命中接觸的每個目標一次
Base critical chance|基礎暴擊率
Moss Guard|苔蘚護甲
Flood Coat|洪水外套
Signal Mail|訊號鎖子甲
Relic Shell|遺物外殼
Pilgrim Mask|朝聖者面具
Glass Crown|玻璃皇冠
Temple Halo|神殿光環
Qty|數量
`;
const dict=new Map(pairs.trim().split('\n').map(row=>{const [a,b]=row.split('|');return [a.toLowerCase(),b];}));
const phraseKeys=[...dict.keys()].filter(s=>s.length>2).sort((a,b)=>b.length-a.length);
const escapeRegex=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
const gearPattern=new RegExp('(^|[^A-Za-z])('+phraseKeys.map(escapeRegex).join('|')+')(?=$|[^A-Za-z])','gi');
export function translateUi(value,locale=language,detail=false){
 if(locale!=='zh-Hant'||typeof value!=='string'||!value.trim())return value;
 const clean=value.trim(),exact=dict.get(clean.toLowerCase());
 if(exact)return value.replace(clean,exact);
 // Only recognized, fixed game-generated templates and equipment fields.
 const grantReceipt=clean.match(/^(WING CANVAS|MONSTER SCROLL|MASK SCROLL|BOSS SCROLL) GRANTED · (.+)$/i);
 if(grantReceipt)return '已贈送'+dict.get(grantReceipt[1].toLowerCase())+' · '+grantReceipt[2];
 if(/^HOUSE #\d+$/i.test(clean))return value.replace(/HOUSE #/i,'房屋 #');
 if(/^COMMENTS · /i.test(clean))return value.replace(/^\s*COMMENTS · /i,'留言 · ');
 if(/^KILLED BY /i.test(clean))return value.replace(/^\s*KILLED BY /i,'擊倒者：').replace(/：COLLECTOR$/i,'：收藏家').replace(/：Art Master$/i,'：藝術大師');
 if(/^LV\.? \d+/.test(clean))return value.replace(/^\s*LV\.? /,'等級 ');
 if(/^\+?[\d,.∞]+ coins$/i.test(clean))return value.replace(/coins$/i,'金幣');
 if(/^\d+\s*\/\s*\d+\s*(?:BAG|COINS)$/i.test(clean))return value.replace(/BAG$/i,'背包').replace(/COINS$/i,'金幣');
 if(/^\d+ works$/i.test(clean))return value.replace(/ works$/i,' 件作品');
 if(/^\d+ messages/i.test(clean))return value.replace(/ messages/i,' 則留言');
 if(/^Invited: /i.test(clean))return value.replace(/^Invited: /i,'已邀請：');
 if(/ invites you to a team\. \d+s$/.test(clean))return value.replace(/ invites you to a team\. (\d+)s$/,' 邀請你組隊。$1 秒');
 if(/^MY ART \(\d+\)$/i.test(clean))return value.replace(/MY ART/i,'我的作品');
 if(/^\d+ artists(?: · PREVIEW)?$/i.test(clean))return value.replace(/artists/i,'名藝術家').replace(/PREVIEW/i,'預覽');
 if(!detail&&!/^(?:BUY ×|TOTAL ·|UNIT PRICE ·|BAG FULL ·|Equipment ·|QUANTITY |FUSION:)/i.test(clean))return value;
 let out=value.replace(/Normal: fire petals and magical shots\. Ultimate: create a thorn-and-petal field; channeling restores ([\d.]+) HP per second and displays the configured healing even at full HP\./g,'普攻：發射花瓣與魔法彈。大絕：建立荊棘花瓣區域，持續施法每秒恢復 $1 HP，即使滿血仍顯示設定的治療量。')
 .replace(/absorbs up to ([\d.]+) damage; regenerates after ([\d.]+) seconds without taking damage/g,'最多吸收 $1 傷害；未受傷 $2 秒後再生')
 .replace(/jump impulse /gi,'跳躍衝力 ').replace(/gravity multiplier /gi,'重力倍率 ').replace(/wing-flap cooldown /gi,'振翅冷卻 ')
 .replace(/\(before character stats and elemental effects\)/g,'（未計入角色屬性及元素效果）')
 .replace(/\(actual damage depends on hit count, critical hits and damage reduction\)/g,'（實際傷害取決於命中次數、暴擊與傷害減免）')
 .replace(/each target can be hit at most once per second/g,'每個目標每秒最多命中一次')
 .replace(/approximately /g,'約 ').replace(/ m radius/g,' 公尺半徑').replace(/ m long/g,' 公尺長').replace(/ m wide/g,' 公尺寬')
 .replace(/Fused (\d+) time\(s\), inheriting 30% of ingredient stats per success/g,'已融合 $1 次，每次成功繼承材料數值的 30%')
 .replace(/attack interval:/gi,'攻擊間隔：');
 return out.replace(gearPattern,(_,pre,key)=>pre+dict.get(key.toLowerCase()));
}
const ROOTS='#loading,#entry,#dock,#identity,#map-cluster,#chat-resize,#chat-form,#build-mode,#paint-toolbar,#paint-3d-flight,#photo-notice,#panel,#art-editor,#art-handles,#art-label-handles,#death,#purchase-notice,#mana-notice,#toast,.art-comment-window,.player-social-window,.player-team-invite,.comfort-slot-dialog,#collector-sale-overlay,.collector-angry-speech';
const IGNORE='script,style,svg,canvas,[contenteditable],#hud-name,#chat-messages,.art-comment-list article,[data-art-name],.player-social-info b,.player-social-info p,.player-social-row>span,.wanted-art-row>span,.wanted-info>strong,.wanted-info>p,.wanted-info>a,.wanted-artist-name,.wanted-quote,.build-art-row>span:first-child,.art-bomb-appearance>h3,.plant-list-entry b,.plant-list-entry span,.plant-message b,.plant-message p,.plant-message h3,.plant-message small,.gallery-guide-copy,[data-i18n-ignore]';
const DETAIL='.item,.shop-grid,.original-bag,.armory-balance,.shop-quality-picker,.shop-purchase,.social-readonly-equip,.comfort-slot-dialog,.gacha-result-image';
const originals=new WeakMap(),attributes=new WeakMap();
let observer=null,bodyObserver=null,roots=new Set();
const attrs=['title','aria-label','placeholder','alt'];
function restoreText(node){const rec=originals.get(node);if(rec&&node.nodeValue===rec.out)node.nodeValue=rec.src;originals.delete(node);}
function processText(node,restore){
 const parent=node.parentElement;if(!parent)return;
 if(restore){restoreText(node);return;}
 if(parent.closest(IGNORE)||parent.closest('textarea'))return;
 const prior=originals.get(node);if(prior&&node.nodeValue===prior.out)return;
 const src=node.nodeValue,out=translateUi(src,language,!!parent.closest(DETAIL));
 if(out!==src){originals.set(node,{src,out});node.nodeValue=out;}else originals.delete(node);
}
function processAttributes(el,restore){
 if(restore){const old=attributes.get(el);if(old)for(const [key,v] of old)if(el.getAttribute(key)===v.out)el.setAttribute(key,v.src);attributes.delete(el);return;}
 if(el.closest(IGNORE))return;
 let records=attributes.get(el);
 for(const key of attrs){const src=el.getAttribute(key);if(!src)continue;const old=records?.get(key);if(old?.out===src)continue;
  const out=translateUi(src,language,!!el.closest(DETAIL));if(out!==src){if(!records)attributes.set(el,records=new Map());records.set(key,{src,out});el.setAttribute(key,out);}else records?.delete(key);
 }
}
function walk(root,restore=false){
 if(root.nodeType===3){processText(root,restore);return;}
 if(root.nodeType!==1)return;
 if(!restore&&root.closest(IGNORE))return;
 processAttributes(root,restore);
 // Newly mounted/changed subtrees only, never a document-wide frame scan.
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode(n){return !restore&&n.nodeType===1&&n.matches(IGNORE)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}});
 for(let n=walker.nextNode();n;n=walker.nextNode()){if(n.nodeType===3)processText(n,restore);else processAttributes(n,restore);}
}
function mount(root){if(roots.has(root))return;roots.add(root);walk(root);observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});}
function stop(){observer?.disconnect();bodyObserver?.disconnect();for(const root of roots)if(root.isConnected)walk(root,true);roots.clear();}
function start(){
 if(typeof document==='undefined'||!document.body||language!=='zh-Hant')return;
 observer=new MutationObserver(records=>{for(const r of records){if(r.type==='characterData')processText(r.target,false);else if(r.type==='attributes')processAttributes(r.target,false);else for(const n of r.addedNodes)walk(n);}});
 for(const root of document.querySelectorAll(ROOTS))mount(root);
 bodyObserver=new MutationObserver(records=>{let removed=false;for(const r of records){if(r.removedNodes.length)removed=true;for(const n of r.addedNodes)if(n.nodeType===1&&n.matches(ROOTS))mount(n);}if(removed){let dirty=false;for(const root of roots)if(!root.isConnected){roots.delete(root);dirty=true;}if(dirty){observer.disconnect();for(const root of roots)observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});}}});
 bodyObserver.observe(document.body,{childList:true});
}
const entryLanguageBindings=new WeakSet();
function syncEntryLanguage(){
 const entry=document.getElementById?.('entry');if(!entry)return;
 const button=document.getElementById('entry-language-toggle');if(!button)return;
 entry.lang=language;button.dataset.language=language;
 button.setAttribute('aria-label',language==='zh-Hant'?'切換成英文':'Switch to Traditional Chinese');
 if(!entryLanguageBindings.has(button)){entryLanguageBindings.add(button);button.addEventListener('click',()=>setUiLanguage(language==='zh-Hant'?'en':'zh-Hant'));}
}
export function initUiLanguage(){if(typeof document==='undefined')return;document.documentElement.lang=language;syncEntryLanguage();start();}
export function setUiLanguage(value,storage){const next=value==='zh-Hant'?'zh-Hant':'en';try{(storage??globalThis.localStorage).setItem(KEY,next);}catch{}if(next===language)return language;stop();language=next;if(typeof document!=='undefined'){document.documentElement.lang=next;syncEntryLanguage();start();document.dispatchEvent(new Event('temple-language-change'));}return language;}

// Explicit drawing-editor receipts, including server strings that predate the
// language switch. Never translate artwork/monster names or action IDs.
const drawingMessages=[
 ['No monster scroll available','沒有可用的怪物繪卷'],
 ['No mask drawing scroll available','沒有可用的頭飾繪卷'],
 ['GM only','僅限 GM'],
 ['Enter the Temple as a living fighter first','請先以存活的玩家角色進入遊戲'],
 ['Invalid drawing or skills','無效的繪圖或技能'],
 ['Wild monster capacity reached; your scroll was not consumed','野生怪物已達安全上限，繪卷未扣除'],
 ['BOSS is leaving the art zone and can be attacked once outside','BOSS 正離開藝術區，出區後即可攻擊'],
 ['BOSS spawned near you','BOSS 已在你附近生成'],
 ['Wild monster spawned on the map','野生怪物已在地圖上生成'],
 ['Wild monster spawned near you','野生怪物已在你附近生成'],
 ['Wild monster is leaving the art zone and can be attacked once outside','野生怪物正離開藝術區，出區後即可攻擊'],
 ['Wild monster saved; there is no safe space nearby. It will spawn beside you when space is available.','野生怪物已儲存，附近暫無安全空位；等你附近有空位時將在身旁生成'],
 ['BOSS saved; there is no safe space nearby. It will spawn beside you when space is available.','BOSS 已儲存，附近暫無安全空位；等你附近有空位時將在身旁生成'],
 ['Wild monster registered; it will spawn when space is available','已登記野生怪物，找到空位後就會生成'],
 ['Wild monster spawned outside the message zone','野生怪物已在留言區外圍生成'],
 ['Paper enemy spawned','紙片敵人已生成'],
 ['Test Art Master spawned','已召喚測試藝術大師'],
 ['Test Art Master limit reached','測試藝術大師已達數量上限'],
 ['Draw the base shape first','請先畫出底面'],
 ['The exported image is blank. Please save again.','圖像輸出空白，請重新儲存'],
 ['Unable to export image','無法輸出圖像'],
 ['Unable to encode media','無法編碼媒體'],
 ['Image / audio / video limit: 1.5 MB. Compress or shorten the file first.','圖像、音訊、影片容量上限 1.5 MB；請先壓縮或縮短檔案。'],
 ['Please reconnect','請重新連線'],
 ['Upload your own media first','請先上傳自己的媒體'],
 ['Missing paper atlas','缺少怪物圖像資料'],
 ['Invalid paper atlas','無效的怪物圖像資料'],
 ['Google sign-in required','需要使用 Google 登入'],
 ['Enter the arena to equip your wing','請先進入遊戲才能裝備翅膀'],
 ['No paid wing design credit remains','沒有剩餘的翅膀繪卷'],
 ['Inventory full','背包已滿'],
 ['Wing archive is full','翅膀檔案已滿'],
 ['Wing archive is full (160 records)','翅膀檔案已滿（160 筆）'],
 ['Wing gallery is full','翅膀展售區已滿'],
 ['Invalid wing','無效的翅膀'],
 ['Wing name must be 1–50 characters','翅膀名稱須為 1–50 字元'],
 ['Invalid quality','無效的品質'],
 ['Invalid base color','無效的底色'],
 ['Invalid wing ability','無效的翅膀能力'],
 ['Invalid wing offset','無效的翅膀位置'],
 ['Invalid paint coordinate','無效的繪圖座標'],
 ['Draw a wing outline (maximum 24 contours)','請先畫出翅膀輪廓（最多 24 個輪廓）'],
 ['Invalid wing contour','無效的翅膀輪廓'],
 ['Invalid wing fill join','無效的閉合填色資料'],
 ['Invalid contour trace','無效的輪廓路徑'],
 ['Maximum 90 brush strokes','最多 90 筆筆畫'],
 ['Invalid brush data','無效的筆畫資料'],
 ['Maximum total brush points exceeded','筆畫資料已達容量上限'],
 ['Invalid paint order','無效的繪圖順序'],
 ['Invalid wing scale','無效的翅膀尺寸'],
 ['Invalid wing stats','無效的翅膀素質'],
 ['Winning probability must be 0–100% (up to 3 decimals)','中獎率必須為 0–100%（最多三位小數）'],
 ['Wing inventory transaction failed','翅膀儲存交易失敗'],
 ['Failed to fetch','連線失敗'],
 ['Network request failed','網路請求失敗'],
 ['Request timed out','請求逾時'],
 ['Server did not respond','伺服器未回應'],
 ['Not connected to the Temple','尚未連線至 Temple'],
 ['Only GM can list wings','僅 GM 可以上架翅膀'],
 ['No paid drawing credit acquired','未取得已付款的翅膀繪卷'],
 ['The server has not confirmed your personal wing save','伺服器尚未確認個人翅膀已儲存'],
 ['The server has not confirmed the wing update','伺服器尚未確認原翅膀的編輯更新'],
 ['The server has not confirmed the listing and automatic equip','伺服器沒有確認翅膀已上架並自動裝備'],
 ['Wing saved; bag synchronization pending. Reopen your bag.','翅膀已儲存，背包同步未完成；請重新開啟 BAG'],
 ['Server did not confirm the wing in your bag','伺服器未確認背包內的翅膀'],
 ['Only 3 guardian monsters may be summoned. New monster saved to your bag.','最多同時召喚 3 隻守護怪物，新怪物已儲存至背包。']
];
const drawingEn=new Map(drawingMessages.map(([en,zh])=>[zh,en])),drawingZh=new Map(drawingMessages);
export function drawingUiMessage(value,locale=language){
 const raw=String(value||'').trim();
 for(const [zh,en] of [['自製翅膀已存入背包並自動裝備：','Custom wings saved to bag and equipped: '],['已上架並自動裝備翅膀：','Wings listed and equipped: '],['翅膀已修改並重新上架：','Wings updated and relisted: ']]){
  if(raw.startsWith(zh))return locale==='zh-Hant'?raw:en+raw.slice(zh.length);
 }
 if(raw==='翅膀已儲存，背包同步未完成；請重新開啟 BAG'&&locale==='zh-Hant')return '翅膀已儲存，背包同步未完成；請重新開啟背包';
 if(raw==='尚未連線至 Temple'&&locale==='zh-Hant')return '尚未連線至神殿';
 if(locale==='zh-Hant'){
  const translated=drawingZh.get(raw)||translateUi(raw,locale);
  if(translated&&(/\p{Script=Han}/u.test(translated)))return translated;
  return '操作未完成，請確認連線或背包後再試。';
 }
 if(drawingEn.has(raw))return drawingEn.get(raw);
 if(raw&&!/\p{Script=Han}/u.test(raw))return raw;
 return 'Action could not be completed. Check your connection or bag before retrying.';
}
