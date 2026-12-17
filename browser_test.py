"""Test the UI against the disposable fork with a narrow EIP-1193 bridge."""
from fork import *
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,functools
docs=Path(__file__).parent/'docs'
class Silent(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
def bridge(method,params):
 if method in ('eth_requestAccounts','eth_accounts'):return [w.address]
 if method=='eth_sendTransaction':
  tx,=params
  assert tx['chainId']=='0x7a69' and tx['from']==w.address.lower() and tx['to']==A
  assert int(tx['value'],16)=={'0x8c1d93c5':4*10**15,'0x1d260f8e':0,'0x9e9251c8':0,'0x30f4ccac':0,'0xd496ec7a':0,'0x3ccfd60b':0}[tx['data'][:10]]
  return send(w,tx)
 if method not in ('eth_chainId','eth_call','eth_getCode','eth_estimateGas','eth_gasPrice','eth_getBalance','eth_getTransactionReceipt'):raise ValueError()
 return rpc(method,*params)
with fork() as (w,a),sync_playwright() as pw,ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Silent,directory=str(docs))) as srv:
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 b=pw.chromium.launch(channel='chrome',headless=True)
 page=b.new_page(viewport={'width':390,'height':844})
 page.set_default_timeout(25000)
 page.on('pageerror',lambda e: print(str(e)[:200]))
 page.on('console',lambda m:print(m.text[:150]) if m.type=='error' else None)
 page.expose_function('testRpc',bridge)
 page.add_init_script('window.ethereum={request:({method,params=[]})=>window.testRpc(method,params),on(){}}')
 base='http://127.0.0.1:'+str(srv.server_port)+'/'
 page.route(base+'app.js',lambda route:route.fulfill(content_type='application/javascript',body=(docs/'app.js').read_text().replace("const NETWORK = '0x2105'","const NETWORK = '0x7a69'")))
 page.goto(base)
 def wait(s):
  page.locator(s+',#status.warn').first.wait_for()
  if page.locator('#status.warn').count():raise RuntimeError(page.inner_text('#status')[:200])
 def click(s):
  wait(s)
  page.locator(s).first.click()
 def confirm():
  click('#send')
  for _ in range(160):
   page.wait_for_timeout(200)
   if not page.evaluate("busy"):break
  if page.locator('#status.warn').count():raise RuntimeError(page.inner_text('#status')[:200])
 def fits():assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 bid=int(view(A,'bountyCounter()'),16)
 click('#example')
 wait('#review h2')
 fits()
 click('#connect')
 wait('#identity')
 click('#review .primary')
 confirm()
 print('Created',bid,page.inner_text('#focus')[-70:])
 cid=enter(a,bid)
 assert owner(cid)==A
 click('#refresh')
 click('#mine button.link')
 click('#focus .primary')
 fits()
 confirm()
 assert owner(cid)==w.address.lower()
 assert int(view(A,'pendingWithdrawals(address)',a.address),16)==3900000000000000
 assert 'NFT verified' in page.inner_text('#focus')
 fits()
 print('Claim',cid,'NFT verified in connected wallet, payout credit verified')
 def fund():
  bid=int(view(A,'bountyCounter()'),16)
  click('#create')
  click('#example')
  click('#review .primary')
  confirm()
  return bid
 bid=fund()
 other=Account.create()
 rpc('anvil_setBalance',other.address,hex(10**18))
 send(other,dict(to=A,value=hex(2*10**15),data=call('joinOpenBounty(uint256)',bid)))
 cid=enter(a,bid)
 click('#refresh')
 click('#mine button.link')
 click('#focus .primary')
 assert page.inner_text('#action')=='Start vote'
 confirm()
 rpc('evm_increaseTime',60*86400)
 rpc('evm_mine')
 click('#focus button')
 assert page.inner_text('#action')=='Resolve vote'
 confirm()
 assert owner(cid)==w.address.lower() and 'NFT verified' in page.inner_text('#focus')
 print('Contributor vote passed, NFT delivered')
 bid=fund()
 click('#focus button')
 assert page.inner_text('#action')=='Cancel bounty'
 confirm()
 assert int(view(A,'pendingWithdrawals(address)',w.address),16)==4*10**15
 click('#mine button')
 assert page.inner_text('#action')=='Withdraw credit'
 confirm()
 assert int(view(A,'pendingWithdrawals(address)',w.address),16)==0
 print('Cancel and withdraw verified')
 b.close()
 srv.shutdown()

