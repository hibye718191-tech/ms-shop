import { adminDb } from "./_lib/auth.js";

export default async function handler(req, res) {
  const now = Date.now();
  const twoDaysMs = 2 * 86400 * 1000;
  const snap = await adminDb.collection("orders").where("status", "==", "active").get();

  let warned = 0;
  let expired = 0;

  for (const docSnap of snap.docs) {
    const o = docSnap.data();
    if (o.expiresAt <= now) {
      await docSnap.ref.update({ status: "expired", disabledAt: now });
      await adminDb.collection("notifications").add({
        uid: o.uid,
        type: "expired",
        orderId: docSnap.id,
        title: "Plan Expired",
        message: `Your ${o.title} plan has expired and scripts are now OFF.`,
        read: false,
        createdAt: now
      });
      expired++;
    } else if (!o.reminded2d && o.expiresAt - now <= twoDaysMs) {
      await adminDb.collection("notifications").add({
        uid: o.uid,
        type: "expiry_2d",
        orderId: docSnap.id,
        title: "2 Days Left — Renew Now",
        message: `Hello dear ${o.email?.split("@")[0] || "user"}! Your ${o.title} plan expires on ${new Date(o.expiresAt).toLocaleString()}.`,
        actionTab: "products",
        read: false,
        createdAt: now
      });
      await docSnap.ref.update({ reminded2d: true });
      warned++;
    }
  }

  return res.status(200).json({ ok: true, warned, expired });
}
