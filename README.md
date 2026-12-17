# Harbor

[Launch Harbor](https://mrbuho-o.github.io/poidh-harbor/) | [poidh bounty 1608](https://poidh.xyz/base/bounty/1608) | [Example draft](https://poidh.xyz/d/bafkreibk5inddzrd6obxrrc4jlih3icpdsoperai7w3a2upak72fhjkgkm)

Fund a poidh draft and collect the winning NFT at one address. Harbor supports an **existing MetaMask EIP-7702 smart account on Base** with ETH for the bounty and gas. Select that account and Base in MetaMask. You can try the example without connecting.

![Harbor, a sailboat passing a lighthouse](docs/cover.png)

## How to use it

1. Paste a Base draft from [Ideas](https://poidh.xyz/ideas). Compare the title, public description, mode and exact ETH amount. The example is a real draft. Signing on the hosted site spends real ETH.
2. Connect and check the full account address. Open **Review funding**. Confirm only a direct call to the poidh V3 address below, with the displayed value and an acceptable network fee.
3. In **My bounties**, refresh and select the bounty. Read claims and inspect their proof before choosing. Anyone can submit links. Treat every external site as untrusted.
4. Choose a winner, or start a vote if another wallet has ever contributed. Starting a vote casts the issuer's weight in favor. After the deadline, use **Resolve vote**. A successful award credits the winner after poidh's 2.5% fee. Harbor reads the NFT owner from Base. You can reopen a closed bounty to check ownership later.
5. For a cancellation, withdraw your refund separately. **Withdraw** pulls your entire poidh credit to the connected account.

## Why this works

The [Base V3 contract](https://basescan.org/address/0x5555fa783936c260f77385b4e153b9725fef1719#code) checks `msg.sender == tx.origin` at creation. A direct transaction from an [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) account meets that condition and keeps the smart account's delegated code active. This matters when another contract calls the same address. Harbor verifies that the address responds correctly to an ERC-721 receiver probe. V3 itself transfers the chosen NFT from escrow to the issuer with transferFrom. No forwarding step is needed.

| Base deployment | Address |
| --- | --- |
| poidh V3 | `0x5555fa783936c260f77385b4e153b9725fef1719` |
| Claim NFT | `0x27e117cc9a8da363442e7bd0618939e3eeeacf6a` |
| [MetaMask delegation target](https://github.com/MetaMask/delegation-framework/blob/main/documents/Deployments.md) | `0x63c0c19a282a1b52b07dd5a65b58948a07dae32b` |

The static page uses EIP-6963 discovery with an injected provider fallback. It checks chain 8453, the active address, the EIP-7702 code designator and SHA-256 digests of the three deployed bytecodes. It reads V3 directly, encodes the two draft strings as UTF-8 ABI data and simulates each action before requesting a wallet transaction. Funding uses createOpenBounty or createSoloBounty. A receipt and BountyCreated event identify the new bounty. Claim selection uses acceptClaim or submitClaimForVote followed by resolveVote. After settlement the page compares ownerOf(claimId) with the connected address.

No backend, application fee, account creation, new delegation, helper signer, module, allowance, relay or session key. Harbor only requests account access and individual transactions. Decline any other prompt. See [MetaMask's smart account guide](https://support.metamask.io/configure/accounts/what-is-a-smart-account/).

## Reproduce the lifecycle without spending funds

Serve the site with `python -m http.server 8000 --bind 127.0.0.1 --directory docs`. Visit http://127.0.0.1:8000 for a draft preview. This manual preview still targets Base mainnet. For disposable transactions use the separate tests below.

Use Python 3.13 in a fresh virtual environment, Chrome and [Anvil](https://getfoundry.sh/anvil/) on PATH. Tested with Anvil 1.7.1. Run from the repository root with assertions enabled.

```sh
python -m pip install eth-account==0.13.7 eth-abi==6.0.0 playwright==1.56.0
python fork.py
python browser_test.py
```

The first test starts a temporary loopback fork of Base on chain 31337. It funds throwaway addresses locally, signs a local type 4 delegation to the deployed MetaMask implementation and checks the ERC-721 receiver. It funds a bounty by direct transaction, enters a separate artist's claim, checks escrow, accepts the claim and verifies both the NFT owner and the artist's credit.

The browser test serves the app to a fresh Chrome context at phone width. It substitutes chain 31337 in memory and injects a test provider restricted to the fork. The real draft, deployed contract code, UI, calldata, event decoding and ownership checks all run. It requires public Base RPC and IPFS access. A slow or rate-limited upstream can interrupt a run.

**Observed browser run, Base block 71482147, local fork only**

- The example loaded as an open bounty worth 0.004 ETH. The smart account funded local bounty 623. The page showed it under My bounties.
- A second wallet created local claim 5439. The NFT belonged to V3 until the issuer chose that claim. The page showed "NFT verified in your account". Independent reads confirmed the delegated address owned the NFT and the artist had 0.0039 ETH pending.
- A third wallet added 0.002 ETH to a second bounty. The issuer started a vote. After advancing local time the issuer resolved it and received the second NFT.
- Cancelling a third bounty credited 0.004 ETH. Withdrawing cleared that balance.

The IDs are local to that fork and vary with the tip. These tests exercise a real delegation with an emulated wallet transport. They do not test MetaMask's confirmation screens or broadcast a mainnet bounty.

## Limits and safety

- Use a wallet that sends direct transactions and pays gas in ETH. Relayed creation, sponsored batches, Safe, other delegation targets and ordinary accounts are outside this version. Existing wallet permissions still apply. The owner controls any future delegation changes.
- Harbor checks raw CIDv1 SHA-256 bytes for version 1 Base drafts. Gateway operators can see the requested CID and your IP address. A content match does not establish who wrote a draft. The title and description go onchain. Album and other draft metadata stay offchain.
- The implementation trusts your browser, site delivery, the injected wallet and its RPC responses. Contract code checks depend on those responses. This project has no independent audit. A simulation cannot guarantee execution or finality. Check transaction history and confirmations before repeating any request.
- Claim text and URIs are untrusted. Images never load automatically. Use the proof URI or explorer link to review evidence. Contributors use poidh for their own votes and refunds. Harbor covers the issuer side.

MIT license.
