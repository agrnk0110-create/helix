/* Awake Helix · 统一涡轮 —— 网页版
 * 纯前端：只调用 window.ethereum 与公开 RPC，不保存任何私钥。
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 常量                                                               */
  /* ------------------------------------------------------------------ */

  const CHAIN_ID = 6714;
  const CHAIN_HEX = '0x1a3a';
  const CHAIN_NAME = 'Anubis Chain';
  const RPC_URLS = ['https://rpc2.anubispace.org', 'https://rpc.anubispace.org'];
  const SCAN = 'https://anubisscan.io';
  const API = 'https://awakehelix.io/api/v1';
  const GENESIS = 1790524800;

  const ADDR = {
    DAI: '0x83fd06F0846d9D90B3016bF670Efe2E0B11cDe14',
    AILGNS: '0x256EdB652db43E721EC6A12B6b51b6967D3bb8cB',
    VAULT: '0x3DEea5f638cA0dFb03A0873CF4c0b90BA50E1aA2',
    TURBINE: '0xE884A336550a4482Ca6A17A3F93aa30Ed4eD9BaD',
    LP: '0xf0e9eC153F68bfa2Fc8C76165db2b80579DCB217',
    POWER: '0x9E68F61E2615cc1D2C4a2D0026bFc1EBFdf68C1b',
    VE: '0x52D7f7745D4Ba3dE6C3A0B503815878aeE7eDf14',
    CLOCK: '0x6C5352E15A8327C3F44898FE220100Edc2989C58',
    GAUGE: '0x5DDC8a13eaBda89593BEB885aB8b2afda26a3587',
    // awakehelix.io/#/swap 用的 HELIX Router（AILGNS→DAI 卖出的同一本合约）
    ROUTER: '0x0527935979d10685B8571Fa02A8DEDbd6f3024E3',
    // 官网「全部领取」里另外三类奖励（2026-12-24 补）
    FEE: '0x7088e192b9b7f41A07bB3f79378e13454D8a80D5',
    INC: '0x1a5007A65610b1b55c0d78626B0B7FE1c590FEEC',
    LFEO: '0xA4e362201f74A9ea4f227B941026Ce6C9397C196',
  };

  // Gauge LP 排放的三个池（index.js 里的 AILGNS_*_PAIR）。领取走 GaugeLpManager.claim(pair)，
  // 链上核实：AiLGNS 直接从 GLM 转到用户钱包（不进 Turbine）。
  const GAUGE_POOLS = [
    { pair: '0xc5029d6e80D2FDCE321B2b51010E9Ce3b1eDf1a2', name: 'AiLGNS/LGNS' },
    { pair: '0xbfAaE809C1803eC4ae73A506309b3036c48D65A8', name: 'AiLGNS/gLGNS' },
    { pair: '0x39BA6313F3C59CaC5611b8CF308D084551E9D60F', name: 'AiLGNS/A' },
  ];

  const ABI = {
    vault: [
      'function pendingOf(address) view returns (uint256)',
      'function usableCreditsOf(address) view returns (uint256)',
      'function creditedCumulative(address) view returns (uint256)',
      'function currentRoot() view returns (uint256 day, bytes32 root)',
      'function claimStatic(uint256 amount) returns (uint256 claimed)',
      'function claimDynamic(uint256 amount) returns (uint256 claimed)',
      'function claimDynamicWithRoot(uint256 cumulativeAmount, bytes32[] proof, uint256 amount) returns (uint256 claimed)',
    ],
    turbine: [
      'function quote(uint256 amount) view returns (uint256 daiForBuy, uint256 fee, uint256 total)',
      'function feeBps() view returns (uint256)',
      'function lockSeconds() view returns (uint256)',
      'function claimedBalance(address) view returns (uint256)',
      'function claimableOf(address) view returns (uint256)',
      'function locksOf(address) view returns (uint256[])',
      'function lockOf(uint256) view returns (address owner, uint256 amount, uint256 unlockAt, bool claimed)',
      'function activate(uint256 amount, uint256 maxDaiIn, uint256 deadline) returns (uint256 lockId)',
      'function claimUnlocked(uint256[] ids)',
    ],
    lp: ['function pendingOf(address) view returns (uint256)', 'function claim() returns (uint256)'],
    power: [
      'function totalPowerOf(address) view returns (uint256)',
      'function activePowerOf(address) view returns (uint256)',
      'function pendingPowerOf(address) view returns (uint256)',
    ],
    gauge: [
      'function pendingRewardOf(address pair, address user) view returns (uint256)',
      'function lpOf(address pair, address user) view returns (uint256)',
      'function totalUserS(address pair) view returns (uint256)',
      'function claim(address pair)',
    ],
    fee: [
      'function assetCount() view returns (uint256)',
      'function assetAt(uint256) view returns (address)',
      'function claimableOf(address user, uint256 epoch, address asset) view returns (uint256)',
      'function claimableFor(address user, uint256 epoch, address pair, address asset) view returns (uint256)',
      'function claim(uint256[] epochs)',
      'function claimFor(uint256[] epochs, address[] pairs)',
    ],
    inc: [
      'function assetCount() view returns (uint256)',
      'function assetAt(uint256) view returns (address)',
      'function claimableOf(address user, uint256 epoch, address pair, address asset) view returns (uint256)',
      'function claim(uint256[] epochs, address[] pairs)',
    ],
    lfeo: [
      'function lfeosOf(address) view returns (uint256[])',
      'function lfeoOf(uint256 id) view returns (address owner, address pair, uint256 sAmount, uint256 capUsd, uint256 realizedUsd, uint256 claimed, uint8 status, uint256 openedDay)',
      'function claimableOf(uint256 id) view returns (uint256)',
      'function claim(uint256 id)',
    ],
    clock: ['function currentEpoch() view returns (uint256)', 'function minLockEpochs() view returns (uint256)', 'function maxLockEpochs() view returns (uint256)'],
    ve: [
      'function positionsOf(address) view returns (uint256[])',
      'function positions(uint256 id) view returns (address owner, uint8 kind, uint256 principal, uint256 startEpoch, uint256 lockEpochs, uint256 claimedPrincipal, bool closed)',
      'function claimableOf(uint256 id) view returns (uint256)',
      'function remainingPrincipalOf(uint256 id) view returns (uint256)',
      'function claimUnlocked(uint256 id)',
    ],
    erc20: [
      'function balanceOf(address) view returns (uint256)',
      'function allowance(address,address) view returns (uint256)',
      'function approve(address,uint256) returns (bool)',
    ],
    router: [
      'function quoteExactIn(address tokenIn, address tokenOut, uint256 amountIn) view returns (uint256 amountOut)',
      'function quoteExactOut(address tokenIn, address tokenOut, uint256 amountOut) view returns (uint256 amountIn)',
      'function swapExactIn(address tokenIn, address tokenOut, uint256 amountIn, uint256 minAmountOut, address to, uint256 deadline) returns (uint256 amountOut)',
    ],
  };

  const DEFAULTS = { slippageBps: 100, maxActivate: '', deadlineSec: 300, autoAt: '00:10', auto: false };
  const KEY_CFG = 'helix.web.cfg';
  const KEY_RUN = 'helix.web.lastRun';
  const KEY_SNAP = 'helix.web.snap';

  /* ------------------------------------------------------------------ */
  /* 工具                                                               */
  /* ------------------------------------------------------------------ */

  const $ = (s) => document.querySelector(s);
  const eth = () => window.ethereum;

  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '—');
  const fmt = (v, d = 4) => {
    try {
      const n = Number(ethers.formatUnits(v, 18));
      if (!Number.isFinite(n)) return '—';
      return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    } catch { return '—'; }
  };
  const fmtDay = (sec) => new Date(sec * 1000).toLocaleString('zh-CN', { hour12: false });

  function shortErr(e) {
    if (!e) return '未知错误';
    const m = (e.shortMessage || e.reason || e.message || String(e)).toString();
    if (/user rejected|User denied/i.test(m)) return '你在钱包里取消了';
    return m.slice(0, 110);
  }

  // 本地配置可能被同源脚本/旧版本写坏：读入时按上限夹紧，避免滑点被放大成超大授权
  function loadCfg() {
    const c = { ...DEFAULTS };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY_CFG) || '{}') || {};
      const slip = Number(raw.slippageBps);
      if (Number.isFinite(slip)) c.slippageBps = Math.min(300, Math.max(0, Math.round(slip)));
      const dl = Number(raw.deadlineSec);
      if (Number.isFinite(dl)) c.deadlineSec = Math.min(1800, Math.max(60, Math.round(dl)));
      if (typeof raw.maxActivate === 'string' && /^\d{0,18}(\.\d{1,18})?$/.test(raw.maxActivate.trim())) c.maxActivate = raw.maxActivate.trim();
      if (typeof raw.autoAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.autoAt)) c.autoAt = raw.autoAt;
      c.auto = raw.auto === true;
    } catch (_) {}
    return c;
  }
  const cfg = loadCfg();
  function saveCfg() { try { localStorage.setItem(KEY_CFG, JSON.stringify(cfg)); } catch {} }

  const VERSION = '0.9.3';
  const BUILD = '2026-12-24';

  // 上次快照：冷启动时先把上一次的数字灰字显示出来，不再白屏等链上
  const SNAP_KEYS = ['staticAmount', 'dynamicAmount', 'dynamicGross', 'lpAmount', 'total', 'grossTotal',
    'daiBal', 'allowance', 'walletAilgns', 'h', 'feeBps', 'lockSeconds', 'unlockable', 'lockedAmount'];
  function saveSnap(pre) {
    if (!pre || !pre.account) return;
    try {
      const o = { account: pre.account, day: pre.day, at: Date.now(), quote: {} };
      SNAP_KEYS.forEach((k) => { o[k] = String(pre[k] || 0n); });
      ['buy', 'fee', 'total'].forEach((k) => { o.quote[k] = String((pre.quote && pre.quote[k]) || 0n); });
      o.quoteIsEstimate = !!pre.quoteIsEstimate;
      o.power = { total: String(pre.power.total), active: String(pre.power.active), pending: String(pre.power.pending), decayed: String(pre.power.decayed) };
      o.epoch = pre.epoch;
      o.ve = {
        count: pre.ve.count, principal: String(pre.ve.principal), remaining: String(pre.ve.remaining),
        released: String(pre.ve.released), claimable: String(pre.ve.claimable), perEpoch: String(pre.ve.perEpoch),
        lastEpochEnd: pre.ve.lastEpochEnd,
        // ids 里有 BigInt，存成字符串，否则 JSON.stringify 直接抛
        ids: (pre.ve.ids || []).map((x) => ({
          id: String(x.id), principal: String(x.principal), claimable: String(x.claimable),
          remaining: String(x.remaining), lockEpochs: x.lockEpochs, startEpoch: x.startEpoch,
        })),
      };
      o.lockCount = pre.lockCount; o.lockedCount = pre.lockedCount; o.nextUnlock = pre.nextUnlock;
      o.unlockIds = (pre.unlockIds || []).map(String);
      o.locks = (pre.locks || []).map((l) => ({ id: String(l.id), amount: String(l.amount), unlockAt: l.unlockAt, claimed: !!l.claimed }));
      o.notes = pre.notes || [];
      o.chainOk = pre.chainOk;
      localStorage.setItem(KEY_SNAP, JSON.stringify(o));
    } catch (_) {}
  }
  function loadSnap(account) {
    try {
      const o = JSON.parse(localStorage.getItem(KEY_SNAP) || 'null');
      if (!o || !o.account || o.account !== account) return null;
      const B = (v) => BigInt(v || '0');
      const pre = {
        account: o.account, day: o.day, chainOk: !!o.chainOk, at: o.at, ms: 0, stale: true,
        staticAmount: B(o.staticAmount), dynamicAmount: B(o.dynamicAmount), dynamicGross: B(o.dynamicGross),
        lpAmount: B(o.lpAmount), total: B(o.total), grossTotal: B(o.grossTotal),
        proof: null, useRoot: false,
        daiBal: B(o.daiBal), allowance: B(o.allowance), walletAilgns: B(o.walletAilgns),
        quote: { buy: B(o.quote && o.quote.buy), fee: B(o.quote && o.quote.fee), total: B(o.quote && o.quote.total) },
        quoteBase: B(o.total), quoteIsEstimate: !!o.quoteIsEstimate,
        h: B(o.h), feeBps: B(o.feeBps), lockSeconds: B(o.lockSeconds),
        unlockIds: o.unlockIds || [], unlockable: B(o.unlockable), notes: o.notes || [],
        locks: o.locks || [], lockCount: o.lockCount || 0, lockedCount: o.lockedCount || 0,
        lockedAmount: B(o.lockedAmount), nextUnlock: o.nextUnlock || 0,
        power: { total: B(o.power.total), active: B(o.power.active), pending: B(o.power.pending), decayed: B(o.power.decayed) },
        epoch: o.epoch || 0,
        ve: {
          count: o.ve.count || 0, permanent: 0, principal: B(o.ve.principal), remaining: B(o.ve.remaining),
          released: B(o.ve.released), claimable: B(o.ve.claimable), perEpoch: B(o.ve.perEpoch),
          lastEpochEnd: o.ve.lastEpochEnd || 0, ids: o.ve.ids || [], closed: 0,
        },
      };
      return pre;
    } catch (_) { return null; }
  }

  const S = {
    account: null, pre: null, busy: false, progress: null,
    lastRun: (() => { try { return JSON.parse(localStorage.getItem(KEY_RUN) || 'null'); } catch { return null; } })(),
    attempt: null, dayCache: { day: null, at: 0 },
    proofCache: null, inflight: null, fetching: false, lockCheckAt: 0, claimRows: null, _bodyHTML: null,
    gaugeSel: null, gaugeDone: {}, gaugeOpen: false,
  };
  if (window.__devWalletRead) window.__S = S; // 仅本地桩预览可读
  // 本次会话自管的 nonce 提示：一键领取连发多笔时，防止公共节点 pending 滞后导致 nonce 撞车
  const nonceHint = {};

  /* ------------------------------------------------------------------ */
  /* Provider                                                          */
  /* ------------------------------------------------------------------ */

  let walletProvider = null;
  let rpcProvider = null;

  function getWalletProvider() {
    if (!eth()) throw new Error('未检测到浏览器钱包（请安装 MetaMask / OKX 等）');
    if (!walletProvider) walletProvider = new ethers.BrowserProvider(eth());
    return walletProvider;
  }
  // 自建批处理 Provider：ethers 内置的 batchMaxCount 在部分浏览器/节点组合下会把请求卡住不返回，
  // 这里自己攒同一 tick 的调用、合成一个 JSON-RPC batch、带超时、主备端点顺序重试。
  // 实测 18 个读取：冷启动 1 个 HTTP 请求 1107ms，热连接 179–267ms。
  let rpcSeq = 0;
  class BatchedRpcProvider extends ethers.JsonRpcProvider {
    constructor(urls) {
      super(urls[0], CHAIN_ID, { staticNetwork: true });
      this._urls = urls;
      this._q = [];
      this._timer = null;
      this._hits = 0;
      this._lastUrl = urls[0];
    }
    async send(method, params) {
      return new Promise((resolve, reject) => {
        this._q.push({ method, params, resolve, reject });
        if (!this._timer) this._timer = setTimeout(() => this._flush(), 8);
      });
    }
    async _flush() {
      const batch = this._q.splice(0, 60);
      this._timer = null;
      if (!batch.length) return;
      if (this._q.length) this._timer = setTimeout(() => this._flush(), 8);
      const ids = batch.map(() => ++rpcSeq);
      const body = JSON.stringify(batch.map((c, i) => ({ jsonrpc: '2.0', id: ids[i], method: c.method, params: c.params })));
      // 上次成功的端点优先，失败再顺延
      const order = [this._lastUrl].concat(this._urls.filter((u) => u !== this._lastUrl));
      let lastErr = null;
      for (const url of order) {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;
        try {
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body,
            signal: ctrl ? ctrl.signal : undefined,
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const j = await r.json();
          if (timer) clearTimeout(timer);
          const arr = Array.isArray(j) ? j : [j];
          const byId = new Map(arr.map((x) => [x.id, x]));
          batch.forEach((c, i) => {
            const item = byId.get(ids[i]);
            if (!item) c.reject(new Error('RPC 无返回项'));
            else if (item.error) c.reject(new Error(item.error.message || 'RPC 报错'));
            else c.resolve(item.result);
          });
          this._hits += 1;
          if (this._lastUrl !== url) {
            this._lastUrl = url;
            usingBackup = url !== RPC_URLS[0];
            log(`读取已切到 ${usingBackup ? '备用' : '主'}节点`, usingBackup ? 'warn' : 'ok');
          }
          return;
        } catch (e) {
          if (timer) clearTimeout(timer);
          lastErr = e;
        }
      }
      batch.forEach((c) => c.reject(lastErr || new Error('所有 RPC 均无响应')));
    }
  }
  function newRpc(url) {
    return new BatchedRpcProvider([url].concat(RPC_URLS.filter((u) => u !== url)));
  }
  function warmupRpc() {
    // 预热公共 RPC：建连 + getBlockNumber，失败无所谓（首屏不再等这一步）
    try { getRpcProvider().getBlockNumber().catch(() => {}); } catch (_) {}
  }
  // 直接用主节点，不再在首屏做备用节点探测（FallbackProvider 冷启动要 1000ms，直连 183ms）
  function getRpcProvider() {
    if (!rpcProvider) {
      rpcProvider = newRpc(RPC_URLS[0]);
    }
    return rpcProvider;
  }
  let usingBackup = false;
  // 读取一律走公共 RPC：浏览器钱包每个 eth_call 都是一次独立 IPC，不会批处理
  // （实测 18 个读取：钱包直读 921ms，RPC 批处理 165ms）。钱包只用于签名与发交易。
  // 单次读取超时：宁可切路径，也不让页面卡在「读取中」
  function withTimeout(promise, ms, label) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label || '读取'}超时 ${ms}ms`)), ms);
      promise.then(
        (v) => { clearTimeout(timer); resolve(v); },
        (e) => { clearTimeout(timer); reject(e); },
      );
    });
  }
  async function readWithFallback(fn, preferWallet) {
    const tries = [];
    if (preferWallet && eth()) tries.push({ name: '钱包', make: () => getWalletProvider(), ms: 8000 });
    tries.push({ name: '公共 RPC', make: () => getRpcProvider(), ms: 9000 });
    // 公共 RPC 超时或报错时，退回钱包直读（v0.7.0 的可用路径），保证永远拿得到数
    if (eth()) tries.push({ name: '钱包兜底', make: () => getWalletProvider(), ms: 12000 });
    let lastErr = null;
    for (const t of tries) {
      try { return await withTimeout(Promise.resolve(fn(t.make())), t.ms, t.name); }
      catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('读取失败');
  }
  const withRead = readWithFallback;
  function contracts(prov) {
    return {
      vault: new ethers.Contract(ADDR.VAULT, ABI.vault, prov),
      turbine: new ethers.Contract(ADDR.TURBINE, ABI.turbine, prov),
      lp: new ethers.Contract(ADDR.LP, ABI.lp, prov),
      dai: new ethers.Contract(ADDR.DAI, ABI.erc20, prov),
      ailgns: new ethers.Contract(ADDR.AILGNS, ABI.erc20, prov),
      power: new ethers.Contract(ADDR.POWER, ABI.power, prov),
      clock: new ethers.Contract(ADDR.CLOCK, ABI.clock, prov),
      ve: new ethers.Contract(ADDR.VE, ABI.ve, prov),
      gauge: new ethers.Contract(ADDR.GAUGE, ABI.gauge, prov),
      fee: new ethers.Contract(ADDR.FEE, ABI.fee, prov),
      inc: new ethers.Contract(ADDR.INC, ABI.inc, prov),
      lfeo: new ethers.Contract(ADDR.LFEO, ABI.lfeo, prov),
    };
  }
  async function getSigner() {
    return getWalletProvider().getSigner(S.account);
  }
  // 写交易统一走这里：所有参数（gasLimit/gasPrice/nonce/chainId）都从公共节点取齐，
  // 直接用钱包的 eth_sendTransaction 发出，不经过 ethers 的 populateTransaction。
  // 根因：ethers 的 JsonRpcSigner 发交易前会向钱包自定义 RPC 依次要
  // eth_estimateGas / eth_gasPrice / eth_getTransactionCount / eth_blockNumber，
  // 任一请求返回异常就报 "could not coalesce error" / "missing revert data"，
  // 交易根本没发出。公共节点对同样的调用全部正常（实测两个节点都成功）。
  async function sendTx(signerContract, rpcContract, method, args, account, opts = {}) {
    const RP = getRpcProvider();
    const to = rpcContract.target;
    const data = rpcContract.interface.encodeFunctionData(method, args);
    const [est, fee, rpcNonce] = await Promise.all([
      rpcContract[method].estimateGas(...args, { from: account, ...opts }).catch(() => null),
      RP.getFeeData().catch(() => null),
      RP.getTransactionCount(account, 'pending').catch(() => null),
    ]);
    const gasLimit = est != null ? (BigInt(est) * 13n) / 10n : 600000n;
    let gasPrice = fee?.gasPrice;
    if (gasPrice == null && fee?.maxFeePerGas != null) gasPrice = fee.maxFeePerGas;
    if (gasPrice == null) {
      gasPrice = await RP.send('eth_gasPrice', []).then((v) => BigInt(v)).catch(() => ethers.parseUnits('12', 'gwei'));
    }
    // nonce 自管：一键领取会连发多笔，公共节点的 pending 计数常常滞后，
    // 若每笔都重新问一次，第二笔可能复用第一笔的 nonce 导致互相覆盖。
    const acct = String(account).toLowerCase();
    const base = rpcNonce == null ? null : Number(rpcNonce);
    let nonce = base;
    const hint = nonceHint[acct];
    if (hint != null && (nonce == null || hint > nonce)) nonce = hint;
    if (nonce == null) throw new Error('无法从公共节点获取 nonce，请稍后重试');

    const tx = {
      from: account,
      to,
      data,
      gas: ethers.toBeHex(gasLimit),
      gasPrice: ethers.toBeHex(BigInt(gasPrice)),
      nonce: ethers.toBeHex(nonce),
      chainId: ethers.toBeHex(CHAIN_ID),
    };
    let hash;
    try {
      hash = await eth().request({ method: 'eth_sendTransaction', params: [tx] });
    } catch (e) {
      const m = String((e && (e.message || e.shortMessage)) || e);
      // nonce 被占/太低：丢掉自管值，按链上最新重试一次
      if (/nonce/i.test(m) && hint != null) {
        nonceHint[acct] = null;
        const fresh = await RP.getTransactionCount(account, 'pending').catch(() => null);
        if (fresh == null) throw e;
        tx.nonce = ethers.toBeHex(Number(fresh));
        hash = await eth().request({ method: 'eth_sendTransaction', params: [tx] });
        nonceHint[acct] = Number(fresh) + 1;
        return wrapTx(hash, RP);
      }
      nonceHint[acct] = null;
      throw e;
    }
    nonceHint[acct] = nonce + 1;
    return wrapTx(hash, RP);
  }

  function wrapTx(hash, RP) {
    return {
      hash,
      async wait() {
        for (let i = 0; i < 90; i++) {
          try {
            const r = await RP.getTransactionReceipt(hash);
            if (r) return r;
          } catch (_) {}
          await new Promise((res) => setTimeout(res, 1000));
        }
        throw new Error('交易确认超时，可到区块浏览器查 ' + String(hash).slice(0, 12) + '…');
      },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 链操作                                                             */
  /* ------------------------------------------------------------------ */

  async function ensureChain() {
    const e = eth();
    if (!e) throw new Error('未检测到浏览器钱包');
    const cur = await e.request({ method: 'eth_chainId' });
    if (parseInt(cur, 16) === CHAIN_ID) return;
    try {
      await e.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_HEX }] });
    } catch (err) {
      const code = (err && err.code) || 0;
      if (code === 4902 || code === -32603) {
        await e.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: CHAIN_HEX,
            chainName: CHAIN_NAME,
            nativeCurrency: { name: 'DAI', symbol: 'DAI', decimals: 18 },
            rpcUrls: RPC_URLS,
            blockExplorerUrls: [SCAN],
          }],
        });
      } else {
        throw new Error('请把钱包切到 Anubis Chain（chainId 6714）');
      }
    }
  }

  async function connect() {
    const e = eth();
    if (!e) throw new Error('未检测到浏览器钱包');
    // 静默优先：已授权过的站点直接拿到账户，不弹窗；没授权才请求授权
    let accounts = [];
    try { accounts = await e.request({ method: 'eth_accounts' }); } catch (_) {}
    if (!accounts || !accounts.length) {
      accounts = await e.request({ method: 'eth_requestAccounts' });
    }
    if (!accounts || !accounts.length) throw new Error('钱包未授权：点右上角「连接钱包」');
    await ensureChain();
    return accounts[0];
  }

  /* ------------------------------------------------------------------ */
  /* API                                                                */
  /* ------------------------------------------------------------------ */

  async function fetchJson(url, timeoutMs = 3000) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // 当天 day 直接按创世时间本地推算（0 ms），站点 API 只用来后台校正，绝不挡首屏
  const dayFallback = () => Math.floor((Math.floor(Date.now() / 1000) - GENESIS) / 86400) + 1;
  // 第 day 天的结算时间戳（次日 0 点）
  const dayEndOf = (day) => GENESIS + day * 86400;
  let daySyncInflight = null;
  function syncDayFromApi() {
    if (daySyncInflight) return daySyncInflight;
    daySyncInflight = (async () => {
      try {
        const j = await fetchJson(`${API}/emission`, 3000);
        if (j && j.clock) {
          if (Number.isFinite(j.clock.currentDay)) S.dayCache.day = j.clock.currentDay;
          if (Number.isFinite(j.clock.dayEnd)) S.dayCache.dayEnd = j.clock.dayEnd;
          S.dayCache.at = Date.now();
          S.dayCache.api = true;
        }
      } catch (_) { /* 站点 API 慢/挂了都不影响：本地推算已够用 */ }
    })();
    return daySyncInflight;
  }
  function prefetchDay() {
    if (S.dayCache.day === null) {
      S.dayCache = { day: dayFallback(), dayEnd: dayEndOf(dayFallback()), at: Date.now(), api: false };
    }
    syncDayFromApi().catch(() => {});
  }
  function currentDay() {
    if (S.dayCache.day !== null && Date.now() - S.dayCache.at < 10 * 60_000) return S.dayCache.day;
    const d = dayFallback();
    S.dayCache = { day: d, dayEnd: dayEndOf(d), at: Date.now(), api: false };
    return d;
  }
  const fetchDayCached = async () => currentDay();
  // 下次结算剩余秒数（本地推算，用于空态倒计时）
  function nextSettleIn() {
    const day = currentDay();
    const end = S.dayCache.dayEnd || dayEndOf(day);
    return Math.max(0, end - Math.floor(Date.now() / 1000));
  }

  async function fetchProof(account) {
    const cached = S.proofCache;
    if (cached && cached.account === account && Date.now() - cached.at < 60_000) return cached.value;
    let value = null;
    for (let i = 0; i < 2; i++) {
      try {
        const j = await fetchJson(`${API}/emission/${account}/proof`, 2500);
        if (j && Array.isArray(j.proof) && j.proof.length && j.proof.length <= 64 && j.root && j.cumulativeRaw != null) {
          const hex = (x) => { const v = String(x); return v.startsWith('0x') ? v : '0x' + v; };
          value = { day: Number(j.day), root: hex(j.root), cumulative: BigInt(j.cumulativeRaw), proof: j.proof.map(hex) };
        }
        break;
      } catch (_) { /* 该接口偶尔 502，重试一次 */ }
    }
    // 拿不到时只缓存 10 秒：否则会把「空」锁 60 秒，动态排放一行一直显示「—」
    S.proofCache = { account, at: value ? Date.now() : Date.now() - 50_000, value };
    return value;
  }

  /* ------------------------------------------------------------------ */
  /* 预检                                                               */
  /* ------------------------------------------------------------------ */

  // 同步取缓存里的 proof：有就用，没有就后台补，绝不阻塞首屏
  function cachedProof(account) {
    const c = S.proofCache;
    return c && c.account === account && Date.now() - c.at < 60_000 ? c.value : null;
  }
  // 等待 proof（最多等 ms 毫秒）。社区动态排放的钱全在 proof 里：
  // usableCreditsOf 为 0 时必须靠它才能算出可领金额，不能只靠后台补。
  async function awaitProof(account, ms) {
    const hit = cachedProof(account);
    if (hit) return hit;
    const p = fetchProof(account).catch(() => null);
    return Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  }
  // 后台补到 proof 时，若本次刷新还在跑，就把重渲染排到它结束后，避免被 inflight 去重吞掉
  function refreshProofInBackground(account) {
    fetchProof(account).then((v) => {
      if (!v) return;
      if (S.account !== account || S.busy) return;
      const run = () => { if (S.account === account && !S.busy) refresh().catch(() => {}); };
      if (S.inflight) S.inflight.finally(run).catch(() => {}); else run();
    }).catch(() => {});
  }


  // 其他奖励（2026-12-24）：投票者手续费 FeeCollector + 治理激励 GovernanceIncentiveVault + LFEO。
  // 候选 epoch / pair 来自官网 rewards 接口（与官方页面同源）；可领金额全部以链上 claimableOf 为准。
  function bonusSym(a) {
    const x = String(a).toLowerCase();
    if (x === ADDR.DAI.toLowerCase()) return 'DAI';
    if (x === ADDR.AILGNS.toLowerCase()) return 'AiLGNS';
    return short(a);
  }
  async function readExtras(prov, account, out) {
    const e = out.extra;
    try {
      const fee = new ethers.Contract(ADDR.FEE, ABI.fee, prov);
      const inc = new ethers.Contract(ADDR.INC, ABI.inc, prov);
      const lf = new ethers.Contract(ADDR.LFEO, ABI.lfeo, prov);
      const [fN, iN, idsRaw, api] = await Promise.all([
        fee.assetCount().catch(() => 0n),
        inc.assetCount().catch(() => 0n),
        lf.lfeosOf(account).catch(() => []),
        fetchJson(`${API}/rewards/${account}`, 4000).catch(() => null),
      ]);
      const fAddrs = await Promise.all(Array.from({ length: Number(fN) || 0 }, (_, i) => fee.assetAt(i).catch(() => null)));
      const iAddrs = await Promise.all(Array.from({ length: Number(iN) || 0 }, (_, i) => inc.assetAt(i).catch(() => null)));
      const fSyms = fAddrs.map(bonusSym);
      const iSyms = iAddrs.map(bonusSym);
      const ids = Array.from(idsRaw || []).map((x) => BigInt(x));
      const candsFee = [];
      const candsInc = [];
      if (api) {
        const seen = new Set();
        (api.epochsVoted || []).forEach((x) => {
          const k = `${Number(x)}|`;
          if (!seen.has(k)) { seen.add(k); candsFee.push({ epoch: Number(x), pair: null }); }
        });
        (api.feeCandidates || []).forEach((x) => {
          const k = `${Number(x.epoch)}|${String(x.pair).toLowerCase()}`;
          if (!seen.has(k)) { seen.add(k); candsFee.push({ epoch: Number(x.epoch), pair: x.pair }); }
        });
        (api.incentiveCandidates || []).forEach((x) => candsInc.push({ epoch: Number(x.epoch), pair: x.pair }));
      } else if (fSyms.length || iSyms.length) {
        out.notes.push('奖励候选接口没返回：投票者手续费 / 治理激励 本次可能显示为 0（可点刷新重试）');
      }
      const readFee = candsFee.map(async (c) => {
        const amts = await Promise.all(fAddrs.map((a) => (c.pair
          ? fee.claimableFor(account, c.epoch, c.pair, a)
          : fee.claimableOf(account, c.epoch, a)).catch(() => 0n)));
        return { epoch: c.epoch, pair: c.pair, amounts: amts.map((v) => BigInt(v)) };
      });
      const readInc = candsInc.map(async (c) => {
        const amts = await Promise.all(iAddrs.map((a) => inc.claimableOf(account, c.epoch, c.pair, a).catch(() => 0n)));
        return { epoch: c.epoch, pair: c.pair, amounts: amts.map((v) => BigInt(v)) };
      });
      const [feeAll, incAll, lfAmts] = await Promise.all([
        Promise.all(readFee),
        Promise.all(readInc),
        Promise.all(ids.map((id) => lf.claimableOf(id).catch(() => 0n))),
      ]);
      e.feeRows = feeAll.filter((r) => r.amounts.some((v) => v > 0n)).sort((a, b) => a.epoch - b.epoch);
      e.incRows = incAll.filter((r) => r.amounts.some((v) => v > 0n))
        .sort((a, b) => a.epoch - b.epoch || String(a.pair).localeCompare(String(b.pair)));
      e.lfeoIds = ids.map((id, i) => ({ id: String(id), amount: BigInt(lfAmts[i] || 0n) })).filter((x) => x.amount > 0n);
      const part = (rows, syms, i) => ({ symbol: syms[i], amount: rows.reduce((a, r) => a + (r.amounts[i] || 0n), 0n) });
      e.feeSyms = fSyms;
      e.incSyms = iSyms;
      e.feeParts = fSyms.map((_, i) => part(e.feeRows, fSyms, i)).filter((x) => x.amount > 0n);
      e.incParts = iSyms.map((_, i) => part(e.incRows, iSyms, i)).filter((x) => x.amount > 0n);
      e.lfeoTotal = e.lfeoIds.reduce((a, x) => a + x.amount, 0n);
      e.count = e.feeRows.length + e.incRows.length + e.lfeoIds.length;
      e.ready = true;
    } catch (err) {
      out.notes.push(`其他奖励读取失败：${shortErr(err)}`);
    }
  }

  async function preflight(account, onStage) {
    const t0 = Date.now();
    const out = {
      account, day: null, chainOk: false, at: t0, ms: 0,
      staticAmount: 0n, dynamicAmount: 0n, dynamicGross: 0n, lpAmount: 0n, total: 0n, grossTotal: 0n,
      proof: null, useRoot: false,
      daiBal: 0n, allowance: 0n, walletAilgns: 0n,
      quote: { buy: 0n, fee: 0n, total: 0n }, quoteBase: 0n, quoteIsEstimate: false,
      h: 0n, feeBps: 0n, lockSeconds: 0n, unlockIds: [], unlockable: 0n, notes: [],
      maxDaiIn: 0n, sellAllOut: null,
      locks: [], lockCount: 0, lockedCount: 0, lockedAmount: 0n, nextUnlock: 0,
      power: { total: 0n, active: 0n, pending: 0n, decayed: 0n },
      epoch: 0,
      ve: { count: 0, permanent: 0, principal: 0n, remaining: 0n, released: 0n, claimable: 0n, perEpoch: 0n, lastEpochEnd: 0, ids: [], closed: 0 },
      gauge: { pools: [], total: 0n },
      extra: { ready: false, feeRows: [], feeParts: [], incRows: [], incParts: [], lfeoIds: [], lfeoTotal: 0n, count: 0 },
    };

    // 钱包是否在正确链上（本地调用，几十毫秒），决定优先走钱包还是公共 RPC
    try {
      if (eth()) out.chainOk = parseInt(await eth().request({ method: 'eth_chainId' }), 16) === CHAIN_ID;
    } catch (_) { out.chainOk = false; }
    out.day = currentDay();

    // proof 与链上读取并行：社区动态排放的钱全在 proof 里（usableCreditsOf 常为 0），
    // 早前只「后台补」，导致首屏和手动刷新时这一行永远是「—」。现在并行发起 + 限时等待。
    const proofPromise = awaitProof(account, 3500);

    await withRead(async (prov) => {
      const { vault, turbine, lp, dai, ailgns, power, clock, ve, gauge } = contracts(prov);
      const rd = (label, p, fb) => Promise.resolve(p).catch((e) => { out.notes.push(`${label}读取失败：${shortErr(e)}`); return fb; });

      // 第一轮：全部链上读取一次性并发（JSON-RPC 批处理会合成一个 HTTP 请求）
      const [pending, usable, lpAmt, h, daiBal, allowance, walletAilgns, feeBps, lockSeconds, rootInfo, credited, claimable, lockIdsRaw,
        powerTotal, powerActive, powerPending, epoch, veIdsRaw] = await Promise.all([
        rd('个人排放', vault.pendingOf(account), 0n),
        rd('排放额度', vault.usableCreditsOf(account), 0n),
        rd('LP 空投', lp.pendingOf(account), 0n),
        rd('Turbine', turbine.claimedBalance(account), 0n),
        rd('DAI 余额', dai.balanceOf(account), 0n),
        rd('DAI 授权', dai.allowance(account, ADDR.TURBINE), 0n),
        rd('钱包 AiLGNS', ailgns.balanceOf(account), 0n),
        rd('手续费', turbine.feeBps(), 0n),
        rd('锁定期', turbine.lockSeconds(), 0n),
        rd('排放根', vault.currentRoot(), null),
        rd('累计排放', vault.creditedCumulative(account), 0n),
        rd('可解锁', turbine.claimableOf(account), 0n),
        rd('锁仓', turbine.locksOf(account), []),
        rd('累计算力', power.totalPowerOf(account), 0n),
        rd('生效算力', power.activePowerOf(account), 0n),
        rd('待生效算力', power.pendingPowerOf(account), 0n),
        rd('当前 Epoch', clock.currentEpoch(), 0n),
        rd('ve 仓位', ve.positionsOf(account), []),
      ]);

      Object.assign(out, { h, daiBal, allowance, walletAilgns, feeBps, lockSeconds, lpAmount: lpAmt, unlockable: claimable });
      out.power = { total: powerTotal, active: powerActive, pending: powerPending, decayed: powerTotal > powerActive + powerPending ? powerTotal - powerActive - powerPending : 0n };
      out.epoch = Number(epoch) || 0;

      // Gauge LP 排放：三个池分别读「我的 LP / 池总份额 / 待领」，与主流程并行
      await Promise.all(GAUGE_POOLS.map(async (g, i) => {
        const [gLp, gTot, gPend] = await Promise.all([
          rd('Gauge 我的 LP', gauge.lpOf(g.pair, account), 0n),
          rd('Gauge 池份额', gauge.totalUserS(g.pair), 0n),
          rd('Gauge 待领', gauge.pendingRewardOf(g.pair, account), 0n),
        ]);
        out.gauge.pools[i] = { pair: g.pair, name: g.name, lp: gLp, totalS: gTot, pending: gPend };
      }));
      out.gauge.total = out.gauge.pools.reduce((a, b) => a + (b ? b.pending : 0n), 0n);
      const extraJob = readExtras(prov, account, out);
      out.coreMs = Date.now() - t0;
      if (onStage) onStage(out, 'core');

      // 第二轮：依赖第一轮结果的模拟/报价，同样并发
      const jobs = [];
      const guess = pending > usable ? pending - usable : 0n;
      if (guess > 0n) {
        jobs.push((async () => {
          try { out.staticAmount = await vault.claimStatic.staticCall(guess, { from: account }); }
          catch (e) { out.staticAmount = guess; out.notes.push(`个人排放模拟失败：${shortErr(e)}，按链上差额显示`); }
        })());
      }
      jobs.push((async () => {
        out.dynamicGross = usable;
        const proof = await proofPromise;
        if (!proof) {
          out.notes.push('社区动态排放：proof 接口没返回，本次可能显示为 0（可点刷新重试）');
          refreshProofInBackground(account);
        }
        const onchainRoot = rootInfo ? String(rootInfo[1]) : '';
        const rootDelta = proof && onchainRoot && proof.root.toLowerCase() === onchainRoot.toLowerCase() && proof.cumulative > credited
          ? proof.cumulative - credited : 0n;
        if (rootDelta > 0n) {
          // 与站点一致：有未入账的根增量时，显示并领取 rootClaimable（已被 NFT 额度截断）
          const MAX = (1n << 256n) - 1n;
          try {
            const got = await vault.claimDynamicWithRoot.staticCall(proof.cumulative, proof.proof, MAX, { from: account });
            out.dynamicAmount = got;
            out.dynamicGross = got;
            out.proof = proof;
            out.useRoot = true;
          } catch (e) { out.notes.push(`带 proof 领取模拟失败：${shortErr(e)}，改走普通领取`); }
        }
        if (out.dynamicAmount === 0n && usable > 0n) {
          // 与站点一致：没有根增量时显示可领原值，领取时再按 NFT 额度截断
          try { out.dynamicAmount = await vault.claimDynamic.staticCall(usable, { from: account }); }
          catch (e) { out.notes.push(`动态排放模拟失败：${shortErr(e)}`); }
        }
        if (out.dynamicGross > 0n && out.dynamicAmount === 0n) {
          out.notes.push('动态排放额度已满：本次搬不动，额度留在金库等 NFT 额度释放');
        }
      })());
      if (h > 0n) {
        jobs.push((async () => {
          try {
            const q = await turbine.quote(h);
            out.quote = { buy: q[0], fee: q[1], total: q[2] };
            out.quoteBase = h;
            out.quoteIsEstimate = false;
          } catch (e) { out.notes.push(`报价失败：${shortErr(e)}`); }
        })());
      }
      const lockIds = Array.isArray(lockIdsRaw) ? lockIdsRaw : [];
      out.lockCount = lockIds.length;
      if (lockIds.length) {
        jobs.push((async () => {
          try {
            const recent = lockIds.slice(-10);
            const now = Math.floor(Date.now() / 1000);
            const lks = await Promise.all(recent.map((id) => turbine.lockOf(id).catch(() => null)));
            recent.forEach((id, i) => {
              const lk = lks[i];
              if (!lk) return;
              const amount = BigInt(lk[1]);
              const unlockAt = Number(lk[2]);
              const claimed = !!lk[3];
              out.locks.push({ id, amount, unlockAt, claimed });
              if (claimed) return;
              if (unlockAt <= now) out.unlockIds.push(id);
              else {
                out.lockedAmount += amount;
                out.lockedCount += 1;
                if (!out.nextUnlock || unlockAt < out.nextUnlock) out.nextUnlock = unlockAt;
              }
            });
          } catch (_) {}
        })());
      }
      const veIds = Array.isArray(veIdsRaw) ? veIdsRaw : [];
      if (veIds.length) {
        jobs.push((async () => {
          try {
            const ids = veIds.slice(-20);
            const rows = await Promise.all(ids.map((id) => Promise.all([
              ve.positions(id).catch(() => null),
              ve.claimableOf(id).catch(() => 0n),
              ve.remainingPrincipalOf(id).catch(() => 0n),
            ])));
            ids.forEach((id, i) => {
              const [pos, cl, rem] = rows[i];
              if (!pos) return;
              const kind = Number(pos[1]);
              const principal = BigInt(pos[2]);
              const lockEpochs = Number(pos[4]);
              const closed = !!pos[6];
              if (closed) { out.ve.closed += 1; return; }
              // kind 1 = 永久销毁仓位：本金已烧掉不可赎，只算治理权重，不进「本金可领」
              if (kind === 1) { out.ve.permanent = (out.ve.permanent || 0) + 1; return; }
              out.ve.count += 1;
              out.ve.principal += principal;
              out.ve.remaining += BigInt(rem);
              out.ve.claimable += BigInt(cl);
              if (lockEpochs > 0) out.ve.perEpoch += principal / BigInt(lockEpochs);
              out.ve.lastEpochEnd = Math.max(out.ve.lastEpochEnd || 0, Number(pos[3]) + lockEpochs);
              out.ve.ids.push({ id, principal, claimable: BigInt(cl), remaining: BigInt(rem), lockEpochs, startEpoch: Number(pos[3]) });
            });
            // 已完成释放的本金 = 初始本金 - 未释放余额
            out.ve.released = out.ve.principal > out.ve.remaining ? out.ve.principal - out.ve.remaining : 0n;
          } catch (_) {}
        })());
      }
      await Promise.all(jobs);
      await extraJob;

      out.total = out.staticAmount + out.dynamicAmount + out.lpAmount;
      out.grossTotal = out.staticAmount + out.dynamicGross + out.lpAmount;
      out.amountsMs = Date.now() - t0;
      if (onStage) onStage(out, 'amounts');

      // 第三轮（仅首次激活）：还没有待激活余额时，按“领取后总量”估算报价
      if (out.h === 0n && out.total > 0n) {
        try {
          const q = await turbine.quote(out.total);
          out.quote = { buy: q[0], fee: q[1], total: q[2] };
          out.quoteBase = out.total;
          out.quoteIsEstimate = true;
        } catch (e) { out.notes.push(`报价失败：${shortErr(e)}`); }
      }

      // 第四轮：只读两个「DAI 不足时卖 AILGNS 补足」要用的数（不触发钱包签名）
      if (out.h > 0n && out.quote.total > 0n) {
        const slipNow = Math.min(300, Math.max(0, Number(cfg.slippageBps) || 0));
        out.maxDaiIn = (out.quote.total * (10000n + BigInt(Math.round(slipNow)))) / 10000n;
        if (out.daiBal < out.maxDaiIn && out.walletAilgns > 0n) {
          try {
            const router = new ethers.Contract(ADDR.ROUTER, ABI.router, prov);
            out.sellAllOut = BigInt(await router.quoteExactIn(ADDR.AILGNS, ADDR.DAI, out.walletAilgns));
          } catch (e) { out.notes.push(`AILGNS 卖出报价失败：${shortErr(e)}`); }
        }
      }
    }, !!window.__devWalletRead); // 线上恒为 false：读取走公共 RPC，钱包只签名；本地桩预览置 1

    out.ms = Date.now() - t0;
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* 动作                                                               */
  /* ------------------------------------------------------------------ */

  function busy(on, progress) {
    S.busy = on;
    S.progress = progress || null;
    render();
  }

  async function runClaims() {
    if (S.busy) return;
    busy(true);
    try {
      const account = await connect();
      S.account = account.toLowerCase();
      paintWallet();
      log(`开始预检 ${short(account)}`);
      const pre = await preflight(account);
      S.pre = pre;
      render();

      const steps = [];
      if (pre.staticAmount > 0n) steps.push({ name: '个人排放', amount: pre.staticAmount,
        call: (c, rc, a) => sendTx(c.vault, rc.vault, 'claimStatic', [pre.staticAmount], a) });
      if (pre.dynamicAmount > 0n) {
        steps.push({
          name: '社区动态排放',
          amount: pre.dynamicAmount,
          call: (c, rc, a) => pre.useRoot
            ? sendTx(c.vault, rc.vault, 'claimDynamicWithRoot', [pre.proof.cumulative, pre.proof.proof, pre.dynamicAmount], a)
            : sendTx(c.vault, rc.vault, 'claimDynamic', [pre.dynamicAmount], a),
        });
      }
      if (pre.lpAmount > 0n) steps.push({ name: 'LP 空投', amount: pre.lpAmount,
        call: (c, rc, a) => sendTx(c.lp, rc.lp, 'claim', [], a) });
      // Gauge LP 排放：每个勾选的池一笔 claim(pair)，直接到钱包（不进 Turbine）
      const gaugeTodo = ((pre.gauge && pre.gauge.pools) || []).filter(Boolean)
        .filter((x) => !S.gaugeDone[x.pair] && x.pending > 0n && isGaugeSel(x.pair));
      gaugeTodo.forEach((x) => {
        steps.push({
          name: `Gauge LP · ${x.name}`,
          amount: x.pending,
          call: (c, rc, a) => sendTx(c.gauge, rc.gauge, 'claim', [x.pair], a),
          after: () => { S.gaugeDone[x.pair] = true; },
        });
      });
      bonusSteps(pre).forEach((s) => steps.push(s));
      if (pre.unlockable > 0n) steps.push({ name: '解锁锁仓', amount: pre.unlockable, kind: 'unlock' });
      if (pre.ve && pre.ve.claimable > 0n) steps.push({ name: 'veAiLGNS 本金', amount: pre.ve.claimable, kind: 've' });

      if (!steps.length) {
        log('今日没有可领取的奖励（排放 / 其他奖励 / 到期锁仓都已领或为 0）', 'warn');
        toast('info', '今日无可领取', '明天结算后再来');
        return;
      }

      resShow('pending', '正在领取', `共 ${steps.length} 项 · 请在钱包确认`);
      const claimSteps = steps.filter((x) => !x.kind);
      log(`共 ${steps.length} 项待领取，其中进涡轮 ${fmt(pre.total, 6)} AiLGNS`);
      const signer = await getSigner();
      const C = contracts(signer);
      const RC = contracts(getRpcProvider());
      let failed = null;
      let fails = 0;
      const rows = steps.map((s) => ({ name: s.name, amount: s.amount, text: s.amountText || '', status: 'wait' }));
      S.claimRows = rows;

      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        busy(true, { i: i + 1, n: steps.length });
        log(`${i + 1}/${steps.length} 领取 ${s.name} ${s.amountText || fmt(s.amount, 6)} …`);
        try {
          if (s.kind === 'unlock') {
            const r = await claimUnlockedAll(C, account);
            if (!r.count) { rows[i].status = 'skip'; log('解锁：链上已无可领（可能刚被领过）', 'warn'); }
            else { rows[i].status = 'ok'; rows[i].amount = r.amount; log(`${s.name} ✓ ${fmt(r.amount, 6)} AiLGNS`, 'ok'); }
          } else if (s.kind === 've') {
            const r = await claimVeUnlockedAll(C, account);
            if (!r.count) { rows[i].status = 'skip'; log('本金：链上已无可领（可能刚被领过）', 'warn'); }
            else { rows[i].status = 'ok'; rows[i].amount = r.amount; log(`${s.name} ✓ ${fmt(r.amount, 6)} AiLGNS`, 'ok'); }
          } else {
            const tx = await s.call(C, RC, account);
            log(`已发送 ${tx.hash.slice(0, 12)}… 等待确认`);
            await tx.wait();
            if (s.after) s.after();
            rows[i].status = 'ok';
            log(`${s.name} ✓`, 'ok');
          }
        } catch (e) {
          rows[i].status = 'err';
          rows[i].error = shortErr(e);
          log(`${s.name} ✗ ${shortErr(e)}`, 'err');
          failed = failed || e;
          fails += 1;
        }
      }

      const okCount = rows.filter((r) => r.status === 'ok').length;
      try { S.pre = await preflight(account); } catch (_) {}
      render();

      if (fails) {
        toast('bad', `${okCount} 笔成功，${fails} 笔失败`, '可再点一次补领失败的');
        log(`领取结束：${okCount} 成 ${fails} 败，可再点一次补领失败的`, 'warn');
        return;
      }

      if (claimSteps.length) S.lastRun = { day: S.pre.day, at: Date.now() };
      try { localStorage.setItem(KEY_RUN, JSON.stringify(S.lastRun)); } catch {}
      log('领取完成：排放进 Turbine，LP 排放 / 解锁 / 本金已回钱包', 'ok');
      toast('ok', '领取完成', `${fmt(S.pre.h, 6)} AiLGNS 待激活`);
      if (S.pre.notes.length) log(S.pre.notes.join('；'), 'warn');
    } catch (e) {
      log(`执行失败：${shortErr(e)}`, 'err');
      toast('bad', '执行失败', shortErr(e));
    } finally {
      busy(false);
    }
  }

  // 卖出 AILGNS 换 DAI：算「至少要卖多少 AILGNS 才能拿到 targetOut DAI」。
  // awakehelix 的卖出页只用 quoteExactIn 报价；quoteExactOut 的口径没验证过，
  // 所以拿它当起点，再用 quoteExactIn 回验并按比例放大（最多 5 轮）。
  async function neededAilForDai(prov, targetOut, maxIn) {
    const router = new ethers.Contract(ADDR.ROUTER, ABI.router, prov);
    const outOf = async (v) => BigInt(await router.quoteExactIn(ADDR.AILGNS, ADDR.DAI, v));
    const maxOut = await outOf(maxIn);
    if (maxOut < targetOut) {
      throw new Error(`AILGNS 不够：卖出全部 ${fmt(maxIn, 4)} 约得 ${fmt(maxOut, 2)} DAI，还差 ${fmt(targetOut, 2)} DAI`);
    }
    let need = 0n;
    try { need = BigInt(await router.quoteExactOut(ADDR.AILGNS, ADDR.DAI, targetOut)); } catch (_) { need = 0n; }
    if (need > maxIn) need = maxIn;
    let out = 0n;
    for (let i = 0; i < 5; i++) {
      if (need <= 0n) need = 1n;
      out = await outOf(need);
      if (out >= targetOut) return { amountIn: need, expectedOut: out };
      need = (need * targetOut) / out + 1n;
      need = need + need / 1000n;
      if (need > maxIn) break;
    }
    // 兜底：在 [need, maxIn] 之间二分，保证 quoteExactIn 拿到 targetOut
    let lo = need > maxIn ? maxIn / 2n : need;
    let hi = maxIn;
    if (await outOf(lo) >= targetOut) return { amountIn: lo, expectedOut: await outOf(lo) };
    for (let i = 0; i < 20 && hi - lo > 1n; i++) {
      const mid = (lo + hi) / 2n;
      const o = await outOf(mid);
      if (o >= targetOut) hi = mid; else lo = mid;
    }
    out = await outOf(hi);
    if (out < targetOut) throw new Error('AILGNS 卖出报价异常，请稍后再试');
    return { amountIn: hi, expectedOut: out };
  }

  async function prepareActivate(account) {
    await ensureChain();
    // 读操作一律走公共节点：钱包自定义 RPC 的 eth_call 会偶发返回
    // "missing revert data"，导致「准备激活失败」但其实链上一切正常。
    const prov = getRpcProvider();
    // 防御：确认 Turbine 地址在当前链上真的有合约（防切错链后把 approve 发到同名地址）
    let code = null;
    try { code = await prov.getCode(ADDR.TURBINE); } catch (_) { /* 个别 RPC 不支持，跳过该检查 */ }
    if (code === '0x') throw new Error('当前网络找不到 Turbine 合约（请检查钱包网络）');
    const C0 = contracts(prov);
    const h = await C0.turbine.claimedBalance(account);
    if (h === 0n) { toast('warn', '待激活余额为 0', '先把领取额度领进涡轮'); return null; }

    let amount = h;
    const capCfg = Number(cfg.maxActivate) || 0;
    if (capCfg > 0) {
      const cap = ethers.parseUnits(String(cfg.maxActivate), 18);
      if (cap > 0n && cap < amount) amount = cap;
    }

    const q = await C0.turbine.quote(amount);
    const total = q[2];
    const fee = q[1];
    const slipBps = Math.min(300, Math.max(0, Number(cfg.slippageBps) || 0));
    const slip = BigInt(Math.round(slipBps));
    const maxDaiIn = (total * (10000n + slip)) / 10000n;

    const dai = new ethers.Contract(ADDR.DAI, ABI.erc20, prov);
    const ail = new ethers.Contract(ADDR.AILGNS, ABI.erc20, prov);
    const [bal, allow, walletAil, ailAllow] = await Promise.all([
      dai.balanceOf(account),
      dai.allowance(account, ADDR.TURBINE),
      ail.balanceOf(account),
      ail.allowance(account, ADDR.ROUTER),
    ]);
    const base = { h, amount, total, fee, maxDaiIn, needApprove: allow < maxDaiIn, bal };
    if (bal >= maxDaiIn) return base;

    // DAI 不足：按 maxDaiIn 的缺口卖出钱包 AILGNS 补齐，再多卖 10 DAI 作缓冲
    const short = maxDaiIn - bal;
    const targetOut = short + ethers.parseUnits('10', 18);
    if (walletAil === 0n) throw new Error(`DAI 不足：需要 ${fmt(maxDaiIn, 2)}，余额 ${fmt(bal, 2)}，钱包里也没有 AILGNS 可卖`);
    const need = await neededAilForDai(prov, targetOut, walletAil);
    return {
      ...base,
      needSwap: true, short, targetOut,
      swapIn: need.amountIn, swapOut: need.expectedOut,
      walletAil,
      needAilApprove: ailAllow < need.amountIn,
    };
  }

  async function executeActivate(account, plan) {
    await ensureChain();
    const signer = await getSigner();

    if (plan.needSwap) {
      const ailW = new ethers.Contract(ADDR.AILGNS, ABI.erc20, signer);
      const ailR = new ethers.Contract(ADDR.AILGNS, ABI.erc20, getRpcProvider());
      if (plan.needAilApprove) {
        log(`授权 AILGNS ${fmt(plan.swapIn, 6)} 给 Router（只够本次卖出）…`);
        resShow('pending', '正在授权 AILGNS', `卖出 ${fmt(plan.swapIn, 4)} 才够补足 DAI`);
        const txa = await sendTx(ailW, ailR, 'approve', [ADDR.ROUTER, plan.swapIn], account);
        await txa.wait();
        log('AILGNS 授权 ✓', 'ok');
      }
      resShow('pending', '正在卖出 AILGNS', `${fmt(plan.swapIn, 4)} AiLGNS → 约 ${fmt(plan.swapOut, 2)} DAI`);
      const router = new ethers.Contract(ADDR.ROUTER, ABI.router, signer);
      const routerR = new ethers.Contract(ADDR.ROUTER, ABI.router, getRpcProvider());
      const swapDeadline = Math.floor(Date.now() / 1000) + Number(cfg.deadlineSec || 300);
      const stx = await sendTx(router, routerR, 'swapExactIn',
        [ADDR.AILGNS, ADDR.DAI, plan.swapIn, plan.targetOut, account, swapDeadline], account);
      await stx.wait();
      log('卖出 ✓', 'ok');
      const daiAfter = await new ethers.Contract(ADDR.DAI, ABI.erc20, getRpcProvider()).balanceOf(account);
      if (daiAfter < plan.maxDaiIn) {
        throw new Error(`卖出后 DAI 仍不足：${fmt(daiAfter, 2)} < ${fmt(plan.maxDaiIn, 2)}，已停止激活`);
      }
      resShow('pending', '正在激活', `${fmt(plan.amount, 6)} AiLGNS · 最多 ${fmt(plan.maxDaiIn, 4)} DAI`);
    }

    if (plan.needApprove) {
      log(`授权 DAI ${fmt(plan.maxDaiIn, 4)} 给 Turbine（含滑点上限）…`);
      const daiW = new ethers.Contract(ADDR.DAI, ABI.erc20, signer);
      const daiR = new ethers.Contract(ADDR.DAI, ABI.erc20, getRpcProvider());
      const txa = await sendTx(daiW, daiR, 'approve', [ADDR.TURBINE, plan.maxDaiIn], account);
      await txa.wait();
      log('授权 ✓', 'ok');
    }

    const turbine = new ethers.Contract(ADDR.TURBINE, ABI.turbine, signer);
    const turbineR = new ethers.Contract(ADDR.TURBINE, ABI.turbine, getRpcProvider());
    log(`激活 ${fmt(plan.amount, 6)} AiLGNS，最多付 ${fmt(plan.maxDaiIn, 4)} DAI …`);
    const deadline = Math.floor(Date.now() / 1000) + Number(cfg.deadlineSec || 300);
    const tx = await sendTx(turbine, turbineR, 'activate', [plan.amount, plan.maxDaiIn, deadline], account);
    const rc = await tx.wait();
    log('激活 ✓', 'ok');

    try {
      for (const l of rc.logs) {
        try {
          const p = turbine.interface.parseLog(l);
          if (p && p.name === 'TurbineActivated') log(`lockId = ${p.args.lockId}`, 'ok');
        } catch (_) {}
      }
    } catch (_) {}

    S.pre = await preflight(account);
    render();
    const left = S.pre.h;
    const lockH = Math.round(Number(S.pre.lockSeconds || 86400) / 3600);
    if (left > 0n) {
      toast('ok', '已激活', `剩余 ${fmt(left, 6)} AiLGNS 可再激活一次`);
    } else {
      toast('ok', '激活成功', `${lockH} 小时后可解锁`);
    }
  }

  async function runActivate() {
    if (S.busy) return;
    const account = S.pre && S.pre.account;
    if (!account) { toast('warn', '请先连接钱包', '连上后再点激活'); return; }

    busy(true);
    let plan = null;
    try {
      plan = await prepareActivate(account);
    } catch (e) {
      log(`准备激活失败：${shortErr(e)}`, 'err');
      toast('bad', '无法激活', shortErr(e));
      return;
    } finally {
      busy(false);
    }
    if (!plan) return;

    const slipPct = (Number(cfg.slippageBps) || 0) / 100;
    const rest = plan.h - plan.amount;
    const lockH = Math.round(Number(S.pre && S.pre.lockSeconds || 86400) / 3600);
    const body = `
      <div class="row"><span class="k">激活数量</span><span class="v mono">${fmt(plan.amount, 6)} AiLGNS</span></div>
      <div class="row"><span class="k">需付 DAI</span><span class="v mono">${fmt(plan.total, 4)}</span></div>
      <div class="row"><span class="k">其中手续费</span><span class="v mono">${fmt(plan.fee, 4)}（2.5%）</span></div>
      <div class="row"><span class="k">授权上限</span><span class="v mono">${fmt(plan.maxDaiIn, 4)}</span></div>
      <div class="row"><span class="k">滑点保护</span><span class="v mono">${slipPct.toFixed(2)}%</span></div>
      <div class="row"><span class="k">锁定期</span><span class="v mono">${lockH} 小时</span></div>
      ${plan.needSwap ? `
      <div class="row"><span class="k">DAI 余额</span><span class="v mono">${fmt(plan.bal, 2)}（差 ${fmt(plan.short, 2)}）</span></div>
      <div class="row"><span class="k">将卖出 AILGNS</span><span class="v mono">${fmt(plan.swapIn, 4)}</span></div>
      <div class="row"><span class="k">预计到账 DAI</span><span class="v mono">${fmt(plan.swapOut, 2)}</span></div>` : ''}
      ${rest > 0n ? `<div class="hint">激活后还剩 ${fmt(rest, 6)} AiLGNS 待激活（受单次上限限制）。</div>` : ''}
      ${plan.needSwap
        ? `<div class="hint">缺的 DAI 用钱包 AILGNS 卖出补齐（含 3% 卖出费，再多留 10 DAI）；${plan.needAilApprove ? '首次需 AILGNS 授权，' : ''}${plan.needApprove ? '激活前再授权 DAI。' : 'DAI 授权已有。'}</div>`
        : (plan.needApprove ? '<div class="hint">需要先做一次 DAI 授权，钱包里会多一次确认。</div>' : '<div class="hint">DAI 授权已有，可直接激活。</div>')}
      <div class="hint warn">确认后按链上实时价格成交，剩余 DAI 不会退回。${plan.needSwap ? '卖出后 DAI 仍不够会自动停止，不会继续激活。' : ''}</div>`;

    const ok = await confirmSheet({
      title: `确认激活 ${fmt(plan.amount, 6)} AiLGNS`,
      body,
      okText: plan.needSwap ? '卖出并激活' : '去钱包签名',
      cancelText: '再想想',
    });
    if (!ok) { log('已取消激活'); return; }

    busy(true);
    resShow('pending', plan.needSwap ? '正在卖出并激活' : '正在激活',
      plan.needSwap ? `先卖 ${fmt(plan.swapIn, 4)} AiLGNS，再激活 ${fmt(plan.amount, 6)} AiLGNS` : `${fmt(plan.amount, 6)} AiLGNS · 最多 ${fmt(plan.maxDaiIn, 4)} DAI`);
    try {
      await executeActivate(account, plan);
    } catch (e) {
      log(`激活失败：${shortErr(e)}`, 'err');
      toast('bad', '激活失败', shortErr(e));
      try { S.pre = await preflight(account); render(); } catch (_) {}
    } finally {
      busy(false);
    }
  }

  // 领取所有已到期的涡轮锁定；返回 {count, amount}
  async function claimUnlockedAll(C, account) {
    const RC = contracts(getRpcProvider());
    const ids = Array.from(await RC.turbine.locksOf(account)).map((x) => BigInt(x)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    if (!ids.length) return { count: 0, amount: 0n };
    const now = Math.floor(Date.now() / 1000);
    // 读操作全部走公共节点：钱包自定义 RPC 不稳定，曾导致 "missing revert data" 假失败
    const lks = await Promise.all(ids.map((id) => RC.turbine.lockOf(id).catch(() => null)));
    let ready = ids.filter((id, i) => {
      const lk = lks[i];
      return lk && !lk[3] && Number(lk[2]) <= now;
    });
    if (!ready.length) return { count: 0, amount: 0n };

    const amountOf = (id) => {
      const i = ids.findIndex((x) => x === id);
      return i >= 0 && lks[i] ? lks[i][1] : 0n;
    };

    // 先整批预演，失败再逐笔核对，避免一个 id 拖垮整笔交易
    try {
      await RC.turbine.claimUnlocked.staticCall(ready, { from: account });
    } catch (e) {
      log(`解锁预演失败：${shortErr(e)}，改为逐笔核对`, 'err');
      const ok = [];
      for (const id of ready) {
        try { await RC.turbine.claimUnlocked.staticCall([id], { from: account }); ok.push(id); }
        catch (err) { log(`lock #${id} 不可领：${shortErr(err)}`, 'err'); }
      }
      ready = ok;
    }
    if (!ready.length) return { count: 0, amount: 0n };

    const BATCH = 30;
    let sent = 0;
    let amount = 0n;
    for (let i = 0; i < ready.length; i += BATCH) {
      const chunk = ready.slice(i, i + BATCH);
      try {
        const tx = await sendTx(C.turbine, RC.turbine, 'claimUnlocked', [chunk], account);
        log(`解锁已发送 ${String(tx.hash).slice(0, 12)}…`);
        await tx.wait();
        sent += chunk.length;
        for (const id of chunk) amount += amountOf(id);
        log(`解锁 ${chunk.length} 笔 ✓`, 'ok');
      } catch (e) {
        // 批量估算/发送失败（常见 "missing revert data"）：逐笔再试，保住能领的那些
        log(`批量解锁失败：${shortErr(e)}，改逐笔尝试`, 'warn');
        for (const id of chunk) {
          try {
            const tx = await sendTx(C.turbine, RC.turbine, 'claimUnlocked', [[id]], account);
            await tx.wait();
            sent += 1;
            amount += amountOf(id);
            log(`lock #${id} ✓`, 'ok');
          } catch (err) {
            log(`lock #${id} ✗ ${shortErr(err)}`, 'err');
          }
        }
      }
    }
    if (!sent && ready.length) log('解锁全部失败：可能是节点估算失败或这些 lock 已被领取', 'warn');
    return { count: sent, amount };
  }

  /**
   * veAiLGNS 本金领取：合约是 claimUnlocked(uint256 id) 单笔，没有批量版本。
   * 逐个仓位预演（带 from，否则会被当成零地址调用而必然失败），只对可领的发交易。
   */
  async function claimVeUnlockedAll(C, account) {
    const RC = contracts(getRpcProvider());
    const ids = Array.from(await RC.ve.positionsOf(account)).map((x) => BigInt(x));
    if (!ids.length) return { count: 0, amount: 0n };
    // 读操作全部走公共节点，避免钱包 RPC 的 "missing revert data" 假失败
    const info = await Promise.all(ids.map((id) => Promise.all([
      RC.ve.positions(id).catch(() => null),
      RC.ve.claimableOf(id).catch(() => 0n),
    ])));
    const ready = [];
    ids.forEach((id, i) => {
      const [pos, cl] = info[i];
      if (!pos) return;
      if (pos[6]) return;            // closed
      if (Number(pos[1]) === 1) return; // 永久销毁仓位，本金不可赎
      if (BigInt(cl) > 0n) ready.push({ id, amount: BigInt(cl) });
    });
    if (!ready.length) return { count: 0, amount: 0n };

    let sent = 0;
    let amount = 0n;
    for (const r of ready) {
      try {
        await RC.ve.claimUnlocked.staticCall(r.id, { from: account });
      } catch (e) {
        log(`ve #${r.id} 不可领：${shortErr(e)}`, 'warn');
        continue;
      }
      const tx = await sendTx(C.ve, RC.ve, 'claimUnlocked', [r.id], account);
      log(`已发送 ${String(tx.hash).slice(0, 12)}… 等待确认`);
      await tx.wait();
      sent += 1;
      amount += r.amount;
      log(`ve 本金 #${r.id} ✓ ${fmt(r.amount, 6)} AiLGNS`, 'ok');
    }
    return { count: sent, amount };
  }

  async function revoke() {    if (S.busy) return;
    busy(true);
    try {
      const account = S.account || (await connect());
      if (!S.account) S.account = account.toLowerCase();
      await ensureChain();
      const signer = await getSigner();
      const daiW = new ethers.Contract(ADDR.DAI, ABI.erc20, signer);
      const daiR = new ethers.Contract(ADDR.DAI, ABI.erc20, getRpcProvider());
      const tx = await sendTx(daiW, daiR, 'approve', [ADDR.TURBINE, 0n], account);
      await tx.wait();
      log('已撤销 DAI → Turbine 授权', 'ok');
      S.pre = await preflight(S.account);
      render();
    } catch (e) {
      log(`撤销失败：${shortErr(e)}`, 'err');
    } finally {
      busy(false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 定时（页面开着才跑）                                                */
  /* ------------------------------------------------------------------ */

  function nowHm() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  async function tickAuto() {
    if (!cfg.auto || S.busy || !eth()) return;
    if (nowHm() < (cfg.autoAt || '00:10')) return;
    const day = await fetchDayCached();
    if (S.lastRun && Number(S.lastRun.day) >= day) return;
    if (S.attempt && S.attempt.day === day && Date.now() - S.attempt.ts < 15 * 60_000) return;
    S.attempt = { day, ts: Date.now() };
    if (!S.account) {
      try {
        const accts = await eth().request({ method: 'eth_accounts' });
        if (!accts || !accts.length) return;
        S.account = accts[0].toLowerCase();
      } catch (_) { return; }
    }
    log(`自动领取触发（${cfg.autoAt}，Day ${day}）`, 'ok');
    runClaims();
  }

  /* ------------------------------------------------------------------ */
  /* UI                                                                 */
  /* ------------------------------------------------------------------ */

  const logs = [];
  function log(msg, kind) {
    logs.push({ t: new Date().toLocaleTimeString('zh-CN', { hour12: false }), msg, kind: kind || 'info' });
    if (logs.length > 80) logs.shift();
    renderLog();
  }
  function renderLog() {
    const box = el('log');
    if (!box) return;
    box.innerHTML = logs.map((l) => `<div class="${l.kind}" title="${esc(l.msg)}">[${l.t}] ${esc(l.msg)}</div>`).join('');
    box.scrollTop = box.scrollHeight;
    const lc = el('logCount');
    if (lc) lc.textContent = String(logs.length);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer = null;
  // 操作反馈：顶部通栏结果条（对齐 helix-awake/power）
  // 三态：pending(已发出/等待确认) → ok(绿) / bad(红) / warn(橙)；info 用于普通提示
  // 动钱的动作不自动消失，只有点 × 才收；info 类 6 秒自动收
  const RES_ICON = { ok: '✓', bad: '!', warn: '!', pending: '⋯', info: 'i' };
  let resTimer = null;
  function resShow(kind, title, sub, autoHideMs) {
    const box = el('res');
    if (!box) return;
    box.setAttribute('data-k', kind || 'info');
    const ic = el('resI');
    if (ic) {
      ic.className = 'ric' + (kind === 'pending' ? ' busy' : '');
      ic.textContent = RES_ICON[kind] || '·';
    }
    const t = el('resT');
    const sm = el('resS');
    if (t) t.textContent = title || '';
    if (sm) sm.textContent = sub || '';
    box.classList.add('on');
    document.body.classList.add('hasres');
    // 两行文案在窄屏会折行，实测高度再撑开页面，避免压住页头
    document.body.style.setProperty('--resh', box.offsetHeight + 'px');
    clearTimeout(resTimer);
    if (autoHideMs) resTimer = setTimeout(resHide, autoHideMs);
  }
  function resHide() {
    const box = el('res');
    if (!box) return;
    box.classList.remove('on');
    document.body.classList.remove('hasres');
    document.body.style.removeProperty('--resh');
    clearTimeout(resTimer);
  }

  // 兼容原 toast(kind, title, sub) 调用：走同一个通栏结果条
  function toast(kind, title, sub) {
    if (arguments.length === 2) { sub = ''; }
    resShow(kind, title, sub, kind === 'info' ? 6000 : 0);
  }

  const el = (id) => document.getElementById(id);
  function setHtml(id, html) { const n = el(id); if (n) n.innerHTML = html; }

  // 钱包按钮只用 textContent 写入账户，避免把钱包返回的字符串当 HTML
  function paintWallet() {
    const b = el('btnConnect');
    if (!b) return;
    if (typeof document.createElement !== 'function') {
      b.innerHTML = `<span class="wdot"></span>${esc(short(S.account))}`;
      return;
    }
    b.textContent = '';
    const dot = document.createElement('span');
    dot.className = 'wdot';
    b.appendChild(dot);
    b.appendChild(document.createTextNode(short(S.account)));
  }

  function renderStatus() {
    const p = S.pre;
    try { document.body.setAttribute('aria-busy', S.fetching ? 'true' : 'false'); } catch (_) {}
    const connected = !!S.account;
    const chainOk = p ? p.chainOk : null;
    setHtml('status', `
      <span><span class="dot ${connected ? (chainOk === null ? '' : chainOk ? 'on' : 'off') : ''}"></span>${connected ? '已连接' : '未连接钱包'}</span>
      <span>Day ${p && p.day ? p.day : currentDay()}</span>
      <span>Anubis ${chainOk === null ? '—' : chainOk ? '6714 ✓' : '非 6714'}</span>
      ${p && p.ms !== undefined && !p.stale ? `<span class="dim">读取 ${Math.max(1, p.ms)}ms</span>` : (S.fetching ? '<span class="dim">读取中…</span>' : '')}
      ${S.lastRun && p && S.lastRun.day === p.day ? '<span class="chip ok">今日已领取</span>' : ''}
    `);
  }

  // 顶部状态条：有可领 → 醒目提示可领几项；全 0 → 醒目「暂无可领」+ 下次结算倒计时
  function renderBar() {
    const p = S.pre;
    const bar = el('nbar');
    if (!bar) return;
    const has = (x) => x && x > 0n;

    if (!S.account) {
      bar.className = 'nbar idle';
      bar.innerHTML = `
        <div class="nic">🔗</div>
        <div class="ntxt"><b>连接钱包后显示可领额度</b><span>不读取、不签名，连上才查</span></div>
        <button class="nbtn" data-nact="connect">连接钱包</button>`;
      bar.querySelectorAll('[data-nact]').forEach((b) => { b.onclick = () => connect().then(() => refresh()).catch(() => {}); });
      return;
    }
    if (!p || (p.stage === 'core' && !p.stale)) {
      bar.className = 'nbar skel';
      bar.innerHTML = `
        <div class="nic">·</div>
        <div class="ntxt"><b>正在读取可领额度…</b><span>${p ? `已读到待激活 ${fmt(p.h, 6)} · DAI ${fmt(p.daiBal, 2)}，正在算可领` : '先出核心数字，算力与动态 proof 随后补齐'}</span></div>
        <div class="nchip">读取中</div>`;
      return;
    }

    const items = [];
    if (has(p.total)) items.push(['排放', p.total]);
    if (has(p.unlockable)) items.push(['解锁', p.unlockable]);
    if (has((p.ve && p.ve.claimable) || 0n)) items.push(['本金', p.ve.claimable]);
    const sum = (p.total || 0n) + (p.unlockable || 0n) + ((p.ve && p.ve.claimable) || 0n);

    if (items.length) {
      bar.className = 'nbar';
      const stale = p.stale ? '<span class="dim">（上次数据，正在刷新）</span>' : '';
      bar.innerHTML = `
        <div class="nic">↓</div>
        <div class="ntxt">
          <b>${items.length} 项待领取，共 ${fmt(sum, 6)} AiLGNS ${stale}</b>
          <span>${items.map(([n, v]) => `${n} ${fmt(v, 6)}`).join(' · ')}</span>
        </div>
        <button class="nbtn" data-nact="claim" ${S.busy ? 'disabled' : ''}>奖励全部领取</button>`;
    } else {
      bar.className = 'nbar zero';
      const left = nextSettleIn();
      bar.innerHTML = `
        <div class="nic">✓</div>
        <div class="ntxt">
          <b>暂无可领${p.stale ? '<span class="dim">（正在刷新）</span>' : ''}</b>
          <span>五项全部为 0 · 链上已确认</span>
        </div>
        ${left > 0 ? `<div class="nchip">下次结算 ${fmtCountdown(Math.floor(Date.now() / 1000) + left)}</div>` : ''}`;
    }
    bar.querySelectorAll('[data-nact]').forEach((b) => {
      b.onclick = () => { if (b.getAttribute('data-nact') === 'claim') runClaims(); };
    });
  }

  function kpi(k, v, unit, sub, cls) {
    return `<div><span>${k}</span><b>${v}${unit ? `<em>${unit}</em>` : ''}</b>${sub ? `<i class="${cls || ''}">${sub}</i>` : ''}</div>`;
  }

  // II 版顶部：左环（三笔构成）+ 中三行金额 + 右成本栏
  function heroII(p) {
    const q = p.quote || { buy: 0n, fee: 0n, total: 0n };
    const enough = p.daiBal >= q.total;
    const loadingAmounts = p.stage === 'core';
    // 三笔 = 进涡轮（排放三笔）+ 解锁回钱包 + ve 本金回钱包
    const toTurbine = p.total;
    const unlockAmt = p.unlockable || 0n;
    const veAmt = (p.ve && p.ve.claimable) || 0n;
    const parts = [toTurbine, unlockAmt, veAmt];
    const sum = parts.reduce((a, b) => a + b, 0n);
    const pct = (x) => (sum > 0n ? Number((x * 10000n) / sum) / 100 : 0);
    const a = pct(parts[0]), b = pct(parts[1]);
    const stop1 = a, stop2 = a + b;
    const ring = sum > 0n
      ? `background:conic-gradient(#1930f7 0 ${stop1}%, #6c1ef1 ${stop1}% ${stop2}%, #c00bea ${stop2}% 100%)`
      : 'background:conic-gradient(#e6e9f5 0 100%)';

    const row = (cls, name, amount, note) => `<div>
      <span><i class="${cls}"></i>${name}</span>
      ${loadingAmounts ? '<b class="sk sk-lg" style="width:96px"></b>' : `<b class="${amount > 0n ? '' : 'zero'}">${amount > 0n ? fmt(amount, 6) : '—'}</b>`}
    </div>`;

    const costTxt = q.total > 0n ? `${fmt(q.total, 4)}<em>DAI</em>` : '—';
    const costSub = q.total > 0n
      ? (enough ? `余额 ${fmt(p.daiBal, 2)} · 够` : `余额 ${fmt(p.daiBal, 2)} · 差 ${fmt(q.total - p.daiBal, 2)}`)
      : (p.h > 0n ? '报价读取中' : '领取后再激活');

    return `<div class="hring">
        <div class="ring" style="${ring}">
          <div class="rc">${loadingAmounts ? '<b class="sk sk-lg" style="width:74px;margin:0 auto"></b>' : `<b class="${sum > 0n ? '' : 'zero'}">${fmt(sum, 6)}</b>`}<u>本次可领</u></div>
        </div>
      </div>
      <div class="hmain">
        <div class="hcol">
          ${row('seg1', '待激活进涡轮', toTurbine)}
          ${row('seg2', '解锁回钱包', unlockAmt)}
          ${row('seg3', '本金回钱包', veAmt)}
        </div>
        <div class="hside">
          <div>
            <span>${p.quoteIsEstimate && q.total > 0n ? '预计需付' : '激活需付'}</span>
            <b>${costTxt}</b>
            <i class="${q.total > 0n ? (enough ? 'ok' : 'bad') : ''}">${costSub}</i>
          </div>
          <div>
            <span>下次解锁</span>
            <b class="cd2" id="cdown">${p.lockedCount > 0 ? fmtCountdown(p.nextUnlock) : '—'}</b>
            <i>${p.lockedCount > 0 ? `${p.lockedCount} 笔锁仓中` : '无锁仓'}</i>
          </div>
        </div>
      </div>`;
  }
  // ── C2 版式：品牌渐变总数 + 两栏构成 + 涡轮行 ──
  function c2Kpi(p) {
    const veClaim = (p.ve && p.ve.claimable) || 0n;
    const total = (p.total || 0n);
    const release = (p.unlockable || 0n) + veClaim;
    const gAmt = gaugeSelAmount();
    const sum = total + release + gAmt;
    const loading = p.stage === 'core';
    const big = loading
      ? '<b class="sk sk-lg" style="width:150px;display:inline-block;height:34px"></b>'
      : `${fmt(sum, 6)}<i>AiLGNS</i>`;
    const split = loading
      ? '<span class="sk" style="width:70px;display:inline-block"></span>'
      : `<span>奖励 <b>${fmt(total, 6)}</b></span><span>LP 排放 <b>${fmt(gAmt, 6)}</b></span><span>释放 <b>${fmt(release, 6)}</b></span>`;
    const hasClaim = sum > 0n;
    const wbal = `<span class="wl">钱包</span><span>AiLGNS <b>${loading ? '—' : fmt(p.walletAilgns || 0n, 2)}</b></span><span class="wd"></span><span>DAI <b>${loading ? '—' : fmt(p.daiBal || 0n, 2)}</b></span>`;
    return `<div class="c2kpi${hasClaim ? ' has' : ''}"><div class="lab">今天可领</div><div class="amt">${big}</div><div class="split">${split}</div><div class="wbal">${wbal}</div></div>`;
  }

  function c2Col(tag, total, rows, loading) {
    const head = loading
      ? '<b class="sk sk-lg" style="width:66px;display:inline-block"></b>'
      : `${fmt(total || 0n, 6)}<i>AiLGNS</i>`;
    const body = loading
      ? '<li><span class="sk" style="width:100%"></span></li>'
      : rows.map(([n, v]) => `<li class="${(v || 0n) > 0n ? '' : 'zero'}"><span>${n}</span><b>${(v || 0n) > 0n ? fmt(v, 6) : '—'}</b></li>`).join('');
    return `<section class="c2col"><div class="tag">${tag}</div><div class="n">${head}</div><ul>${body}</ul></section>`;
  }

  function c2Grid(p) {
    const veClaim = (p.ve && p.ve.claimable) || 0n;
    const unlock = p.unlockable || 0n;
    const loading = p.stage === 'core';
    const capped = p.grossTotal > p.total
      ? `<div class="hint warn" style="padding:9px 2px 0">额度合计 ${fmt(p.grossTotal, 6)}，其中 ${fmt(p.grossTotal - p.total, 6)} 受 NFT 额度限制，留在金库</div>`
      : '';
    return `<div class="c2grid">
      ${c2Col('① 领取奖励', p.total + gaugeSelAmount(), [
        ['个人排放', p.staticAmount],
        ['社区排放', p.dynamicGross],
        ['LP 空投', p.lpAmount],
        ['Gauge LP 排放', gaugeSelAmount()],
      ], loading)}
      ${c2Col('② 释放', unlock + veClaim, [
        ['涡轮解锁', unlock],
        ['ve 本金', veClaim],
        ['锁仓中', p.lockedAmount],
      ], loading)}
    </div>${capped}`;
  }

  function c2Turb(p) {
    const q = p.quote || { total: 0n };
    const loading = p.stage === 'core';
    const amt = loading ? '—' : (p.h > 0n ? fmt(p.h, 6) : '—');
    const cost = q.total > 0n
      ? `花 ${fmt(q.total, 4)} DAI`
      : (p.h > 0n ? '报价读取中' : '领取后可激活');
    const lockH = Math.round(Number(p.lockSeconds || 86400) / 3600);
    const lockRows = (p.lockCount > 0 || p.lockedAmount > 0n || p.unlockable > 0n) ? `
      <ul>
        <li><span>锁仓中</span><b>${loading ? '—' : fmt(p.lockedAmount, 6)}</b></li>
        <li class="cd"><span>到期可领</span><b>${loading ? '—' : fmt(p.unlockable, 6)}${
          p.lockedCount > 0 && p.nextUnlock ? ` · <i id="cdown" style="font-style:normal">${fmtCountdown(p.nextUnlock)}</i>` : ''
        }</b></li>
      </ul>` : '';
    return `<section class="c2col c2turb">
      <div class="head">
        <div>
          <div class="tag">③ 涡轮</div>
          <div class="n">${amt}<i>AiLGNS</i></div>
          <div class="sub">按实时价买入 · 锁 ${lockH}h 后回钱包</div>
        </div>
        <div class="v">${cost}</div>
      </div>
      ${lockRows}
    </section>`;
  }

  function kpiSkeleton(k) {
    return `<div><span>${k}</span><b class="sk sk-lg" style="width:58%;margin:6px 0 7px"></b><i class="sk" style="width:40%"></i></div>`;
  }
  function claimRow(name, desc, amount, loading) {
    if (loading) {
      return `<div class="it">
      <div class="n">${name}<small>${desc}</small></div>
      <div class="a"><b class="sk sk-lg" style="width:78px;display:inline-block"></b></div>
    </div>`;
    }
    const zero = amount === undefined || amount === 0n;
    return `<div class="it${zero ? ' zero' : ''}">
      <div class="n">${name}<small>${desc}</small></div>
      <div class="a">${zero ? '—' : fmt(amount, 6)}<small>${zero ? '暂无' : 'AiLGNS'}</small></div>
    </div>`;
  }

  // 未连接/读取中：与 heroII 同骨架的空态，避免布局跳动
  function heroIdle(hint) {
    const dim = () => '<b class="zero">—</b>';
    return `<div class="hring">
        <div class="ring" style="background:conic-gradient(#e6e9f5 0 100%)">
          <div class="rc"><b>—</b><u>可领</u></div>
        </div>
      </div>
      <div class="hmain">
        <div class="hcol">
          <div><span><i class="seg1"></i>待激活进涡轮</span>${dim()}</div>
          <div><span><i class="seg2"></i>解锁回钱包</span>${dim()}</div>
          <div><span><i class="seg3"></i>本金回钱包</span>${dim()}</div>
        </div>
        <div class="hside">
          <div><span>激活需付</span><b>—</b><i>${hint || '按实时报价'}</i></div>
          <div><span>下次解锁</span><b>—</b><i>无锁仓</i></div>
        </div>
      </div>`;
  }

  // 算力 / 锁仓本金（veAiLGNS）双栏卡
  function powerCard(p) {
    const pw = p.power || { total: 0n, active: 0n, pending: 0n, decayed: 0n };
    const v = p.ve || { principal: 0n, remaining: 0n, released: 0n, claimable: 0n, perEpoch: 0n, count: 0, ids: [] };
    const hasPower = pw.total > 0n;
    const actPct = hasPower ? Number((pw.active * 10000n) / pw.total) / 100 : 0;
    const decPct = hasPower ? Math.max(0, 100 - actPct) : 0;
    const hasVe = v.principal > 0n;
    const lockEpochs = v.ids.length ? v.ids[0].lockEpochs : 0;
    const endEpoch = v.lastEpochEnd || 0;
    const relPct = hasVe ? Math.min(100, Number((v.released * 10000n) / v.principal) / 100) : 0;

    const powerHtml = `<div>
      <div class="abt"><span>算力</span><b>Power</b></div>
      <div class="big"><b>${hasPower ? fmt(pw.active, 2) : '—'}</b><em>生效</em></div>
      <div class="s">${hasPower ? `累计纳入 ${fmt(pw.total, 2)} · 衰减 ${fmt(pw.decayed, 2)}` : '暂无 Power 累积'}</div>
      <div class="seg"><i class="a" style="width:${actPct}%"></i><i class="c" style="width:${decPct}%"></i></div>
      <div class="progt"><span>生效 ${actPct.toFixed(1)}%</span><span>衰减 ${decPct.toFixed(1)}%</span></div>
      <div class="krow"><span>待生效</span><b>${fmt(pw.pending, 2)}</b></div>
    </div>`;

    const veHtml = `<div>
      <div class="abt"><span>锁仓本金</span><b>${p.epoch ? `Epoch ${p.epoch}` : 'veAiLGNS'}</b></div>
      <div class="big"><b class="${v.claimable > 0n ? 'g' : ''}">${hasVe ? fmt(v.claimable, 6) : '—'}</b><em>可领</em></div>
      <div class="s">${hasVe ? `初始 ${fmt(v.principal, 6)} · 已释放 ${fmt(v.released, 6)}` : '无锁仓仓位'}</div>
      <div class="prog"><i style="width:${relPct}%"></i></div>
      <div class="progt"><span>已释放 ${relPct.toFixed(1)}%</span><span>${endEpoch ? `锁至 Epoch ${endEpoch}` : ''}</span></div>
      <div class="krow"><span>每 Epoch</span><b>+${fmt(v.perEpoch, 6)}</b></div>
    </div>`;

    return `<section class="card pcard"><div class="dual">${powerHtml}${veHtml}</div></section>`;
  }


  /* ------------------------------------------------------------------ */
  /* Gauge LP 排放（方案 2：折叠账本 + 勾选，默认折叠、默认全选）        */
  /* ------------------------------------------------------------------ */
  const pctOf = (a, b) => (!b || b === 0n ? 0 : Number(a) / Number(b) * 100);

  function gaugePools() {
    const g = S.pre && S.pre.gauge;
    return g && Array.isArray(g.pools) ? g.pools.filter(Boolean) : [];
  }
  function gaugeAvail() {
    return gaugePools().filter((x) => !S.gaugeDone[x.pair] && x.pending > 0n);
  }
  // S.gaugeSel === null 表示「全部可领的都选上」（新数据进来也自动全选）
  function isGaugeSel(pair) {
    if (!S.gaugeSel) return gaugeAvail().some((x) => x.pair === pair);
    return S.gaugeSel.has(pair);
  }
  function gaugeSelSet() {
    return S.gaugeSel ? new Set(S.gaugeSel) : new Set(gaugeAvail().map((x) => x.pair));
  }

  function gaugeSelAmount() {
    return gaugeAvail().filter((x) => isGaugeSel(x.pair)).reduce((a, b) => a + b.pending, 0n);
  }

  function gaugeCard(p) {
    if (!p) return '';
    const pools = gaugePools();
    if (!pools.length) return '';
    const loading = p.stage === 'core';
    const total = pools.reduce((a, b) => a + b.pending, 0n);
    const avail = gaugeAvail();
    const cnt = avail.filter((x) => isGaugeSel(x.pair)).length;
    const amt = avail.filter((x) => isGaugeSel(x.pair)).reduce((a, b) => a + b.pending, 0n);
    const allOn = avail.length > 0 && avail.every((x) => isGaugeSel(x.pair));
    const open = !!S.gaugeOpen;
    const rows = pools.map((x) => {
      const done = S.gaugeDone[x.pair] || x.pending === 0n;
      const on = !done && isGaugeSel(x.pair);
      const pc = pctOf(x.lp, x.totalS);
      const sub = done
        ? '已领取 · 已到钱包'
        : (x.lp > 0n ? `我的 LP ${fmt(x.lp, 2)}${pc > 0 ? ` · 占池 ${pc.toFixed(2)}%` : ''}` : '未提供 LP');
      return `<tr data-gpair="${x.pair}" class="${on ? 'on' : ''}${done ? ' done' : ''}">
        <td style="width:26px"><span class="gck${on ? ' on' : ''}"><span>✓</span></span></td>
        <td><span class="nm">${esc(x.name)}</span><span class="sm">${sub}</span></td>
        <td class="rt">${done ? '—' : fmt(x.pending, 6)}</td>
      </tr>`;
    }).join('');
    return `<section class="gfold${open ? ' open' : ''}" id="gfold">
      <div class="grow" data-gg="toggle">
        <div>
          <div class="lab">Gauge LP 排放</div>
          <div class="vb">${loading ? '—' : fmt(total, 6)}<i>AiLGNS</i></div>
        </div>
        <div class="rt"><span>${pools.length} 个池 · 明细</span><span class="gchev">▾</span></div>
      </div>
      <div class="gbody" id="gbody" style="max-height:${open ? 'none' : '0'}">
        <div class="ginner">
          <div class="gselall"><span>领取后直接到钱包，每池一笔</span>
            <span style="display:flex;align-items:center;gap:6px">全选<span class="gck${allOn ? ' on' : ''}" data-gg="all"><span>✓</span></span></span></div>
          <table class="gtable">
            <thead><tr><th style="width:26px"></th><th>池</th><th class="rt">可领 AiLGNS</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="gbar">
          <div class="sum">已选 <b>${cnt} 个池 · 需签 ${cnt} 笔</b></div>
          <span class="gtip">随下方「奖励全部领取」一起领</span>
        </div>
      </div>
    </section>`;
  }

  function bindGauge() {
    const root = el('gfold');
    if (!root) return;
    const head = root.querySelector('[data-gg="toggle"]');
    if (head) head.onclick = () => {
      S.gaugeOpen = !S.gaugeOpen;
      root.classList.toggle('open', S.gaugeOpen);
      const body = el('gbody');
      if (!body) return;
      if (S.gaugeOpen) {
        body.style.maxHeight = body.scrollHeight + 'px';
        setTimeout(() => { if (S.gaugeOpen) body.style.maxHeight = 'none'; }, 480);
      } else {
        body.style.maxHeight = body.scrollHeight + 'px';
        requestAnimationFrame(() => { body.style.maxHeight = '0px'; });
      }
    };
    root.querySelectorAll('[data-gpair]').forEach((tr) => {
      tr.onclick = () => {
        const pair = tr.getAttribute('data-gpair');
        if (S.gaugeDone[pair]) return;
        const sel = gaugeSelSet();
        if (sel.has(pair)) sel.delete(pair); else sel.add(pair);
        S.gaugeSel = sel;
        refreshGaugeUI();
      };
    });
    const all = root.querySelector('[data-gg="all"]');
    if (all) all.onclick = (e) => {
      e.stopPropagation();
      const set = gaugeSelSet();
      const list = gaugeAvail();
      const on = list.length > 0 && list.every((x) => set.has(x.pair));
      list.forEach((x) => { if (on) set.delete(x.pair); else set.add(x.pair); });
      S.gaugeSel = set;
      refreshGaugeUI();
    };
  }

  function refreshGaugeUI() {
    const root = el('gfold');
    if (!root) return;
    const pools = gaugePools();
    let cnt = 0;
    let amt = 0n;
    pools.forEach((x) => {
      const tr = root.querySelector(`[data-gpair="${x.pair}"]`);
      if (!tr) return;
      const done = S.gaugeDone[x.pair] || x.pending === 0n;
      const on = !done && isGaugeSel(x.pair);
      tr.classList.toggle('on', on);
      const ck = tr.querySelector('.gck');
      if (ck) ck.classList.toggle('on', on);
      if (on) { cnt += 1; amt += x.pending; }
    });
    const avail = gaugeAvail();
    const allOn = avail.length > 0 && avail.every((x) => isGaugeSel(x.pair));
    const all = root.querySelector('[data-gg="all"]');
    if (all) all.classList.toggle('on', allOn);
    const sum = root.querySelector('.gbar .sum b');
    if (sum) sum.textContent = `已选 ${cnt} 个池 · 需签 ${cnt} 笔`;
    const tip = root.querySelector('.gtip');
    if (tip) tip.textContent = cnt ? `含 ${fmt(amt, 6)} AiLGNS` : '未勾选池，本次不领 LP 排放';
  }

  async function runGaugeClaim() {
    if (S.busy) return;
    const todo = gaugeAvail().filter((x) => isGaugeSel(x.pair));
    if (!todo.length) { toast('info', '还没选池子', '先勾选要领取的池'); return; }
    const account = S.account || await connect();
    if (!account) return;
    S.account = String(account).toLowerCase();
    busy(true);
    try {
      const signer = await getSigner();
      const C = contracts(signer);
      const RC = contracts(getRpcProvider());
      resShow('pending', '正在领取 LP 排放', `共 ${todo.length} 笔 · 每池一笔，直接到钱包`);
      let ok = 0;
      for (let i = 0; i < todo.length; i += 1) {
        const x = todo[i];
        busy(true, { i: i + 1, n: todo.length });
        log(`Gauge LP ${i + 1}/${todo.length} · ${x.name} ${fmt(x.pending, 6)} AiLGNS`);
        try {
          const tx = await sendTx(C.gauge, RC.gauge, 'claim', [x.pair], S.account);
          log(`已发送 ${tx.hash.slice(0, 12)}… 等待确认`);
          await tx.wait();
          S.gaugeDone[x.pair] = true;
          if (S.gaugeSel) S.gaugeSel.delete(x.pair);
          ok += 1;
          log(`${x.name} ✓ 已到钱包`, 'ok');
        } catch (e) {
          log(`${x.name} ✗ ${shortErr(e)}`, 'err');
        }
      }
      try { S.pre = await preflight(S.account); } catch (_) {}
      S.gaugeSel = null;
      render();
      resHide();
      if (ok) toast('ok', '领取完成', `${ok} 笔 AiLGNS 已到钱包`);
      else toast('bad', '没有成功', '看下方日志里的错误');
    } catch (e) {
      log(`LP 排放领取失败：${shortErr(e)}`, 'err');
      toast('bad', '执行失败', shortErr(e));
    } finally {
      busy(false);
    }
  }


  function extraText(parts) {
    return (parts || []).filter((x) => x.amount > 0n).map((x) => `${fmt(x.amount, 6)} ${x.symbol}`).join(' + ');
  }
  // 「④ 其他奖励」卡：投票者手续费 / 治理激励 / LFEO，随「奖励全部领取」一起领
  // 连上钱包就显示（没有可领时为 —），方便一眼确认这一块已生效
  function extraCard(p) {
    const e = p && p.extra;
    if (!e) return '';
    const has = (a) => a && a.length;
    const feeTxt = has(e.feeParts) ? extraText(e.feeParts) : '—';
    const incTxt = has(e.incParts) ? extraText(e.incParts) : '—';
    const lfTxt = e.lfeoTotal > 0n ? `${fmt(e.lfeoTotal, 6)} AiLGNS` : '—';
    const feeSub = has(e.feeRows) ? `${e.feeRows.length} 条可领` : '暂无可领';
    const incSub = has(e.incRows) ? `${e.incRows.length} 条可领` : '暂无可领';
    const lfSub = has(e.lfeoIds) ? `${e.lfeoIds.length} 笔可领` : '暂无可领';
    const xsum = e.count ? '已并入「奖励全部领取」' : (e.ready ? '暂无可领取的其他奖励' : '读取失败，点刷新重试');
    return `<section class="c2col xcard"><div class="tag">④ 其他奖励</div>
      <div class="xrow"><span class="xn">投票者手续费<small>${feeSub}</small></span><b>${feeTxt}</b></div>
      <div class="xrow"><span class="xn">治理激励<small>${incSub}</small></span><b>${incTxt}</b></div>
      <div class="xrow"><span class="xn">LFEO 奖励<small>${lfSub}</small></span><b>${lfTxt}</b></div>
      <div class="xsum">${xsum}</div></section>`;
  }
  function bonusRowsText(rows, syms) {
    return (syms || []).map((sym, i) => {
      const v = rows.reduce((a, r) => a + (r.amounts[i] || 0n), 0n);
      return v > 0n ? `${fmt(v, 6)} ${sym}` : '';
    }).filter(Boolean).join(' + ');
  }
  // 其他奖励的领取步骤：与官网一致，fee 全局 claim(epochs)、fee 分池 claimFor(epochs,pairs)、
  // 激励 claim(epochs,pairs)，都按 20 条一片；LFEO 逐 id claim(id)。
  function bonusSteps(pre) {
    const e = pre && pre.extra;
    const out = [];
    if (!e) return out;
    const feePlain = e.feeRows.filter((r) => !r.pair);
    for (let i = 0; i < feePlain.length; i += 20) {
      const chunk = feePlain.slice(i, i + 20);
      out.push({
        name: `投票者手续费 ×${chunk.length}`, amount: 0n, amountText: bonusRowsText(chunk, e.feeSyms),
        call: (c, rc, a) => sendTx(c.fee, rc.fee, 'claim', [chunk.map((r) => r.epoch)], a),
      });
    }
    const feePair = e.feeRows.filter((r) => !!r.pair);
    for (let i = 0; i < feePair.length; i += 20) {
      const chunk = feePair.slice(i, i + 20);
      out.push({
        name: `投票者手续费（分池）×${chunk.length}`, amount: 0n, amountText: bonusRowsText(chunk, e.feeSyms),
        call: (c, rc, a) => sendTx(c.fee, rc.fee, 'claimFor', [chunk.map((r) => r.epoch), chunk.map((r) => r.pair)], a),
      });
    }
    for (let i = 0; i < e.incRows.length; i += 20) {
      const chunk = e.incRows.slice(i, i + 20);
      out.push({
        name: `治理激励 ×${chunk.length}`, amount: 0n, amountText: bonusRowsText(chunk, e.incSyms),
        call: (c, rc, a) => sendTx(c.inc, rc.inc, 'claim', [chunk.map((r) => r.epoch), chunk.map((r) => r.pair)], a),
      });
    }
    (e.lfeoIds || []).forEach((x) => out.push({
      name: `LFEO 奖励 #${x.id}`, amount: x.amount, amountText: `${fmt(x.amount, 6)} AiLGNS`,
      call: (c, rc, a) => sendTx(c.lfeo, rc.lfeo, 'claim', [x.id], a),
    }));
    return out;
  }

  function renderBody() {
    const p = S.pre;
    if (!p) {
      setHtml('flow', '');
      setHtml('assetbar', '');
      setHtml('kpis', '<div class="c2kpi"><div class="lab">今天可领</div><div class="amt" style="font-size:40px;letter-spacing:2px">—</div><div class="split"><span>奖励 —</span><span>释放 —</span><span>涡轮另算</span></div></div>');
      setHtml('body', `
        <div class="c2grid">
          <section class="c2col"><div class="tag">① 领取奖励</div><div class="n">—</div>
            <ul><li><span>个人排放</span><b>—</b></li><li><span>社区排放</span><b>—</b></li><li><span>LP 空投</span><b>—</b></li></ul></section>
          <section class="c2col"><div class="tag">② 释放</div><div class="n">—</div>
            <ul><li><span>涡轮解锁</span><b>—</b></li><li><span>ve 本金</span><b>—</b></li><li><span>锁仓中</span><b>—</b></li></ul></section>
        </div>
        <section class="c2col c2turb">
          <div class="head"><div><div class="tag">③ 涡轮</div><div class="n">—<i>AiLGNS</i></div><div class="sub">按实时价买入 · 锁 24h 后回钱包</div></div><div class="v">连接钱包后读取成本</div></div>
        </section>
      `);
      return;
    }

    const q = p.quote;
    const enough = p.daiBal >= q.total;
    const okCount = [p.staticAmount, p.dynamicAmount, p.lpAmount].filter((x) => x > 0n).length;
    const lockHours = Math.round(Number(p.lockSeconds || 86400) / 3600);
    const priceWei = p.h > 0n && q.total > 0n ? (q.total * 10n ** 18n) / p.h : 0n;
    const nowS = Math.floor(Date.now() / 1000);
    const lockTotal = Number(p.lockSeconds || 86400);
    const lockRemain = p.nextUnlock ? Math.max(0, Number(p.nextUnlock) - nowS) : 0;
    const lockPct = p.nextUnlock ? Math.max(3, Math.min(100, Math.round((1 - lockRemain / lockTotal) * 100))) : 0;

    const veClaimable = (p.ve && p.ve.claimable) || 0n;
    const loadingAmounts = p.stage === 'core';

    const step1 = `<section class="card step">
      <div class="sh"><span class="no">01</span><div><h3>领取排放与空投</h3><p>三笔进 Turbine，解锁与本金回钱包</p></div></div>
      ${claimRow('个人排放', 'Power 累积 · 不占 NFT 额度', p.staticAmount, loadingAmounts)}
      ${claimRow('社区动态排放', p.dynamicGross > p.dynamicAmount
        ? `额度 · 本次可进涡轮 ${fmt(p.dynamicAmount, 6)}（NFT 额度不足）`
        : '受 Production NFT 的 DAI 额度限制', p.dynamicGross, loadingAmounts)}
      ${claimRow('LP 空投', '领取后直接进入涡轮待激活', p.lpAmount, loadingAmounts)}
      ${claimRow('veAiLGNS 本金', p.ve && p.ve.count
        ? `已释放 ${fmt(p.ve.released, 6)} · 领回钱包`
        : '无锁仓本金', veClaimable, loadingAmounts)}
      <div class="foot"><span>本次进涡轮</span><b>${loadingAmounts ? '<span class="sk sk-lg" style="width:88px;display:inline-block"></span>' : `${fmt(p.total, 6)}<em>AiLGNS</em>`}</b></div>
      ${p.grossTotal > p.total ? `<div class="footnote">额度合计 ${fmt(p.grossTotal, 6)}，其中 ${fmt(p.grossTotal - p.total, 6)} 受 NFT 额度限制，留在金库</div>` : ''}
    </section>`;

    const step2 = `<section class="card step">
      <div class="sh"><span class="no">02</span><div><h3>参与涡轮激活</h3><p>按实时价用 DAI 买入等量 AiLGNS，锁定 ${lockHours}h</p></div></div>
      <div class="stats">
        ${kpi('单价', priceWei > 0n ? fmt(priceWei, 2) : '—', priceWei > 0n ? 'DAI' : '', priceWei > 0n ? '每 1 AiLGNS（含费）' : '')}
        ${kpi('手续费', q.total > 0n ? fmt(q.fee, 4) : '—', q.total > 0n ? 'DAI' : '', q.total > 0n ? `费率 2.5%` : '')}
        ${kpi('滑点上限', `${(cfg.slippageBps / 100).toFixed(2)}%`, '', '授权按上限预留')}
        ${kpi('DAI 余额', fmt(p.daiBal, 2), 'DAI', q.total > 0n ? (enough ? '可覆盖本次' : '不足') : '', q.total > 0n ? (enough ? 'ok' : 'bad') : '')}
      </div>
      ${p.h > 0n && q.total > 0n && !enough ? `<div class="hint err">需要 ${fmt(q.total, 2)} DAI，余额 ${fmt(p.daiBal, 2)}：先换点 DAI，或降低单次激活上限。</div>` : ''}
      ${p.h <= 0n ? '<div class="hint">先把领取额度领进涡轮，再回来激活。</div>' : ''}
    </section>`;

    const step3 = p.lockCount > 0 ? `<section class="card step">
      <div class="sh"><span class="no">03</span><div><h3>涡轮锁仓</h3><p>到期后领回</p></div><span class="st">${p.lockCount} 笔</span></div>
      <div class="rows">
        <div class="row"><span class="k">未到期</span><span class="v mono">${fmt(p.lockedAmount, 6)} AiLGNS</span></div>
        <div class="row"><span class="k">到期可领</span><span class="v mono">${fmt(p.unlockable, 6)} AiLGNS</span></div>
      </div>
      ${p.lockedCount > 0 ? `<div class="bar"><i style="width:${lockPct}%"></i></div>
      <div class="barnote"><span>最近一笔锁仓进度 ${lockPct}%</span><span><b class="mono" id="cdown">${fmtCountdown(p.nextUnlock)}</b> 后解锁</span></div>` : ''}
    </section>` : '';

    const resultCard = (S.claimRows && S.claimRows.length) ? `<section class="card step">
      <div class="sh"><span class="no">✓</span><div><h3>本次领取结果</h3><p>${S.claimRows.filter((r) => r.status === 'ok').length}/${S.claimRows.length} 笔成功</p></div></div>
      <div class="rows">
        ${S.claimRows.map((r) => `<div class="row"><span class="k">${esc(r.name)}</span><span class="v mono">${r.text || fmt(r.amount, 6)} <span class="chip ${r.status === 'ok' ? 'ok' : r.status === 'err' ? 'err' : 'warn'}">${r.status === 'ok' ? '已领' : r.status === 'err' ? '失败' : '跳过'}</span></span></div>`).join('')}
      </div>
    </section>` : '';

    const notes = p.notes.length ? `<div class="hint warn">${p.notes.map(esc).join('<br>')}</div>` : '';
    const cur = p.total > 0n || veClaimable > 0n || p.unlockable > 0n ? 1 : p.h > 0n ? 2 : p.lockCount > 0 ? 3 : 1;
    const stc = (i) => (i === cur ? 'cur' : '');
    const pendingCount = okCount + (p.unlockable > 0n ? 1 : 0) + (veClaimable > 0n ? 1 : 0);
    const flow = `<div class="flow">
      <span class="fstep ${stc(1)}"><span class="fn">01</span><b>领取排放</b><small>${pendingCount} 项可领</small></span>
      <span class="farrow">→</span>
      <span class="fstep ${stc(2)}"><span class="fn">02</span><b>涡轮激活</b><small>${p.h > 0n ? `${fmt(p.h, 4)} AiLGNS` : '待领取'}</small></span>
      <span class="farrow">→</span>
      <span class="fstep ${stc(3)}"><span class="fn">03</span><b>领取解锁</b><small>${p.unlockable > 0n ? fmt(p.unlockable, 6) : p.lockCount > 0 ? '锁仓中' : '无'}</small></span>
    </div>`;
    setHtml('flow', '');
    setHtml('assetbar', '');
    setHtml('kpis', c2Kpi(p));
    setHtml('body', c2Grid(p) + gaugeCard(p) + extraCard(p) + c2Turb(p) + resultCard);
    bindGauge();
  }

  function renderActions() {
    const p = S.pre;
    const b = S.busy;
    const q = p ? p.quote : null;
    const prog = S.progress ? `领取中 ${S.progress.i}/${S.progress.n}` : '';
    const needDai = p ? (p.maxDaiIn || (q && q.total) || 0n) : 0n;
    const daiShort = p && p.h > 0n && needDai > 0n && p.daiBal < needDai;
    const swapOk = !!(p && p.h > 0n && daiShort && p.walletAilgns > 0n
      && p.sellAllOut != null && p.daiBal + p.sellAllOut >= needDai);
    const canActivate = !b && p && p.h > 0n && (!daiShort || swapOk);
    const gaugePending = gaugeSelAmount() > 0n;
    const emissionPending = p && (p.total > 0n || gaugePending);
    const unlockPending = p && p.unlockable > 0n;
    const vePending = p && p.ve && p.ve.claimable > 0n;
    const extraPending = !!(p && p.extra && p.extra.count > 0);
    const claimPending = emissionPending || unlockPending || vePending || extraPending;
    const locked = p && p.lockedCount > 0 && !unlockPending;

    // 主按钮文案按「实际要做什么」组合，避免出现三个按钮
    const parts = [];
    const claimTotal = (p ? (p.total || 0n) + (p.unlockable || 0n) + ((p.ve && p.ve.claimable) || 0n) : 0n) + (p ? gaugeSelAmount() : 0n);
    if (emissionPending) parts.push('排放');
    if (unlockPending) parts.push('解锁');
    if (vePending) parts.push('本金');
    if (extraPending) parts.push('奖励');
    let cta = '奖励全部领取';
    if (parts.length === 1 && !emissionPending) {
      if (unlockPending) cta = `领取解锁 ${fmt(p.unlockable, 6)}`;
      else if (vePending) cta = `领取本金 ${fmt(p.ve.claimable, 6)}`;
    } else if (parts.length) {
      cta = `奖励全部领取 ${fmt(claimTotal, 4)}`;
    }
    if (b && S.progress) cta = prog;

    let title = '连接钱包开始';
    let sub = '连上后自动预检各项可领金额（含 Gauge LP）';
    if (!p && S.account) { title = '正在读取链上数据'; sub = '稍候，正在拉取三笔可领额度'; }
    if (p) {
      if (emissionPending && (unlockPending || vePending)) {
        title = '下一步 · 领取排放与解锁';
        sub = vePending ? '排放 + LP 排放 + 到期解锁 + 本金，一起领' : '排放 + LP 排放 + 到期解锁一起领，免费';
      } else if (emissionPending) { title = '下一步 · 领取排放'; sub = '排放 + LP 排放一起领，免费，只付 gas'; }
      else if (unlockPending && vePending) { title = '下一步 · 领取解锁与本金'; sub = `解锁 ${fmt(p.unlockable, 6)} + 本金 ${fmt(p.ve.claimable, 6)} AiLGNS`; }
      else if (unlockPending) { title = '下一步 · 领取解锁'; sub = `可领 ${fmt(p.unlockable, 6)} AiLGNS`; }
      else if (vePending) { title = '下一步 · 领取本金'; sub = `已释放 ${fmt(p.ve.claimable, 6)} AiLGNS 领回钱包`; }
      else if (extraPending) { title = '下一步 · 领取其他奖励'; sub = `投票手续费 + 治理激励 + LFEO 奖励，共 ${p.extra.count} 项`; }
      else if (p.h > 0n) {
        title = '下一步 · 涡轮激活';
        sub = daiShort
          ? (swapOk ? `DAI 差 ${fmt(needDai - p.daiBal, 2)} · 卖出 AILGNS 补足后激活` : 'DAI 不足，先补余额或降低上限')
          : `需付约 ${fmt(q.total, 2)} DAI · 锁 ${Math.round(Number(p.lockSeconds || 86400) / 3600)}h`;
      }
      else { title = '暂无可领'; sub = `下次结算 ${fmtCountdown(Math.floor(Date.now() / 1000) + nextSettleIn())} 后再来`; }
    }

    setHtml('actions', `
      <b class="dockT">${b ? '处理中，请在钱包确认…' : title}</b>
      <span class="dockSub">${sub}</span>
      <div class="dockActs">
        ${!p ? `<button class="cta" data-act="connect" ${S.account ? 'disabled' : ''}>${S.account ? '读取中…' : '连接钱包'}</button>` : `
        <button class="cta${claimPending ? '' : ' tonal'}" data-act="claim" ${b || !claimPending ? 'disabled' : ''}>${cta}</button>
        <button class="cta ${claimPending ? 'tonal' : 'vio'}" data-act="activate" ${canActivate ? '' : 'disabled'}>${daiShort ? (swapOk ? 'AILGNS+DAI激活' : 'DAI 不足') : p.h > 0n ? `确认激活 ${fmt(p.h, 6)}` : '暂无可激活'}</button>`}
      </div>
      <div class="dockLinks">
        <button class="link" data-act="refresh" ${b ? 'disabled' : ''}>刷新</button>
        ${locked ? `<span class="cd">锁仓中 · <b id="cdownBtn">${fmtCountdown(p.nextUnlock)}</b> 后解锁</span>` : ''}
      </div>
    `);
    el('actions').querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = () => {
        const a = btn.getAttribute('data-act');
        if (a === 'connect') connect();
        if (a === 'claim') runClaims();
        if (a === 'activate') runActivate();
        if (a === 'refresh') refresh();
      };
    });
  }

  function fmtCountdown(unixSec) {
    if (!unixSec) return '—';
    const left = Number(unixSec) - Math.floor(Date.now() / 1000);
    if (left <= 0) return '可领取';
    const h = Math.floor(left / 3600);
    const m = Math.floor((left % 3600) / 60);
    const sec = left % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function tickCountdown() {
    const p = S.pre;
    if (!p) return;
    const txt = fmtCountdown(p.nextUnlock);
    ['cdown', 'cdownBtn'].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.textContent = txt;
    });
    if (p.nextUnlock && Number(p.nextUnlock) <= Math.floor(Date.now() / 1000)) {
      const now = Date.now();
      if (!S.lockCheckAt || now - S.lockCheckAt > 15_000) {
        S.lockCheckAt = now;
        log('涡轮锁仓到期，正在刷新可领取状态…');
        refresh(false).catch(() => {});
      }
    }
  }

  function render() {
    renderStatus();
    renderBar();
    renderBody();
    renderActions();
    // 内容入场动画：只在内容真的变了才重放，避免每 60 秒自动刷新也跟着闪一下
    try {
      const b = el('body');
      if (b) {
        const html = b.innerHTML;
        if (html !== S._bodyHTML) {
          S._bodyHTML = html;
          b.classList.remove('enter');
          void b.offsetWidth; // 强制回流，动画才会重放
          b.classList.add('enter');
        }
      }
    } catch (_) {}
  }

  async function refresh(withConnect) {
    // 并发去重：自动连接、切链、定时刷新撞在一起时只跑一次
    if (S.inflight) return S.inflight;
    S.inflight = doRefresh(withConnect).finally(() => { S.inflight = null; });
    return S.inflight;
  }

  async function doRefresh(withConnect) {
    try {
      S.fetching = true;
      if (S.pre) renderStatus();
      if (withConnect) {
        S.account = (await connect()).toLowerCase();
      } else {
        const e = eth();
        if (!e) { banner('未检测到浏览器钱包。请安装 MetaMask / OKX Wallet 后刷新本页。'); return; }
        const accts = await e.request({ method: 'eth_accounts' });
        if (!accts || !accts.length) { render(); return; }
        S.account = accts[0].toLowerCase();
      }
      paintWallet();
      // 先把上一次的快照铺上（灰字标注「上次」），首屏 0 ms 有数字可看
      if (!S.pre || S.pre.stale || S.pre.account !== S.account) {
        const snap = loadSnap(S.account);
        if (snap) S.pre = snap;
      }
      render();
      // 分三级出数：核心（余额/待领/待激活/解锁）先渲染，补充（算力/本金）随后
      S.pre = await preflight(S.account, (partial, stage) => {
        partial.stage = stage;
        S.pre = partial;
        if (stage === 'core') {
          // 第一级：只刷状态条（余额/待激活已到手，可领金额还在算）
          renderStatus();
          renderBar();
        } else {
          render();
        }
      });
      if (S.pre && !S.pre.chainOk) {
        try {
          await ensureChain();
          S.pre = await preflight(S.account);
        } catch (_) {}
      }
      if (S.pre && !S.pre.chainOk) {
        banner('钱包当前不在 Anubis Chain（6714）。请在钱包里切换网络，或点右上角「连接钱包」重试。');
      } else {
        banner(null);
      }
      saveSnap(S.pre);
      render();
    } catch (e) {
      banner(shortErr(e));
    } finally {
      S.fetching = false;
      renderStatus();
      renderBar();
    }
  }

  function confirmSheet({ title, body, okText = '确认', cancelText = '取消' }) {
    return new Promise((resolve) => {
      el('mTitle').textContent = title;
      el('mBody').innerHTML = body;
      el('mActs').innerHTML = `
        <button class="line" data-m="0">${esc(cancelText)}</button>
        <button data-m="1">${esc(okText)}</button>`;
      el('modal').classList.add('on');
      const prevFocus = document.activeElement;
      const focusables = () => Array.from(el('mActs').querySelectorAll('button'));
      try { focusables()[1].focus(); } catch (_) {}
      const onKey = (e) => {
        if (e.key === 'Escape') { done(false); return; }
        if (e.key !== 'Tab') return;
        const f = focusables();
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
      document.addEventListener('keydown', onKey);
      const done = (v) => {
        if (document.removeEventListener) document.removeEventListener('keydown', onKey);
        el('modal').classList.remove('on');
        el('mActs').innerHTML = '';
        el('modal').onclick = null;
        try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (_) {}
        resolve(v);
      };
      el('mActs').querySelectorAll('[data-m]').forEach((b) => {
        b.onclick = () => done(b.getAttribute('data-m') === '1');
      });
      el('modal').onclick = (e) => { if (e.target === el('modal')) done(false); };
    });
  }

  function banner(msg) {
    const b = el('banner');
    if (!msg) { b.style.display = 'none'; return; }
    b.style.display = 'block';
    b.innerHTML = `<b>提示：</b>${esc(msg)}`;
  }

  /* ------------------------------------------------------------------ */
  /* 设置                                                               */
  /* ------------------------------------------------------------------ */

  function bindSettings() {
    if (!el('cfgCard')) return;
    const KEY_OPEN = 'helix.web.cfgOpen';
    const syncSum = () => {
      const slip = (Number(cfg.slippageBps) / 100).toFixed(2).replace(/\.00$/, '');
      el('cfgSum').textContent = `${slip}% · ${cfg.auto ? (cfg.autoAt || '00:10') + ' 自动' : '定时关'}`;
    };
    const setOpen = (v) => {
      const card = el('cfgCard');
      if (!card) return;
      if (card.classList) { if (v) card.classList.remove('collapsed'); else card.classList.add('collapsed'); }
      el('cfgToggle').setAttribute('aria-expanded', v ? 'true' : 'false');
      try { localStorage.setItem(KEY_OPEN, v ? '1' : '0'); } catch (_) {}
    };
    let cfgOpen = false;
    try { cfgOpen = localStorage.getItem(KEY_OPEN) === '1'; } catch (_) {}
    setOpen(cfgOpen);
    el('cfgToggle').onclick = () => setOpen(el('cfgCard').classList.contains('collapsed'));
    el('cfgToggle').onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el('cfgToggle').onclick(); }
    };

    el('cfgSlip').value = String(cfg.slippageBps);
    el('cfgMax').value = cfg.maxActivate || '';
    el('cfgDl').value = String(cfg.deadlineSec);
    el('cfgAt').value = cfg.autoAt || '00:10';
    el('cfgAuto').checked = !!cfg.auto;

    const mark = () => {
      el('cfgState').textContent = '已保存';
      el('cfgState').className = 'pill';
    };
    const onSave = () => {
      cfg.slippageBps = Math.min(300, Math.max(0, Number(el('cfgSlip').value) || 100));
      cfg.maxActivate = el('cfgMax').value.trim();
      cfg.deadlineSec = Math.min(1800, Math.max(60, Number(el('cfgDl').value) || 300));
      cfg.autoAt = el('cfgAt').value || '00:10';
      cfg.auto = el('cfgAuto').checked;
      saveCfg();
      mark();
      syncSum();
      log(`设置已保存：滑点 ${cfg.slippageBps} bps，自动领取 ${cfg.auto ? cfg.autoAt : '关闭'}`, 'ok');
    };

    const rb = el('btnRevoke');
    if (rb) rb.onclick = () => revoke();
    ['cfgSlip', 'cfgMax', 'cfgDl', 'cfgAt'].forEach((id) => el(id).addEventListener('change', onSave));
    el('cfgAuto').addEventListener('change', onSave);
    syncSum();
  }

  /* ------------------------------------------------------------------ */
  /* 启动                                                               */
  /* ------------------------------------------------------------------ */

  // 页头吸顶：与参考站一致（sticky + 底部分隔线），滚动时只加一层淡阴影
  function bindStickyHeader() {
    const hdr = el('hdr');
    if (!hdr) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const stuck = (window.scrollY || window.pageYOffset || 0) > 2;
      if (stuck !== hdr.classList.contains('stuck')) hdr.classList.toggle('stuck', stuck);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function boot() {
    if (typeof ethers === 'undefined') {
      banner('ethers.js 未加载：请确认 ethers.umd.min.js 与 index.html 在同一目录。');
      return;
    }

    bindSettings();
    { const rx = el('resX'); if (rx) rx.onclick = () => resHide(); }
    resHide();
    render();
    renderLog();
    // 版本号实时显示：改代码时忘了同步 index.html 的硬编码版本，用户无法判断加载的是哪一版
    try { const vt = el('verTag'); if (vt) vt.textContent = 'v' + VERSION + ' · ' + BUILD; } catch (_) {}

    // 页面一打开就并行预热：当天 day + 公共 RPC 连接，和钱包授权同时进行
    prefetchDay();
    warmupRpc();

    el('btnConnect').onclick = async () => {
      try {
        await refresh(true);
      } catch (e) {
        banner(shortErr(e));
      }
    };

    if (!eth()) banner('未检测到浏览器钱包。请安装 MetaMask / OKX Wallet 后刷新本页。');

    if (eth() && eth().on) {
      eth().on('chainChanged', () => { S.pre = null; render(); refresh(); });
      eth().on('accountsChanged', () => { S.account = null; S.pre = null; el('btnConnect').textContent = '连接钱包'; render(); refresh(); });
    }

    if (!eth()) {
      refresh();
      log('未检测到钱包：请用安装好钱包的浏览器打开本页', 'err');
    } else {
      log('打开页面，正在自动连接钱包…');
      refresh(true).then(() => {
        if (S.account) log(`钱包已连接 ${short(S.account)}`, 'ok');
      }).catch((e) => {
        banner(shortErr(e));
        log(`自动连接失败：${shortErr(e)}`, 'err');
      });
    }

    bindStickyHeader();

    setInterval(tickCountdown, 1_000);
    setInterval(() => { tickAuto().catch(() => {}); }, 30_000);
    setInterval(() => { if (!S.busy && !document.hidden) refresh().catch(() => {}); }, 60_000);
  }

  // 本地预览钩子（仅 127.0.0.1 / localhost 生效）
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
    window.__mockPre = (p, acct) => { S.pre = p; if (acct) { S.account = '0x12ab34cd5678ef9012345678abcd9F3'; S.chainOk = true; S.stage = 'ready'; } render(); if (typeof renderStatus === 'function') renderStatus(); };
    window.__mockOpen = () => { S.gaugeOpen = true; render(); };
    window.__mockSel = (n) => { const a = gaugeAvail(); S.gaugeSel = new Set(a.slice(0, n).map((x) => x.pair)); render(); return S.gaugeSel.size; };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
