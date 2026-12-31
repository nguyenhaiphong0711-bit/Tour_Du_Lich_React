const mongoose = require("mongoose");
const { buildSupplierDemo } = require("../fixtures/supplier-demo");
const Partner = require("../models/partner.model");
const PartnerService = require("../models/partner-service.model");
const PartnerContract = require("../models/partner-contract.model");

const main = async () => {
  const uri = process.env.SUPPLIER_DEMO_DB_URI || "";
  if(!uri) throw new Error("Set SUPPLIER_DEMO_DB_URI to an isolated demo or development database.");
  const databaseName = new URL(uri).pathname.replace(/^\//, "");
  if(!/(demo|development|dev|test)/i.test(databaseName) || /prod/i.test(databaseName)) {
    throw new Error("Demo seed chỉ chấp nhận database có tên demo, development, dev hoặc test.");
  }
  await mongoose.connect(uri);
  try {
    const demo = buildSupplierDemo();
    await Promise.all([
      Partner.deleteMany({ isDemo: true }),
      PartnerService.deleteMany({ isDemo: true }),
      PartnerContract.deleteMany({ isDemo: true })
    ]);
    const partners = await Partner.insertMany(demo.partners);
    const services = demo.services.map(({ partnerIndex, ...service }) => ({
      ...service,
      partnerId: partners[partnerIndex].id
    }));
    const contracts = demo.contracts.map(({ partnerIndex, ...contract }) => ({
      ...contract,
      partnerId: partners[partnerIndex].id,
      createdBy: "supplier-demo-seed"
    }));
    await Promise.all([
      PartnerService.insertMany(services),
      PartnerContract.insertMany(contracts)
    ]);
    console.log(`Seeded ${partners.length} suppliers, ${services.length} service rates and ${contracts.length} demo contracts.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(error => {
  console.error("Supplier demo seed failed:", error.message);
  process.exitCode = 1;
  void mongoose.disconnect();
});
