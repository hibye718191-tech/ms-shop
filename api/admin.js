import { adminDb, signAdminToken, verifyAdminToken } from "./_lib/auth.js";

const SECRET = process.env.FIREBASE_PRIVATE_KEY || "ms-shop-secret";

async function getAdminPassword() {
  const snap = await adminDb.collection("settings").doc("admin_auth").get();
  if (snap.exists && snap.data().password) return snap.data().password;
  return process.env.INITIAL_ADMIN_PASSWORD || "Ahmad Bhai00";
}

export default async function handler(req, res) {
  try {
    const { action } = req.body || {};

    if (action === "login") {
      const expected = await getAdminPassword();
      if (req.body.password !== expected) return res.status(401).json({ error: "Wrong password" });
      return res.status(200).json({ ok: true, token: signAdminToken(SECRET) });
    }

    if (!verifyAdminToken(req, SECRET)) return res.status(401).json({ error: "Unauthorized" });

    if (action === "dashboard") {
      const catSnap = await adminDb.collection("settings").doc("catalog").get();
      const wSnap = await adminDb.collection("withdrawals").orderBy("createdAt", "desc").limit(50).get();
      return res.status(200).json({
        ok: true,
        plans: catSnap.exists ? (catSnap.data().plans || []) : [],
        withdrawals: wSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      });
    }

    if (action === "upsert_plan") {
      const p = req.body.plan || {};
      const catRef = adminDb.collection("settings").doc("catalog");
      const snap = await catRef.get();
      const plans = snap.exists && Array.isArray(snap.data().plans) ? snap.data().plans : [];
      const idx = plans.findIndex((x) => x.id === p.id);
      if (idx >= 0) plans[idx] = p;
      else plans.push(p);
      await catRef.set({ plans }, { merge: true });
      return res.status(200).json({ ok: true });
    }

    if (action === "change_password") {
      await adminDb.collection("settings").doc("admin_auth").set({ password: req.body.newPassword }, { merge: true });
      return res.status(200).json({ ok: true });
    }

    if (action === "approve_withdrawal") {
      await adminDb.collection("withdrawals").doc(req.body.withdrawalId).update({
        status: "approved",
        approvedAt: Date.now()
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
