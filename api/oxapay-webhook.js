import { adminDb } from "./_lib/auth.js";

export default async function handler(req, res) {
  try {
    const body = req.body || {};
    const trackId = String(body.trackId || body.track_id || "");
    const status = String(body.status || "").toLowerCase();
    if (!trackId) return res.status(400).json({ error: "Missing trackId" });

    if (status === "paid" || status === "confirming" || status === "completed") {
      const depRef = adminDb.collection("deposits").doc(trackId);
      await adminDb.runTransaction(async (tx) => {
        const depSnap = await tx.get(depRef);
        if (!depSnap.exists) return;
        const dep = depSnap.data();
        if (dep.status === "credited") return;

        const amt = Number(body.amount || dep.amount || 0);
        const userRef = adminDb.collection("users").doc(dep.uid);
        const uSnap = await tx.get(userRef);
        const cur = Number((uSnap.exists ? uSnap.data().balance : 0) || 0);

        tx.set(userRef, { balance: cur + amt }, { merge: true });
        tx.update(depRef, { status: "credited", creditedAt: Date.now() });
      });
    }

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
