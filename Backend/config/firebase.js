import {
  initializeApp,
  getApps,
} from "firebase-admin/app";

import {
  getAuth,
} from "firebase-admin/auth";

export function getFirebaseAuth() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim();

  if (!projectId) {
    throw new Error(
      "FIREBASE_PROJECT_ID is missing."
    );
  }

  const existingApp = getApps().find(
    (app) => app.name === "syncfleet"
  );

  const app =
    existingApp ??
    initializeApp(
      {
        projectId,
      },
      "syncfleet"
    );

  return getAuth(app);
}