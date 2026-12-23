export {};
const Presence = require("../models/chat-presence.model");
const Conversation = require("../models/chat-conversation.model");

module.exports.heartbeat = async (accountId) => {
  await Presence.updateOne({ _id: String(accountId) }, {
    $set: { expiresAt: new Date(Date.now() + 45000) }
  }, { upsert: true });
  await module.exports.dispatch();
};

module.exports.dispatch = async () => {
  const online = await Presence.find({ expiresAt: { $gt: new Date() } }).select("_id").lean();
  const agents = online.map(item => item._id).sort();
  await Conversation.updateMany({
    status: "open", assignedTo: { $ne: null, $nin: agents }
  }, { $set: { assignedTo: null } });
  if(!agents.length) return;
  const waiting = await Conversation.find({
    assignedTo: null, status: "open", lastMessage: { $ne: "" }
  }).sort({ lastMessageAt: 1 }).limit(200).select("_id");
  for(let index = 0; index < waiting.length; index++) {
    await Conversation.updateOne({
      _id: waiting[index]._id, assignedTo: null, status: "open"
    }, { $set: { assignedTo: agents[index % agents.length] } });
  }
};
