import type { Witnesses } from '../contract/src/managed/creditveil/contract/index.js';

export const creditVeilWitnesses: Witnesses<any> = {
  computeCreditScore: (
    context,
    monthlyIncome,
    outstandingDebt,
    defaultsCount,
    repaymentHistoryLength,
  ) => {
    let score = 300; // Base FICO-like score

    // 1. Debt-to-income factor
    if (monthlyIncome > 0n) {
      const dtiPct = (outstandingDebt * 100n) / monthlyIncome;
      if (dtiPct <= 10n) {
        score += 200;
      } else if (dtiPct <= 30n) {
        score += 150;
      } else if (dtiPct <= 50n) {
        score += 100;
      } else if (dtiPct <= 100n) {
        score += 50;
      }
    }

    // 2. Defaults factor
    if (defaultsCount === 0n) {
      score += 200;
    } else if (defaultsCount === 1n) {
      score += 50;
    }

    // 3. Length of repayment history (months)
    if (repaymentHistoryLength >= 24n) {
      score += 100;
    } else if (repaymentHistoryLength >= 12n) {
      score += 60;
    } else if (repaymentHistoryLength >= 6n) {
      score += 30;
    }

    // Constrain score to standard credit score range [300, 850]
    if (score > 850) {
      score = 850;
    }
    if (score < 300) {
      score = 300;
    }

    console.log(`[ZK Witness] Private Inputs -> Income: ${monthlyIncome}, Debt: ${outstandingDebt}, Defaults: ${defaultsCount}, Months: ${repaymentHistoryLength}`);
    console.log(`[ZK Witness] Calculated credit rating score: ${score}`);

    return [context.privateState, BigInt(score)];
  },
};
