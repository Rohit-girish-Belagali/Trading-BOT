const { ethers } = require("ethers");
const { constructSimpleSDK } = require("@paraswap/sdk");
const fs = require("fs");
require("dotenv").config();

const provider = new ethers.JsonRpcProvider(process.env.ETH_RPC_URL);

async function getTokenDecimals(tokenAddress) {
  if (
    tokenAddress === "ETH" ||
    tokenAddress === "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
  ) {
    return 18; // Ether has 18 decimals
  }

  const tokenContract = new ethers.Contract(
    tokenAddress,
    ["function decimals() view returns (uint8)"],
    provider
  );

  const decimals = await tokenContract.decimals();
  return decimals;
}

async function fetchCoin(ads) {
  let coins = JSON.parse(fs.readFileSync("./db/coins.json", "utf-8"));
  const existingCoin = coins.find(
    (coin) => coin.address.toLowerCase() === ads.toLowerCase()
  );
  if (existingCoin) return existingCoin;

  try {
    const response = await fetch(
      `https://eth.blockscout.com/api/v2/search?q=${ads}`
    );
    const data = await response.json();

    if (!data || !data.items || data.items.length === 0) {
      console.log("No data found for the provided address");
      return;
    }

    const existingCoin = coins.find(
      (coin) =>
        coin.address.toLowerCase() === data.items[0].address.toLowerCase()
    );

    if (!existingCoin) {
      const coin = {
        symbol: data.items[0].symbol,
        address: data.items[0].address,
      };

      if (data.items[0].icon_url) {
        coin.icon = data.items[0].icon_url;
      }

      coins.push(coin);
      fs.writeFileSync("./db/coins.json", JSON.stringify(coins, null, 2));
      console.log(
        `Coin ${coin.symbol} with address ${coin.address} added successfully.`
      );
      return coin;
    } else {
      console.log(`Coin with address ${data.items[0].address} already exists.`);
    }
  } catch (err) {
    console.log("Error fetching data:", err);
  }
}

async function swapTokens({ tokenIn, tokenOut, amountIn, privateKey }) {
  const wallet = new ethers.Wallet(privateKey, provider);
  const walletAddress = wallet.address;

  const paraSwap = constructSimpleSDK({ chainId: 1, fetch: fetch });

  const srcDecimals = await getTokenDecimals(tokenIn);
  const destDecimals = await getTokenDecimals(tokenOut);

  fetchCoin(tokenIn);
  fetchCoin(tokenOut);

  // const srcAmount = ethers.parseUnits(amountIn, srcDecimals);
  // src amount is in raw format 5000000000000000000

  const srcAmount = amountIn;

  const priceRoute = await paraSwap.swap.getRate({
    srcToken: tokenIn,
    destToken: tokenOut,
    amount: srcAmount.toString(),
    userAddress: walletAddress,
    side: "SELL",
    srcDecimals: srcDecimals,
    destDecimals: destDecimals,
  });

  console.log("Price Route:", priceRoute);

  if (priceRoute.srcToken !== "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee" && priceRoute.srcToken !== "ETH") {
    const tokenContract = new ethers.Contract(
      tokenIn,
      [
        "function allowance(address, address) view returns (uint256)",
        "function approve(address spender, uint256 amount) public returns (bool)",
      ],
      wallet
    );
    const allowance = await tokenContract.allowance(
      wallet.address,
      priceRoute.tokenTransferProxy
    );
    console.log("Allowance:", allowance.toString());

    if (allowance < srcAmount) {
      console.log("Approving token spending...");
      const approveTx = await tokenContract.approve(
        priceRoute.tokenTransferProxy,
        srcAmount
      );
      await approveTx.wait();
    } else {
      console.log("Token already approved for spending");
    }
  } else {
    console.log("Token is ETH");
  }

  const txParams = await paraSwap.swap.buildTx({
    srcToken: priceRoute.srcToken,
    destToken: priceRoute.destToken,
    srcAmount: srcAmount.toString(),
    //   destAmount: priceRoute.destAmount,
    slippage: 500,
    priceRoute,
    userAddress: walletAddress,
    partner: priceRoute.partner,
  });

  if (!txParams || !txParams.to || !txParams.data) {
    throw new Error("Missing transaction parameters in txParams");
  }

  console.log("TX Params:", {
    from: txParams.from,
    to: txParams.to,
    value: txParams.value,
  });

  const transaction = {
    from: walletAddress,
    to: txParams.to,
    data: txParams.data,
    gasPrice: "0x" + parseInt(txParams.gasPrice).toString(16),
    gasLimit: "0x" + parseInt(txParams.gas).toString(16),
    value: "0x" + parseInt(txParams.value).toString(16), // Set value for ETH
    chainId: txParams.chainId,
  };

  console.log("Sending transaction:", {
    from: transaction.from,
    to: transaction.to,
    value: transaction.value,
  });

  const txResponse = await wallet.sendTransaction(transaction);
  console.log("Transaction Hash:", txResponse.hash);

  const receipt = await txResponse.wait();
  console.log("Transaction Receipt:", receipt.hash);

  return { receipt, priceRoute };
}

module.exports = { swapTokens };

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const wallet = "ca6e78c7b72771f036f5a5d9bfcd891bf0cf1687fcc98279c31a1842199259de";

// swapTokens({
//     tokenIn: "ETH",
//     tokenOut: "0x6942040b6d25d6207e98f8e26c6101755d67ac89",
//     amountIn: "1000000000000000",
//     privateKey: "601af5180d1f6ede60926553d68bb85afec7fb2569e7f112ecf6692b45ef5350"
// })
