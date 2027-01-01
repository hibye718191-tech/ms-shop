import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  try {
    const decoded = await verifyUser(req);
    const amount = Number(req.body?.amount || 0);
    const address = String(req.body?.address || "").trim();
    if (!amount || amount < 1 || !address) return res.status(400).json({ error: "Invalid withdrawal input" });

    const userRef = adminDb.collection("users").doc(decoded.uid);
    const wRef = adminDb.collection("withdrawals").doc();

    await adminDb.runTransaction(async (tx) => {
      const uSnap = await tx.get(userRef);
      const bal = Number((uSnap.exists ? uSnap.data().balance : 0) || 0);
      if (bal < amount) throw new Error("Insufficient balance");
      tx.set(userRef, { balance: bal - amount }, { merge: true });
      tx.set(wRef, {
        uid: decoded.uid,
        email: decoded.email || "",
        amount,
        address,
        status: "pending",
        createdAt: Date.now()
      });
    });

    return res.status(200).json({ ok: true, withdrawalId: wRef.id });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
