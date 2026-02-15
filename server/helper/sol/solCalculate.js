const {
    Connection,
    PublicKey,
    LAMPORTS_PER_SOL,
    Keypair,
    Transaction,
    SystemProgram,
    sendAndConfirmTransaction
  } = require('@solana/web3.js');
  const { Wallet } = require ('@coral-xyz/anchor');
  const base58 = require('bs58')

  const SOLANA_MAINNET_RPC_URL = 'https://api.mainnet-beta.solana.com';
  
  const connection = new Connection(SOLANA_MAINNET_RPC_URL, 'confirmed');
  
  async function getSolBalanceAtSlot(walletAddress, slot) {
    try {
      const publicKey = new PublicKey(walletAddress);
      const balance = await connection.getBalance(publicKey, { commitment: 'confirmed', slot });
      return balance; // Balance in lamports
    } catch (error) {
      console.error('Error getting wallet balance:', error);
    }
  }
  
  async function getTokenBalanceAtSlot(tokenAddress, walletAddress, slot) {
    try {
      const response = await fetch(`https://api.solana.fm/v1/tokens/${walletAddress}/token-accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tokenHashes: [tokenAddress],
          slot: slot
        })
      });
      
      const result = await response.json();
      const tokenAccount = result.tokenAccounts.find(
        (account) => account.info.mint === tokenAddress
      );
      
      return tokenAccount ? tokenAccount.info.tokenAmount.amount : null; // Balance in smallest units
    } catch (error) {
      console.error('Error fetching token balance:', error);
    }
  }
  
  async function getSolBalance(walletAddress) {
    try {
      const publicKey = new PublicKey(walletAddress);
      const balance = await connection.getBalance(publicKey);
      return balance; // Balance in lamports
    } catch (error) {
      console.error('Error getting wallet balance:', error);
    }
  }
  
  async function getTokenBalance(tokenAddress, walletAddress) {
    try {
      const response = await fetch(`https://api.solana.fm/v1/tokens/${walletAddress}/token-accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tokenHashes: [tokenAddress]
        })
      });
      
      const result = await response.json();
      const tokenAccount = result.tokenAccounts.find(
        (account) => account.info.mint === tokenAddress
      );
      
      return tokenAccount ? tokenAccount.info.tokenAmount.amount : null; // Balance in smallest units
    } catch (error) {
      console.error('Error fetching token balance:', error);
    }
  }

  async function getSlotAtTime(connection, timestamp) {
    try {
      const recentSlot = await connection.getSlot('confirmed');
      const recentBlockTime = await connection.getBlockTime(recentSlot);
  
      const slotTimeDifference = Math.floor((timestamp - recentBlockTime) / 400);
      const estimatedSlot = recentSlot + slotTimeDifference;
  
      return estimatedSlot;
    } catch (error) {
      console.error('Error converting timestamp to slot:', error);
      throw error;
    }
  }
  
  function getWalletAddressFromPrivateKey(privateKey) {
    console.log(privateKey)
    const wallet =(new Wallet(Keypair.fromSecretKey(Uint8Array.from(base58.decode(privateKey)))));
    return (wallet.publicKey.toString());
  }
  
  async function calculateSolanaSwap(tx, privateKey, targetWalletAddress, timestamp) {
    console.log("Starting Solana calculation...", { tx, privateKey, targetWalletAddress, timestamp });

    // Get the slot at the specified timestamp
    const slot = await getSlotAtTime(connection, timestamp);
    console.log(`Slot at timestamp ${timestamp}: ${slot}`);

    // Fetch wallet address from private key
    const pkeyWalletAddress = getWalletAddressFromPrivateKey(privateKey);
    console.log(`Private Key Wallet Address: ${pkeyWalletAddress}`);

    // Fetch balances at the specified slot
    const isSOL = tx.tokenIn.tokenAddress === 'So11111111111111111111111111111111111111112' || tx.tokenOut.tokenAddress === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    
    const pkeyTokenInBalance = isSOL ? 
        await getSolBalanceAtSlot(pkeyWalletAddress, slot) : 
        await getTokenBalanceAtSlot(tx.tokenIn.tokenAddress, pkeyWalletAddress, slot);

    const targetTokenInBalance = isSOL ? 
        await getSolBalance(targetWalletAddress, slot) : 
        await getTokenBalance(tx.tokenIn.tokenAddress, targetWalletAddress, slot);

    console.log({ pkeyTokenInBalance, targetTokenInBalance });

    // If the private key wallet's token balance is 0, skip the swap
    if (BigInt(pkeyTokenInBalance) === 0n) {
        console.log("Token In balance is 0, skipping swap.");
        return null;
    }

    console.log(`Private Key Wallet Token In Balance at slot ${slot} (raw): ${pkeyTokenInBalance.toString()}`);
    console.log(`Target Wallet Token In Balance at slot ${slot} (raw): ${targetTokenInBalance.toString()}`);

    // Calculate the new balance after adding the transaction amount
    const newTokenBalance = BigInt(pkeyTokenInBalance);
    console.log(`New Token Balance after adding tx.tokenIn.amount: ${newTokenBalance.toString()}`);

    let swapAmount;
    let swapPercentage;

    if (isSOL) {
        console.log("Calculating swap amount for SOL...");

        const txTokenInSolValue = newTokenBalance;
        const sol500Lamports = 500n * BigInt(LAMPORTS_PER_SOL);
        const sol5000Lamports = 5000n * BigInt(LAMPORTS_PER_SOL);

        if (txTokenInSolValue < sol500Lamports) {
            console.log("Token In value < 500 SOL, applying 5% rule.");
            swapAmount = newTokenBalance * 5n / 100n;
            swapPercentage = 5;
        } else if (txTokenInSolValue < sol5000Lamports) {
            console.log("Token In value >= 500 SOL and < 5000 SOL, applying 10% rule.");
            swapAmount = newTokenBalance * 10n / 100n;
            swapPercentage = 10;
        } else {
            console.log("Token In value >= 5000 SOL, applying 20% rule.");
            swapAmount = newTokenBalance * 20n / 100n;
            swapPercentage = 20;
        }
    } else {
        console.log("Non-SOL Token Detected, applying percentage swap based on target wallet.");

        const effectiveTargetBalance = BigInt(targetTokenInBalance) + BigInt(tx.tokenIn.amount);
        const targetSwapPercentage = BigInt(tx.tokenIn.amount) * 100n / effectiveTargetBalance;

        swapAmount = newTokenBalance * targetSwapPercentage / 100n;
        swapPercentage = Number(swapAmount * 100n / newTokenBalance);
    }

    console.log(`Calculated Swap Amount (raw): ${swapAmount.toString()}`);
    console.log(`Swap Percentage: ${swapPercentage}%`);

    console.log("Executing Swap...");

    return {
        "tokenIn": tx.tokenIn.tokenAddress,
        "tokenOut": tx.tokenOut.tokenAddress,
        "amountIn": swapAmount.toString(),
        "privateKey": privateKey,
        "swapPercentage": swapPercentage,
        "slot": slot,
        "percent": swapPercentage
    };
}

  
  module.exports = { calculateSolanaSwap };
  

  // calculateSolanaSwap(
  //   {
  //       tokenIn: {
  //           amount: 141853,
  //           tokenAddress: "So11111111111111111111111111111111111111112"
  //       },
  //       tokenOut: {
  //           amount: 1000000,
  //           tokenAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
  //       },
  //       tokensTransfers: true
  //   },
  //   "5kQrwBrjwhwSD7Raz4nb7bTfZZTY6yxdoYAekbfmsyKAsNqvX6gSSifpvCXWyYkgbK773UKJ6w5NXsvtfpipxyNX",
  //   "BBzc2VRkZsEhH8erVdJgMUT7aocoBe4BDFp5TRPBpqUK",
  //   1724078513
  // )
