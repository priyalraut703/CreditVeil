import { createUnprovenDeployTx, submitCallTxAsync, submitTxAsync } from '@midnight-ntwrk/midnight-js-contracts';
import { getCompiledContract, getLedger, sampleSigningKey, ContractState } from '../contract/src/index';
import type { ConnectedSession } from './midnight';
import { fromHex, toHex, pollForState } from './midnight';
import { bech32ToUserAddress } from './address';

const PRIVATE_STATE_ID = 'PrivateCreditVeilState';
export const ZK_PATH = '/zk/creditveil';

let _compiledContract: any = null;
async function makeCompiledContract() {
  if (!_compiledContract) {
    _compiledContract = await getCompiledContract(ZK_PATH);
  }
  return _compiledContract;
}

function sizeOf(value: unknown): number {
  if (value && typeof value === 'object' && 'size' in value) {
    const size = (value as { size: unknown }).size;
    if (typeof size === 'function') return Number((size as () => number)());
    if (typeof size === 'number') return size;
  }
  return 0;
}

// --- Deploy ---
export async function deployCreditPool(
  session: ConnectedSession,
  initialLiquidityNight: number,
): Promise<string> {
  const initialLiquidityStars = Math.round(initialLiquidityNight * 1_000_000);
  const cc = await makeCompiledContract();
  const deployTxData = await (createUnprovenDeployTx as any)(
    {
      zkConfigProvider: session.providers.zkConfigProvider,
      walletProvider: session.providers.walletProvider,
    },
    {
      compiledContract: cc,
      args: [BigInt(initialLiquidityStars)],
      privateStateId: PRIVATE_STATE_ID,
      initialPrivateState: {},
      signingKey: sampleSigningKey(),
    },
  );

  const contractAddress = deployTxData.public.contractAddress;
  await (submitTxAsync as any)(session.providers, { unprovenTx: deployTxData.private.unprovenTx });
  await session.providers.privateStateProvider.setContractAddress(contractAddress);
  await session.providers.privateStateProvider.set(PRIVATE_STATE_ID, {});
  await session.providers.privateStateProvider.setSigningKey(
    contractAddress,
    deployTxData.private.signingKey,
  );
  return contractAddress;
}

async function call(
  session: ConnectedSession,
  contractAddress: string,
  circuitId: string,
  args: unknown[],
) {
  const cc = await makeCompiledContract();
  await (submitCallTxAsync as any)(session.providers, {
    compiledContract: cc,
    contractAddress,
    circuitId,
    args,
    privateStateId: PRIVATE_STATE_ID,
  });
}

// --- Circuit calls ---
export const submitCreditProof = (
  session: ConnectedSession,
  contractAddress: string,
  credentialId: Uint8Array,
  monthlyIncome: number,
  outstandingDebt: number,
  defaultsCount: number,
  repaymentHistoryLength: number,
  secret: Uint8Array,
) =>
  call(session, contractAddress, 'submitCreditProof', [
    credentialId,
    BigInt(Math.round(monthlyIncome)),
    BigInt(Math.round(outstandingDebt)),
    BigInt(defaultsCount),
    BigInt(repaymentHistoryLength),
    secret,
  ]);

export const requestLoan = (
  session: ConnectedSession,
  contractAddress: string,
  amountNight: number,
  userAddress: { bytes: Uint8Array },
  score: number,
  secret: Uint8Array,
) =>
  call(session, contractAddress, 'requestLoan', [
    BigInt(Math.round(amountNight * 1_000_000)),
    userAddress,
    BigInt(score),
    secret,
  ]);

// --- State decoding ---
export async function decodeCreditVeilState(stateHex: string) {
  const contractState = ContractState.deserialize(fromHex(stateHex));
  const ledger = await getLedger();
  const l = ledger(contractState.data) as any;
  return {
    poolLiquidityNight: Number(l.poolLiquidity) / 1_000_000,
    creditCommitmentsCount: sizeOf(l.creditCommitments),
    nullifiersCount: sizeOf(l.nullifiers),
  };
}

export async function fetchCreditVeilState(queryUrl: string, contractAddress: string) {
  const hex = await pollForState(queryUrl, contractAddress);
  return decodeCreditVeilState(hex);
}

export function userAddressFromSession(session: ConnectedSession) {
  return bech32ToUserAddress(session.unshieldedAddress, session.config.networkId);
}

// --- Credential / secret helpers ---
export function generateCredentialId(): Uint8Array {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return b;
}

export function generateBorrowerSecret(): Uint8Array {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return b;
}

export function saveBorrowerSecret(contractAddress: string, secret: Uint8Array) {
  localStorage.setItem(`creditveil:secret:${contractAddress}`, toHex(secret));
}

export function loadBorrowerSecret(contractAddress: string): Uint8Array | null {
  const hex = localStorage.getItem(`creditveil:secret:${contractAddress}`);
  return hex ? fromHex(hex) : null;
}

// Mirrors the witness formula in lib/witnesses.ts exactly. The real score
// is computed privately inside the proof (computeCreditScore witness) and
// never touches the chain — only its commitment does. The UI needs to know
// the *same* value locally so it can pass it back into requestLoan later
// (requestLoan re-derives the commitment from score + secret to verify it
// matches what was proven in submitCreditProof).
export function estimateCreditScore(
  monthlyIncome: number,
  outstandingDebt: number,
  defaultsCount: number,
  repaymentHistoryLength: number,
): number {
  let score = 300;

  if (monthlyIncome > 0) {
    const dtiPct = (outstandingDebt * 100) / monthlyIncome;
    if (dtiPct <= 10) score += 200;
    else if (dtiPct <= 30) score += 150;
    else if (dtiPct <= 50) score += 100;
    else if (dtiPct <= 100) score += 50;
  }

  if (defaultsCount === 0) score += 200;
  else if (defaultsCount === 1) score += 50;

  if (repaymentHistoryLength >= 24) score += 100;
  else if (repaymentHistoryLength >= 12) score += 60;
  else if (repaymentHistoryLength >= 6) score += 30;

  return Math.max(300, Math.min(850, score));
}

// Collateral ratio CreditVeil offers once a score is verified on-chain
// (contract already enforces score >= 600 and defaultsCount == 0).
export function collateralRatioForScore(score: number): number {
  if (score >= 750) return 105;
  if (score >= 700) return 108;
  return 110;
}

export const NORMAL_DEFI_COLLATERAL_RATIO = 150;