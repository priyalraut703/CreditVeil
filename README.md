# CreditVeil — Zero-Knowledge Undercollateralized Lending DApp

A privacy-preserving credit-scoring lending pool on **Midnight Network** — borrowers prove their income, debt, and repayment history clear a lending threshold entirely inside a zero-knowledge circuit, and only the pass/fail commitment ever touches the chain.

## Architecture

### Smart Contract (`contract/src/creditveil.compact`)

| Circuit | Who | What it does |
|---|---|---|
| `constructor` | Deployer | Initializes the pool with starting liquidity |
| `submitCreditProof` | Borrower | Computes a private credit score via the `computeCreditScore` witness, asserts `score >= 600` and `defaults == 0`, records a nullifier and a commitment |
| `requestLoan` | Borrower | Re-derives and checks the commitment against the original proof, checks pool liquidity, sends unshielded NIGHT to the borrower |

### Privacy Model

| Phase | On-chain data | Private? |
|---|---|---|
| Submit proof | Nullifier + commitment hash in `creditCommitments` | Income, debt, defaults, repayment history **hidden** |
| Threshold check | `score >= 600 && defaults == 0` | Enforced **inside** the ZK circuit, never disclosed |
| Request loan | Loan amount, borrower address, updated `poolLiquidity` | Score and secret **hidden** — only re-verified against the stored commitment |
| Fund transfer | `sendUnshielded` to borrower | **No — privacy boundary** |

A nullifier derived from the credential ID and the borrower's secret key blocks the same statement from being reused across multiple proofs.

## Prerequisites

- **Node.js 22+** & npm
- **1AM Wallet** (browser extension) — install from [1am.xyz](https://1am.xyz)
- **Docker** — for running the local Midnight devnet
- **Compact compiler** (for contract development):

```
curl --proto '=https' --tlsv1.2 -sSf \
  https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
source $HOME/.local/bin/env
```

## Quick Start

### 1. Start the local Midnight network

Docker Compose files at the project root (`standalone.yml` + `standalone.env`) run a local Midnight devnet with a node, indexer, and proof server.

```
docker compose -f standalone.yml up -d
docker compose -f standalone.yml ps    # verify all 3 containers are healthy
```

| Service | Port | URL |
|---|---|---|
| Node | `9944` | `http://127.0.0.1:9944` |
| Indexer | `8088` | `http://127.0.0.1:8088/api/v4/graphql` |
| Proof Server | `6300` | `http://127.0.0.1:6300` |

### 2. Configure the 1AM wallet

Open the 1AM browser extension, go to network settings, and select **Undeployed**. The wallet will route to the local services above.

### 3. Fund your wallet with NIGHT tokens

The `fund/` CLI pulls tokens from the genesis mint and distributes NIGHT to test wallets. Run it in a separate terminal:

```
npm run fund
```

Choose option **[2] Fund accounts by public key** and paste your wallet's Bech32 unshielded address. You can find this in the 1AM extension under your account details. The CLI will send **50,000 NIGHT** to that address.

For DUST (transaction fees), open the 1AM extension and generate DUST from the wallet's built-in DUST registration — no CLI needed.

> **Alternative:** Choose option **[1]** to fund from an `accounts.json` file (mnemonic-based, funds + registers DUST automatically). Useful for scripted testing.

### 4. Install and build the dApp

```
npm install
npm run compact      # compile Compact contract
npm run sync:assets  # copy ZK proving assets to public/
npm run dev          # start dev server
```

Open <http://localhost:3000/creditveil> with the 1AM wallet installed.

### Stopping the local network

```
docker compose -f standalone.yml down
```

## Usage

Before starting, make sure the local devnet is running and you have funded your wallet with NIGHT via `npm run fund` (option 2 — paste your wallet's Bech32 address). Generate DUST from the 1AM extension directly.

**Deploy flow:**

1. Connect wallet → set initial pool liquidity (NIGHT) → deploy
2. Share the contract address with borrowers, or keep testing with the same session

**Borrower flow:**

1. Connect wallet → paste or use the freshly deployed contract address
2. Fill in the mock bank statement — monthly income, outstanding debt, defaults, repayment history (months)
3. Submit credit proof — the ZK circuit privately checks the score and defaults, then commits a hash on-chain
4. Compare collateral terms — a normal DeFi pool (150%) versus CreditVeil (105–110%, based on score)
5. Request an undercollateralized loan — the contract re-verifies the commitment and sends NIGHT directly to your address

Borrower secrets are stored in `localStorage` per contract address. Use the same browser to manage the same borrower identity.

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Sync assets + production build |
| `npm run compact` | Re-compile Compact contract |
| `npm run sync:assets` | Copy ZK assets to `public/zk/` |
| `npm run fund` | Start fund CLI (interactive) |
| `npm run fund -- --fund-config <path>` | Fund accounts non-interactively |

## Project Structure

```
├── contract/src/
│   ├── creditveil.compact               # Compact smart contract
│   └── index.ts                         # Compiled contract wrapper + exports
├── fund/
│   ├── src/
│   │   ├── index.ts                     # CLI entry point + interactive menu
│   │   ├── config.ts                    # Undeployed network endpoints
│   │   ├── funding.ts                   # NIGHT transfer + DUST registration
│   │   ├── wallet.ts                    # Wallet build, sync, balance display
│   │   ├── network.ts                   # Docker compose orchestration
│   │   └── logger.ts                    # Pino logger setup
│   ├── accounts.example.json            # Example test account mnemonics
│   ├── package.json                     # CLI dependencies
│   └── tsconfig.json
├── lib/
│   ├── midnight.ts                      # Wallet session, providers, indexer polling
│   ├── creditveil.ts                    # Deploy, submitCreditProof, requestLoan, state decoding
│   ├── witnesses.ts                     # computeCreditScore — private scoring logic
│   ├── address.ts                       # Bech32 → UserAddress bytes
│   └── isomorphic-ws-fix.mjs            # WebSocket polyfill for Next.js
├── app/
│   ├── layout.tsx
│   ├── page.tsx                         # Landing page
│   └── creditveil/
│       ├── page.tsx                     # Server shell
│       └── CreditVeilClient.tsx         # Statement form, proof, comparison, loan UI
├── public/zk/creditveil/                # ZK proving & verification keys
├── standalone.yml                       # Docker Compose: local Midnight devnet
├── standalone.env                       # Indexer environment variables
└── scripts/sync-zk-assets.mjs
```

## Target Network

**Undeployed** (local devnet) — hardcoded in `app/creditveil/CreditVeilClient.tsx`. Make sure the local Docker network is running (see [Quick Start](#quick-start)).