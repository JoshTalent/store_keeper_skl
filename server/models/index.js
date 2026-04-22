// models/index.js
const User = require("./User");
const Item = require("./Item");
const StockTransaction = require("./StockTransaction");
const Loss = require("./Loss");
const Report = require("./Report");

module.exports = {
  User,
  Item,
  StockTransaction,
  Loss,
  Report,
};
