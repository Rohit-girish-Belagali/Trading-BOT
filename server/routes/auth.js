const express = require("express");
const fs = require("fs");
const path = require("path");
const router = express();

router.use(express.json()); // Middleware to parse JSON bodies

router.post("/", (req, res) => {
  const { email, password } = req.body;

  // Read credentials from cred.json
  const filePath = path.resolve(__dirname, "..", "db", "cred.json");
  const creds = JSON.parse(fs.readFileSync(filePath, "utf-8"));

  if (email === creds.email && password === creds.password) {
    // Credentials match
    return res.status(200).json({ message: "Login successful" });
  } else {
    // Credentials don't match
    return res.status(401).json({ message: "Invalid email or password" });
  }
});

module.exports = router;
