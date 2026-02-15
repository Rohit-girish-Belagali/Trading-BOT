const ethers = require("ethers");
const axios = require("axios");
const { BigNumber } = require("ethers");
require("dotenv").config();

// Initialize the provider using Alchemy RPC
const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC_URL);

// Function to fetch token balance
async function getTokenBalanceAtBlock(
  tokenAddress,
  walletAddress,
  blockNumber
) {
  if (tokenAddress === "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee") {
    // For ETH balance at a specific block
    const balance = await provider.getBalance(walletAddress, blockNumber);
    return balance;
  } else {
    const erc20ABI = [
      "function balanceOf(address owner) view returns (uint256)",
    ];
    const tokenContract = new ethers.Contract(tokenAddress, erc20ABI, provider);
    const balance = await tokenContract.balanceOf(walletAddress, {
      blockTag: blockNumber,
    });
    return balance;
  }
}

async function getTokenBalance(tokenAddress, walletAddress) {
  // Handle ETH balance separately
  if (tokenAddress === "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee") {
    const balance = await provider.getBalance(walletAddress);
    return balance;
  } else {
    const erc20ABI = [
      "function balanceOf(address owner) view returns (uint256)",
    ];
    const tokenContract = new ethers.Contract(tokenAddress, erc20ABI, provider);
    const balance = await tokenContract.balanceOf(walletAddress);
    return balance;
  }
}

// Function to fetch ETH to USDC price from CryptoCompare
async function getEthToUsdcPrice() {
  try {
    const response = await axios.get(
      "https://min-api.cryptocompare.com/data/price?fsym=ETH&tsyms=USD"
    );
    return ethers.parseUnits(response.data.USD.toString(), 6); // Parse as a BigNumber in smallest USDC units (6 decimals)
  } catch (error) {
    console.error("Error fetching ETH to USDC price:", error);
    return null;
  }
}

// Function to fetch wallet address from private key
function getWalletAddressFromPrivateKey(privateKey) {
  const wallet = new ethers.Wallet(privateKey);
  return wallet.address;
}

// Helper function to ensure BigNumber

const BN = require("bn.js");

function formatLargeNumber(number) {
  let result;

  // Check if the input is a string or a number
  if (typeof number === "string") {
    // If it's a string, parse it to a number first
    result = Number(number);
  } else if (typeof number === "number") {
    result = number;
  } else {
    throw new Error("Input must be a string or a number");
  }

  // Convert the number to a string in full without scientific notation
  return result.toLocaleString("fullwide", { useGrouping: false });
}

function ensureBigNumber(value) {
  // console.log("Ensuring BigNumber...", value);
  // if (!(value instanceof BN)) {
  //     return new BN(value.toString());
  // }
  return value;
}

