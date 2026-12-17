const { Expo } = require("expo-server-sdk");
const User = require("../models/User");

// Single unified place to reach a user across both real-time layers:
//   1. socket.io — instant in-app update when their app is open (joined to
//      their `user:<id>` room in server.js).
//   2. Expo push — alert delivered by the OS when the app is backgrounded/closed.
// Callers fire one notifyUser(); this fans out to whichever channels apply.
const expo = new Expo();

// The socket.io Server is created in server.js after the HTTP server exists,
// so it's injected here rather than imported (avoids a circular require).
let io = null;
const setIo = (instance) => {
  io = instance;
};

// event  — socket event name the client listens for (e.g. "order:update")
// payload — data emitted over the socket (the full order in our case)
// push   — optional Expo message ({ title, body, data }); omit to skip push
async function notifyUser(userId, { event, payload, push }) {
  const id = String(userId);

  if (io && event) io.to(`user:${id}`).emit(event, payload);

  if (!push) return;

  // pushTokens is select:false, so it must be explicitly opted into.
  const user = await User.findById(id).select("+pushTokens");
  const tokens = (user?.pushTokens || []).filter((t) => Expo.isExpoPushToken(t));
  if (!tokens.length) return;

  const messages = tokens.map((to) => ({ to, sound: "default", ...push }));
  for (const chunk of expo.chunkPushNotifications(messages)) {
    try {
      await expo.sendPushNotificationsAsync(chunk);
    } catch (err) {
      console.error("push send failed:", err);
    }
  }
}

module.exports = { setIo, notifyUser };
