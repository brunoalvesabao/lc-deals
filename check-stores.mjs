const report = msg=>console.log('::notice::'+msg);
const shops=await (await fetch('https://api.isthereanydeal.com/service/shops/v1?country=BR')).json()
report(shops.map(s=>s.id+' '+s.title).join(', '));
for(const s of shops.filter(s=>/steam$|gamespor|gamersgate|gamebillet|playsum|green man|greenman|fanatical|nuuvem/i.test(s.title))){
 const response=await fetch('https://api.isthereanydeal.com/deals/v2?key='+process.env.ITAD_API_KEY+'&country=BR&shops='+s.id+'&limit=200&offset=0&sort=-cut')
 const d=await response.json(), first=d.list?.[0];
 report([s.title,response.status,d.list?.length,d.hasMore,d.nextOffset,first?.deal?.shop?.name,first?.deal?.price?.currency,Object.keys(first?.assets||{}),first?.assets?.boxart].join(' '))
}
for(const url of ['https://www.nuuvem.com/lp/pt/gift-cards/gift-card-nintendo.html','https://www.nuuvem.com/lp/pt/gift-cards/','https://store.playsum.live/pt/search?onSale=true','https://gamesporium.com/collections/discounts/products.json?limit=250']){
 const r=await fetch(url);const s=await r.text();report([url,r.status,s.length,s.match(/<title>(.*?)<\/title>/i)?.[1],(s.match(/R\$/g)||[]).length].join(' '))
}
