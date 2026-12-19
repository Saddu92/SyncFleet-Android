import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const UserSchema = new mongoose.Schema(
  {
    // Existing Clerk accounts
    clerkId: {
      type: String,
      unique: true,
      sparse: true,
    },

    // Firebase authentication
    firebaseUid: {
      type: String,
      unique: true,
      sparse: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    // Legacy password accounts
    password: {
      type: String,

      required: function () {
        return !this.clerkId && !this.firebaseUid;
      },

      minlength: 6,
    },
  },
  {
    timestamps: true,
  }
);

UserSchema.pre("save", async function () {
  if (
    !this.isModified("password") ||
    !this.password
  ) {
    return;
  }

  this.password = await bcrypt.hash(
    this.password,
    10
  );
});

const User = mongoose.model(
  "User",
  UserSchema
);

export default User;