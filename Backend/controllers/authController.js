import User from "../models/User.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  clerkClient,
  getAuth,
} from "@clerk/express";

// ==========================================
// GENERATE TOKEN
// ==========================================

const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

// ==========================================
// PUBLIC USER INFORMATION
// ==========================================

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

// ==========================================
// REGISTER USER
// ==========================================

export const registrerUser = async (
  req,
  res
) => {
  try {
    const { name, email, password } =
      req.body ?? {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "All fields are required.",
      });
    }

    const cleanName = name.trim();

    const cleanEmail =
      email.trim().toLowerCase();

    if (cleanName.length > 80) {
      return res.status(400).json({
        message: "Name is too long.",
      });
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        cleanEmail
      )
    ) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    if (
      password.length < 6 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message:
          "Password must contain at least 6 characters and fit within 72 bytes.",
      });
    }

    const existingUser = await User.findOne({
      email: cleanEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered.",
      });
    }

    const newUser = await User.create({
      name: cleanName,
      email: cleanEmail,
      password,
    });

    const token = generateToken(newUser._id);

    return res.status(201).json({
      user: formatUser(newUser),
      token,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email is already registered.",
      });
    }

    console.error(
      "Registration failed:",
      error.name
    );

    return res.status(500).json({
      message: "Unable to create account.",
    });
  }
};

// ==========================================
// LOGIN USER
// ==========================================

export const loginUser = async (
  req,
  res
) => {
  try {
    const { email, password } =
      req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message:
          "Email and password are required.",
      });
    }

    const cleanEmail =
      email.trim().toLowerCase();

    const user = await User.findOne({
      email: cleanEmail,
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      user: formatUser(user),
      token,
    });
  } catch (error) {
    console.error(
      "Login failed:",
      error.name
    );

    return res.status(500).json({
      message: "Unable to log in.",
    });
  }
};

// ==========================================
// GET CURRENT USER PROFILE
// ==========================================

export const getProfile = async (
  req,
  res
) => {
  try {
    const user = await User.findById(
      req.user._id
    ).select("name email createdAt");

    if (!user) {
      return res.status(404).json({
        message: "Account not found.",
      });
    }

    return res.status(200).json({
      user: formatUser(user),
    });
  } catch (error) {
    console.error(
      "Profile fetch failed:",
      error.name
    );

    return res.status(500).json({
      message: "Unable to load profile.",
    });
  }
};

// ==========================================
// CLERK AUTHENTICATION
// ==========================================

export const syncClerkUser = async (
  req,
  res
) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    // Fetch verified identity from Clerk

    const clerkUser =
      await clerkClient.users.getUser(userId);

    const primaryEmail =
      clerkUser.emailAddresses.find(
        (item) =>
          item.id === clerkUser.primaryEmailAddressId
      );

    if (
      !primaryEmail ||
      primaryEmail.verification?.status !== "verified"
    ) {
      return res.status(403).json({
        message: "Please verify your email.",
      });
    }

    const email =
      primaryEmail.emailAddress
        .trim()
        .toLowerCase();

    const name =
      [
        clerkUser.firstName,
        clerkUser.lastName,
      ]
        .filter(Boolean)
        .join(" ")
        .trim()
        .slice(0, 80) ||
      email.split("@")[0].slice(0, 80);

    // Find existing linked account

    let user = await User.findOne({
      clerkId: userId,
    });

    if (!user) {
      const existingUser =
        await User.findOne({ email });

      if (existingUser) {
        // Existing accounts require explicit migration

        return res.status(409).json({
          message:
            "An existing SyncFleet account uses this email. Account migration is required.",
        });
      }

      // Create new MongoDB account

      user = await User.create({
        clerkId: userId,
        name,
        email,
      });
    }

    // Generate existing SyncFleet JWT

    const token = generateToken(user._id);

    return res.status(200).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },

      token,
    });
  } catch (error) {
    console.error(
      "Clerk synchronization failed:",
      error.name
    );

    if (error.code === 11000) {
      return res.status(409).json({
        message:
          "Account already exists. Please retry.",
      });
    }

    return res.status(500).json({
      message: "Unable to synchronize account.",
    });
  }
};