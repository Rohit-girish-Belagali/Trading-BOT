const { readFileSync, writeFileSync, watch } = require('fs');
const { config } = require('dotenv');
const axios = require('axios');
const path = require('path');
const { calculateSolanaSwap } = require('../helper/sol/solCalculate');
const { executeSwap } = require('../helper/sol/solSWAP');
const { fetchAndExtractSwapParams } = require('../helper/sol/solScraper');

config();

const SOLANA_FM_API_URL = 'https://api.solana.fm/v0/accounts';
const WALLETS_PATH =('./db/wallets.json');
const STATUS_PATH =('./db/status.json');
const TRANSACTIONS_PATH =('./db/transaction.json');

let filteredChain = [];
let walletMap = new Map();
let isBotRunning = false;
let monitorPromises = [];
let lastSignatures = new Map();

// Load monitored addresses
function loadMonitoredAddresses() {
    try {
        const wallets = JSON.parse(readFileSync(WALLETS_PATH, 'utf8'));
        filteredChain = wallets.filter(wallet => wallet.chain === 'sol');
        walletMap = new Map(filteredChain.map(wallet => [wallet.target, wallet.name]));
        console.log("Monitored Solana addresses loaded:", Array.from(walletMap.keys()));
    } catch (err) {
        console.error("Error loading monitored addresses:", err);
    }
}

// Load bot status
function loadBotStatus() {
    try {
        const data = JSON.parse(readFileSync(STATUS_PATH, 'utf8'));
        isBotRunning = data.isBotRunning;
        console.log("Bot status:", isBotRunning ? "Running" : "Stopped");

        if (isBotRunning) {
            monitorWallets();
        } else {
            stopMonitoringWallets();
        }
    } catch (err) {
        console.error("Error loading bot status:", err);
    }
}

// Watch for changes in JSON files
watch(WALLETS_PATH, (eventType) => {
    if (eventType === 'change') {
        console.log("Monitored addresses file changed, reloading...");
        loadMonitoredAddresses();
    }
});

watch(STATUS_PATH, (eventType) => {
    if (eventType === 'change') {
        console.log("Status file changed, reloading...");
        loadBotStatus();
    }
});

async function monitorWallet(wallet, index) {
    const generalWaitingTime = 5000; // Wait 2 seconds between checks
    const startDelay = index * 500; // Stagger start times to avoid simultaneous requests

    await new Promise(resolve => setTimeout(resolve, startDelay));

    let lastSignature = null;
    const walletAddress = wallet.target;
    console.log(`Monitoring wallet ${walletAddress}`);
    const walletName = walletMap.get(walletAddress);

    // Fetch initial transactions to establish the last signature
    const initialTransactions = await fetchTransactions(walletAddress);
    if (initialTransactions.length > 0) {
        lastSignature = initialTransactions[0].signature;
        console.log(`Ignoring the first transaction with signature: ${lastSignature}`);
    }

    while (isBotRunning) {
        try {
            const transactions = await fetchTransactions(walletAddress);

            if (transactions.length > 0) {
                const newSignature = transactions[0].signature;

                if (newSignature !== lastSignature) {
                    const lastIndex = transactions.findIndex(tx => tx.signature === lastSignature);

                    const newTransactions = lastIndex !== -1 ? transactions.slice(0, lastIndex) : transactions;

                    for (const tx of newTransactions.reverse()) {
                        const blockTime = tx.blockTime;
                        const date = new Date(blockTime * 1000);
                        const message = `Tx time: [${date.toISOString()}], wallet: ${walletAddress} (${walletName})\n\nhttps://solscan.io/tx/${tx.signature}`;
                        console.log(message);
                        await handleNewTx(tx, walletAddress);
                    }

                    lastSignature = newSignature;
                } else {
                    console.log(`No new transactions for wallet ${walletAddress}`);
                }
            } else {
                console.log(`No transactions found for wallet ${walletAddress}`);
            }
        } catch (error) {
            console.error(`Error monitoring wallet ${walletAddress}:`, error);
        }
        await new Promise(resolve => setTimeout(resolve, generalWaitingTime));
    }
}


// Fetch transactions for a wallet
async function fetchTransactions(walletAddress) {
    try {
        const response = await axios.get(`${SOLANA_FM_API_URL}/${walletAddress}/transactions?page=1&limit=50`);
        return response.data.result.data;
    } catch (error) {
        console.error(`Error fetching transactions for wallet ${walletAddress}:`, error);
        return [];
    }
}

