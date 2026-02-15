const { Web3 } = require("web3");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const web3 = new Web3(process.env.ETH_WSS_URL);
const { calculateSwap } = require("../helper/eth/calculate");
const { swapTokens } = require("../helper/eth/execute");
const { fetchAndExtractSwapParams } = require("../helper/eth/scraper");
const { type } = require("os");

// Path to the JSON files containing wallet details and status
const WALLETS_PATH = path.join(__dirname, "../db/wallets.json");
const STATUS_PATH = path.join(__dirname, "../db/status.json");

let MONITORED_ADDRESSES = [];
let subscription = null;
let isBotRunning = false;
let isSubscribed = false;

// Function to load target addresses from the wallets.json file
function loadMonitoredAddresses() {
  try {
    const data = fs.readFileSync(WALLETS_PATH, "utf8");
    let wallets = JSON.parse(data);
    wallets = wallets.filter((wallet) => wallet.chain == "eth");
    MONITORED_ADDRESSES = wallets.map((wallet) =>
      web3.utils.toChecksumAddress(wallet.target)
    );
    console.log("Monitored addresses loaded:", MONITORED_ADDRESSES);
  } catch (err) {
    console.error("Error loading monitored addresses:", err);
  }
}

// Function to load bot status from the status.json file
function loadBotStatus() {
  try {
    const data = fs.readFileSync(STATUS_PATH, "utf8");
    const status = JSON.parse(data);
    isBotRunning = status.isBotRunning;
    console.log("Bot status:", isBotRunning ? "Running" : "Stopped");
    if (isBotRunning) {
      subscribeToNewBlocks();
    } else {
      unsubscribeFromNewBlocks();
    }
  } catch (err) {
    console.error("Error loading bot status:", err);
  }
}

// Watch for changes in the JSON files and reload addresses or status
fs.watch(WALLETS_PATH, (eventType) => {
  if (eventType === "change") {
    console.log("Monitored addresses file changed, reloading...");
    loadMonitoredAddresses();
  }
});

fs.watch(STATUS_PATH, (eventType) => {
  if (eventType === "change") {
    console.log("Status file changed, reloading...");
    loadBotStatus();
  }
});

// Function to subscribe to new blocks
async function subscribeToNewBlocks() {
  if (isSubscribed) return;
  isSubscribed = true;
  if (subscription) {
    console.log("Already subscribed to new blocks.");
    return;
  }

  subscription = await web3.eth.subscribe("newBlockHeaders");
  subscription.on("data", handleNewBlock);
  subscription.on("error", handleSubscriptionError);
  console.log("Subscribed to new blocks.");
}

// Function to unsubscribe from new blocks
function unsubscribeFromNewBlocks() {
  // if (subscription) {
  //   subscription.unsubscribe((error, success) => {
  //     if (success) {
  //       console.log('Unsubscribed from new blocks.');
  //     } else {
  //       console.error('Failed to unsubscribe:', error);
  //     }
  //   });
  //   subscription = null;
  //   console.log('Unsubscribed from new blocks.');
  // }
}

function handleSubscriptionError(error) {
  console.error("Subscription error:", error);
  unsubscribeFromNewBlocks();
}

async function handleNewBlock(blockHeader) {
  if (!isBotRunning) return;
  console.log(`Received new block header: ${blockHeader.number}`);
  const block = await web3.eth.getBlock(blockHeader.number, true);

  // Create an array of 'from' addresses from the transactions
  const fromAddresses = block.transactions.map((tx) => ({
    from: web3.utils.toChecksumAddress(tx.from),
    tx: tx,
  }));

  // Find all transactions involving MONITORED_ADDRESSES
  const commonTransactions = fromAddresses.filter(({ from }) =>
    MONITORED_ADDRESSES.includes(from)
  );

  // Log each transaction involving common addresses
  commonTransactions.forEach(({ tx, from }) => {
    handleNewTransaction(tx, from, blockHeader.number);
  });
}

// ----------------------------------------------
// Function to handle new transactions

function formatISOString(date) {
  return new Date(date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: true,
  });
}

