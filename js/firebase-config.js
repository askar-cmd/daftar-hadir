/**
 * Konfigurasi Firebase Realtime Database.
 * Isi nilai di bawah sesuai project Firebase Anda (Console -> Project settings -> General -> Your apps -> Web app).
 * Penting: jangan sebar kunci ini ke publik selain di repo ini (apiKey tidak rahasia,
 * tetapi databaseURL menentukan lokasi data). Atur Rules database agar aman.
 */
window.FIREBASE_CONFIG = {
  apiKey: "ISI_API_KEY",
  authDomain: "ISI_AUTH_DOMAIN",       // mis. nama-project.firebaseapp.com
  databaseURL: "ISI_DATABASE_URL",     // mis. https://nama-project-default-rtdb.asia-southeast1.firebasedatabase.app
  projectId: "ISI_PROJECT_ID",
  storageBucket: "ISI_STORAGE_BUCKET",
  messagingSenderId: "ISI_SENDER_ID",
  appId: "ISI_APP_ID"
};