async function calculateSwap(
  tx,
  privateKey,
  targetWalletAddress,
  blockNumber,
  hash
) {
  console.log("Starting calculation...", {
    tx,
    privateKey,
    targetWalletAddress,
    blockNumber,
  });

  // Convert tokenIn.amount to BigNumber
  tx.tokenIn.amount = formatLargeNumber(tx.tokenIn.amount);
  tx.tokenIn.amount = ensureBigNumber(tx.tokenIn.amount);

  // Fetch wallet address from private key
  const pkeyWalletAddress = getWalletAddressFromPrivateKey(privateKey);
  console.log(`Private Key Wallet Address: ${pkeyWalletAddress}`);

  // Fetch balances at the specified block number
  const pkeyTokenInBalance = await getTokenBalance(
    tx.tokenIn.tokenAddress,
    pkeyWalletAddress,
    blockNumber
  );
  const targetTokenInBalance = await getTokenBalanceAtBlock(
    tx.tokenIn.tokenAddress,
    targetWalletAddress,
    blockNumber
  );

  // if pkey token balance is 0 then we can't swap
  if (pkeyTokenInBalance === 0n) {
    console.log("Token In balance is 0, skipping swap.");
    return null;
  }

  console.log(
    `Private Key Wallet Token In Balance at block ${blockNumber} (raw): ${pkeyTokenInBalance.toString()}`
  );
  console.log(
    `Target Wallet Token In Balance at block ${blockNumber} (raw): ${targetTokenInBalance.toString()}`
  );

  // Calculate the new balance after adding the transaction amount
  const newTokenBalance = ethers.toBigInt(pkeyTokenInBalance);
  console.log(
    `New Token Balance after adding tx.tokenIn.amount: ${newTokenBalance.toString()}`
  );

  let swapAmount;
  let swapPercentage;

  // Case 1: If Token is ETH
  if (
    tx.tokenIn.tokenAddress.toLowerCase() ===
    "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee".toLowerCase()
  ) {
    const ethToUsdcPriceRaw = await getEthToUsdcPrice();
    console.log(
      `ETH to USDC Price (raw, in smallest units): ${ethToUsdcPriceRaw}`
    );

    if (!ethToUsdcPriceRaw) {
      console.error("Failed to retrieve ETH to USDC price.");
      return null;
    }

    const txTokenInUsdValueRaw =
      (ethers.toBigInt(newTokenBalance) * ethers.toBigInt(ethToUsdcPriceRaw)) /
      ethers.toBigInt("1000000000000000000"); // assuming 18 decimals for ETH
    console.log(
      `Transaction Token In Value in USD (raw, in smallest units): ${txTokenInUsdValueRaw.toString()}`
    );

    const usd500Raw = ethers.parseUnits("500", 6); // $500 in smallest USDC units
    const usd5000Raw = ethers.parseUnits("5000", 6); // $5000 in smallest USDC units

    if (txTokenInUsdValueRaw < usd500Raw) {
      console.log("Token In value < $500, applying 5% rule.");
      swapAmount = (newTokenBalance * 5n) / 100n;
      swapPercentage = 5;
    } else if (txTokenInUsdValueRaw < usd5000Raw) {
      console.log("Token In value >= $500 and < $5000, applying 10% rule.");
      swapAmount = (newTokenBalance * 10n) / 100n;
      swapPercentage = 10;
    } else {
      console.log("Token In value >= $5000, applying 20% rule.");
      swapAmount = (newTokenBalance * 20n) / 100n;
      swapPercentage = 20;
    }
  } else {
    // Case 2: Non-ETH Token
    console.log(
      "Non-ETH/USDC Token Detected, applying percentage swap based on target wallet."
    );

    const effectiveTargetBalance =
      targetTokenInBalance + ethers.toBigInt(tx.tokenIn.amount);
    const targetSwapPercentage =
      (ethers.toBigInt(tx.tokenIn.amount) * 100n) / effectiveTargetBalance;

    swapAmount = (newTokenBalance * targetSwapPercentage) / 100n;
    swapPercentage = Number((swapAmount * 100n) / newTokenBalance);
  }

  console.log(`Calculated Swap Amount (raw): ${swapAmount.toString()}`);
  console.log(`Swap Percentage: ${swapPercentage}%`);

  console.log("Executing Swap...");

  return {
    tokenIn: tx.tokenIn.tokenAddress,
    tokenOut: tx.tokenOut.tokenAddress,
    amountIn: swapAmount.toString(),
    privateKey: privateKey,
    swapPercentage: swapPercentage,
    blockNumber: blockNumber,
    percent: swapPercentage,
  };
}

module.exports = { calculateSwap };

// Example usage
const tx = {
  tokenIn: {
    amount: "1020000000000000000",
    tokenAddress: "0x9e81F6495BA29a6B4D48bDdD042C0598fA8abc9F",
  },
  tokenOut: {
    amount: "70714449770652",
    tokenAddress: "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
  },
};

const privateKey =
  "bdf8b2fda5ae4af5b0bdf8ea6cc4b083a5f53033f4102bbda1a30fa184d0d391";
const targetWalletAddress = "0x90fe301c374b30854A24e225C842350307D26675";

// calculateSwap(tx, privateKey, targetWalletAddress,
//     18528615  ).then(console.log);
