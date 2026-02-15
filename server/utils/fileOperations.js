const fs = require("fs");
const path = require("path");

const readJSONFile = (filename) => {
  const filePath = path.join(__dirname, "..", "db", filename);
  if (fs.existsSync(filePath)) {
    const data = fs.readFileSync(filePath);
    return JSON.parse(data);
  }
  return [];
};

const writeJSONFile = (filename, data) => {
  const filePath = path.join(__dirname, "..", "db", filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
};

module.exports = { readJSONFile, writeJSONFile };
