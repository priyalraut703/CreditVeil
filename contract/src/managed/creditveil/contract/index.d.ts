import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
  computeCreditScore(context: __compactRuntime.WitnessContext<Ledger, PS>,
                     monthlyIncome_0: bigint,
                     outstandingDebt_0: bigint,
                     defaultsCount_0: bigint,
                     repaymentHistoryLength_0: bigint): [PS, bigint];
}

export type ImpureCircuits<PS> = {
  submitCreditProof(context: __compactRuntime.CircuitContext<PS>,
                    credentialId_0: Uint8Array,
                    monthlyIncome_0: bigint,
                    outstandingDebt_0: bigint,
                    defaultsCount_0: bigint,
                    repaymentHistoryLength_0: bigint,
                    _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
  requestLoan(context: __compactRuntime.CircuitContext<PS>,
              amount_0: bigint,
              userAddress_0: { bytes: Uint8Array },
              score_0: bigint,
              _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
}

export type ProvableCircuits<PS> = {
  submitCreditProof(context: __compactRuntime.CircuitContext<PS>,
                    credentialId_0: Uint8Array,
                    monthlyIncome_0: bigint,
                    outstandingDebt_0: bigint,
                    defaultsCount_0: bigint,
                    repaymentHistoryLength_0: bigint,
                    _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
  requestLoan(context: __compactRuntime.CircuitContext<PS>,
              amount_0: bigint,
              userAddress_0: { bytes: Uint8Array },
              score_0: bigint,
              _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
}

export type PureCircuits = {
}

export type Circuits<PS> = {
  submitCreditProof(context: __compactRuntime.CircuitContext<PS>,
                    credentialId_0: Uint8Array,
                    monthlyIncome_0: bigint,
                    outstandingDebt_0: bigint,
                    defaultsCount_0: bigint,
                    repaymentHistoryLength_0: bigint,
                    _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
  requestLoan(context: __compactRuntime.CircuitContext<PS>,
              amount_0: bigint,
              userAddress_0: { bytes: Uint8Array },
              score_0: bigint,
              _secret_0: Uint8Array): __compactRuntime.CircuitResults<PS, []>;
}

export type Ledger = {
  readonly poolLiquidity: bigint;
  creditCommitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
  nullifiers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
}

export type ContractReferenceLocations = any;

export declare const contractReferenceLocations : ContractReferenceLocations;

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>,
               initialLiquidity_0: bigint): __compactRuntime.ConstructorResult<PS>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
