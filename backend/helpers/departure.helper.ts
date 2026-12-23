export {};
const Tour = require("../models/tour.model");
const Departure = require("../models/departure.model");
const moment = require("moment");

const inventoryFields = [
  "departureDate", "priceNewAdult", "priceNewChildren", "priceNewBaby",
  "stockAdult", "stockChildren", "stockBaby"
];

module.exports.merge = (tour, departure) => {
  const result = tour.toObject ? tour.toObject({ virtuals: true }) : { ...tour };
  if(departure) {
    for(const field of inventoryFields) {
      result[field] = departure[field];
    }
    result.departureId = departure.id;
  }
  return result;
};

module.exports.available = async (item, filter, session?) => {
  let query = Tour.findOne({ ...filter, _id: item.tourId, locations: item.locationFrom });
  if(session) {
    query = query.session(session);
  }
  const tour = await query;
  if(!tour) {
    return null;
  }
  if(!tour.managedDepartures) {
    return item.departureId ? null : module.exports.merge(tour, null);
  }
  if(!item.departureId) {
    return null;
  }
  let departureQuery = Departure.findOne({
    _id: item.departureId, tourId: tour.id, status: "active",
    departureDate: { $gte: moment().startOf("day").toDate() }
  });
  if(session) {
    departureQuery = departureQuery.session(session);
  }
  const departure = await departureQuery;
  return departure ? module.exports.merge(tour, departure) : null;
};

module.exports.reserve = async (item, filter, session) => {
  if(item.departureId) {
    const tour = await Tour.findOne({
      ...filter, _id: item.tourId, managedDepartures: true, locations: item.locationFrom
    }).session(session);
    if(!tour) {
      return null;
    }
    const departure = await Departure.findOneAndUpdate({
      _id: item.departureId, tourId: tour.id, status: "active",
      departureDate: { $gte: moment().startOf("day").toDate() },
      stockAdult: { $gte: item.quantityAdult },
      stockChildren: { $gte: item.quantityChildren },
      stockBaby: { $gte: item.quantityBaby }
    }, {
      $inc: {
        stockAdult: -item.quantityAdult,
        stockChildren: -item.quantityChildren,
        stockBaby: -item.quantityBaby
      }
    }, { session, new: true });
    return departure ? module.exports.merge(tour, departure) : null;
  }
  return Tour.findOneAndUpdate({
    ...filter, _id: item.tourId, managedDepartures: { $ne: true },
    departureDate: { $gte: moment().startOf("day").toDate() },
    locations: item.locationFrom,
    stockAdult: { $gte: item.quantityAdult },
    stockChildren: { $gte: item.quantityChildren },
    stockBaby: { $gte: item.quantityBaby }
  }, {
    $inc: {
      stockAdult: -item.quantityAdult,
      stockChildren: -item.quantityChildren,
      stockBaby: -item.quantityBaby
    }
  }, { session, new: true });
};
