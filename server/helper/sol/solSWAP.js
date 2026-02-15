const RaydiumSwap = require('./solSDK');
const { Connection, PublicKey } = require('@solana/web3.js');
const BN = require('bn.js');
require('dotenv').config();

/**
 * Function to perform a token swap on Raydium.
 * @param {Object} params - Parameters for the swap.
 * @param {string} params.tokenIn - The mint address of the token to swap from.
 * @param {string} params.tokenOut - The mint address of the token to swap to.
 * @param {number} params.amountIn - The amount of tokenIn to swap (raw value).
 * @param {string} params.privateKey - The private key of the wallet performing the swap.
 */
async function executeSwap({ tokenIn, tokenOut, amountIn, privateKey }) {
  const RPC_URL = process.env.RPC_URL || 'https://api.mainnet-beta.solana.com'; 
  const connection = new Connection(RPC_URL);
  const raydiumSwap = new RaydiumSwap(RPC_URL, privateKey);

  console.log(`Swapping ${amountIn} of ${tokenIn} for ${tokenOut}...`);

  // Load the pool keys
  const liquidityFile = '../../mainnet.json'; // Update with your actual liquidity file path
  await raydiumSwap.loadPoolKeys(liquidityFile);

  // Find the pool information for the given token pair
  const poolInfo = raydiumSwap.findPoolInfoForTokens(tokenIn, tokenOut);
  if (!poolInfo) {
    console.error('Pool info not found');
    return 'Pool info not found';
  }

  // Fetch the tokenIn mint info to get decimals using Solana Web3.js
  const tokenInMintInfo = await connection.getParsedAccountInfo(new PublicKey(tokenIn));
  if (!tokenInMintInfo || !tokenInMintInfo.value) {
    console.error('Token mint info not found');
    return 'Token mint info not found';
  }

  const decimals = tokenInMintInfo.value.data.parsed.info.decimals;
  console.log(`Token decimals for ${tokenIn}: ${decimals}`);

  // Convert raw amountIn to the decimal format expected by Raydium SDK
  const amountInDecimal = (amountIn / Math.pow(10, decimals)).toFixed(decimals);
  console.log(`Amount in decimal format: ${amountInDecimal}`);

  // Prepare the swap transaction using the decimal format
  const tx = await raydiumSwap.getSwapTransaction(
    tokenOut,
    parseFloat(amountInDecimal), // Use the decimal amount as float
    poolInfo
  );

  // Execute the swap
  const txid = await raydiumSwap.sendVersionedTransaction(tx);
  console.log(`Swap executed successfully! Transaction ID: ${txid}`);

  return {
    tokenIn,
    tokenOut,
    amountIn,
    amountInDecimal: parseFloat(amountInDecimal),
    txid
  };
}

module.exports = { executeSwap };

// Example usage
// executeSwap({
//     tokenIn: 'So11111111111111111111111111111111111111112', // Replace with actual tokenIn public key
//     tokenOut: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // Replace with actual tokenOut public key
//     amountIn: 1000000,  // Replace with actual raw amountIn
//     privateKey: "5kQrwBrjwhwSD7Raz4nb7bTfZZTY6yxdoYAekbfmsyKAsNqvX6gSSifpvCXWyYkgbK773UKJ6w5NXsvtfpipxyNX"
//   })
// .catch(console.error);
