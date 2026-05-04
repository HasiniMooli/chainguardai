/**
 * blockchainService.js — EvidenceNotary Contract Interface
 * ----------------------------------------------------------
 * Wraps ethers.js interactions with the deployed EvidenceNotary smart contract.
 */

import { ethers } from "ethers";

// ─── Contract ABI (subset of functions the backend needs) ────────────────────
const CONTRACT_ABI = [
  "function storeHash(uint256 reportId, uint256 version, string memory hash) external",
  "function getHash(uint256 reportId, uint256 version) external returns (string memory)",
  "function verifyHash(uint256 reportId, uint256 version, string memory hash) external returns (bool)",
  "function hasHash(uint256 reportId, uint256 version) external view returns (bool)",
  "function owner() external view returns (address)",
  "event HashStored(uint256 indexed reportId, uint256 indexed version, string hash, address storedBy, uint256 timestamp)",
  "event HashVerified(uint256 indexed reportId, uint256 indexed version, bool matches, address verifiedBy, uint256 timestamp)",
];

let provider = null;
let signer   = null;
let contract = null;

/**
 * Initialize the blockchain connection.
 * Called once at server startup.
 */
export async function initBlockchain() {
  const rpcUrl          = process.env.GANACHE_RPC      || "http://127.0.0.1:7545";
  const privateKey      = process.env.DEPLOYER_PRIVATE_KEY;
  const contractAddress = process.env.CONTRACT_ADDRESS;

  if (!privateKey)      throw new Error("DEPLOYER_PRIVATE_KEY not set in .env");
  if (!contractAddress) throw new Error("CONTRACT_ADDRESS not set in .env");

  provider = new ethers.JsonRpcProvider(rpcUrl);
  signer   = new ethers.Wallet(privateKey, provider);
  contract = new ethers.Contract(contractAddress, CONTRACT_ABI, signer);

  const network = await provider.getNetwork();
  const owner   = await contract.owner();

  console.log(`✅ Blockchain connected — chainId: ${network.chainId}`);
  console.log(`   Contract: ${contractAddress}`);
  console.log(`   Owner   : ${owner}`);
  console.log(`   Signer  : ${signer.address}`);

  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    console.warn(
      "⚠️  WARNING: Signer is not the contract owner. storeHash() calls will fail."
    );
  }
}

/**
 * Store a hash on-chain for a specific reportId + version.
 *
 * @param {number} reportId
 * @param {number} version
 * @param {string} hash       0x-prefixed hex SHA-256
 * @returns {string}          Transaction hash
 */
export async function storeHashOnChain(reportId, version, hash) {
  if (!contract) throw new Error("Blockchain not initialized");

  const tx = await contract.storeHash(
    BigInt(reportId),
    BigInt(version),
    hash
  );

  const receipt = await tx.wait();
  console.log(`   ⛓  Hash stored on-chain — tx: ${receipt.hash}`);

  return receipt.hash;
}

/**
 * Retrieve a hash from the blockchain.
 *
 * @param {number} reportId
 * @param {number} version
 * @returns {string}  The stored hash, or empty string if not found
 */
export async function getHashFromChain(reportId, version) {
  if (!contract) throw new Error("Blockchain not initialized");

  // Use staticCall so we don't send a transaction (read-only intent)
  const hash = await contract.getHash.staticCall(
    BigInt(reportId),
    BigInt(version)
  );

  return hash;
}

/**
 * Verify a hash against what is stored on-chain.
 *
 * @param {number} reportId
 * @param {number} version
 * @param {string} hash       0x-prefixed hex SHA-256 to verify
 * @returns {boolean}         true if the hash matches the on-chain record
 */
export async function verifyHashOnChain(reportId, version, hash) {
  if (!contract) throw new Error("Blockchain not initialized");

  const matches = await contract.verifyHash.staticCall(
    BigInt(reportId),
    BigInt(version),
    hash
  );

  return matches;
}

/**
 * Check whether a hash exists on-chain for the given report+version.
 *
 * @param {number} reportId
 * @param {number} version
 * @returns {boolean}
 */
export async function hasHashOnChain(reportId, version) {
  if (!contract) throw new Error("Blockchain not initialized");

  return await contract.hasHash(BigInt(reportId), BigInt(version));
}