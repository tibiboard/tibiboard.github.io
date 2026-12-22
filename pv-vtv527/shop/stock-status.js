/* Public stock only. Credentials and customer information never enter this file. */
/* 直: C 2026-12-23 お客さんの端末の時計がずれていても買えるように、サーバーの時計で古さを測る。通信が1回失敗しても、15分以内に確かめた内容は使い続ける */
(function(){
  'use strict';
  const endpoint='https://tibiboard-stock-sync.tibiboard100.workers.dev/status';
  const FRESH=15*60000;
  let busy=false, previous='', latestRaw, receivedAt=0;
  function clean(raw){
    if(raw?.version!==1 || !raw.products || typeof raw.products!=='object') throw new Error('invalid');
    /* 端末の時計は「受け取ってから何分たったか」にだけ使う */
    const checked=Date.parse(raw.checked_at),server=Date.parse(raw.server_time),elapsed=Date.now()-receivedAt;
    const age=(Number.isFinite(server)?server-checked:0)+elapsed;
    const fresh=raw.health==='ok' && Number.isFinite(checked) && elapsed>=0 && age<FRESH;
    const products={};
    for(const [id,p] of Object.entries(raw.products)){
      if(!/^No\.\d+$/.test(id)||!Number.isSafeInteger(p.item_id)||!['sold','available','pending'].includes(p.state))continue;
      const out={item_id:p.item_id,state:p.state};
      if(p.listed===true)out.listed=true;
      if(Number.isSafeInteger(p.sale_price)&&p.sale_price>0&&['キット','完成版'].includes(p.saleKind)&&/^\d{4}-\d{2}-\d{2}$/.test(p.sold_date||'')) Object.assign(out,{sale_price:p.sale_price,saleKind:p.saleKind,sold_date:p.sold_date});
      products[id]=out;
    }
    return {fresh,products};
  }
  async function refresh(){
    if(busy)return;busy=true;
    try{
      const response=await fetch(endpoint,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
      const raw=await response.json();receivedAt=Date.now();
      const data=clean(raw);latestRaw=raw;
      const key=JSON.stringify(data);
      if(key!==previous){window.TIBI_STOCK_APPLY?.(data);previous=key;}
    }catch{if(latestRaw)replay();else window.TIBI_STOCK_APPLY?.({fresh:false,products:{}});previous='';}
    finally{busy=false;}
  }
  function replay(){if(latestRaw){try{window.TIBI_STOCK_APPLY?.(clean(latestRaw));}catch{}}}
  for(const at of (window.TIBI_LAUNCH_TIMES||[])){const delay=at-Date.now();if(delay>0&&delay<2147483647)setTimeout(()=>{replay();refresh();},delay);}
  refresh();setInterval(()=>{if(!document.hidden)refresh();},30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){replay();refresh();}});
})();
