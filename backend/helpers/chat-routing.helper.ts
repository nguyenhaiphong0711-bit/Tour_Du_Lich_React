export {};
const Conversation = require("../models/chat-conversation.model");

let queue = Promise.resolve();
let turn = 0;

const serialize = (work) => {
  const result = queue.then(work);
  queue = result.catch(error => {
    console.error("Không thể phân phối chat:", error.message);
  });
  return result;
};

module.exports.dispatch = (io) => serialize(async () => {
  const sockets = await io.in("chat:agents").fetchSockets();
  const agents = [...new Set(sockets.map(socket => socket.data.agentId as string))].sort();
  if(!agents.length) {
    return;
  }
  const waiting = await Conversation.find({
    assignedTo: null,
    status: { $ne: "closed" },
    lastMessage: { $ne: "" }
  })
    .sort({ lastMessageAt: 1 })
    .limit(200);
  for(const conversation of waiting) {
    const agent = agents[turn++ % agents.length];
    const updated = await Conversation.updateOne({
      _id: conversation.id,
      assignedTo: null,
      status: { $ne: "closed" }
    }, { $set: { assignedTo: agent } });
    if(updated.modifiedCount) {
      io.to("chat:agents").emit("chat:assignments");
    }
  }
});

module.exports.release = (io, agentId) => serialize(async () => {
  const remaining = await io.in("chat:agent:" + agentId).fetchSockets();
  if(remaining.length) {
    return;
  }
  await Conversation.updateMany({
    assignedTo: agentId,
    status: { $ne: "closed" }
  }, { $set: { assignedTo: null } });
  io.to("chat:agents").emit("chat:assignments");
}).then(() => module.exports.dispatch(io));
