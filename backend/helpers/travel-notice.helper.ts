export {};
const Notice = require("../models/customer-notice.model");

module.exports.create = async (customerId, key, title, message, session?) => {
  if(!customerId) {
    return;
  }
  await Notice.updateOne({ key }, {
    $setOnInsert: { customerId, title, message }
  }, { upsert: true, session });
};
