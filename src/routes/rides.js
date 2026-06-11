import express from "express";
import mongoose from "mongoose";
import authMiddleware from "../middleware/authMiddleware.js";
import Ride from "../models/Ride.js";
import Driver from "../models/driver.js";
import User from "../models/User.js";
import { body, validationResult } from "express-validator";
const router = express.Router();

router.use(authMiddleware);

const rideValidation = [
  body("pickupLocation").notEmpty().withMessage("Pickup location is required"),
  body("dropoffLocation")
    .notEmpty()
    .withMessage("Dropoff location is required"),
];

/**
 * Create a new ride request
 */
router.post("/request", rideValidation, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { pickupLocation, dropoffLocation } = req.body;

    const pickup = pickupLocation?.trim();
    const dropoff = dropoffLocation?.trim();

    if (!pickup || !dropoff) {
      return res.status(400).json({
        status: false,
        message: "Pickup and dropoff locations are required",
      });
    }

    const ride = await Ride.create({
      passengerId: req.userId,
      pickupLocation: pickup,
      dropoffLocation: dropoff,
      status: "requested",
    });

    return res.status(201).json({
      status: true,
      message: "Ride created successfully",
      ride,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * Get all rides for current user (as passenger or driver)
 */
router.get("/my-rides", async (req, res) => {
  try {
    const userId = req.userId;

    const rides = await Ride.find({
      $or: [{ passengerId: userId }, { driverId: userId }],
    })
      .sort({ createdAt: -1 })
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    return res.status(200).json({
      status: true,
      message: "Rides retrieved successfully",
      rides,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * Get single ride by id (with authorization check)
 */
router.get("/:id", async (req, res) => {
  try {
    const rideId = req.params.id;
    const userId = req.userId;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(rideId)) {
      return res.status(400).json({
        status: false,
        message: "Invalid ride id",
      });
    }

    const ride = await Ride.findById(rideId)
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    if (!ride) {
      return res.status(404).json({
        status: false,
        message: "Ride not found",
      });
    }

    const isPassenger = ride.passengerId?._id?.toString() === userId;

    const isDriver = ride.driverId?._id?.toString() === userId;

    if (!isPassenger && !isDriver) {
      return res.status(403).json({
        status: false,
        message: "You are not authorized to view this ride",
      });
    }

    return res.status(200).json({
      status: true,
      message: "Ride retrieved successfully",
      ride,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * accept a ride request (driver only)
 */
router.put("/:id/accept", async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    if (!user || user.role !== "driver") {
      return res.status(403).json({
        status: false,
        message: "Only drivers can accept rides",
      });
    }

    const driver = await Driver.findOne({ userId: req.userId });
    // console.log("userId:", req.userId);
    // console.log("drivers:", await Driver.find({}));

    if (!driver) {
      return res.status(403).json({
        status: false,
        message: "Driver profile not found",
      });
    }

    if (!driver.isAvailable) {
      return res.status(403).json({
        status: false,
        message: "You are currently unavailable to accept rides",
      });
    }

    const ride = await Ride.findById(req.params.id);

    // console.log("=== ACCEPT DEBUG ===");
    // console.log("Ride ID:", req.params.id);
    // console.log("Ride BEFORE:", ride);
    // console.log("Driver:", driver._id);

    if (!ride) {
      return res.status(404).json({
        status: false,
        message: "Ride not found",
      });
    }

    if (ride.status !== "requested") {
      return res.status(400).json({
        status: false,
        message: "Ride is not in requested status",
      });
    }

    if (ride.driverId) {
      return res.status(400).json({
        status: false,
        message: "Ride is already accepted",
      });
    }

    ride.driverId = driver._id;
    ride.status = "accepted";
    await ride.save();

    driver.isAvailable = false;
    await driver.save();
    // console.log("Ride AFTER ACCEPT:", ride);

    const updatedRide = await Ride.findById(ride._id)
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    return res.status(200).json({
      status: true,
      message: "Ride accepted successfully",
      ride: updatedRide,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * start a ride  (driver only)
 */
router.put("/:id/start", async (req, res) => {
  try {
    const ride = await Ride.findById(req.params.id);
    // console.log("=== START DEBUG ===");
    // console.log("Ride ID:", req.params.id);
    // console.log("Ride FOUND:", ride);
    // console.log("PARAM ID:", req.params.id);
    // console.log("DB NAME:", mongoose.connection.name);
    // console.log("READY STATE:", mongoose.connection.readyState);

    const allRides = await Ride.find({}, "_id status");
    // console.log("ALL RIDES:", allRides);

    if (!ride) {
      return res.status(404).json({
        status: false,
        message: "Ride not found",
      });
    }

    const driver = await Driver.findOne({ userId: req.userId });
    // console.log("Driver FOUND:", driver);
    // console.log("Ride.driverId:", ride.driverId);

    if (!driver) {
      return res.status(403).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (!ride.driverId) {
      return res.status(400).json({
        status: false,
        message: "Ride has no driver assigned",
      });
    }

    if (ride.driverId.toString() !== driver._id.toString()) {
      return res.status(403).json({
        status: false,
        message: "You are not authorized to start this ride",
      });
    }
    // console.log("COMPARE:");
    // console.log("ride.driverId:", ride.driverId);
    // console.log("driver._id:", driver._id);

    if (ride.status !== "accepted") {
      return res.status(400).json({
        status: false,
        message: "Ride is not in accepted status",
      });
    }

    ride.status = "started";
    ride.startedAt = new Date();

    await ride.save();

    const updatedRide = await Ride.findById(ride._id)
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    return res.status(200).json({
      status: true,
      message: "Ride started successfully",
      ride: updatedRide,
    });
  } catch (error) {
    console.log("START RIDE ERROR:", error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * complete a ride  (driver only)
 */
router.put("/:id/complete", async (req, res) => {
  try {
    const ride = await Ride.findById(req.params.id);

    if (!ride) {
      return res.status(404).json({
        status: false,
        message: "Ride not found",
      });
    }

    const driver = await Driver.findOne({ userId: req.userId });

    if (!driver) {
      return res.status(403).json({
        status: false,
        message: "Driver not found",
      });
    }

    // الصحيح: قارن Driver._id مع ride.driverId
    if (ride.driverId.toString() !== driver._id.toString()) {
      return res.status(403).json({
        status: false,
        message: "You are not authorized to complete this ride",
      });
    }

    if (ride.status !== "started") {
      return res.status(400).json({
        status: false,
        message: "Ride is not in started status",
      });
    }

    const fare = req.body.fare != null ? parseFloat(req.body.fare) : null;

    ride.status = "completed";
    ride.completedAt = new Date();

    if (!isNaN(fare) && fare >= 0) {
      ride.fare = fare;
    }

    await ride.save();

    const updatedRide = await Ride.findById(ride._id)
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    return res.status(200).json({
      status: true,
      message: "Ride completed successfully",
      ride: updatedRide,
    });
  } catch (error) {
    console.log("COMPLETE RIDE ERROR:", error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});

/**
 * cancel a ride  (driver only)
 */

router.put("/:id/cancel", async (req, res) => {
  try {
    const ride = await Ride.findById(req.params.id);

    if (!ride) {
      return res.status(404).json({
        status: false,
        message: "Ride not found",
      });
    }

    const driver = await Driver.findOne({ userId: req.userId });

    const isPassenger = ride.passengerId?.toString() === req.userId.toString();

    const isDriver =
      driver && ride.driverId?.toString() === driver._id.toString();

    if (!isPassenger && !isDriver) {
      return res.status(403).json({
        status: false,
        message: "You are not authorized to cancel this ride",
      });
    }

    if (["completed", "cancelled", "started"].includes(ride.status)) {
      return res.status(400).json({
        status: false,
        message: "Ride cannot be cancelled",
      });
    }

    ride.status = "cancelled";
    await ride.save();

    if (driver) {
      driver.isAvailable = true;
      await driver.save();
    }

    const updatedRide = await Ride.findById(ride._id)
      .populate("passengerId", "name email")
      .populate("driverId", "name email");

    return res.status(200).json({
      status: true,
      message: "Ride cancelled successfully",
      ride: updatedRide,
    });
  } catch (error) {
    console.log("CANCEL RIDE ERROR:", error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
});
export default router;