// Handle new transaction
async function handleNewTx(tx, walletAddress) {

    const walletName = walletMap.get(walletAddress);

    console.log("New transaction detected:", tx.signature);
    setTransactionPending(tx.signature, walletAddress);

    const privateKey = filteredChain.find(wallet => wallet.target === walletAddress).pvt;
    const targetWalletAddress = walletAddress;
    let attempt = 0;
    const retryIntervals = [5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000];

    await new Promise(resolve => setTimeout(resolve, 7000)); // Initial delay before processing

    while (attempt < retryIntervals.length) {
        try {
            const TransferDtl = await fetchAndExtractSwapParams(tx.signature);

            if (!TransferDtl.tokensTransfers) {
                console.log("No Token Transfers found in the transaction.");
                throw new Error("No Token Transfers found");
            }

            const swapParams = await calculateSolanaSwap(TransferDtl, privateKey, targetWalletAddress, TransferDtl.timestamp);
            console.log(swapParams, "swapParams");

            const swapResult = await executeSwap(swapParams);

            updateTransaction(tx.signature, {
                wallet_name: walletName,
                timestamp: formatISOString(new Date(TransferDtl.timestamp)),
                from: fetchCoinSymbol(TransferDtl.tokenIn.tokenAddress),
                to: fetchCoinSymbol(TransferDtl.tokenOut.tokenAddress),
                value: `${swapResult.amountInDecimal}`,
                "%": `${swapParams.swapPercentage}%`,
                hash: `${swapResult.txid}`,
                chain: "sol",
                status: "completed"
            }, walletAddress);

            sendNotification("Swap Successful", `Swap from ${fetchCoinSymbol(swapResult.tokenIn)} to ${fetchCoinSymbol(swapResult.tokenOut)} successful!`);
            break;

        } catch (error) {
            console.error(`Attempt ${attempt + 1} failed: ${error.message}`);
            if (attempt < retryIntervals.length - 1) {
                console.log('-----------------------------------------------------------');
                console.log(`Retrying in ${retryIntervals[attempt] / 1000} seconds...`);
                await new Promise(resolve => setTimeout(resolve, retryIntervals[attempt]));
            }
        }
        attempt++;
    }

    if (attempt === retryIntervals.length) {
        console.log(`Transaction handling failed after ${retryIntervals.length} attempts.`);
    }
}

// Fetch coin symbol by token address
function fetchCoinSymbol(tokenAddress) {
    try {
        const coins = JSON.parse(readFileSync('./db/coins.json', 'utf8'));
        const coin = coins.find(coin => coin.address.toLowerCase() === tokenAddress.toLowerCase());
        return coin ? coin.symbol : tokenAddress;
    } catch (error) {
        return tokenAddress;
    }
}

// Set transaction to pending
function setTransactionPending(signature, walletAddress) {
    const transactions = JSON.parse(readFileSync(TRANSACTIONS_PATH, 'utf8'));
    const sno = transactions.length > 0 ? transactions[transactions.length - 1].sno + 1 : 1;
    const wallet_name = walletMap.get(walletAddress);
    transactions.push({
        sno,
        wallet_name,
        timestamp: formatISOString(new Date()),
        from: "fetching",
        to: "...",
        value: "...",
        "%": "...",
        hash: signature,
        status: "pending"
    });
    writeFileSync(TRANSACTIONS_PATH, JSON.stringify(transactions, null, 2));
}

// Update transaction data
function updateTransaction(signature, data, walletAddress) {
    const walletName = walletMap.get(walletAddress);
    const transactions = JSON.parse(readFileSync(TRANSACTIONS_PATH, 'utf8'));
    const transaction = transactions.find(tx => tx.hash === signature);
    transaction.wallet_name = walletName;
    if (transaction) {
        Object.assign(transaction, data);
    }
    writeFileSync(TRANSACTIONS_PATH, JSON.stringify(transactions, null, 2));
}

// Send notification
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

// Format ISO string date to readable format
function formatISOString(date) {
    return new Date(date).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        hour12: true,
    });
}

// Start monitoring wallets if bot is running
function monitorWallets() {
    if (monitorPromises.length > 0) return; // Already monitoring

    filteredChain.forEach((wallet, index) => {
        const monitorPromise = monitorWallet(wallet, index);
        monitorPromises.push(monitorPromise);
    });

    Promise.all(monitorPromises).then(() => console.log("All wallets are being monitored."));
}

// Stop monitoring wallets
function stopMonitoringWallets() {
    monitorPromises = []; // Clear monitoring promises
    lastSignatures.clear(); // Clear last signatures map
    console.log("Stopped monitoring wallets.");
}

// Initial load of monitored addresses and bot status
loadMonitoredAddresses();
loadBotStatus();
