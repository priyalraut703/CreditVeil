'use client';

import { useEffect, useState } from 'react';
import { detectWallet, createConnectedSession, type ConnectedSession } from '@/lib/midnight';
import {
  ZK_PATH,
  deployCreditPool,
  submitCreditProof,
  requestLoan,
  fetchCreditVeilState,
  userAddressFromSession,
  generateCredentialId,
  generateBorrowerSecret,
  saveBorrowerSecret,
  loadBorrowerSecret,
  estimateCreditScore,
  collateralRatioForScore,
  NORMAL_DEFI_COLLATERAL_RATIO,
} from '@/lib/creditveil';

type PoolState = {
  poolLiquidityNight: number;
  creditCommitmentsCount: number;
  nullifiersCount: number;
};

export default function CreditVeilClient() {
  const [session, setSession] = useState<ConnectedSession | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [contractAddress, setContractAddress] = useState('');
  const [initialLiquidity, setInitialLiquidity] = useState(10000);
  const [pool, setPool] = useState<PoolState | null>(null);
  const [status, setStatus] = useState<string>('');

  const [monthlyIncome, setMonthlyIncome] = useState(50000);
  const [outstandingDebt, setOutstandingDebt] = useState(5000);
  const [defaultsCount, setDefaultsCount] = useState(0);
  const [repaymentMonths, setRepaymentMonths] = useState(18);
  const [loanAmount, setLoanAmount] = useState(100);

  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [localScore, setLocalScore] = useState<number | null>(null);

  const previewScore = estimateCreditScore(monthlyIncome, outstandingDebt, defaultsCount, repaymentMonths);
  const previewRatio = collateralRatioForScore(previewScore);
  const passesThreshold = previewScore >= 600 && defaultsCount === 0;

  async function connectWallet() {
    setConnecting(true);
    setStatus('Reaching for the 1AM wallet…');
    try {
      const wallet = await detectWallet();
      if (!wallet) {
        setStatus('No 1AM wallet found. Install the extension and reload.');
        return;
      }
      const api = await wallet.connect('undeployed');
      const s = await createConnectedSession(api, ZK_PATH);
      setSession(s);
      setStatus('Wallet linked.');
    } catch (e: any) {
      setStatus(`Wallet connection refused: ${e.message}`);
    } finally {
      setConnecting(false);
    }
  }

  async function handleDeploy() {
    if (!session) return;
    setStatus('Opening the pool on-chain…');
    try {
      const addr = await deployCreditPool(session, initialLiquidity);
      setContractAddress(addr);
      setStatus(`Pool opened at ${addr}`);
    } catch (e: any) {
      setStatus(`Deploy failed: ${e.message}`);
    }
  }

  async function handleSubmitProof() {
    if (!session || !contractAddress) return;
    setSubmittingProof(true);
    setStatus('Computing the proof — your statement stays on this device…');
    try {
      let secret = loadBorrowerSecret(contractAddress);
      if (!secret) {
        secret = generateBorrowerSecret();
        saveBorrowerSecret(contractAddress, secret);
      }
      const credentialId = generateCredentialId();
      await submitCreditProof(
        session,
        contractAddress,
        credentialId,
        monthlyIncome,
        outstandingDebt,
        defaultsCount,
        repaymentMonths,
        secret,
      );
      setLocalScore(previewScore);
      setProofSubmitted(true);
      setStatus('Proof accepted on-chain. The pool sees a pass — nothing else.');
      await refreshPool();
    } catch (e: any) {
      setStatus(`Proof rejected: ${e.message}`);
    } finally {
      setSubmittingProof(false);
    }
  }

  async function handleRequestLoan() {
    if (!session || !contractAddress || localScore === null) return;
    setStatus('Drawing down the loan…');
    try {
      const secret = loadBorrowerSecret(contractAddress);
      if (!secret) throw new Error('No borrower key on file — file your statement first.');
      const userAddress = userAddressFromSession(session);
      await requestLoan(session, contractAddress, loanAmount, userAddress, localScore, secret);
      setStatus(`${loanAmount} NIGHT sent to your address.`);
      await refreshPool();
    } catch (e: any) {
      setStatus(`Loan request failed: ${e.message}`);
    }
  }

  async function refreshPool() {
    if (!session || !contractAddress) return;
    try {
      const state = await fetchCreditVeilState(session.config.indexerUri, contractAddress);
      setPool(state);
    } catch {
      // not indexed yet
    }
  }

  useEffect(() => {
    if (!contractAddress || !session) return;
    refreshPool();
    const id = setInterval(refreshPool, 4000);
    return () => clearInterval(id);
  }, [contractAddress, session]);

  return (
    <div className="cv-root">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600&display=swap');

        .cv-root {
          --ink: #0b0e13;
          --ink-2: #11151c;
          --paper: #f1ecde;
          --paper-dim: #d9d2bd;
          --verified: #2b8a68;
          --verified-dim: #1d5f48;
          --seal: #c39a3c;
          --seal-dim: #96762c;
          --redact: #17191f;
          --text: #e9e6dd;
          --muted: #93968f;
          --danger: #b5493a;
          --line: rgba(233, 230, 221, 0.12);
          background: radial-gradient(ellipse 1200px 600px at 50% -10%, #161b23, var(--ink) 60%);
          color: var(--text);
          min-height: 100vh;
          font-family: 'Inter', -apple-system, sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        .cv-serif { font-family: 'Fraunces', Georgia, serif; }
        .cv-mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; }

        .cv-shell {
          max-width: 980px;
          margin: 0 auto;
          padding: 48px 24px 96px;
        }

        .cv-nav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 64px;
        }
        .cv-mark {
          font-family: 'Fraunces', serif;
          font-weight: 600;
          letter-spacing: 0.06em;
          font-size: 15px;
        }
        .cv-mark span { color: var(--seal); }
        .cv-nav-pill {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.04em;
          color: var(--muted);
          border: 1px solid var(--line);
          padding: 6px 12px;
        }

        /* Hero */
        .cv-hero {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          gap: 56px;
          align-items: center;
          margin-bottom: 88px;
        }
        @media (max-width: 800px) {
          .cv-hero { grid-template-columns: 1fr; }
        }
        .cv-eyebrow {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: var(--seal);
          margin-bottom: 18px;
        }
        .cv-h1 {
          font-family: 'Fraunces', serif;
          font-size: clamp(34px, 5vw, 52px);
          line-height: 1.05;
          font-weight: 600;
          letter-spacing: -0.01em;
          margin-bottom: 20px;
        }
        .cv-h1 em {
          font-style: italic;
          color: var(--verified);
        }
        .cv-sub {
          color: var(--muted);
          font-size: 16px;
          line-height: 1.65;
          max-width: 46ch;
          margin-bottom: 28px;
        }

        /* Document mockup */
        .cv-doc {
          position: relative;
          background: var(--paper);
          color: #23201a;
          padding: 28px 26px 24px;
          clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%);
          box-shadow: 0 30px 60px -20px rgba(0,0,0,0.55);
        }
        .cv-doc-head {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 10px;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: #6b6455;
          border-bottom: 1px solid #c9c1ab;
          padding-bottom: 10px;
          margin-bottom: 14px;
        }
        .cv-doc-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 7px 0;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
        }
        .cv-doc-row .label { color: #6b6455; }
        .cv-redacted {
          height: 11px;
          background: var(--redact);
          border-radius: 1px;
        }
        .cv-doc-row .cv-redacted { width: 92px; }
        .cv-doc-clean { color: #23201a; font-weight: 600; }
        .cv-stamp {
          position: absolute;
          right: 22px;
          bottom: 30px;
          border: 2.5px solid var(--verified-dim);
          color: var(--verified-dim);
          padding: 7px 14px;
          transform: rotate(-9deg);
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.12em;
          border-radius: 3px;
          opacity: 0.88;
        }

        /* Buttons */
        .cv-btn {
          font-family: 'Inter', sans-serif;
          font-size: 14px;
          font-weight: 600;
          padding: 13px 22px;
          border: none;
          cursor: pointer;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
          transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .cv-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .cv-btn:not(:disabled):active { transform: translateY(1px); }
        .cv-btn-primary { background: var(--paper); color: #17191f; }
        .cv-btn-primary:not(:disabled):hover { background: #fff; }
        .cv-btn-verify { background: var(--verified); color: #eafff4; }
        .cv-btn-verify:not(:disabled):hover { background: #33a17b; }
        .cv-btn-ghost {
          background: transparent;
          color: var(--text);
          border: 1px solid var(--line);
        }
        .cv-btn-ghost:not(:disabled):hover { border-color: var(--text); }

        /* Entries (sections) */
        .cv-entry { margin-bottom: 64px; }
        .cv-entry-head {
          display: flex;
          align-items: baseline;
          gap: 14px;
          margin-bottom: 20px;
          border-bottom: 1px solid var(--line);
          padding-bottom: 14px;
        }
        .cv-entry-num {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          color: var(--seal);
          letter-spacing: 0.05em;
        }
        .cv-entry-title {
          font-family: 'Fraunces', serif;
          font-size: 22px;
          font-weight: 600;
        }
        .cv-entry-note {
          margin-left: auto;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          color: var(--muted);
        }

        .cv-card {
          background: var(--ink-2);
          border: 1px solid var(--line);
          padding: 26px;
        }

        /* Fields with redaction tab */
        .cv-field {
          position: relative;
          padding-left: 16px;
          margin-bottom: 18px;
        }
        .cv-field-tab {
          position: absolute;
          left: 0;
          top: 4px;
          bottom: 4px;
          width: 4px;
          background: var(--redact);
          transition: background 0.25s ease, transform 0.25s ease;
        }
        .cv-field:focus-within .cv-field-tab {
          background: var(--seal);
        }
        .cv-field label {
          display: block;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--muted);
          margin-bottom: 8px;
        }
        .cv-field input {
          width: 100%;
          background: var(--ink);
          border: 1px solid var(--line);
          color: var(--text);
          padding: 11px 12px;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 14px;
        }
        .cv-field input:focus {
          outline: none;
          border-color: var(--seal);
        }
        .cv-fields-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px 24px;
        }
        @media (max-width: 640px) {
          .cv-fields-grid { grid-template-columns: 1fr; }
        }
        .cv-privacy-note {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 20px;
        }

        .cv-verdict {
          padding: 14px 16px;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 13px;
          margin-bottom: 20px;
          border-left: 3px solid var(--verified);
          background: rgba(43, 138, 104, 0.08);
          color: #bfe9d6;
        }
        .cv-verdict.fail {
          border-left-color: var(--danger);
          background: rgba(181, 73, 58, 0.08);
          color: #f0c3ba;
        }

        /* Compare */
        .cv-compare-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0;
          border: 1px solid var(--line);
        }
        @media (max-width: 640px) {
          .cv-compare-grid { grid-template-columns: 1fr; }
        }
        .cv-compare-col {
          padding: 26px;
          position: relative;
        }
        .cv-compare-col + .cv-compare-col {
          border-left: 1px solid var(--line);
        }
        @media (max-width: 640px) {
          .cv-compare-col + .cv-compare-col {
            border-left: none;
            border-top: 1px solid var(--line);
          }
        }
        .cv-compare-col.featured { background: rgba(43, 138, 104, 0.06); }
        .cv-compare-label {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted);
          margin-bottom: 14px;
        }
        .cv-compare-col.featured .cv-compare-label { color: var(--verified); }
        .cv-compare-amount {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 38px;
          font-weight: 500;
          line-height: 1;
          margin-bottom: 8px;
        }
        .cv-compare-ratio {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          color: var(--muted);
        }

        .cv-badge-row {
          display: flex;
          gap: 10px;
          margin-top: 22px;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
        }
        .cv-badge {
          border: 1px solid var(--verified-dim);
          color: #bfe9d6;
          padding: 6px 12px;
        }

        .cv-pool-strip {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 1px;
          background: var(--line);
          border: 1px solid var(--line);
          margin-bottom: 16px;
        }
        .cv-pool-cell {
          background: var(--ink-2);
          padding: 16px 18px;
        }
        .cv-pool-cell .k {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 10px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted);
          margin-bottom: 6px;
        }
        .cv-pool-cell .v {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 18px;
        }

        .cv-status-log {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          color: var(--muted);
          border-top: 1px solid var(--line);
          padding-top: 20px;
          margin-top: 40px;
        }
        .cv-status-log::before {
          content: '> ';
          color: var(--seal);
        }

        .cv-connected {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 12px;
          color: var(--verified);
        }

        @media (prefers-reduced-motion: reduce) {
          .cv-btn, .cv-field-tab { transition: none !important; }
        }
      `}</style>

      <div className="cv-shell">
        <nav className="cv-nav">
          <div className="cv-mark">CREDIT<span>VEIL</span></div>
          <div className="cv-nav-pill">MIDNIGHT · UNDEPLOYED NET</div>
        </nav>

        <section className="cv-hero">
          <div>
            <div className="cv-eyebrow">Zero-knowledge lending</div>
            <h1 className="cv-h1">
              Prove the number.
              <br />
              <em>Redact the statement.</em>
            </h1>
            <p className="cv-sub">
              CreditVeil checks your income, debt, and repayment record inside a zero-knowledge
              circuit. The lending pool only ever learns pass or fail — never the statement
              itself.
            </p>
            {!session ? (
              <button className="cv-btn cv-btn-primary" onClick={connectWallet} disabled={connecting}>
                {connecting ? 'Connecting…' : 'Connect 1AM Wallet'}
              </button>
            ) : (
              <div className="cv-connected">● Linked — {session.unshieldedAddress.slice(0, 22)}…</div>
            )}
          </div>

          <div className="cv-doc">
            <div className="cv-doc-head">Bank Statement — Local Only</div>
            <div className="cv-doc-row">
              <span className="label">Monthly income</span>
              <span className="cv-redacted" />
            </div>
            <div className="cv-doc-row">
              <span className="label">Outstanding debt</span>
              <span className="cv-redacted" style={{ width: 60 }} />
            </div>
            <div className="cv-doc-row">
              <span className="label">Defaults</span>
              <span className="cv-doc-clean">0</span>
            </div>
            <div className="cv-doc-row">
              <span className="label">History (months)</span>
              <span className="cv-doc-clean">18</span>
            </div>
            <div className="cv-stamp">ZK · VERIFIED</div>
          </div>
        </section>

        {session && !contractAddress && (
          <section className="cv-entry">
            <div className="cv-entry-head">
              <span className="cv-entry-num">01</span>
              <span className="cv-entry-title">Open the pool</span>
            </div>
            <div className="cv-card">
              <div className="cv-fields-grid">
                <div className="cv-field">
                  <div className="cv-field-tab" />
                  <label>Initial liquidity (NIGHT)</label>
                  <input
                    type="number"
                    value={initialLiquidity}
                    onChange={(e) => setInitialLiquidity(Number(e.target.value))}
                  />
                </div>
                <div className="cv-field">
                  <div className="cv-field-tab" />
                  <label>Or use an existing pool</label>
                  <input placeholder="paste contract address" onChange={(e) => setContractAddress(e.target.value)} />
                </div>
              </div>
              <button className="cv-btn cv-btn-primary" onClick={handleDeploy}>
                Deploy Pool
              </button>
            </div>
          </section>
        )}

        {session && contractAddress && (
          <>
            <section className="cv-entry">
              <div className="cv-entry-head">
                <span className="cv-entry-num">—</span>
                <span className="cv-entry-title" style={{ fontSize: 16 }}>
                  {contractAddress.slice(0, 26)}…
                </span>
                <span className="cv-entry-note">live pool</span>
              </div>
              <div className="cv-pool-strip">
                <div className="cv-pool-cell">
                  <div className="k">Liquidity</div>
                  <div className="v">{pool ? `${pool.poolLiquidityNight} NIGHT` : '—'}</div>
                </div>
                <div className="cv-pool-cell">
                  <div className="k">Verified borrowers</div>
                  <div className="v">{pool ? pool.creditCommitmentsCount : '—'}</div>
                </div>
                <div className="cv-pool-cell">
                  <div className="k">Nullifiers spent</div>
                  <div className="v">{pool ? pool.nullifiersCount : '—'}</div>
                </div>
              </div>
            </section>

            <section className="cv-entry">
              <div className="cv-entry-head">
                <span className="cv-entry-num">02</span>
                <span className="cv-entry-title">File your statement</span>
              </div>
              <div className="cv-card">
                <p className="cv-privacy-note">
                  These figures are hashed inside the proof. They are never sent to the pool,
                  the indexer, or anyone watching the chain.
                </p>
                <div className="cv-fields-grid">
                  <div className="cv-field">
                    <div className="cv-field-tab" />
                    <label>Monthly income</label>
                    <input
                      type="number"
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    />
                  </div>
                  <div className="cv-field">
                    <div className="cv-field-tab" />
                    <label>Outstanding debt</label>
                    <input
                      type="number"
                      value={outstandingDebt}
                      onChange={(e) => setOutstandingDebt(Number(e.target.value))}
                    />
                  </div>
                  <div className="cv-field">
                    <div className="cv-field-tab" />
                    <label>Defaults on record</label>
                    <input
                      type="number"
                      value={defaultsCount}
                      onChange={(e) => setDefaultsCount(Number(e.target.value))}
                    />
                  </div>
                  <div className="cv-field">
                    <div className="cv-field-tab" />
                    <label>Repayment history (months)</label>
                    <input
                      type="number"
                      value={repaymentMonths}
                      onChange={(e) => setRepaymentMonths(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className={`cv-verdict ${passesThreshold ? '' : 'fail'}`}>
                  private score {previewScore} —{' '}
                  {passesThreshold ? 'clears the 600 / zero-default line' : 'falls short of the on-chain threshold'}
                </div>

                <button
                  className="cv-btn cv-btn-verify"
                  onClick={handleSubmitProof}
                  disabled={!passesThreshold || submittingProof}
                >
                  {submittingProof ? 'Proving…' : 'Submit Credit Proof'}
                </button>
              </div>
            </section>

            <section className="cv-entry">
              <div className="cv-entry-head">
                <span className="cv-entry-num">03</span>
                <span className="cv-entry-title">Compare terms</span>
              </div>
              <div className="cv-card">
                <div className="cv-field" style={{ maxWidth: 220 }}>
                  <div className="cv-field-tab" />
                  <label>Loan amount (NIGHT)</label>
                  <input
                    type="number"
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                  />
                </div>

                <div className="cv-compare-grid">
                  <div className="cv-compare-col">
                    <div className="cv-compare-label">Normal DeFi pool</div>
                    <div className="cv-compare-amount">
                      {Math.round((loanAmount * NORMAL_DEFI_COLLATERAL_RATIO) / 100)}
                    </div>
                    <div className="cv-compare-ratio">NIGHT collateral · {NORMAL_DEFI_COLLATERAL_RATIO}%</div>
                  </div>
                  <div className="cv-compare-col featured">
                    <div className="cv-compare-label">CreditVeil</div>
                    <div className="cv-compare-amount">
                      {proofSubmitted ? Math.round((loanAmount * previewRatio) / 100) : '—'}
                    </div>
                    <div className="cv-compare-ratio">
                      {proofSubmitted ? `NIGHT collateral · ${previewRatio}%` : 'file a statement first'}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 22 }}>
                  <button
                    className="cv-btn cv-btn-primary"
                    onClick={handleRequestLoan}
                    disabled={!proofSubmitted}
                  >
                    Request Undercollateralized Loan
                  </button>
                </div>

                {proofSubmitted && (
                  <div className="cv-badge-row">
                    <span className="cv-badge">Privacy preserved</span>
                    <span className="cv-badge">Trust established</span>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {status && <div className="cv-status-log">{status}</div>}
      </div>
    </div>
  );
}