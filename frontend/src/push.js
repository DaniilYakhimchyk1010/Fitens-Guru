/** Push-уведомления браузера. В приложении Android не работают: там нужен Firebase. */
import { api } from "./api/client";
import { isNativeApp } from "./native";

const isSupported = () =>
  !isNativeApp() && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** На iPhone и iPad пуши есть только у сайта, добавленного на экран «Домой». */
const needsHomeScreen = () =>
  !isNativeApp() &&
  !isSupported() &&
  (/iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

async function currentSubscription() {
  if (!isSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) || null;
}

function toBytes(base64url) {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const sameKey = (subscription, key) => {
  const own = new Uint8Array(subscription.options.applicationServerKey || []);
  return own.length === key.length && own.every((byte, i) => byte === key[i]);
};

/** Состояние переключателя: unavailable | home-screen | denied | off | on. */
export async function getPushState() {
  const { publicKey } = await api.getPushKey();
  if (!publicKey) return "unavailable";
  if (needsHomeScreen()) return "home-screen";
  if (!isSupported()) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
}

/** Вызывать по нажатию: иначе браузер не покажет запрос разрешения. */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const { publicKey } = await api.getPushKey();
  const key = toBytes(publicKey);
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription = subscription || (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await api.savePushSubscription(subscription.toJSON());
  return "on";
}

export async function disablePush() {
  const subscription = await currentSubscription();
  if (subscription) {
    await api.deletePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  }
  return "off";
}

/** После входа: браузер с включёнными пушами закрепляется за вошедшим пользователем. */
export async function attachPushToUser() {
  if (!isSupported() || Notification.permission !== "granted" || !(await currentSubscription())) return;
  await enablePush();
}

/** Перед выходом: чужие уведомления на этом устройстве больше не приходят. */
export async function detachPushFromUser() {
  const subscription = await currentSubscription();
  if (subscription) await api.deletePushSubscription(subscription.endpoint);
}
