import { CompiledContract } from '@midnight-ntwrk/compact-js';
import { sampleSigningKey, ContractState } from '@midnight-ntwrk/compact-runtime';
import { Contract } from './managed/creditveil/contract/index.js';
import { creditVeilWitnesses } from '../../lib/witnesses';

let _contractModule: any = null;
let _compiledContract: any = null;
let _ledgerFn: any = null;

export async function getCompiledContract(zkPath?: string): Promise<any> {
  if (!_compiledContract) {
    if (!_contractModule) {
      _contractModule = await import('./managed/creditveil/contract/index.js');
    }
    // make() takes the Contract *constructor* (class), not an instance.
    // Witnesses are attached separately via withWitnesses — required here
    // because submitCreditProof calls the computeCreditScore witness during proving.
    let cc = CompiledContract.make('creditveil', _contractModule.Contract);
    cc = CompiledContract.withWitnesses(cc, creditVeilWitnesses as any);
    _compiledContract = cc;
  }
  return _compiledContract;
}

export async function getLedger(): Promise<any> {
  if (!_ledgerFn) {
    if (!_contractModule) {
      _contractModule = await import('./managed/creditveil/contract/index.js');
    }
    _ledgerFn = _contractModule.ledger;
  }
  return _ledgerFn;
}

export { Contract, sampleSigningKey, ContractState };