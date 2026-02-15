const express = require("express");
const fs = require("fs");
const { readJSONFile, writeJSONFile } = require("../utils/fileOperations");

const router = express.Router();

const readWalletsFromFile = () => readJSONFile("wallets.json");
const writeWalletsToFile = (wallets) => writeJSONFile("wallets.json", wallets);

router.post("/", (req, res) => {
  try {
    const wallets = readWalletsFromFile();
    const newWallet = req.body;
    const found = wallets.find((wallet) => wallet.name === newWallet.name);
    if (found) {
      return res
        .status(400)
        .json({ error: "Wallet with the same name already exists" });
    }

    wallets.push(newWallet);
    writeWalletsToFile(wallets);
    res.status(201).json(newWallet);
  } catch (error) {
    res.status(400).json({ error: "Unable to create wallet" });
  }
});

router.get("/tokens", (req, res) => {
  try {
    const tokens = JSON.parse(fs.readFileSync('./db/coins.json', 'utf8'));
    res.json(tokens);
  } catch (error) {
    res.status(500).json({ error: "Unable to retrieve tokens", details: error.message });
  }
});

router.get("/", (req, res) => {
  try {
    const wallets = readWalletsFromFile();
    res.json(wallets);
  } catch (error) {
    res.status(500).json({ error: "Unable to retrieve wallets" });
  }
});

router.get("/delete/:name", (req, res) => {
  const wallets = fs.readFileSync('./db/wallets.json', 'utf-8');
  const wallet = JSON.parse(wallets);
  const walletName = req.params.name;
  const newWallet = wallet.filter((wallet) => wallet.name !== walletName);
  fs.writeFileSync('./db/wallets.json', JSON.stringify(newWallet, null, 2));

  const walletTobeDeleted = wallet.find((wallet) => wallet.name === walletName);  
  fs.appendFileSync('./db/deletedWallets.json', JSON.stringify(walletTobeDeleted, null, 2))
  
  const transactions = fs.readFileSync('./db/transaction.json', 'utf-8');
  const transaction = JSON.parse(transactions);
  const newTransaction = transaction.filter((transaction) => transaction.wallet !== walletName);
  fs.writeFileSync('./db/transactions.json', JSON.stringify(newTransaction, null, 2));

  res.json(newWallet);
});

router.put("/:name", (req, res) => {
  try {
    const wallets = readWalletsFromFile();
    const walletName = req.params.name;
    const updatedWallet = req.body;

    const index = wallets.findIndex((wallet) => wallet.name === walletName);
    if (index === -1) {
      return res.status(404).json({ error: "Wallet not found" });
    }

    wallets[index] = updatedWallet;
    writeWalletsToFile(wallets);
    res.json(updatedWallet);
  } catch (error) {
    res.status(500).json({ error: "Unable to update wallet" });
  }
});

router.delete("/:name", (req, res) => {
  try {
    const wallets = readWalletsFromFile();
    const walletName = req.params.name;

    const index = wallets.findIndex((wallet) => wallet.name === walletName);
    if (index === -1) {
      return res.status(404).json({ error: "Wallet not found" });
    }

    wallets.splice(index, 1);
    writeWalletsToFile(wallets);

    res.status(200).json({ message: `Wallet '${walletName}' deleted successfully` });
  } catch (error) {
    console.error("Error deleting wallet:", error.message);
    res.status(500).json({ error: "Unable to delete wallet" });
  }
});

module.exports = router;
