// ===================================================================
//  SwapStars FC — site settings
// ===================================================================
//
//  DEMO MODE (default): leave FIREBASE_CONFIG as null.
//    Everything is saved only in the visitor's own browser, with a few
//    pretend "demo traders" so kids can try it out. Nobody can message
//    anybody else for real.
//
//  LIVE MODE: create a free Firebase project (see README.md), then paste
//    the web config object Firebase gives you here, e.g.
//
//    export const FIREBASE_CONFIG = {
//      apiKey: "AIza...",
//      authDomain: "your-project.firebaseapp.com",
//      projectId: "your-project",
//      appId: "1:123:web:abc"
//    };
//
//  (A Firebase web apiKey is not a secret — your security comes from the
//   firestore.rules file in this folder. Always publish those rules.)
// ===================================================================

export const FIREBASE_CONFIG = null;

export const SITE = {
  name: 'SwapStars FC',
  // How grown-ups can reach the site owner (shown on the Disclaimer page).
  // Use a dedicated address or your GitHub profile — never a child's details.
  contact: 'the site owner via the GitHub page for this site',
  maxOpenListingsPerUser: 20,
  messageCooldownMs: 3000,   // stops message spamming
  listingCooldownMs: 15000,  // stops card spamming
  maxMessageLength: 200,
};
