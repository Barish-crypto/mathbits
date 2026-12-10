/**
 * M8.4 — Bitcoin & Cryptography Laboratory
 *
 * Reuses M8.1/M8.2 real Node crypto SHA-256 & Proof of Work, and extends with:
 * - Full 256-bit binary + 64-char hex SHA-256 inspection & avalanche bit-diff
 * - Real SHA-256 Merkle Tree construction
 * - Block Header & Hash Chaining tamper verification
 * - Real Educational RSA using BigInt modular arithmetic
 * - Explicit conceptual distinction: Hashing != Encryption != Signatures != Consensus
 */
import { doubleSha256Hex } from "../m81/demos.js";
import { evaluateBitcoinPow, sha256Hex } from "../m82/engines.js";

export function hexToBinary256(hex: string): string {
  return hex
    .split("")
    .map((c) => parseInt(c, 16).toString(2).padStart(4, "0"))
    .join("");
}

export function buildRealMerkleTree(transactions: string[]): {
  leaves: Array<{ tx: string; hash: string }>;
  levels: string[][];
  merkleRoot: string;
} {
  const txs = transactions.length > 0 ? transactions : ["Coinbase->Miner:3.125BTC"];
  const leaves = txs.map((tx) => ({ tx, hash: sha256Hex(tx) }));
  const levels: string[][] = [leaves.map((l) => l.hash)];
  let current = levels[0]!;
  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i]!;
      const right = current[i + 1] ?? left; // Bitcoin duplicates odd trailing leaf
      next.push(doubleSha256Hex(left + right).second);
    }
    levels.push(next);
    current = next;
  }
  return { leaves, levels, merkleRoot: current[0]! };
}

export function modPowBigInt(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function extendedGcdBigInt(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  if (b === 0n) return { g: a, x: 1n, y: 0n };
  const next = extendedGcdBigInt(b, a % b);
  return { g: next.g, x: next.y, y: next.x - (a / b) * next.y };
}

export function runEducationalRsaDemo(opts?: { p?: number; q?: number; e?: number; message?: number }) {
  const p = BigInt(opts?.p ?? 61);
  const q = BigInt(opts?.q ?? 53);
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  const e = BigInt(opts?.e ?? 17);
  const { g, x } = extendedGcdBigInt(e, phi);
  if (g !== 1n) {
    throw new Error(`Invalid RSA exponent e=${e}: gcd(e, phi=${phi}) must equal 1.`);
  }
  const d = ((x % phi) + phi) % phi;
  const rawMsg = BigInt(Math.max(1, Math.min(Number(n) - 1, Math.round(opts?.message ?? 65))));
  const ciphertext = modPowBigInt(rawMsg, e, n);
  const decrypted = modPowBigInt(ciphertext, d, n);

  return {
    p: Number(p),
    q: Number(q),
    modulusN: Number(n),
    totientPhi: Number(phi),
    publicKey: { e: Number(e), n: Number(n) },
    privateKey: { d: Number(d), n: Number(n) },
    plaintextMessage: Number(rawMsg),
    ciphertext: Number(ciphertext),
    decryptedMessage: Number(decrypted),
    roundTripVerified: decrypted === rawMsg,
    educationalWarning:
      "Educational tiny-prime RSA (e.g. p=61, q=53) illustrates modular exponentiation math only; real security requires >= 2048-bit primes and OAEP padding.",
  };
}

export function inspectBitcoinCryptoLab(opts?: {
  inputText?: string;
  transactions?: string[];
  nonce?: number;
  difficultyZeros?: number;
  rsaMessage?: number;
}) {
  const inputText = opts?.inputText ?? "Bitcoin Block #840000";
  const singleHex = sha256Hex(inputText);
  const singleBin = hexToBinary256(singleHex);
  const txs = opts?.transactions ?? [
    "Coinbase -> Miner: 3.125 BTC",
    "Alice -> Bob: 0.75 BTC",
    "Carol -> Dave: 1.20 BTC",
    "Eve -> Frank: 0.05 BTC",
  ];
  const merkle = buildRealMerkleTree(txs);
  const pow = evaluateBitcoinPow({
    blockData: merkle.merkleRoot,
    nonce: opts?.nonce ?? 0,
    difficultyZeros: opts?.difficultyZeros ?? 2,
  });

  // Demonstrate real hash chaining across 2 linked blocks
  const block1Hash = pow.doubleSha256;
  const block2Header = `840001|${block1Hash}|${merkle.merkleRoot}|1713572367|${pow.difficultyZeros}|0`;
  const block2Hash = doubleSha256Hex(block2Header).second;

  const rsa = runEducationalRsaDemo({ message: opts?.rsaMessage ?? 65 });

  return {
    sha256Inspection: {
      input: inputText,
      hex: singleHex,
      binary256: singleBin,
      bitLength: singleBin.length,
    },
    merkleTree: merkle,
    proofOfWork: pow,
    hashChainSample: [
      { blockNumber: 840000, prevHash: pow.prevHash, merkleRoot: merkle.merkleRoot, blockHash: block1Hash },
      { blockNumber: 840001, prevHash: block1Hash, merkleRoot: merkle.merkleRoot, blockHash: block2Hash },
    ],
    rsaDemo: rsa,
    conceptDistinctions: {
      hashing: "SHA-256 is a one-way cryptographic hash function for integrity & Proof of Work — it is NOT encryption and cannot be decrypted.",
      encryption: "RSA asymmetric encryption transforms plaintext into ciphertext using a public key so only the private key holder can decrypt it.",
      signatures: "Digital signatures (e.g. ECDSA / Schnorr in Bitcoin) use a private key to prove transaction ownership without revealing the private key.",
      consensus: "Proof of Work coordinates decentralized agreement on block order by requiring verifiable computational work below a Difficulty Target.",
    },
    simplifiedMiningNotice:
      "Simplified educational target (1–4 leading hex zeros) rather than live Bitcoin mainnet difficulty (~19+ leading hex zeros).",
  };
}
