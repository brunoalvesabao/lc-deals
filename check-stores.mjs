const report = msg=>console.log('::notice::'+msg);
for (const page of [1,2]) {
 const r=await fetch('https://www.gamersgate.com/pt/offers/?page='+page)
 const s=await r.text();report([r.status, s.match(/data-name="([^"]+)"/)?.[1],s.match(/data-currency="([^"]+)"/)?.[1],s.match(/data-price="([^"]+)"/)?.[1],s.match(/data-page="(\d+)"/g)?.at(-1)].join(' '))
}
for(const offset of [60000,100000,140000]){
 const response=await fetch('https://api.isthereanydeal.com/deals/v2?key='+process.env.ITAD_API_KEY+'&country=BR&shops=61&limit=200&offset='+offset+'&sort=-cut')
 const d=await response.json();report([offset,response.status,d.list?.length,d.hasMore,d.nextOffset,d.list?.[0]?.deal?.cut].join(' '))
}
