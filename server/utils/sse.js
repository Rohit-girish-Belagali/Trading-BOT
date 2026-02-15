const fs = require("fs");

let clients = [];
let eventTimers = {}; // To store timers for each file event

function sendEventsToAll(eventType, data) {
  clients.forEach((client) =>
    client.res.write(`event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`)
  );
}

function handleClientConnection(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const clientId = Date.now();
  const newClient = {
    id: clientId,
    res,
  };
  clients.push(newClient);

  console.log(`Client ${clientId} connected`);

  res.write(`data: ${JSON.stringify({ message: "connected" })}\n\n`);

  const keepAliveInterval = setInterval(() => {
    res.write(": keep-alive\n\n");
  }, 20000);

  req.on("close", () => {
    console.log(`Client ${clientId} disconnected`);
    clearInterval(keepAliveInterval);
    clients = clients.filter((client) => client.id !== clientId);
    res.end();
  });
}

// Monitor and debounce file updates
function monitorFileUpdates(filePath, eventType, statusCode) {
  fs.watch(filePath, (event, filename) => {
    if (filename) {
      // Clear any existing timer for this file
      if (eventTimers[filePath]) {
        clearTimeout(eventTimers[filePath]);
      }

      // Set a new timer to debounce the event
      eventTimers[filePath] = setTimeout(() => {
        const data = { message: `${filename} updated`, status: statusCode };
        sendEventsToAll(eventType, data);
      }, 100); // Debounce time of 100ms (adjust if needed)
    }
  });
}

const notification = (req, res) => {
  const { title, body, type } = req.body;

  if (!title || !body) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const notification = {
    title,
    body,
    type,
  };

  // Send the notification to all connected clients
  sendEventsToAll("notification", notification);

  res
    .status(200)
    .json({ message: "Notification sent successfully", notification });
};

module.exports = {
  notification,
  sendEventsToAll,
  handleClientConnection,
  monitorFileUpdates,
};
