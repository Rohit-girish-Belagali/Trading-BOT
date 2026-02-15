const express = require("express");
const { sendEventsToAll } = require("../utils/sse");

const router = express.Router();

router.post("/", (req, res) => {
  const { title, body, type } = req.body;

  if (!title || !body ) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const notification = {
    title,
    body,
    type,
  };

  // Send the notification to all connected clients
  sendEventsToAll("notification", notification);

  res.status(200).json({ message: "Notification sent successfully", notification });
});

module.exports = router;
