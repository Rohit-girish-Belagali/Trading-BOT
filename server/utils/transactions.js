const { readJSONFile, writeJSONFile } = require("./fileOperations");

const findCoinNameByAddress = (address, coins) => {
  return Object.keys(coins).find((coin) => coins[coin] === address) || address;
};

const findWalletNameByPrivateKey = (privateKey, wallets) => {
  const wallet = wallets.find((wallet) => wallet.pvt === privateKey);
  return wallet ? wallet.name : "Unknown";
};

function transactionSet(swapData, result, coins, wallets) {
  const transactions = readJSONFile("transaction.json");
  const transactionData = {
    sno: transactions.length + 1,
    wallet_name: findWalletNameByPrivateKey(swapData.privateKey, wallets),
    timestamp: new Date().toISOString(),
    from: findCoinNameByAddress(swapData.tokenIn, coins),
    to: findCoinNameByAddress(swapData.tokenOut, coins),
    value: `${swapData.amountIn} ${findCoinNameByAddress(swapData.tokenOut, coins)}`,
    hash: result.receipt.hash,
  };

  transactions.push(transactionData);
  writeJSONFile("transaction.json", transactions);

  return transactionData;
}

module.exports = { transactionSet };
