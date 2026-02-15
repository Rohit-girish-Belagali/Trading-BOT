const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const path = require("path");
const { monitorFileUpdates } = require("./utils/sse");
const { notification } = require("./utils/sse");
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(bodyParser.json());

app.use("/api/wallets", require("./routes/wallets"));
app.use("/api/transactions", require("./routes/transactions"));
app.use("/api/status", require("./routes/status"));
app.use("/api/login", require('./routes/auth'));
app.post("/api/notifications", notification);
app.use("/api/save-settings", require("./routes/status"));

const transactionFilePath = path.join(__dirname, "db", "transaction.json");
const walletsFilePath = path.join(__dirname, "db", "wallets.json");

monitorFileUpdates(transactionFilePath, "transaction-updated", 602);
monitorFileUpdates(walletsFilePath, "wallet-updated", 502);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});