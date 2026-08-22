import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";
import { firebaseConfig } from "./firebase-config.js";

let cachedProfile = null;
let authReadyResolve;
export const authReady = new Promise((resolve) => (authReadyResolve = resolve));

onAuthStateChanged(auth, async (user) => {
  if (user) {
    cachedProfile = await loadUserProfile(user.uid);
  } else {
    cachedProfile = null;
  }
  authReadyResolve({ user, profile: cachedProfile });
});

async function loadUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return { uid, ...snap.data() };
}

export function getProfile() {
  return cachedProfile;
}

export async function login(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  cachedProfile = await loadUserProfile(cred.user.uid);
  if (!cachedProfile) {
    await signOut(auth);
    throw new Error("Bu hesap için kullanıcı kaydı bulunamadı. Yöneticinizle iletişime geçin.");
  }
  if (cachedProfile.aktif === false) {
    await signOut(auth);
    throw new Error("Hesabınız pasif durumda. Yöneticinizle iletişime geçin.");
  }
  return cachedProfile;
}

export async function logout() {
  await signOut(auth);
  window.location.href = "index.html";
}

/**
 * Sayfa girişinde çağrılır: oturum yoksa login sayfasına yönlendirir.
 * Oturum varsa { user, profile } döner.
 */
export async function requireAuth() {
  const { user, profile } = await authReady;
  if (!user || !profile) {
    window.location.href = "index.html";
    return null;
  }
  return { user, profile };
}

/** requireAuth + rol kontrolü. İzin verilmeyen rol ana sayfaya yönlendirilir. */
export async function requireRole(allowedRoles) {
  const result = await requireAuth();
  if (!result) return null;
  if (!allowedRoles.includes(result.profile.rol)) {
    toastAndRedirect();
    return null;
  }
  return result;
}

function toastAndRedirect() {
  alert("Bu sayfaya erişim yetkiniz yok.");
  window.location.href = "dashboard.html";
}

/**
 * Admin tarafından yeni kullanıcı oluşturur. Admin'in mevcut oturumunu bozmamak için
 * ikincil (secondary) bir Firebase App/Auth örneği kullanılır.
 */
export async function createUserByAdmin({ email, password, adSoyad, rol }) {
  const secondaryApp = initializeApp(firebaseConfig, "secondary-" + Date.now());
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    await setDoc(doc(db, "users", cred.user.uid), {
      adSoyad,
      email,
      rol,
      aktif: true,
      createdAt: serverTimestamp(),
    });
    return cred.user.uid;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}
