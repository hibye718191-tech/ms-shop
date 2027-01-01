import { adminDb, adminAuth, verifyUser } from "./_lib/auth.js";

const DEFAULT_PLANS = [
  { id: "quotex_30d", title: "Quotex Script (30d)", price: 0, days: 30 },
  { id: "feedback_30d", title: "Android/iPhone Feedbacks & Mails (30d)", price: 0, days: 30 },
  { id: "autofb_30d", title: "Auto Feedbacks (30d)", price: 0, days: 30 }
];

export default async function handler(req, res) {
  try {
    const { action } = req.body || {};

    if (action === "register_user") {
      const { email, password, clientId20 } = req.body;
      const userRecord = await adminAuth.createUser({ email, password });
      await adminDb.collection("users").doc(userRecord.uid).set({
        email,
        balance: 0,
        clientId20: /^\d{20}$/.test(clientId20 || "") ? clientId20 : "",
        createdAt: Date.now()
      }, { merge: true });
      return res.status(200).json({ ok: true, uid: userRecord.uid });
    }

    if (action === "reset_password") {
      const { email, newPassword } = req.body;
      const u = await adminAuth.getUserByEmail(email);
      await adminAuth.updateUser(u.uid, { password: newPassword });
      return res.status(200).json({ ok: true });
    }

    if (action === "list_catalog") {
      const snap = await adminDb.collection("settings").doc("catalog").get();
      const plans = snap.exists && Array.isArray(snap.data().plans) && snap.data().plans.length
        ? snap.data().plans
        : DEFAULT_PLANS;
      return res.status(200).json({ ok: true, plans });
    }

    const decoded = await verifyUser(req);
    if (action === "buy_plan") {
      const { planId } = req.body;
      const catSnap = await adminDb.collection("settings").doc("catalog").get();
      const plans = catSnap.exists && Array.isArray(catSnap.data().plans) ? catSnap.data().plans : DEFAULT_PLANS;
      const plan = plans.find((p) => p.id === planId);
      if (!plan) return res.status(404).json({ error: "Plan not found" });

      const price = Number(plan.price || 0);
      const days = Number(plan.days || 30);
      const now = Date.now();
      const orderRef = adminDb.collection("orders").doc();
      const userRef = adminDb.collection("users").doc(decoded.uid);

      await adminDb.runTransaction(async (tx) => {
        const uSnap = await tx.get(userRef);
        const bal = Number((uSnap.exists ? uSnap.data().balance : 0) || 0);
        if (bal < price) throw new Error("Insufficient wallet balance");
        tx.set(userRef, { email: decoded.email || "", balance: bal - price }, { merge: true });
        tx.set(orderRef, {
          uid: decoded.uid,
          email: decoded.email || "",
          planId: plan.id,
          title: plan.title,
          price,
          status: "active",
          createdAt: now,
          expiresAt: now + days * 86400 * 1000,
          reminded2d: false
        });
      });

      return res.status(200).json({ ok: true, orderId: orderRef.id });
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
