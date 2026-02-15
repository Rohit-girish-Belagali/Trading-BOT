const fs = require('fs');
const path = require('path');

const WETH_ADDRESS = '0x4200000000000000000000000000000000000006';
const ETH_ADDRESS = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'; 
require("dotenv").config();


const BASE_URL = 'https://base.blockscout.com/api/v2/transactions';

const getTransactionData = async (txHash) => {
  const endpoints = [
    'token-transfers',
    'internal-transactions',
    'logs',
    'state-changes',
    ''
  ];

  try {
    // Use Promise.all to fetch data from all endpoints concurrently
    const dataPromises = endpoints.map(async (endpoint) => {
      const url = `${BASE_URL}/${txHash}/${endpoint}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch data from ${url}: ${response.statusText}`);
      }
      return response.json();
    });

    // Wait for all promises to resolve
    const dataResults = await Promise.all(dataPromises);

    // Combine the results into a single object, keyed by the endpoint name
    const allData = {};
    endpoints.forEach((endpoint, index) => {
      allData[endpoint || ''] = dataResults[index];
    });


    return allData;
  } catch (error) {
    console.error(`Error fetching transaction data for ${txHash}:`, error);
    return null;
  }
};



const extractSwapParams = (txData) => {
  let tokenIn = { amount: null, tokenAddress: null };
  let tokenOut = { amount: null, tokenAddress: null };
  const userAddress = txData[""].from.hash; 

  // 1. Check "state-changes" for token balance changes:

  // Token In (Decrease)
  const tokenInStateChange = txData['state-changes'].items.find(
    change => 
      change.address.hash === userAddress && 
      change.type === 'token' && 
      parseInt(change.balance_after, 10) < parseInt(change.balance_before, 10)
  );

  if (tokenInStateChange) {
    tokenIn.amount = Math.abs(tokenInStateChange.change); // Use absolute value for amountIn
    tokenIn.tokenAddress = tokenInStateChange.token.address;
  }

  // Token Out (Increase)
  const tokenOutStateChange = txData['state-changes'].items.find(
    change => 
      change.address.hash === userAddress && 
      change.type === 'token' && 
      parseInt(change.balance_after, 10) > parseInt(change.balance_before, 10)
  );

  if (tokenOutStateChange) {
    tokenOut.amount = tokenOutStateChange.change;
    tokenOut.tokenAddress = tokenOutStateChange.token.address;
  }

  // 2. If no clear state change, fall back to previous logic for tokenOut:
  if (tokenOut.amount === null || tokenOut.tokenAddress === null) {
    // 1. Check for WETH burning indicating unwrapping to ETH
    const wethBurningEvent = txData['token-transfers'].items.find(
      transfer => transfer.token.address === WETH_ADDRESS && transfer.type === 'token_burning'
    );
    if (wethBurningEvent) {
      tokenOut.amount = wethBurningEvent.total.value;
      tokenOut.tokenAddress = ETH_ADDRESS;
    } else {
      // 2. Check for direct token transfers to the user's address (not from the router)
      const directTransfer = txData['token-transfers'].items.find(
        transfer => 
          transfer.to.hash === userAddress && 
          transfer.from.hash !== txData[""].to.hash 
      );
      if (directTransfer) {
        tokenOut.amount = directTransfer.total.value;
        tokenOut.tokenAddress = directTransfer.token.address;
      } else {
        // 3. Analyze "logs" for Swap events
        const swapEvents = txData.logs.items.filter(log => 
          log.decoded && log.decoded.method_call && 
          ['Swap', 'SwappedV3', 'Swapped'].includes(log.decoded.method_call.split('(')[0])
        );

        for (const swapEvent of swapEvents) {
          let recipientAddress = null;

          // Find recipient address from various event structures
          for (const param of swapEvent.decoded.parameters) {
            if (['recipient', 'to'].includes(param.name) && param.value === userAddress) {
              recipientAddress = param.value;
              break;
            }
          }

          if (recipientAddress) {
            if (swapEvent.decoded.method_call.startsWith('Swap(')) { // Uniswap V2/V3 style
              const amount0Out = swapEvent.decoded.parameters.find(p => p.name === 'amount0Out')?.value;
              const amount1Out = swapEvent.decoded.parameters.find(p => p.name === 'amount1Out')?.value;
              tokenOut.amount = amount0Out !== '0' ? amount0Out : amount1Out; 

              // Determine token address
              const amount0Param = swapEvent.decoded.parameters.find(p => p.name === 'amount0'); 
              const amount1Param = swapEvent.decoded.parameters.find(p => p.name === 'amount1');

              if (amount0Param && amount0Param.value.startsWith('-')) {
                tokenOut.tokenAddress = swapEvent.address.hash;
              } else if (amount1Param && amount1Param.value.startsWith('-')) {
                tokenOut.tokenAddress = swapEvent.address.hash;
              } else {
                // Additional logic for cases where amount0 and amount1 are not negative
                for (const param of swapEvent.decoded.parameters) {
                  if (param.name === 'tokenOut' && param.value) {
                    tokenOut.tokenAddress = param.value;
                    break;
                  }
                }

                if (!tokenOut.tokenAddress) {
                  console.warn(`Cannot determine tokenOut address from Swap event in tx ${txData[""].hash}.`);
                }
              }
            } else if (swapEvent.decoded.method_call.startsWith('SwappedV3') || 
                      swapEvent.decoded.method_call.startsWith('Swapped')) { 
              // Solidly or other DEX style - you'll need to implement specific logic
              // Analyze the parameters of the event to find amountOut and tokenAddress 

              // Example: (Assuming 'arg8' is amountOut and 'arg1' is tokenAddress)
              const amountOutParam = swapEvent.decoded.parameters.find(p => p.name === 'arg8');
              const tokenAddressParam = swapEvent.decoded.parameters.find(p => p.name === 'arg1');
              
              if (amountOutParam && tokenAddressParam) {
                tokenOut.amount = amountOutParam.value;
                tokenOut.tokenAddress = tokenAddressParam.value;
              } else {
                console.warn(`Cannot determine tokenOut from ${swapEvent.decoded.method_call} event in tx ${txData[""].hash}.`);
              }
            }
          }
        }

        // 4. Analyze internal transactions for token transfers to the user
        for (const internalTx of txData['internal-transactions'].items) {
          if (internalTx.to.hash === userAddress && internalTx.type === 'call') {
            // Assuming the last internal transaction to the user is the final token transfer
            const tokenTransfer = txData['token-transfers'].items.find(
              transfer => transfer.to.hash === userAddress && transfer.tx_hash === internalTx.transaction_hash
            );

            if (tokenTransfer) {
              tokenOut.amount = tokenTransfer.total.value;
              tokenOut.tokenAddress = tokenTransfer.token.address;
            }
          }
        }

        if (tokenOut.amount === null || tokenOut.tokenAddress === null) {
          console.warn(`Transaction ${txData[""].hash} might have a more complex structure for identifying tokenOut. Further analysis is required.`);
        }
      }
    }
  }
  
  // 3. If tokenIn is still not found (e.g., ETH was swapped)
  if (tokenIn.amount === null || tokenIn.tokenAddress === null) {
    // Check if ETH was sent in the main transaction
    if (txData[""].value !== "0") {
      tokenIn.amount = txData[""].value;
      tokenIn.tokenAddress = ETH_ADDRESS; 
    } else {
      console.warn(`Transaction ${txData[""].hash} might have a complex structure for identifying tokenIn. Further analysis is required.`);
    }
  }
  
  // if tokenTransfer is empty 
  const tokensTransfers = txData[""].token_transfers.length != 0;

  return { tokenIn, tokenOut, tokensTransfers};
  // ecample output
  /*
  {
    tokenIn: { amount: '0.1', tokenAddress: '0x1234567890abcdef1234567890abcdef12345678' },
    tokenOut: { amount: '0.5', tokenAddress: '0xabcdef1234567890abcdef1234567890abcdef12' },
    tokensTransfers: true
  }
  */
};


