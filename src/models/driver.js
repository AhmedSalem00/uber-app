import mongoose from "mongoose";

const driverSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    cardInfo: {
      type: String,
      // required: true,
      default: "",
    },
    licensNumber: {
      type: String,
      // required: true,
      default: "",
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

const Driver = mongoose.model("Driver", driverSchema);
export default Driver;
