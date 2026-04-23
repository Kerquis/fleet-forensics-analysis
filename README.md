# fleet-forensics-analysis

> On-chain investigation of an industrial-scale address-poisoning operation on Ethereum mainnet.
> Starting from a single suspicious transaction, this tool reconstructs the attacker's
> full operational infrastructure: funder chain, worker fleet, and spam-batcher contract.

## Why I built this

After a few days of studying sybil analytics in crypto, I decided to analyze a random address on Etherscan and noticed something unusual - the gas price (gwei) was consistently low and fixed, outside typical priority ranges.

After investigating the sending wallet, I discovered that it had processed over **35,000 transactions in just 12 days**, which immediately stood out as abnormal behavior.

At that point, I realized that practical, hands-on investigation would be far more valuable than theory alone. I built this project as a case study to explore and analyze what appears to be coordinated phishing activity on-chain, focusing on wallet relationships, transaction patterns, and basic clustering heuristics.

This project is a **pet project** created for learning purposes. It is not a production-ready forensic tool and has limitations and rough edges. I plan to refine and improve it as I gain more experience in blockchain analytics and on-chain investigations.

Thanks for taking the time to check out this project.

## What is address poisoning?

Address poisoning is one of the most common crypto scams in 2024–2026. Attackers send
dust-value transactions (typically $0.001–$0.01) from addresses that visually resemble
the victim's frequent counterparties, "poisoning" their transaction history. When the
victim later copies an address from history, they may copy the attacker's lookalike
and lose funds.

Industrial operations run **thousands of such transactions per day** across a fleet
of vanity-prefixed EOAs, coordinated by a shared batcher contract.

## What this project does

Given a single suspicious transaction hash, this tool:

1. **Profiles the worker EOA** — balance, nonce, age, activity level
2. **Traces the funder** — who provides gas for the worker
3. **Analyzes the batcher contract** — the core spam infrastructure
4. **Discovers the full fleet** — all EOAs calling the batcher
5. **Detects vanity patterns** — shared prefixes indicating single operator
6. **Estimates operation scale** — total potential victims

## Case study: 0xbad* operation

Initial clue: a single transaction with a microscopic USDC transfer (~$0.002) to
a junk recipient address. The sender: `0xbad000006db10503589262b55d09bb7b3c5e1472`
— an EOA with 35,000+ transactions.

### Findings

| Actor | Address | Role |
|-------|---------|------|
| Worker | `0xbad000006db10503...` | Signs batcher calls |
| Funder | `0xbad000045c8f45f53...` | Gas replenishment hub |
| Batcher | `0xbbbbb048b1a85ca22...` | Custom spam contract (778 bytes) |

**Key observations:**
- 50+ worker EOAs share the `0xbad0000*` vanity prefix (deliberate branding)
- Batcher contract uses **selector collision**: its entry function has
  selector `0xa9059cbb`, identical to `transfer(address,uint256)`. Block explorers
  auto-decode calls as "Transfer", masking the real batch-spam behavior.
- 778-byte contract size suggests hand-optimized Yul/assembly — professional work
- `maxPriorityFeePerGas: 0` across all worker txs — no urgency, custom signing script
- Conservative estimate: **millions of poisoning transactions** across the operation's lifetime

## Setup

Requires Node.js 20+ and an Alchemy / Etherscan API key.

```bash
git clone https://github.com/Kerquis/fleet-forensics-analysis.git
cd fleet-forensics-analysis
npm install
cp .env.example .env
# edit .env with your keys
npm start
```

## Output example

```
╔══════════════════════════════════════════════════════╗
║   Address Poisoning Fleet Forensics                  ║
║   Target: 0xbad* operation (Ethereum mainnet)        ║
╚══════════════════════════════════════════════════════╝

[1/2] Profiling known infrastructure actors...

=== Profile of 0xbad000006db10503589262b55d09bb7b3c5e1472 ===
Balance:          2.3871644 ETH
Nonce:            35212
Type:             EOA
⚠️  High-volume EOA: 35212 txs on a bare address — likely automated bot
First tx:         0xe59149ab...
                  at 2026-04-11 12:32:23
Last tx:          0x6d952923...
                  at 2026-04-23 18:53:23
Active for:       12 days

...

=== Fleet Discovery: 0xbbbbb048b1a85ca221058c45525095b6a68bbbbb ===
Scanned transactions: 10000
Unique callers:       47
Common prefix:        0xbad0* (vanity pattern — single operator)

Top 10 most active callers:
  0xbad000006db1...  calls=287  first=2026-04-11 12:32:23
  0xbad000009a2f...  calls=251  first=2026-04-12 08:14:11
  ...
```

## Architecture

```
src/
├── utils.js            Etherscan API wrapper + helpers
├── analyzer.js         Per-address profiling (balance, nonce, classification)
├── fleet-discovery.js  Set-based discovery of contract callers
└── report.js           Human-readable output formatting
main.js                 Orchestration entry point
```

Single responsibility per module. All RPC / API calls parallelized via `Promise.all`
where independent.

## Forensic methodology

This investigation follows a four-step pattern common in on-chain forensics:

1. **Start with one confirmed artifact** (suspicious tx hash)
2. **Expand the graph** — trace funders and callers to find connected actors
3. **Identify infrastructure** — distinguish one-off actors from reusable components
4. **Characterize the operator** — look for fingerprints: vanity prefixes, gas patterns,
   selector collisions, contract size, deployment method

Patterns observed here (hub-and-spoke funder, vanity branding, ABI-collision batcher)
are recurring motifs across multiple known poisoning operations and can be used to
detect new variants.

## Limitations

- **Depth of funder tracing** is capped at the first hop. Full tracing usually
  terminates at a CEX deposit or a mixer (Tornado Cash, Railgun), beyond which
  on-chain forensics requires legal cooperation.
- **Victim extraction** requires decoding the batcher's custom ABI, which is not
  included in this tool. Extending with a batcher-specific decoder is a natural next step.
- **10,000-tx Etherscan limit per query** means very active contracts may require
  paginated scanning for complete fleet discovery.

## Further reading

- [Chainalysis Crypto Crime Report](https://www.chainalysis.com/crypto-crime-report/)
- [LayerZero Sybil Report](https://medium.com/layerzero-official/11-05-24-sybil-report-93e7225f5f67)
- [Hop Protocol Sybil Analysis](https://github.com/hop-protocol/hop-airdrop)

## License

MIT

## Disclaimer

This tool is for research and education only. All addresses analyzed are public
on the Ethereum blockchain. No private information is disclosed.
