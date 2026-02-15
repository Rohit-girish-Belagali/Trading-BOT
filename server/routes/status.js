const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const statusFilePath = path.join(__dirname, "..", "db", "status.json");

router.get("/", (req, res) => {
  fs.readFile(statusFilePath, "utf-8", (err, data) => {
    if (err) {
      return res.status(500).send("Error reading status file");
    }
    const status = JSON.parse(data);
    res.json(status);
  });
});

router.post("/", (req, res) => {
  const { isBotRunning } = req.body;
  fs.writeFile(statusFilePath, JSON.stringify({ isBotRunning }), (err) => {
    if (err) {
      return res.status(500).send("Error writing status file");
    }
    res.status(200).send("Status updated successfully");
  });
});

router.post("/settings", (req, res) => {
  const { email, discordWebhook } = req.body;
  const statusFile = JSON.parse(fs.readFileSync(statusFilePath, "utf-8"));
  const settings = {
    rpcUrl1,
    rpcUrl2,
    email,
    discordWebhook,
    isBotRunning: statusFile.isBotRunning
  };

  fs.writeFile(statusFilePath, JSON.stringify(settings, null, 2), (err) => {
    if (err) {
      console.error("Error saving settings:", err);
      return res.status(500).json({ message: "Failed to save settings" });
    }

    res.status(200).json({ message: "Settings saved successfully" });
  });
});

module.exports = router;
