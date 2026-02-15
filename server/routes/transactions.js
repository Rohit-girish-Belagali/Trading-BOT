const express = require("express");
const { executeSwap } = require("../utils/swap");
const { transactionSet } = require("../utils/transactions");
const { sendEventsToAll, handleClientConnection } = require("../utils/sse");
const { readJSONFile } = require("../utils/fileOperations");

const router = express.Router();

const swapData = {
  tokenIn: process.env.TOKEN_IN,
  tokenOut: process.env.TOKEN_OUT,
  amountIn: process.env.AMOUNT_IN,
  privateKey: process.env.PRIVATE_KEY,
};

router.get("/", async (req, res) => {
  try {
    const result = await executeSwap(swapData);

    if (result && result.receipt && result.receipt.hash) {
      const ret = transactionSet(swapData, result);
      res.json(ret);

      sendEventsToAll(ret);
    } else {
      throw new Error("Invalid response from swap API");
    }
  } catch (error) {
    console.error("Error fetching transactions:", error.message);
    res.status(500).json({ error: "Unable to retrieve transactions" });
  }
});

router.get("/stream", (req, res) => {
  try {
    const transactions = readJSONFile("transaction.json");
    res.json(transactions);
  } catch (error) {
    console.error("Error fetching initial transactions:", error.message);
    res.status(500).json({ error: "Unable to retrieve transactions" });
  }
});

router.get("/subscribe", handleClientConnection);

module.exports = router;