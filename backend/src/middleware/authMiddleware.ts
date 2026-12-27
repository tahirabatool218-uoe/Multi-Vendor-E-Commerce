import type { NextFunction, Request, Response } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import type { AuthUser } from "../types/express";
import { isValidObjectId } from "mongoose";
import User from "../models/User";

const protect = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let decoded: JwtPayload & AuthUser;
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        message: "Not authorized, token required"
      });
      return;
    }

    const token = authHeader.split(" ")[1];

    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET as string
    ) as JwtPayload & AuthUser;
  } catch (error) {
    res.status(401).json({
      message: "Not authorized, invalid or expired token"
    });
    return;
  }

  // A token can outlive its account (deleted user, or MONGO_URI now points at
  // another database). Answer 401 so the client signs in again.
  try {
    if (!isValidObjectId(decoded.id) || !(await User.exists({ _id: decoded.id }))) {
      res.status(401).json({ message: "Not authorized, account not found" });
      return;
    }
  } catch {
    res.status(500).json({ message: "Could not verify your account. Please try again." });
    return;
  }

  req.user = decoded;
  next();
};

export default protect;
