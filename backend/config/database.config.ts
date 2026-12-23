export {};
const mongoose = require("mongoose");
const dns = require("node:dns");
const net = require("node:net");

module.exports.connect = async () => {
  if(!process.env.DATABASE) {
    throw new Error("Chưa cấu hình DATABASE.");
  }

  // Cho phép chọn DNS khi mạng local không truy vấn được bản ghi SRV.
  if(process.env.MONGODB_DNS_SERVERS) {
    const servers = process.env.MONGODB_DNS_SERVERS.split(",");
    for(let index = 0; index < servers.length; index++) {
      servers[index] = servers[index].trim();
      if(!net.isIP(servers[index])) {
        throw new Error("MONGODB_DNS_SERVERS phải là các địa chỉ IP, phân cách bằng dấu phẩy.");
      }
    }
    dns.setServers(servers);
  }

  try {
    await mongoose.connect(process.env.DATABASE, process.env.VERCEL ? { serverSelectionTimeoutMS: 8000 } : {});
  } catch (error) {
    if(error.syscall === "querySrv" || error.syscall === "queryTxt") {
      throw new Error("Không phân giải được DNS MongoDB Atlas. Kiểm tra mạng/DNS; có thể đặt MONGODB_DNS_SERVERS=1.1.1.1,8.8.8.8 trong môi trường chạy hoặc dùng chuỗi mongodb:// do Atlas cung cấp. " + error.message);
    }
    throw error;
  }
  console.log("Kết nối CSDL thành công!");
};
