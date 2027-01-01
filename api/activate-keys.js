import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  try {
    const decoded = await verifyUser(req);
    const { orderId, quotexKey, feedbackKey, autoFeedbackKey } = req.body || {};
    const orderRef = adminDb.collection("orders").doc(orderId);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists || orderSnap.data().uid !== decoded.uid) {
      return res.status(403).json({ error: "Order not found" });
    }
    if (orderSnap.data().status !== "active") {
      return res.status(400).json({ error: "Order is not active" });
    }

    const results = {};

    if (quotexKey) {
      if (!/^\d{20}$/.test(quotexKey)) throw new Error("Quotex key must be 20 digits");
      const token = process.env.QUOTEX_API_TOKEN || "";
      const r = await fetch("https://magic-scripts-online.vercel.app/api/a?action=add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, key: quotexKey })
      });
      results.quotex = r.ok ? "activated" : `failed_${r.status}`;
    }

    if (feedbackKey) {
      if (!/^\d{20}$/.test(feedbackKey)) throw new Error("Feedback key must be 20 digits");
      const r = await fetch("https://magic-scripts-online.vercel.app/api/a?action=add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: feedbackKey, type: "feedback_mail" })
      });
      results.feedback = r.ok ? "activated" : `failed_${r.status}`;
    }

    if (autoFeedbackKey) {
      if (!/^\d{9,13}$/.test(autoFeedbackKey)) throw new Error("Auto Feedback key must be 9-13 digits");
      const r = await fetch("https://magic-scripts-f.vercel.app/api/a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: process.env.AUTO_FEEDBACK_PASSWORD || "", key: autoFeedbackKey })
      });
      results.autoFeedback = r.ok ? "activated" : `failed_${r.status}`;
    }

    await orderRef.collection("scripts").add({
      quotexKey: quotexKey || "",
      feedbackKey: feedbackKey || "",
      autoFeedbackKey: autoFeedbackKey || "",
      results,
      createdAt: Date.now()
    });

    return res.status(200).json({ ok: true, results });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
