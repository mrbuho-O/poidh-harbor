"""Disposable Base fork only. No account imports or external transaction broadcasts."""
import subprocess,json,time,socket,contextlib,sys,os,shutil
from urllib.request import build_opener,Request,ProxyHandler,HTTPRedirectHandler
from eth_account import Account
from eth_abi import encode,decode
from eth_utils import keccak,to_checksum_address
from pathlib import Path
from tempfile import TemporaryDirectory
A='0x5555fa783936c260f77385b4e153b9725fef1719'
S='0x63c0c19a282a1b52b07dd5a65b58948a07dae32b'
N='0x27e117cc9a8da363442e7bd0618939e3eeeacf6a'
CHAIN=31337
class Direct(HTTPRedirectHandler):
 def redirect_request(self,*a):return None
http=build_opener(ProxyHandler({}),Direct())
def rpc(m,*args):
 body=json.dumps(dict(id=1,jsonrpc='2.0',method=m,params=args)).encode()
 with http.open(Request(local,body,{'Content-Type':'application/json'}),timeout=30) as r:d=json.load(r)
 if 'error' in d:raise RuntimeError('Local EVM rejected '+m)
 return d['result']
def call(name,*args):
 types=name.split('(')[1][:-1].split(',') if args else []
 return '0x'+(keccak(text=name)[:4]+encode(types,args)).hex()
def view(dest,name,*args):
 return rpc('eth_call',dict(to=dest,data=call(name,*args)),'latest')
def send(w,tx,delegate=False):
 if rpc('eth_chainId')!='0x7a69' or not rpc('web3_clientVersion').lower().startswith('anvil'):raise RuntimeError('Use a local fork')
 nonce=int(rpc('eth_getTransactionCount',w.address,'latest'),16)
 out=dict(type=2,chainId=CHAIN,nonce=nonce,to=to_checksum_address(tx['to']),gas=4000000,maxFeePerGas=10000000000,maxPriorityFeePerGas=1000000,data=tx.get('data','0x'),value=int(tx.get('value','0x0'),16))
 if delegate:
  auth=w.sign_authorization(dict(chainId=CHAIN,address=to_checksum_address(S),nonce=nonce+1))
  out.update(type=4,authorizationList=[auth])
 h=rpc('eth_sendRawTransaction','0x'+w.sign_transaction(out).raw_transaction.hex())
 for _ in range(60):
  r=rpc('eth_getTransactionReceipt',h)
  if r:break
  time.sleep(.25)
 if not r or r['status']!='0x1':raise RuntimeError('Local test failed')
 return h
@contextlib.contextmanager
def fork():
 global local
 with socket.socket() as s:
  s.bind(('127.0.0.1',0))
  port=s.getsockname()[1]
 local='http://127.0.0.1:'+str(port)
 exe=shutil.which('anvil')
 if not exe:raise RuntimeError('Install Anvil and add to PATH')
 with TemporaryDirectory() as cwd,subprocess.Popen([exe,'--host','127.0.0.1','--port',str(port),'--accounts','0','--quiet','--no-cors','--hardfork','prague','--chain-id',str(CHAIN),'--no-storage-caching','--fork-url','https://mainnet.base.org'],cwd=cwd,env={**os.environ,'HOME':cwd,'FOUNDRY_DIR':cwd},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as child:
  try:
   for _ in range(32):
    time.sleep(.5)
    if child.poll()!=None:raise RuntimeError('Anvil stopped')
    try:cid=rpc('eth_chainId')
    except OSError:continue
    assert cid=='0x7a69'
    break
   else:raise TimeoutError()
   block=int(rpc('eth_blockNumber'),16)
   issuer,artist=Account.create(),Account.create()
   for w in [issuer,artist]:rpc('anvil_setBalance',w.address,hex(10**19))
   send(issuer,dict(to=artist.address),True)
   assert rpc('eth_getCode',issuer.address,'latest')=='0xef0100'+S[2:]
   assert view(issuer.address,'onERC721Received(address,address,uint256,bytes)',A,N,1,b'').startswith('0x150b7a02')
   print('Base fork',block,'MetaMask delegation and ERC-721 receiver verified')
   yield issuer,artist
  finally:
   if child.poll()==None:child.terminate()
   child.wait(timeout=10)
def enter(w,bid):
 cid=int(view(A,'claimCounter()'),16)
 send(w,dict(to=A,data=call('createClaim(uint256,string,string,string)',bid,'Bayside','One view from the water','https://example.org/view.png')))
 return cid
def owner(cid):
 return '0x'+view(N,'ownerOf(uint256)',cid)[-40:]
if __name__=='__main__':
 with fork() as (w,a):
  bid=int(view(A,'bountyCounter()'),16)
  send(w,dict(to=A,value=hex(4*10**15),data=call('createOpenBounty(string,string)','Harbor test','A view of the bay')))
  cid=enter(a,bid)
  assert owner(cid)==A
  send(w,dict(to=A,data=call('acceptClaim(uint256,uint256)',bid,cid)))
  assert owner(cid)==w.address.lower()
  assert int(view(A,'pendingWithdrawals(address)',a.address),16)==3900000000000000
  assert rpc('eth_getCode',w.address,'latest')=='0xef0100'+S[2:]
  print('Created',bid,'and awarded claim',cid,'to',a.address)
  print('NFT delivered to delegated account',owner(cid))
