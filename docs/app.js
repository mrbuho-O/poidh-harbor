'use strict';
const NETWORK = '0x2105';
const POIDH = '0x5555fa783936c260f77385b4e153b9725fef1719';
const NFT = '0x27e117cc9a8da363442e7bd0618939e3eeeacf6a';
const SMART = '0x63c0c19a282a1b52b07dd5a65b58948a07dae32b';
const CREATED = '0xd265c5d6a9224c4853317e9e3262b0605b45f0e87c8bfd17d020e54a87c439af';
const pins = new Map([
 [POIDH,'3fb4dc169d3cc6224dbf3b5e5edd04081d25bf2f3b150427b1bba59999843376'],
 [NFT,'eee415bf3540940213ac8cf01c67d673bfc3f461d70be0a2ca94257cded96472'],
 [SMART,'4353bc53e63ffaeeba7293af252a0bcef724a1c0419c5ed63298fa0788067d67']
]);
const sample='https://poidh.xyz/d/bafkreibk5inddzrd6obxrrc4jlih3icpdsoperai7w3a2upak72fhjkgkm';
const $=id=>document.getElementById(id);
const ensure=(ok,message='Unexpected contract response. Refresh before continuing.')=>{if(!ok)throw new Error(message)};
const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
const utf=s=>new TextEncoder().encode(s);
const short=x=>x.slice(0,7)+'...'+x.slice(-5);
const sleep=n=>new Promise(r=>setTimeout(r,n));
function node(tag,text='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
}
function link(text,url){
 const a=node('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function notice(text,warn=false){
 const el=$('status');el.textContent=text;el.className=warn?'warn':'';el.hidden=!text;
}
function fail(err){
 notice(err?.code===4001?'Request declined. Review the wallet activity before trying again.':
  err?.code?'The wallet could not complete this request. Check Base, gas and transaction history.':
  err.message||'Unable to continue.',true);
 $('status').scrollIntoView({block:'nearest'});
}
function button(label,fn,cls=''){
 const b=node('button',label,cls);
 b.onclick=async()=>{b.disabled=true;try{await fn()}catch(err){fail(err)}finally{b.disabled=false}};
 return b;
}
function line(...children){const el=node('div','','row');el.append(...children);return el}
function base32(bytes){
 let bits=0,n=0,out='';
 for(const b of bytes){
  n=(n<<8)|b;bits+=8;
  while(bits>=5){bits-=5;out+='abcdefghijklmnopqrstuvwxyz234567'[n>>>bits&31]}
 }
 return out+(bits?'abcdefghijklmnopqrstuvwxyz234567'[n<<(5-bits)&31]:'');
}
function eth(wei){
 const tail=String(wei%10n**18n).padStart(18,'0').replace(/0+$/,'');
 return String(wei/10n**18n)+(tail?'.'+tail:'')+' ETH';
}
function amount(s){
 ensure(typeof s==='string' && /^(0|[1-9]\d{0,6})(\.\d{1,18})?$/.test(s),'Invalid ETH amount.');
 const [whole,fraction='']=s.split('.');
 return BigInt(whole)*10n**18n+BigInt(fraction.padEnd(18,'0'));
}
async function importDraft(url){
 const match=/^https:\/\/poidh\.xyz\/d\/(bafkrei[a-z2-7]{52})\/?(?:[?#].*)?$/.exec(url);
 ensure(match,'Use a poidh.xyz/d/ link with a raw SHA-256 CID.');
 const cid=match[1];let bytes;
 for(const host of ['ipfs.filebase.io','dweb.link','ipfs.io']){
  try{
   const r=await fetch('https://'+host+'/ipfs/'+cid,{credentials:'omit',signal:AbortSignal.timeout(8500)});
   ensure(r.ok && Number(r.headers.get('Content-Length')||0)<100000);
   const raw=new Uint8Array(await r.arrayBuffer());ensure(raw.length<100000);
   const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
   ensure('b'+base32([1,85,18,32,...hash])===cid);
   bytes=raw;break;
  }catch{}
 }
 ensure(bytes,'Could not verify the draft. Check the link or retry when the IPFS gateways respond.');
 const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 ensure(d.type==='poidh-bounty-draft' && d.version===1 && d.chain==='base' && typeof d.isOpenBounty==='boolean','Only version 1 Base drafts are supported.');
 for(const v of [d.title,d.description]){
  ensure(typeof v==='string' && v.trim() && !/[\u0000-\u0008\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(v),'Empty or unsafe draft text.');
 }
 ensure(utf(d.title).length<=256 && utf(d.description).length<=16000,'This draft exceeds the size supported here.');
 const value=amount(d.amount);
 ensure(value>=10n**15n,'The draft is below the 0.001 ETH minimum.');
 return Object.freeze({value,title:d.title,description:d.description,open:d.isOpenBounty,cid});
}
// Only the two dynamic strings used by V3 creation need ABI encoding.
const word=v=>BigInt(v).toString(16).padStart(64,'0');
function pack(text){const b=utf(text);return word(b.length)+hex(b).padEnd(64*Math.ceil(b.length/32),'0')}
function createData(d){
 const a=pack(d.title);
 return (d.open?'0x8c1d93c5':'0xd4ea4227')+word(64)+word(64+a.length/2)+a+pack(d.description);
}
function getWord(data,n){
 const w=data.slice(n*64,n*64+64);ensure(/^[0-9a-f]{64}$/i.test(w));return BigInt('0x'+w);
}
const addr=(s,n)=>'0x'+word(getWord(s,n)).slice(24);
function stringAt(data,n){
 const i=Number(getWord(data,n))/32;ensure(Number.isSafeInteger(i));
 const size=Number(getWord(data,i));ensure(size<=65536 && (i+1)*64+2*size<=data.length);
 const s=data.slice((i+1)*64,(i+1)*64+2*size);
 return new TextDecoder().decode(Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16)));
}
function bounty(t){
 return {id:getWord(t,0),issuer:addr(t,1),title:stringAt(t,2),description:stringAt(t,3),value:getWord(t,4),winner:addr(t,5),claim:getWord(t,7)};
}
function claim(t){
 return {id:getWord(t,0),issuer:addr(t,1),bid:getWord(t,2),title:stringAt(t,4),description:stringAt(t,5),accepted:getWord(t,7)};
}
function page(data,decode){
 const s=data.slice(2);ensure(getWord(s,0)===32n && getWord(s,1)===10n);
 const rest=s.slice(128);
 return Array.from({length:10},(_,i)=>decode(rest.slice(2*Number(getWord(rest,i))))).filter(x=>BigInt(x.issuer)!==0n);
}
let wallet,account='',draft,revision=0,busy=false,pending,detected;
window.addEventListener('eip6963:announceProvider',e=>{if(e.detail.info?.rdns==='io.metamask') detected=e.detail.provider});
window.dispatchEvent(new Event('eip6963:requestProvider'));
const rpc=(method,...params)=>wallet.request({method,params});
const read=(data,to=POIDH)=>rpc('eth_call',{to,data},'latest');
const uint=async data=>BigInt(await read(data));
const one=async id=>bounty((await read('0xdc2f8744'+word(id))).slice(2));
const owner=async cid=>addr((await read('0x6352211e'+word(cid),NFT)).slice(2),0);
async function validate(who){
 ensure(await rpc('eth_chainId')===NETWORK,'Select Base in your wallet and reconnect.');
 ensure(/^0x[a-f0-9]{40}$/.test(who) && (await rpc('eth_accounts'))[0]?.toLowerCase()===who,'Account changed. Reconnect.');
 const code=await rpc('eth_getCode',who,'latest');
 ensure(code.toLowerCase()==='0xef0100'+SMART.slice(2),'Select an existing MetaMask EIP-7702 smart account on Base. This app cannot upgrade or delegate accounts.');
 await Promise.all([...pins].map(async ([address,pin])=>{
  const c=await rpc('eth_getCode',address,'latest');
  ensure(/^0x(?:[a-f0-9]{2})+$/i.test(c) && await digest(Uint8Array.from(c.slice(2).match(/../g),v=>parseInt(v,16)))===pin,'Contract code differs from the verified deployment. Actions disabled.');
 }));
 const receiver=await read('0x150b7a02'+word(POIDH)+word(NFT)+word(1)+word(128)+word(0),who);
 ensure(receiver.startsWith('0x150b7a02'),'The delegated receiver check failed.');
 ensure(await uint('0x2b270d31')===BigInt(NFT) && await uint('0xbf333f2c')===250n);
}
function clearAccount(){
 revision++;account='';pending=null;$('dialog').close();
 $('identity').hidden=true;$('connect').textContent='Connect wallet';
 $('mine').textContent='Connect your smart account to see its bounties.';$('focus').replaceChildren();renderDraft();
}
function changed(){clearAccount();notice('Wallet changed. Reconnect and verify the active account.',true)}
async function connect(){
 clearAccount();
 const next=detected||window.ethereum;
 ensure(next?.request,'Open Harbor in a browser with MetaMask. You can still preview drafts without a wallet.');
 if(wallet!==next){
  wallet=next;
  wallet.on?.('accountsChanged',changed);wallet.on?.('chainChanged',changed);wallet.on?.('disconnect',changed);
 }
 const who=(await rpc('eth_requestAccounts'))[0]?.toLowerCase();
 const rev=revision;await validate(who);ensure(rev===revision,'Account changed. Please reconnect.');
 account=who;$('identity').hidden=false;
 $('identity').textContent='Base / MetaMask 7702 / Receiver verified / '+account;
 $('connect').textContent=short(account);notice('');renderDraft();
 if(!$('portfolio').hidden)await list();
}
function renderDraft(){
 const el=$('review');el.replaceChildren();if(!draft)return;
 const d=draft;
 el.append(node('small','CID verified / Base / '+(d.open?'Open':'Solo')),node('h2',d.title),
  node('p',d.description,'copy'),node('p',d.open?'Others may contribute. Once someone else funds it, a vote is required.':'Only you fund this bounty and choose the winner.','hint'),
  node('p','Title and description go onchain. Album and draft metadata stay offchain.','hint'),
  line(node('h2',eth(d.value)),button(account?'Review funding':'Connect wallet',account?()=>ask({kind:'fund',d}):connect,'primary'),
  link('Original draft','https://poidh.xyz/d/'+d.cid)));
}
$('url').oninput=()=>{draft=null;renderDraft();notice('')};
async function loadDraft(){
 const url=$('url').value.trim();draft=null;renderDraft();notice('Fetching the draft and checking its content address...');
 $('load').disabled=true;
 try{
  const result=await importDraft(url);if($('url').value.trim()!==url)return;
  draft=result;notice('');renderDraft();$('review').scrollIntoView({block:'nearest'});
 }finally{$('load').disabled=false}
}
$('load').onclick=()=>loadDraft().catch(fail);
$('example').onclick=()=>{$('url').value=sample;$('load').click()};
$('connect').onclick=()=>connect().catch(fail);
function tab(show){
 $('launch').hidden=show;$('portfolio').hidden=!show;
 $('create').setAttribute('aria-pressed',String(!show));$('manage').setAttribute('aria-pressed',String(show));
}
$('create').onclick=()=>{tab(false);notice('')};
$('manage').onclick=()=>{tab(true);notice('');list().catch(fail)};
$('refresh').onclick=()=>list().catch(fail);

let viewId=0;
function pager(el,offset,count,go){
 const row=line();
 if(offset)row.append(button('Newer',()=>go(offset-10),'link'));
 if(count===10)row.append(button('Older',()=>go(offset+10),'link'));
 el.append(row);
}
async function list(offset=0){
 if(!account)return;
 const rev=revision,id=++viewId,el=$('mine');
 el.textContent='Reading Base...';$('focus').replaceChildren();
 const [data,credit]=await Promise.all([read('0x0e122a78'+word(account)+word(offset)),uint('0xf3f43703'+word(account))]);
 if(rev!==revision || id!==viewId)return;
 const rows=page(data,bounty);
 el.textContent=rows.length?'':offset?'End of list.':'No bounties yet.';
 if(credit)el.append(line(node('strong',eth(credit)+' available'),button('Withdraw',()=>ask({kind:'withdraw',credit}))));
 for(const b of rows)if(b.issuer===account)el.append(line(button('#'+b.id+' / '+b.title,()=>inspect(b.id),'link'),node('span',BigInt(b.winner)?'Closed':eth(b.value))));
 pager(el,offset,rows.length,list);
}
async function inspect(id,offset=0){
 const rev=revision,v=++viewId,el=$('focus'),k=word(id);
 el.textContent='Checking bounty...';
 const b=await one(id);
 ensure(rev===revision && b.issuer===account);
 const box=node('div');
 box.append(node('small','Bounty #'+id),node('h2',b.title),node('p',b.description,'copy'));
 if(b.winner===account)box.append(node('strong','Cancelled'));
 else if(BigInt(b.winner)){
  const holder=await owner(b.claim);
  box.append(node('p','Winner / '+b.winner),node('strong',holder===account?'NFT verified in your account':'Current NFT holder / '+holder),
   line(link('Inspect NFT #'+b.claim,'https://basescan.org/nft/'+NFT+'/'+b.claim)));
 }else{
  const [external,participants,tracker,candidate,data]=await Promise.all([
   uint('0xb04f5ebd'+k),read('0x6351accd'+k+word(0)+word(1)),read('0x10b385c2'+k),
   uint('0x383d6d43'+k),read('0xb03a50c7'+k+word(offset))]);
  const open=getWord(participants.slice(2),2)>0n,t=tracker.slice(2),end=getWord(t,2);
  box.append(node('p',eth(b.value)+' / '+(open?'Open':'Solo')));
  if(end){
   box.append(node('p','Vote on #'+candidate+' / Yes '+eth(getWord(t,0))+' / No '+eth(getWord(t,1))+' / Ends '+new Date(Number(end)*1000).toLocaleString()),
    button('Resolve vote',()=>ask({kind:'resolve',b,candidate})));
  }else box.append(button('Cancel bounty',()=>ask({kind:'cancel',b,open}),'link'));
  const rows=page(data,claim);
  box.append(node('h2',rows.length?'Claims':offset?'End of list.':'Waiting for claims'));
  for(const c of rows){
   ensure(c.bid===id);
   const item=node('article','','item');
   item.append(node('small','Claim #'+c.id),node('h3',c.title),node('p',c.description,'copy'),node('p',c.issuer,'hint'));
   const uri=node('p','','copy');
   item.append(line(button('Read proof URI',async()=>{
    const raw=stringAt((await read('0xc87b56dd'+word(c.id),NFT)).slice(2),0);
    uri.textContent=raw;
    if(raw.startsWith('https://')){
     const url=new URL(raw);
     if(!url.username && !url.password)uri.append(line(link('External proof / '+url.hostname,url.href)));
    }
   },'link'),link('NFT on Base','https://basescan.org/nft/'+NFT+'/'+c.id)),uri);
   if(!end)item.append(button(external?'Start vote':'Choose winner',()=>ask({kind:external?'vote':'award',b,c}),'primary'));
   box.append(item);
  }
  pager(box,offset,rows.length,n=>inspect(id,n));
 }
 if(v===viewId && rev===revision){el.replaceChildren(box);el.scrollIntoView({block:'start'})}
}
const titles={fund:'Fund bounty',award:'Confirm winner',vote:'Start vote',resolve:'Resolve vote',cancel:'Cancel bounty',withdraw:'Withdraw credit'};
function ask(a){
 ensure(account && !busy,'Finish the current request first.');
 const {kind,d,b,c,open,credit,candidate}=a;
 const el=$('summary');el.replaceChildren();$('action').textContent=titles[kind];
 const value=d?.value||0n;
 el.append(node('small','Base / '+eth(value)+' plus gas'),node('p','From '+account),node('p','To poidh V3 / '+POIDH));
 let data;
 if(d){
  ensure(d===draft);
  data=createData(d);
  el.append(node('strong',(d.open?'Open':'Solo')+' / '+d.title),node('p',d.description,'copy'),
    node('p','Send directly from this account. Decline any request for an upgrade, approval, batch or other destination.'));
 }else if(kind==='withdraw'){
  data='0x3ccfd60b';el.append(node('p','Claim all pending ETH here. Last checked balance '+eth(credit)));
 }else{
  el.append(node('strong','#'+b.id+' / '+b.title),node('p','Pool at last check / '+eth(b.value)));
  if(c){
   el.append(node('p','Claim #'+c.id+' / '+c.title),node('p','By '+c.issuer));
   data=(kind==='award'?'0x1d260f8e':'0x9e9251c8')+word(b.id)+word(c.id);
   el.append(node('p',kind==='vote'?'Your contribution votes yes. A successful vote awards the claim when resolved.':
    'Final decision. The winner receives '+eth(b.value-b.value*250n/10000n)+' in credit after the 2.5% fee. You receive NFT #'+c.id+'.'));
  }else if(kind==='resolve'){
   data='0x30f4ccac'+word(b.id);el.append(node('p','Apply the result for claim #'+candidate+'. If it passes, the winner receives credit after a 2.5% fee and you receive the NFT.'));
  }else{
   data=(open?'0xd496ec7a':'0xb1b4be97')+word(b.id);el.append(node('p','Close this bounty without a winner. Withdraw your refund separately.'));
  }
 }
 pending={...a,rev:revision,tx:{from:account,to:POIDH,data,value:'0x'+value.toString(16)}};
 $('dialog').showModal();$('dialog').scrollTop=0;
}
$('back').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{pending=null};
async function submit(a){
 const {tx,rev,b,kind,candidate}=a;
 const current=()=>ensure(rev===revision && tx.from===account,'Wallet changed. Check its history before continuing.');
 current();notice('Checking the contract and simulating...');
 await validate(tx.from);
 if(b){
  const fresh=await one(b.id);
  ensure(fresh.issuer===account && !BigInt(fresh.winner) && fresh.value===b.value,'Bounty changed. Refresh first.');
  if(kind==='resolve')ensure(await uint('0x383d6d43'+word(b.id))===candidate);
 }
 await rpc('eth_call',tx,'latest');
 const [gas,price,balance]=await Promise.all([rpc('eth_estimateGas',tx),rpc('eth_gasPrice'),rpc('eth_getBalance',tx.from,'latest')]);
 ensure(BigInt(balance)>=BigInt(tx.value)+BigInt(gas)*BigInt(price),'Insufficient ETH for value and estimated gas.');
 ensure(await rpc('eth_chainId')===NETWORK);current();
 notice('Confirm the destination, amount and network fee in your wallet.');
 let hash;
 try{hash=await rpc('eth_sendTransaction',{...tx,chainId:NETWORK})}
 catch(e){if(e.code===4001)throw e;throw new Error('No hash returned. Check wallet history before trying again.')}
 ensure(/^0x[0-9a-f]{64}$/i.test(hash),'Check your wallet for the transaction status before continuing.');
 const log=$('receipt');log.hidden=false;log.replaceChildren(link('Track on Base / '+short(hash),'https://basescan.org/tx/'+hash));
 notice('Waiting for confirmation. Do not send again.');
 let receipt;
 for(let i=0;i<60;i++){
  current();await sleep(1400);receipt=await rpc('eth_getTransactionReceipt',hash);if(receipt)break;
 }
 ensure(receipt,'Still unconfirmed. Follow the transaction link before taking further action.');
 ensure(receipt.status==='0x1','Transaction reverted. Check the explorer for details.');
 ensure(receipt.from.toLowerCase()===tx.from && receipt.to?.toLowerCase()===POIDH,'Unexpected sender or destination. Inspect the transaction.');
 let id=b?.id;
 if(kind==='fund'){
  const event=receipt.logs.find(l=>l.address.toLowerCase()===POIDH && l.topics[0]===CREATED && BigInt(l.topics[2])===BigInt(tx.from));
  ensure(event,'Missing creation event. Inspect the transaction before continuing.');
  id=BigInt(event.topics[1]);
  const fresh=await one(id);
  ensure(fresh.issuer===tx.from && fresh.title===a.d.title && fresh.description===a.d.description);
  draft=null;$('url').value='';renderDraft();
 }
 current();notice('Confirmed on Base.');log.append(node('strong',' / '+titles[kind]+' confirmed'));
 tab(true);await list();current();if(id!==undefined)await inspect(id);
}
$('send').onclick=async()=>{
 if(!pending || busy)return;
 const a=pending;busy=true;$('dialog').close();
 try{await submit(a)}catch(err){fail(err)}finally{busy=false}
};
