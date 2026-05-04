/**
 * deploy_contract.js
 * -------------------
 * Deploys EvidenceNotary.sol to a local Ganache blockchain.
 *
 * Usage:
 *   1. Start Ganache (GUI or CLI) on http://127.0.0.1:7545
 *   2. Compile EvidenceNotary.sol in Remix IDE → copy ABI + bytecode below
 *   3. node deploy_contract.js
 *
 * The script prints the deployed contract address; copy it into /backend/.env
 */

import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Paste ABI from Remix IDE after compiling ──────────────────────────────
// (Remix: Solidity Compiler → Compilation Details → ABI)
const CONTRACT_ABI = [
  {
    "inputs": [],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "reportId",    "type": "uint256" },
      { "indexed": true,  "internalType": "uint256", "name": "version",     "type": "uint256" },
      { "indexed": false, "internalType": "string",  "name": "hash",        "type": "string"  },
      { "indexed": false, "internalType": "address", "name": "storedBy",    "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "timestamp",   "type": "uint256" }
    ],
    "name": "HashStored",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "reportId",    "type": "uint256" },
      { "indexed": true,  "internalType": "uint256", "name": "version",     "type": "uint256" },
      { "indexed": false, "internalType": "bool",    "name": "matches",     "type": "bool"    },
      { "indexed": false, "internalType": "address", "name": "verifiedBy",  "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "timestamp",   "type": "uint256" }
    ],
    "name": "HashVerified",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "reportId",    "type": "uint256" },
      { "indexed": true,  "internalType": "uint256", "name": "version",     "type": "uint256" },
      { "indexed": false, "internalType": "address", "name": "retrievedBy", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "timestamp",   "type": "uint256" }
    ],
    "name": "HashRetrieved",
    "type": "event"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "reportId", "type": "uint256" },
      { "internalType": "uint256", "name": "version",  "type": "uint256" },
      { "internalType": "string",  "name": "hash",     "type": "string"  }
    ],
    "name": "storeHash",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "reportId", "type": "uint256" },
      { "internalType": "uint256", "name": "version",  "type": "uint256" }
    ],
    "name": "getHash",
    "outputs": [{ "internalType": "string", "name": "", "type": "string" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "reportId", "type": "uint256" },
      { "internalType": "uint256", "name": "version",  "type": "uint256" },
      { "internalType": "string",  "name": "hash",     "type": "string"  }
    ],
    "name": "verifyHash",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "reportId", "type": "uint256" },
      { "internalType": "uint256", "name": "version",  "type": "uint256" }
    ],
    "name": "hasHash",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "newOwner", "type": "address" }],
    "name": "transferOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

// ─── Paste Bytecode from Remix IDE after compiling ─────────────────────────
// (Remix: Solidity Compiler → Compilation Details → Bytecode → object)
// Replace the string below with your actual compiled bytecode
const CONTRACT_BYTECODE =
  "0x608060405234801561001057600080fd5b50336000806101000a81548173ffffffffffffffffffffffffffffffffffffffff021916908373ffffffffffffffffffffffffffffffffffffffff160217905550610e3e806100606000396000f3fe608060405234801561001057600080fd5b50600436106100625760003560e01c80630f15f4c01461006757806313af403514610083578063715018a6146100a9578063779d37c4146100c55780638da5cb5b146100f5578063ab7c7a92146101135761006257565b5b600080fd5b610081600480360381019061007c9190610883565b61012f565b005b61009d60048036038101906100989190610827565b6102b6565b6040516100a09190610a59565b60405180910390f35b6100c360048036038101906100be9190610827565b610499565b005b6100df60048036038101906100da91906107e8565b6105b8565b6040516100ec9190610a3e565b60405180910390f35b6100fd610668565b60405161010a9190610a23565b60405180910390f35b61012d60048036038101906101289190610883565b61068c565b005b505050565b";
// NOTE: The bytecode above is a placeholder. Replace it with your actual
// compiled bytecode from Remix IDE. The contract will not deploy correctly
// with a placeholder. See README.md for instructions.

const GANACHE_RPC = process.env.GANACHE_RPC || "http://127.0.0.1:7545";

// Ganache default account #0 private key (safe for local dev only)
// Replace with your Ganache account private key if different
const DEPLOYER_PRIVATE_KEY =
  process.env.DEPLOYER_PRIVATE_KEY ||
  "0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b2d";

async function main() {
  console.log("═══════════════════════════════════════════");
  console.log("  SMAEMS — EvidenceNotary Deployment");
  console.log("═══════════════════════════════════════════");

  // Connect to Ganache
  const provider = new ethers.JsonRpcProvider(GANACHE_RPC);
  const network  = await provider.getNetwork();
  console.log(`\n✅ Connected to network: chainId = ${network.chainId}`);

  // Load deployer wallet
  const wallet = new ethers.Wallet(DEPLOYER_PRIVATE_KEY, provider);
  console.log(`✅ Deployer address : ${wallet.address}`);

  const balance = await provider.getBalance(wallet.address);
  console.log(`✅ Deployer balance : ${ethers.formatEther(balance)} ETH`);

  // Deploy contract
  console.log("\n⏳ Deploying EvidenceNotary...");
  const factory  = new ethers.ContractFactory(CONTRACT_ABI, CONTRACT_BYTECODE, wallet);
  const contract = await factory.deploy();

  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log(`\n🎉 Contract deployed at: ${contractAddress}`);
  console.log(`   Transaction hash    : ${contract.deploymentTransaction()?.hash}`);

  // Verify owner
  const owner = await contract.owner();
  console.log(`   Contract owner      : ${owner}`);

  // Save deployment info
  const deployInfo = {
    contractAddress,
    deployerAddress: wallet.address,
    network: network.chainId.toString(),
    deployedAt: new Date().toISOString(),
    abi: CONTRACT_ABI,
  };

  const outPath = path.join(__dirname, "deployment.json");
  fs.writeFileSync(outPath, JSON.stringify(deployInfo, null, 2));
  console.log(`\n📄 Deployment info saved to: ${outPath}`);

  console.log("\n─────────────────────────────────────────────");
  console.log("  Next Steps:");
  console.log(`  1. Copy contract address into /backend/.env`);
  console.log(`     CONTRACT_ADDRESS=${contractAddress}`);
  console.log(`  2. Copy DEPLOYER_PRIVATE_KEY into /backend/.env`);
  console.log(`  3. Start the backend: cd ../backend && npm start`);
  console.log("─────────────────────────────────────────────\n");
}

main().catch((err) => {
  console.error("❌ Deployment failed:", err);
  process.exit(1);
});