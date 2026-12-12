import {PLATFORMS} from '../src/shared/arena.js';
import galleryState from '../state.min.json' with {type:'json'};
import {grantCollectionCanvas,distinctSales} from '../src/shared/collect-reward.js';
const PAGE=12;
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
export function initializeCollect(sql){
 sql.exec("CREATE TABLE IF NOT EXISTS collect_entries (owner TEXT NOT NULL,artwork_id TEXT NOT NULL,commented INTEGER NOT NULL DEFAULT 0,sold INTEGER NOT NULL DEFAULT 0,title TEXT NOT NULL DEFAULT '',media_id TEXT NOT NULL DEFAULT '',kind TEXT NOT NULL DEFAULT '',last_at INTEGER NOT NULL,PRIMARY KEY(owner,artwork_id))");
 sql.exec('CREATE INDEX IF NOT EXISTS collect_owner_time ON collect_entries(owner,last_at DESC,artwork_id)');
 sql.exec('CREATE INDEX IF NOT EXISTS artwork_credit_owner ON artwork_credits(owner,artwork_id)');
 sql.exec('CREATE TABLE IF NOT EXISTS collect_imports(owner TEXT PRIMARY KEY,metadata_version INTEGER NOT NULL DEFAULT 0)');
 if(!sql.exec('PRAGMA table_info(collect_imports)').toArray().some(c=>c.name==='metadata_version'))sql.exec('ALTER TABLE collect_imports ADD COLUMN metadata_version INTEGER NOT NULL DEFAULT 0');
 sql.exec('CREATE TABLE IF NOT EXISTS collect_thumbnails(media_id TEXT PRIMARY KEY,mime TEXT NOT NULL,bytes BLOB NOT NULL)');
}
const METADATA_VERSION=2;
function artworkMetadata(a){
 return {title:String(a?.title||'').slice(0,120),mediaId:String(a?.mediaId||''),kind:String(a?.type||'')};
}
function metadata(world,id){
 return artworkMetadata((world.customArtworks||[]).find(a=>a.id===id)||galleryState.artworks?.[PLATFORMS.findIndex(p=>p.id===id)]);
}
function record(sql,world,owner,id,comment,sale,now,a=metadata(world,id)){
 sql.exec("INSERT INTO collect_entries VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner,artwork_id) DO UPDATE SET commented=MAX(commented,excluded.commented),sold=MAX(sold,excluded.sold),title=CASE WHEN (title='' OR title='Untitled') AND excluded.title!='' THEN excluded.title ELSE title END,media_id=CASE WHEN media_id='' THEN excluded.media_id ELSE media_id END,kind=CASE WHEN kind='' THEN excluded.kind ELSE kind END,last_at=MAX(last_at,excluded.last_at)",owner,id,comment,sale,a.title,a.mediaId,a.kind,now);
}
function imported(sql,owner){
 return Number(sql.exec('SELECT metadata_version FROM collect_imports WHERE owner=?',owner).toArray()[0]?.metadata_version||0)>=METADATA_VERSION;
}
function comments(sql,owner){
 if(imported(sql,owner))return Number(sql.exec('SELECT COUNT(*) AS n FROM collect_entries WHERE owner=? AND commented=1',owner).toArray()[0]?.n||0);
 return Number(sql.exec('SELECT COUNT(*) AS n FROM (SELECT artwork_id FROM collect_entries WHERE owner=? AND commented=1 UNION SELECT artwork_id FROM artwork_credits WHERE owner=?)',owner,owner).toArray()[0]?.n||0);
}
// One-time upgrade of both V356 imports and previously untouched accounts.
// All historic and live events share record(); no metadata lookup during reads.
export function importAccount(sql,world,owner){
 if(imported(sql,owner))return;
 const catalog=new Map(PLATFORMS.map((p,i)=>[p.id,artworkMetadata(galleryState.artworks?.[i])]));
 for(const a of world.customArtworks||[])catalog.set(a.id,artworkMetadata(a));
 const source=id=>catalog.get(id)||artworkMetadata(null);
 for(const row of sql.exec('SELECT artwork_id FROM artwork_credits WHERE owner=?',owner).toArray())
  record(sql,world,owner,row.artwork_id,1,0,0,source(row.artwork_id));
 for(const [id,time] of Object.entries(world.profiles[owner]?.collectorSoldArtworks||{}))
  record(sql,world,owner,id,0,1,Number(time)||0,source(id));
 // Entries already imported under V356 (including deleted comments/credits).
 for(const row of sql.exec("SELECT artwork_id FROM collect_entries WHERE owner=? AND (title='' OR title='Untitled' OR kind='' OR (media_id='' AND artwork_id NOT LIKE 'platform-%'))",owner).toArray()){
  if(catalog.has(row.artwork_id))record(sql,world,owner,row.artwork_id,0,0,0,source(row.artwork_id));
 }
 sql.exec('INSERT INTO collect_imports(owner,metadata_version) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET metadata_version=excluded.metadata_version',owner,METADATA_VERSION);
}
// Only called for a successful comment, inside its original transaction.
export function collectComment(room,world,owner,id,now){
 record(room.sql,world,owner,id,1,0,now);
 if(world.profiles[owner]?.collectRewardGranted)return null;
 const count=comments(room.sql,owner);if(count<10)return null;
 const next=room.world();if(!grantCollectionCanvas(next.profiles[owner],count,0,now))return null;
 next.revision=(next.revision||0)+1;room.save(next);return next;
}
export function newCollectSales(world,previousId,previousSales=[]){
 if(!world.lastCollectorSale?.id||world.lastCollectorSale.id===previousId)return [];
 // Multiple collectors can complete in a single tick, including the first tick ever.
 const seen=new Set(previousSales.map(s=>s.id));if(previousId)seen.add(previousId);
 return (world.collectorSales||[world.lastCollectorSale]).filter(s=>s?.buyer&&s.artworkId&&!seen.has(s.id));
}
export function prepareCollectSales(world,sales){
 for(const sale of sales)grantCollectionCanvas(world.profiles[sale.buyer],0,distinctSales(world.profiles[sale.buyer]),sale.time);
}
export function persistCollectSales(sql,world,sales){
 for(const sale of sales)record(sql,world,sale.buyer,sale.artworkId,0,1,sale.time);
}
export function collectApi(room,request,session,url){
 const owner=session.profile_key,world=room.readWorld();
 if(!world.profiles[owner])return json({error:'Player not found'},404);
 if(!room.consumeRate('collect:'+owner,30,60000))return json({error:'Too many requests'},429);
 let next=null;
 if(request.method==='POST'){
  room.ctx.storage.transactionSync(()=>{
   importAccount(room.sql,world,owner);
   const c=comments(room.sql,owner),s=distinctSales(world.profiles[owner]);
   if(!world.profiles[owner].collectRewardGranted&&Math.max(c,s)>=10){
    next=room.world();grantCollectionCanvas(next.profiles[owner],c,s);
    next.revision=(next.revision||0)+1;room.save(next);
   }
  });if(next)room.broadcastWorld(next);
 }
 const active=next||world,profile=active.profiles[owner],page=Math.max(0,Math.min(1000000,Math.floor(Number(url.searchParams.get('page'))||0)));
 const rows=room.sql.exec('SELECT artwork_id AS id,commented,sold,title,media_id AS mediaId,kind FROM collect_entries WHERE owner=? ORDER BY last_at DESC,artwork_id LIMIT ? OFFSET ?',owner,PAGE+1,page*PAGE).toArray();
 return json({comments:comments(room.sql,owner),sales:distinctSales(profile),rewarded:!!profile.collectRewardGranted,page,more:rows.length>PAGE,entries:rows.slice(0,PAGE)});
}
