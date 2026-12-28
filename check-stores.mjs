const report = msg=>console.log('::notice::'+msg);
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
for (const offsets of [[0,180000,250000],[300000,200000,150000]]) {
 await Promise.all(offsets.map(async (offset,i)=>{
 await wait(i*500);
 const start=Date.now(),limit=offset===150000?200:1000;
 const response=await fetch('https://api.isthereanydeal.com/deals/v2?key='+process.env.ITAD_API_KEY+'&country=BR&shops=61&limit='+limit+'&offset='+offset+'&sort=-cut')
 const d=await response.json();report([offset,limit,response.status,d.list?.length,d.hasMore,d.nextOffset,d.list?.[0]?.deal?.cut,d.list?.[0]?.title,Date.now()-start].join(' '))
 }))
}