async function handleNewTransaction(tx, commonAddress, blockNumber) {
  let wallets = JSON.parse(fs.readFileSync(WALLETS_PATH, "utf8"));
  wallets = wallets.filter((wallet) => wallet.chain == "eth");
  const wallet = wallets.find(
    (wallet) => web3.utils.toChecksumAddress(wallet.target) === commonAddress
  );

  console.log(`New transaction: ${tx.hash}`);
  console.log(`From: ${tx.from}`);
  console.log(`To: ${tx.to}`);
  console.log(`Value: ${web3.utils.fromWei(tx.value, "ether")} ETH`);
  console.log("-----------------------------------------");

  sendNotification(
    "Wallet Action",
    `New transaction from ${wallet.name} detected!`,
    "toast"
  );
  // sendNotification("Wallet Action", `New transaction from ${wallet.name} detected!`);

  setTransactionPending(tx.hash, wallet.name);
  let attempt = 0;

  await new Promise((resolve) => setTimeout(resolve, 5000));

  const retryIntervals = [
    3000, 2000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000,
  ];

  // Set the transaction to pending

  while (attempt < retryIntervals.length) {
    try {
      let hash = JSON.parse(
        JSON.stringify({ hash: tx.hash.toString().trim() })
      );
      const TransferDtl = await fetchAndExtractSwapParams(hash.hash);
      if (!TransferDtl.tokensTransfers) {
        console.log("No Token Transfers found in the transaction.");
        removeTransaction(tx.hash);
        return;
      }

      console.log(hash, "TransferDtl");
      writeLOGS(TransferDtl, "TransferDtl");
      TransferDtl.tokenIn.amount = TransferDtl.tokenIn.amount.toString();

      const isSWAP =
        TransferDtl &&
        TransferDtl.tokenIn &&
        TransferDtl.tokenIn.amount &&
        TransferDtl.tokenIn.tokenAddress &&
        TransferDtl.tokenOut.amount &&
        TransferDtl.tokenOut.tokenAddress;

      if (isSWAP) {
        console.log("Calculating swap params...", { TransferDtl, wallet });
        const swapPARAMS = await calculateSwap(
          TransferDtl,
          wallet.pvt,
          wallet.target,
          blockNumber,
          hash.hash
        );
        console.log(swapPARAMS, "swapPARAMS");

        const swapRESULT = await swapTokens(swapPARAMS);

        const transactions = JSON.parse(
          fs.readFileSync("./db/transaction.json", "utf8")
        );

        function fetchCoinSymbol(tokenAddress) {
          const coins = JSON.parse(fs.readFileSync("./db/coins.json", "utf8"));
          const coin = coins.find(
            (coin) => coin.address.toLowerCase() === tokenAddress.toLowerCase()
          );
          return coin ? coin.symbol : tokenAddress;
        }

        // transactions.push({
        //     sno: (transactions.length == 0 ? 1 : transactions[transactions.length - 1].sno + 1),
        //     wallet_name: wallet.name,
        //     timestamp: formatISOString(new Date().toISOString()),
        //     from: fetchCoinSymbol(swapRESULT.priceRoute.srcToken),
        //     to: fetchCoinSymbol(swapRESULT.priceRoute.destToken),
        //     value: `${swapRESULT.priceRoute.destUSD}$`,
        //     hash: swapRESULT.receipt.hash
        // });

        updateTransaction(tx.hash, {
          sno:
            transactions.length == 0
              ? 1
              : transactions[transactions.length - 1].sno + 1,
          wallet_name: wallet.name,
          timestamp: formatISOString(new Date().toISOString()),
          from: fetchCoinSymbol(swapRESULT.priceRoute.srcToken),
          to: fetchCoinSymbol(swapRESULT.priceRoute.destToken),
          value: `${swapRESULT.priceRoute.destUSD}$`,
          "%": swapPARAMS.percent + "%",
          hash: swapRESULT.receipt.hash,
        });

        // Update transaction hash and value

        // Send notification on swap success
        sendNotification(
          "Swap Successful",
          `Swap from ${fetchCoinSymbol(
            swapRESULT.priceRoute.srcToken
          )} to ${fetchCoinSymbol(swapRESULT.priceRoute.destToken)} successful!`
        );

        break; // Exit the loop if transaction handling is successful
      } else {
        console.log(`Not a Swap Transaction`, TransferDtl);
        throw new Error("Not a Swap Transaction");
      }
    } catch (error) {
      console.log(`Attempt ${attempt + 1} failed: ${error.message}`);
      if (attempt < retryIntervals.length - 1) {
        console.log(
          "-----------------------------------------------------------"
        );
        console.log(`Retrying in ${retryIntervals[attempt] / 1000} seconds...`);
        await new Promise((resolve) =>
          setTimeout(resolve, retryIntervals[attempt])
        );
      }
    }
    attempt++;
  }

  if (attempt === retryIntervals.length) {
    console.log(
      `Transaction handling failed after ${retryIntervals.length} attempts.`
    );
  }
}

// Helper functions
function setTransactionPending(hash, wallet_name) {
  const transactions = JSON.parse(
    fs.readFileSync("./db/transaction.json", "utf8")
  );
  transactions.push({
    sno:
      transactions.length == 0
        ? 1
        : transactions[transactions.length - 1].sno + 1,
    wallet_name: wallet_name,
    timestamp: formatISOString(new Date().toISOString()),
    from: "fetching",
    to: "...",
    value: "...",
    "%": "...",
    hash: hash,
    status: "...",
  });
  fs.writeFileSync(
    "./db/transaction.json",
    JSON.stringify(transactions, null, 2)
  );
}

function updateTransaction(oldHash, data) {
  const transactions = JSON.parse(
    fs.readFileSync("./db/transaction.json", "utf8")
  );
  const transaction = transactions.find((tx) => tx.hash === oldHash);
  if (transaction) {
    Object.assign(transaction, data);
  }
  fs.writeFileSync(
    "./db/transaction.json",
    JSON.stringify(transactions, null, 2)
  );
}

function removeTransaction(hash) {
  let transactions = JSON.parse(
    fs.readFileSync("./db/transaction.json", "utf8")
  );
  transactions = transactions.filter((tx) => tx.hash !== hash);
  fs.writeFileSync(
    "./db/transaction.json",
    JSON.stringify(transactions, null, 2)
  );
}

function sendNotification(title, body, type = "") {
  fetch(`${process.env.SERVER_URL}/api/notifications/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: title,
      body: body,
      type,
    }),
  })
    .then((response) => {
      if (response.ok) {
        console.log("Notification sent successfully.");
      } else {
        console.log("Failed to send notification.");
      }
    })
    .catch((error) => {
      console.error("Error sending notification:", error);
    });
}

// -------------------------------------------------------------

// Function to log data to a file
function writeLOGS(data, filename) {
  fs.writeFileSync(
    "./logs/" + filename + ".json",
    JSON.stringify(data, null, 2)
  );
}

// Initial load of monitored addresses and bot status
loadMonitoredAddresses();
loadBotStatus();