function fetchAndExtractSwapParams(txHash) {
  return getTransactionData(txHash)
    .then(txData => {
      if (txData) {
        return extractSwapParams(txData);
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

(async()=>{

    
    // console.log(await fetchAndExtractSwapParams('0xeb9bb756eb1eb4364fe1152237b70dc856ec7df458339c830dea572c1ac6439b'));
    
})()






module.exports = { fetchAndExtractSwapParams };


// UNIT TEST
const txHashes = [
//   '0xa073430a4a477be9982d249eaa3e497ea32a2127465f75fe024f9df092e1ed2d', 
//   '0xc3915d306aa1a4890a9d16afb0a3a76783573f858d64d5962fbfd6dec53c2a34',
//   '0xb2a42e5e3e5a6cdf4c39e863524bcd8e2914943e35ef8333552505ba59456a19',
//   '0xc3dec6ce285c99a8d93c632829546efa0c4f9eef044247c37e9aeb420c736b74',
  // '0x65773c30c0a76af45dbbcf158c8d5156faba2f04cb888b0239119e1aeed3a879',
  // '0xd6561f15ecc61c203fac4f2b89f76128d9a9c459772d5d7de819214db6fa6825'
  // '0x93153791f7809c3ea6c5f1436ff26c227d7fde9697dfaf45ff927f8a9e23fd52'
];

txHashes.forEach(async (txHash) => {
  const txData = await getTransactionData(txHash);
  if (txData) {
    const swapParams = extractSwapParams(txData);
    console.log(`Transaction ${txHash}:`);
    console.log("", swapParams);
    // console.log("Token Out:", swapParams);
    console.log("-----"); 
  }
});