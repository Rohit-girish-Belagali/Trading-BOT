const fs = require('fs');

const BASE_URL = 'https://api.solana.fm/v0/transfers';

const getTransactionData = async (txHash) => {
  try {
    const url = `${BASE_URL}/${txHash}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch data from ${url}: ${response.statusText}`);
    }
    const dataResults = await response.json();
    return dataResults;
  } catch (error) {
    console.error(`Error fetching transaction data for ${txHash}:`, error);
    return null;
  }
};

const extractSwapParams = (txData) => {
  let myWalletAddress = null;
  let tokenIn = null;
  let tokenOut = null;
  let timestamp = null;

  // Step 1: Identify our wallet address from the transaction data (e.g., from pay_tx_fees)
  txData.data.forEach(instruction => {
      if (instruction.action === 'pay_tx_fees' && instruction.status === 'Successful') {
          myWalletAddress = instruction.source;
      }
  });

  if (!myWalletAddress) {
      console.error('Unable to determine the wallet address from the transaction data.');
      return null;
  }

  console.log(`Identified wallet address: ${myWalletAddress}`);

  // Step 2: Filter transactions that involve tokens and our wallet
  const relevantInstructions = txData.data.filter(instruction =>
      (instruction.token && instruction.token !== "") &&
      (instruction.source === myWalletAddress || instruction.destination === myWalletAddress)
  );

  // Step 3: Identify tokenIn (first transfer to our wallet) and tokenOut (last transfer from our wallet)
  for (let i = 0; i < relevantInstructions.length; i++) {
      const instruction = relevantInstructions[i];
      if (!tokenIn && instruction.source === myWalletAddress) {
          tokenIn = {
              amount: instruction.amount,
              tokenAddress: instruction.token
          };
      }
  }

  for (let i = relevantInstructions.length - 1; i >= 0; i--) {
      const instruction = relevantInstructions[i];
      if (!tokenOut && instruction.destination === myWalletAddress) {
          tokenOut = {
              amount: instruction.amount,
              tokenAddress: instruction.token
          };
          timestamp = instruction.timestamp;
          break;
      }
  }

  if (!tokenIn || !tokenOut) {
      console.error('Failed to extract swap parameters from the transaction data.');
      return null;
  }

  return {
      tokenIn: tokenIn || {},
      tokenOut: tokenOut || {},
      timestamp: timestamp,
      tokensTransfers: !(!(tokenIn.amount && tokenOut.amount && tokenIn.tokenAddress && tokenOut.tokenAddress))
  };
};

async function saveLogo(tokenAddress) {
  const url = `https://api.solana.fm/v0/tokens/${tokenAddress}`;
  const response = await fetch(url);

  try {
    const dataResults = await response.json();
    
    const solCoins = JSON.parse(fs.readFileSync('./db/coins.json', 'utf-8'));
    const existingCoin = solCoins.find(coin => coin.address.toLowerCase() === tokenAddress.toLowerCase());
    if (!existingCoin && dataResults.result && dataResults.result.data) {
      const coin = {
        symbol: dataResults.result.data.symbol,
        icon: dataResults.result.data.logo,
        address: tokenAddress,
      };

      if (dataResults.icon_url) {
        coin.icon = dataResults.icon_url;
      }

      solCoins.push(coin);
      fs.writeFileSync('./db/coins.json', JSON.stringify(solCoins, null, 2));
      console.log(`Coin ${coin.symbol} with address ${coin.address} added successfully.`);
      return coin;
    } else {
      console.log(`Coin with address ${tokenAddress} already exists or data not found.`);
    }
  } catch (error) {
    console.error(`Error parsing token data for ${tokenAddress}:`, error);
  }
}


function fetchAndExtractSwapParams(txHash) {
  return getTransactionData(txHash)
    .then(async (txData) => {
      if (txData && txData.status === 'success' && txData.message === "Retrieved Transactions Info" && txData.result) {
        const swapParams = extractSwapParams(txData.result);
        if (swapParams.tokenIn.tokenAddress && swapParams.tokenOut.tokenAddress) {
          saveLogo(swapParams.tokenIn.tokenAddress);
          saveLogo(swapParams.tokenOut.tokenAddress);
          return swapParams;
        } else {
          console.error('Failed to extract swap parameters from the transaction data.');
          return null;
        }
      } else {
        console.warn(`Failed to fetch transaction data for ${txHash}.`);
        return null;
      }
    })
    .catch(error => {
      console.error(`Error fetching swap params for ${txHash}:`, error);
      return null;
    });
}

(async () => {
  // console.log(await fetchAndExtractSwapParams('4YLVxc18gbfkSSt5RcNn3eyqAi6zRCFav5mcuymdN56yMyFAniXgRNfVkJUMoiH84Dna8i6BVCiW9SHZtwYkfzEK'));
})();

module.exports = { fetchAndExtractSwapParams };
