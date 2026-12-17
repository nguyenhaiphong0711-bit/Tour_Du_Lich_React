const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const dns = require("node:dns");
const databaseConfig = require("../config/database.config");

test("Kết nối giữ nguyên URI, DNS chỉ đổi khi được cấu hình", async () => {
  const originalConnect = mongoose.connect;
  const originalSetServers = dns.setServers;
  const originalDatabase = process.env.DATABASE;
  const originalDns = process.env.MONGODB_DNS_SERVERS;
  const uri = "mongodb+srv://example.invalid/test";
  let receivedUri;
  let receivedServers;
  mongoose.connect = async (value) => {
    receivedUri = value;
  };
  dns.setServers = (value) => {
    receivedServers = value;
  };

  try {
    process.env.DATABASE = uri;
    delete process.env.MONGODB_DNS_SERVERS;
    await databaseConfig.connect();
    assert.equal(receivedUri, uri);
    assert.equal(receivedServers, undefined);

    process.env.MONGODB_DNS_SERVERS = "1.1.1.1, 8.8.8.8";
    await databaseConfig.connect();
    assert.deepEqual(receivedServers, ["1.1.1.1", "8.8.8.8"]);

    process.env.MONGODB_DNS_SERVERS = "invalid";
    await assert.rejects(databaseConfig.connect(), /MONGODB_DNS_SERVERS/);

    delete process.env.MONGODB_DNS_SERVERS;
    mongoose.connect = async () => {
      const error = new Error("querySrv ECONNREFUSED");
      error.syscall = "querySrv";
      throw error;
    };
    await assert.rejects(databaseConfig.connect(), /MONGODB_DNS_SERVERS.*ECONNREFUSED/);

    const authenticationError = new Error("Authentication failed");
    mongoose.connect = async () => {
      throw authenticationError;
    };
    await assert.rejects(databaseConfig.connect(), authenticationError);
  } finally {
    mongoose.connect = originalConnect;
    dns.setServers = originalSetServers;
    if(originalDatabase === undefined) {
      delete process.env.DATABASE;
    } else {
      process.env.DATABASE = originalDatabase;
    }
    if(originalDns === undefined) {
      delete process.env.MONGODB_DNS_SERVERS;
    } else {
      process.env.MONGODB_DNS_SERVERS = originalDns;
    }
  }
});
