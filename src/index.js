import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";

import authRouter from "./routes/auth.js";
import ridesRouter from "./routes/rides.js";
import cors from "cors";

app.use(
  cors({
    origin: "http://localhost:3000",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
dotenv.config();

const app = express();
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch((error) => console.error("Error connecting to MongoDB:", error));

app.use("/api/auth", authRouter);
app.use("/api/rides", ridesRouter);

app.get("/", (req, res) => {
  res.send("Hello World");
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status || 500;
  const message = err.message || "Internal Server Error";
  res.status(status).json({ message: err.message });
});

app.listen(process.env.PORT, () => {
  console.log("Server is running on port", process.env.PORT);
});
