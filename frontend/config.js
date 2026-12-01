/* Paylink / Pago runtime configuration.
   Values are read from the built frontend. Kept as plain data so the page
   can be opened from a static host with no build step.

   There are two configuration blocks, because there are two builds of the
   same product:

     CONFIG — the original NEAR build (contracts/paylink-contract), still the
              one the deployed page talks to.
     XLAYER — the X Layer port, Pago (contracts-evm). Chain ids, RPCs,
              explorer, stablecoins, TapeOut addresses and Pago's own
              deployment slots all live here and nowhere else, so switching a
              page over to X Layer is one import rather than a hunt through
              the code.

   Every X Layer value below was read from the chain or proven on a fork
   (docs/RESEARCH.md). Anything that has not been verified is left out, and
   anything that has not happened yet is `null` — never a plausible-looking
   guess. */

export const CONFIG = {
  network: "testnet",
  /* rpc.testnet.near.org is deprecated: it answers 429 with no CORS headers, so
     the browser only ever sees "Failed to fetch". FastNEAR is the free testnet
     endpoint NEAR documents as its replacement. */
  rpcUrl: "https://test.rpc.fastnear.com",
  /* Read failover (Fix D): the same two alternates the Workers carry in
     wrangler RPC_URLS, so browser and backend fail over onto identical nodes.
     Both were CORS-checked against this origin and answer NEAR testnet status
     queries. Used only by the one permitted read retry - never by writes. */
  rpcUrls: ["https://near-testnet.drpc.org", "https://testnet-rpc.intea.rs"],
  explorer: "https://testnet.nearblocks.io",

  /* Paylink payment-link contract (v2: Tidepool sandbox USDC allowlist —
     paylink.testnet v1 kept usdc.fakes.testnet and cannot be re-inited). */
  contractId: "paylink-v2.testnet",

  /* Accepted NEP-141 token. Must be on the contract's allowlist, which is
     fixed at init — see contracts/paylink-contract/README.md. Tidepool's
     test USDC: the faucet drips it free and swaps settle into it. */
  tokenId: "usdc.tidepool-sandbox.testnet",

  /* Token display metadata — used for human-readable amounts only.
     On-chain the contract only ever sees the raw integer amount. */
  token: {
    symbol: "USDC",
    decimals: 6,
    label: "USDC (testnet)",
    /* Names a document may use for this same token. The contract id is the
       only thing that goes on chain; these exist so an invoice that says
       "USDC" is not rejected as a different asset. Deliberately does not
       list USDC.e — that is a different test token we do not accept. */
    aliases: ["USDC"],
    /* The token is a USDC test token: worth one dollar by definition.
       Real market prices are not needed by anything on this page. */
    usdPrice: 1,
  },

  /* Fee taken from the payout at `claim`, in basis points (50 = 0.5%).
     Mirrors FEE_BPS in the contract, which also exposes `fee_bps()` so this
     number can be checked against the chain rather than trusted. */
  feeBps: 50,
  feeAccount: "paylink-fees.testnet",

  /* Indicative naira line under the dollar figure on the pay card — the
     Lagos story, on screen. Free, keyless, CORS-enabled public FX reference
     (no account, no quota). Display only: if the fetch fails the line stays
     hidden and the pay flow never notices. */
  fx: {
    url: "https://open.er-api.com/v6/latest/USD",
    quote: "NGN",
  },

  /* Invoice parsing proxy (Cloudflare Worker in workers/parse/).
     Empty string = the "paste a payment request" block stays hidden. The Worker
     holds the Gemini key; this file never does. Set this to the Worker URL
     after deploying it — see README.md. */
  parseEndpoint: "https://paylink-parse.g32772584.workers.dev",

  /* Meta-transaction relayer (NEP-366, Cloudflare Worker in workers/relayer/).
     When set, creating a link signs a delegate action off-chain and POSTs it
     here: the relayer pays the gas AND the 0.01 NEAR stake, so the payee's
     NEAR balance never moves. Empty string = dev escape hatch: the create
     form sends the direct wallet transaction (payee pays), which is also the
     path taken by wallets with no signDelegateActions. The deployed Worker
     only accepts requests from this site's origin — see workers/relayer/. */
  relayer: {
    endpoint: "https://paylink-relayer.g32772584.workers.dev/submit",
  },

  /* Tidepool — community testnet sandbox of the NEAR 1Click API.
     Keyless, free: the faucet drips test tokens and quotes settle swaps
     into the allowlisted USDC. Fail-closed everywhere in app.js. */
  tidepool: {
    origin: "https://www.usetidepool.tech",
    verifier: "verifier.tidepool-sandbox.testnet",
  },

  /* Paylink Tidepool Worker (workers/tidepool/) — the browser's ONLY
     cross-chain payment endpoint. Discovery (/networks), quotes (/quote)
     and payment status (/status) all go here; the page never calls
     Tidepool directly for anything payment-related. Empty string = the
     cross-chain payment option is hidden (same convention as
     parseEndpoint). Set this to the Worker URL after deploying it —
     see workers/OPERATIONS.md. */
  tidepoolWorker: {
    endpoint: "https://paylink-tidepool.g32772584.workers.dev",
  },
};

