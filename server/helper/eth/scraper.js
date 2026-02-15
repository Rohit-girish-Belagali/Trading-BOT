const fs = require('fs');
const path = require('path');

const WETH_ADDRESS = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const ETH_ADDRESS = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'; 
require("dotenv").config();


const getTransactionData = async (txHash) => {
  const endpoints = [
    'token-transfers',
    'internal-transactions',
    'logs',
    // 'state-changes',
    ''
  ];

  try {
    // Use Promise.all to fetch data from all endpoints concurrently
    const dataPromises = endpoints.map(async (endpoint) => {
      const url = `https://eth.blockscout.com/api/v2/transactions/${txHash}/${endpoint}`;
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
  if(txData['state-changes']){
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
  
  // 4. If tokenIn is still not found (e.g., ETH was swapped)
  if (tokenOut.amount === null || tokenOut.tokenAddress === null) {
    let y1 = txData[""].from.hash;
    let x1 = txData['token-transfers']["items"].reverse().find(e => e.to.hash == y1);
    if(x1){
      tokenOut.amount = x1["total"]["value"];
      tokenOut.tokenAddress = x1["token"]["address"];
    }
  } 

  if (tokenIn.amount === null || tokenIn.tokenAddress === null) {
    let y2 = txData[""].from.hash;
    let x2 = txData['token-transfers']["items"].reverse().find(e => e.from.hash == y2);
    if(x2){
      tokenIn.amount = x2["total"]["value"];
      tokenIn.tokenAddress = x2["token"]["address"];
    }
  }

  // 5. CHECK FOR TOKEN_MINTING / TOKEN_BURNING
  if (tokenOut?.amount === null || tokenOut?.tokenAddress === null || tokenOut?.tokenAddress?.toLowerCase() == "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2" || tokenIn?.tokenAddress?.toLowerCase() == "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2") {
    const tokenMinting = txData['token-transfers'].items.find(
      transfer => transfer.type === 'token_minting'
    );

    if (tokenMinting) {
      tokenIn.amount = tokenMinting.total.value;
      tokenIn.tokenAddress = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
    } else {
      const tokenBurning = txData['token-transfers'].items.find(
        transfer => transfer.type === 'token_burning'
      );

      if (tokenBurning) {
        tokenOut.amount = tokenBurning.total.value;
        tokenOut.tokenAddress = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
      }
    }
  }



  // if tokenTransfer is empty 
  const tokensTransfers = txData[""].token_transfers.length != 0;

  return { tokenIn, tokenOut, tokensTransfers};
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

    
    console.log(await fetchAndExtractSwapParams('0xed45f40f14de817f853868e7557b3d277422f3aae04791637d1fde935c5ba995'));
    
})()






module.exports = { fetchAndExtractSwapParams };



// txHashes.forEach(async (txHash) => {
//   const txData = await getTransactionData(txHash);
//   if (txData) {
//     const swapParams = extractSwapParams(txData);
//     console.log(`Transaction ${txHash}:`);
//     console.log("", swapParams);
//     console.log("-----"); 
//   }
// });