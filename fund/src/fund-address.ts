import 'dotenv/config';
import { StandaloneConfig } from './config.js';
import { createLogger } from './logger.js';
import { buildWalletFromHexSeed } from './wallet.js';
import { MidnightBech32m, UnshieldedAddress } from '@midnight-ntwrk/wallet-sdk';
import { nativeToken } from '@midnight-ntwrk/midnight-js-protocol/ledger';

const GENESIS_MINT_WALLET_SEED = '0000000000000000000000000000000000000000000000000000000000000001';
const NIGHT_AMOUNT = 50_000n * 10n ** 6n;

async function transferNight(masterWallet: any, receiverAddress: any, amount: bigint) {
  const ttl = new Date(Date.now() + 30 * 60 * 1000);
  const recipe = await masterWallet.wallet.transferTransaction(
    [{
      type: 'unshielded',
      outputs: [{
        type: nativeToken().raw,
        receiverAddress,
        amount,
      }],
    }],
    {
      shieldedSecretKeys: masterWallet.shieldedSecretKeys,
      dustSecretKey: masterWallet.dustSecretKey,
    },
    { ttl },
  );

  const signed = await masterWallet.wallet.signRecipe(
    recipe,
    (payload: any) => masterWallet.unshieldedKeystore.signData(payload),
  );

  const finalized = await masterWallet.wallet.finalizeRecipe(signed);
  return await masterWallet.wallet.submitTransaction(finalized);
}

async function main() {
  const addressStr = process.argv[2];
  if (!addressStr) {
    console.error('Please provide a Bech32 unshielded address as an argument.');
    process.exit(1);
  }

  const config = new StandaloneConfig();
  const logger = await createLogger(config.logDir);

  console.log(`Initializing master wallet to fund ${addressStr}...`);
  const masterWallet = await buildWalletFromHexSeed(config, GENESIS_MINT_WALLET_SEED);

  const parsed = MidnightBech32m.parse(addressStr);
  const unshieldedAddress = UnshieldedAddress.codec.decode(config.networkId as any, parsed);

  console.log(`Transferring 50,000 NIGHT token...`);
  const txId = await transferNight(masterWallet, unshieldedAddress, NIGHT_AMOUNT);
  console.log(`Transfer submitted successfully! Tx ID: ${txId}`);
  process.exit(0);
}

main().catch(console.error);