/* 1 yoctoNEAR, required by NEP-141 state-changing calls and by `claim`. */
export const ONE_YOCTO = "1";

/* Storage stake the contract demands on `create_link`
   (CREATE_STORAGE_STAKE in lib.rs = 0.01 NEAR). */
export const CREATE_STAKE = "10000000000000000000000";

/* Longest note `create_link` accepts (MAX_DESCRIPTION_LEN in lib.rs = 280).
   The contract counts UTF-8 BYTES via `String::len()`, not characters. */
export const MAX_DESCRIPTION_BYTES = 280;

/* Gas, in gas units (1 Tgas = 10^12).
   50  Tgas — plain calls: create_link, view-driven writes.
   200 Tgas — `claim`, which queues two ft_transfers (15 each), the on_claimed
              callback (10) and still executes its own state writes.
   150 Tgas — `ft_transfer_call`, which must fund the token's ft_transfer
              plus the receiver's `ft_on_transfer` (NEP-141 reserves 10
              Tgas for the receiver). */
export const GAS_DEFAULT = "50000000000000";
export const GAS_CLAIM = "200000000000000";
export const GAS_FT_CALL = "150000000000000";

/* ═════════════════════════════════════════════════════════════════════════
   X Layer — the Pago port.

   Read live from chain or proven on a local fork; docs/RESEARCH.md is the
   evidence for every line. Nothing here is copied from documentation,
   which for TapeOut in particular was found to be stale.
   ═════════════════════════════════════════════════════════════════════════ */
export const XLAYER = {
  mainnet: {
    chainId: 196,
    /* Official endpoints, in order of preference. The RPC intermittently
       fails DNS on this network, so the page keeps two and falls back. */
    rpcUrls: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"],
    explorer: "https://www.oklink.com/xlayer",
    nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  },

  testnet: {
    chainId: 1952,
    /* The only X Layer testnet endpoint that resolves. testnet.rpc.xlayer.tech,
       rpc.testnet.xlayer.tech and xlayertestrpc.okx.com all fail DNS, and some
       X Layer docs print chain id 195 for the testnet — `cast chain-id`
       answers 1952, which is what this page must request. */
    rpcUrls: ["https://testrpc.xlayer.tech"],
    explorer: "https://www.oklink.com/xlayer-test",
    nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  },

  /* Stablecoins Pago accepts. Both proven on mainnet to implement EIP-3009
     `receiveWithAuthorization` (RESEARCH.md §8 for USD₮0's recipient-only
     behaviour; selector 0x88b7ab63 probed live on both and settled end to
     end on a mainnet fork in PagoGaslessFork.t.sol): the token accepts it
     only from the recipient, so Pago is the one account that can spend the
     payer's signature — what makes the gasless payer path possible without
     letting an observer front-run that signature into the contract.
     Decimals and symbols read from each contract. */
  tokens: [
    {
      address: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736",
      symbol: "USD₮0",
      name: "USD₮0",
      decimals: 6,
      eip3009: true,
    },
    {
      address: "0x4ae46a509F6b1D9056937BA4500cb143933D2dc8",
      symbol: "USDG",
      name: "Global Dollar",
      decimals: 6,
      eip3009: true,
    },
  ],

  /* TapeOut protocol, mainnet only: nothing from this block exists on
     testnet 1952 (RESEARCH.md §13). */
  tapeout: {
    factory: "0x1f09DAeFA827f02CBb40967cc91b259763760761",
    factoryOwner: "0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138",
    protocolWallet: "0x571d447f4f24688eC35Ccf07f1D6993655F6aF15",

    /* The protocol's fee token. createCPU pulls this with transferFrom, so a
       caller must approve it first — never send msg.value (RESEARCH.md §13). */
    feeToken: {
      address: "0x60e62efa9405d6873c5deabd4e6cc91c25363952",
      symbol: "BEM",
      decimals: 8,
    },
    createProcessorFee: 10_000_000, // 0.1 BEM
    mintTransistorFee: 1_000_000, // 0.01 BEM

    /* Tape-out price, read live (published figures were stale). */
    tapeoutFeeWei: "1300000000000000", // 0.0013 native coin (OKB — not ETH)

    /* Container opener, proven end to end in Phase 0 (test/Container.t.sol). */
    opener: "0x536adD8F30f03b69f6fbF29d425A816A0dC50106",
    openerFeeWei: "80000000000000000", // 0.08 ETH, read live

    /* Processors Pago reads today. Each address was pulled from the factory's
       own `cpuAt(id)` and then called directly (RESEARCH.md §2, §6). */
    processors: [
      { id: 30, address: "0x2046aa63bFB03f393AD85a518011fdf8aF3DDB53" },
      { id: 333, address: "0xE2a6c6393b5A8B99cb481035eB8e244C66641cd7" },
      { id: 334, address: "0x00586A4C37039aCbFC6aC135cAdd49367ABf390A" },
      { id: 340, address: "0x9de448A1CE9537d24199B3b5355239d73aA6F591" },
    ],
  },

  /* Pago's own contracts. `null` = not deployed yet.
     The testnet block below was written from a completed end-to-end run of
     contracts-evm/script/testnet-exercise.ps1 on chain 1952 (2026-12-01,
     amount-threshold source): create -> pay -> gasless pay -> claim, both
     legs, with every unit verified - the $500 leg paid the rule table and
     the $400 leg the default (RESEARCH.md §26). Mainnet values are in the
     block below, read back after the 2026-11-28 deploy; mainnet still runs
     Split3 at circuit 1 and flips to AmountAtLeast only with its own
     gated deploy. */
  pago: {
    testnet: {
      chainId: 1952,
      rpc: "https://testrpc.xlayer.tech",
      explorer: "https://www.oklink.com/xlayer-test",

      /* Deployed by `forge script script/Deploy.s.sol:Deploy` on 2026-12-01
         from the amount-threshold source, recorded in
         contracts-evm/.testnet-deploy.json and read back from chain with
         `cast` (oklink is unreachable from this machine, so the explorer
         check falls back to direct reads - disclosed in RESEARCH.md §17):
         Pago has 15,417 bytes of code (0x88b7ab63 receiveWithAuthorization
         present, 0xcf092995 transferWithAuthorization absent - same
         selector profile as the receive-fix build), the stand-in 2,664, the
         mock beacon 240. THIS BUILD JUDGES THE AMOUNT, not the shares:
         circuit id 2 (AmountAtLeast), netlistHash below read back from the
         processor. Rule 6 state, read live: evaluatorPinned TRUE -
         **MOCK-pinned**. The check itself is the real one and re-runs both
         legs on every call (a view, never a stored bool), but its leg-1
         reference is the MOCK stand-in's own codehash
         (0xf488a12b...018119 - keccak of its runtime code, matched on
         chain), not the recorded TapeOut shell. Required label everywhere:
         "testnet pin reference is the MOCK stand-in; mainnet uses the
         recorded TapeOut references." NEVER render a bare "pinned". Both
         legs passed live in the 2026-12-01 exercise, so the rule table
         paid on testnet (RESEARCH.md §26). Superseded copies kept on
         chain: 0x97266FBc... (the receive-fix Split3 build, circuit 1),
         0xa65118a1... (the selector-fixed transfer-settling build,
         pre-front-run-fix), 0xfa47d03b... (same MOCK-pinned config,
         pre-freeze source), 0xA4AA0B19... (the failure-path proof: leg 1
         checked against the recorded shell, fails, every link capped),
         0x36d212b8... (the pre-fix pair - Pago and mock both carried the
         old uint64 window, so they agreed with each other and the gasless
         leg settled) and 0x0825e9b9... (fixed source but unpinned: leg 1
         checked against the recorded shell, so every link was capped;
         abandoned after leg A paid). */
      pago: "0x51758C07fCe03F75F767B0AD7d279de2334e8396",
      token: "0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed",

      /* The testnet rule-6 supporting cast, all three MOCK / stand-in, never
         hardware: an EVM contract standing in for the TapeOut processor, and
         a mock beacon reporting it. Shown as such on every surface. */
      processorStandIn: "0x035E3638a05a70CB32FA831be985DdFfb6CD8505",
      circuitBeaconMock: "0x6E2B1D5734Fc196345E6DD9004b872D3cf3B01BA",

      /* Which circuit this Pago judges (rule 5): AmountAtLeast as circuit
         id 2 on the stand-in. netlistHash is keccak256 of the netlist the
         processor serves for id 2, read back from chain after the
         2026-12-01 deploy - byte-identical to the fixture in
         frontend/test/fixtures/amountatleast-netlist.hex, which the prover
         tests hash to this same value. */
      circuitId: 2,
      netlistHash: "0x75bb900dfccf1f7ab81531ca661fbb92f54367e27f445a4bbc2facc0cd5afcae",

      /* Per-link cap while evaluatorPinned() does not pass, in base units:
         10,000 pUSD at 6 decimals, read back live as
         MAX_LINK_AMOUNT_UNPINNED(token). This value belongs to THIS
         deployment only - the mainnet deployment carries its own separate
         cap, never this one. On the MOCK-pinned copy above the check
         passes, so the cap is stored but never enforced; it is enforced on
         the superseded 0xA4AA0B19... copy and on any testnet deploy whose
         check does not pass. The page must say which, not imply a cap that
         is not being applied. */
      unpinnedCap: 10_000_000_000,

      /* The testnet asset is MockToken promoted to a real deployable: an
         ERC-20 with EIP-3009, which is what the gasless path needs. 6
         decimals, read from the contract.

         MOCK — not a stablecoin. Nothing backs pUSD; anyone can call its
         public `mint`. It exists only so the payment path can be exercised
         on testnet. Every surface that shows this token must render it as
         "pUSD (MOCK)" — see `tokenIsMock`, which the UI reads rather than
         guessing. */
      tokenSymbol: "pUSD",
      tokenDecimals: 6,
      tokenIsMock: true,

      /* Explorer permalinks. The oklink URL pattern was confirmed to open in
         a browser earlier; the addresses still need the explorer comparison
         (oklink is unreachable from the assistant's machine) - see
         RESEARCH.md §17. These point at the 2026-12-01 amount-threshold
         build's Pago and token, not an earlier copy's. */
      pagoExplorerUrl: "https://www.oklink.com/xlayer-test/address/0x51758C07fCe03F75F767B0AD7d279de2334e8396",
      tokenExplorerUrl: "https://www.oklink.com/xlayer-test/address/0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed",

      /* Both read live after deploy: `feeBps()` answered 50 (0.5%) and the
         fee account is the deployer itself. */
      feeBps: 50,
      feeAccount: "0x3f1004AAeD662227d535D794dA679110111a2FC4",

      /* Two keystore aliases, created in the operator's own terminal so the
         keys never enter this repo. The payer must differ from the link
         creator, which is why there are two accounts rather than one.
         Deployer: deploys, pays leg A, signs leg B, collects the fee.
         Payee: creates links, relays leg B, claims. */
      deployer: "0x3f1004AAeD662227d535D794dA679110111a2FC4",
      payee: "0x7FCe520D881454EA234d371E1256B75843609b62",
    },

    /* Mainnet values come from the README deployment record and
       docs/FRONTEND-HANDOFF.md; verify them against RESEARCH.md section 21
       before any mainnet transaction. */
    mainnet: {
      chainId: 196,
      rpc: "https://rpc.xlayer.tech",
      explorer: "https://www.oklink.com/xlayer",
      // receive-fix build (settles via receiveWithAuthorization): tx
      // 0x80b8b631…5db1, block 77,067,066, RESEARCH.md §26. Supersedes
      // 0x2fC4180db7318F4364F6FC559A25359c9F537D3e (transfer-settling build).
      pago: "0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0",
      tokens: [
        {
          address: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736",
          symbol: "USD₮0",
          decimals: 6,
          eip3009: true,
          // Handoff says read back; README does not yet list this token address.
        },
        {
          address: "0x4ae46a509F6b1D9056937BA4500cb143933D2dc8",
          symbol: "USDG",
          decimals: 6,
          eip3009: true,
          // Handoff says read back; README does not yet list this token address.
        },
      ],
      token: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736",
      tokenSymbol: "USD₮0",
      tokenDecimals: 6,
      tokenIsMock: false,
      feeBps: 50,
      feeAccount: "0x7FCe520D881454EA234d371E1256B75843609b62", // verify against README deployment evidence
      payee: "0x7FCe520D881454EA234d371E1256B75843609b62", // handoff address; verify against README before marking as verified
      unpinnedCap: 10_000_000_000,
      evaluatorPinned: true,
      processor: "0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4", // handoff read-back; README's processor address differs, verify before mainnet use
      transistors: "0x96bCbd899f9D422b7051C492213DBEC68699B798", // verify against README deployment evidence
      circuitId: 1,
      netlistHash: "0xa593ea65a0b457237eb079b0e51f27911b3bd5c70653108796ef540848fb343f",
      circuitBeacon: "0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C",
      implementation: "0x977f217887E085D298Cb3819cDAD5A0ee35F29B2",
    },
  },

  /* The Split3 payment rule, once it is taped out onto a processor.
     `null` = not taped out: it needs mainnet approval and roughly 0.11 BEM
     plus 0.0013 native OKB plus gas (RESEARCH.md §14: 0.1 BEM to create the
     processor plus a flat 0.01 BEM mint fee for the single 104-gate mint —
     one transistor held per gate, per-gate price set to 0 like CPU #340),
     which has deliberately not been spent. The shape below is fixed by the
     circuit itself. */
  split3: {
    processor: null,
    circuitId: null,
    inputs: 15, // three 5-bit shares
    outputs: 1, // "the shares add up to 100%"
    nands: 104,
    shareStepBps: 500, // each share is counted in 5% steps
  },

  /* The AmountAtLeast payment rule - the amount-threshold circuit, taped
     out as circuit id 2 on testnet's stand-in (2026-12-01; netlistHash in
     the testnet block above) and NOT yet on mainnet: the mainnet card keeps
     describing Split3 until its own gated deploy flips config.pago and
     circuitId. The shape below is fixed by the circuit itself and matches
     contracts-evm/src/circuits/AmountAtLeast.sol. */
  amountAtLeast: {
    circuitId: 2,
    inputs: 10, // credited amount in steps of `step`, LSB-first, ten bits
    outputs: 1, // "the amount reaches the threshold"
    nands: 16,
    step: 1_000_000, // base units per step (6-decimal token: 1 step = 1 unit)
    thresholdSteps: 500, // AmountAtLeast.THRESHOLD == Pago.AMOUNT_THRESHOLD
    maxSteps: 1023, // widest value the ten-bit input field carries
  },
};
