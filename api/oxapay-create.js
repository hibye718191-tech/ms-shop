import { adminDb, verifyUser } from "./_lib/auth.js";

export default async function handler(req, res) {
  try {
    const decoded = await verifyUser(req);
    const amount = Number(req.body?.amount || 0);
    if (!amount || amount < 1) return res.status(400).json({ error: "Invalid amount" });

    const origin = `https://${req.headers.host}`;
    const r = await fetch("https://api.oxapay.com/merchants/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant: process.env.OXAPAY_MERCHANT_API_KEY,
        amount,
        currency: "USD",
        lifeTime: 30,
        feePaidByPayer: 0,
        callbackUrl: `${origin}/api/oxapay-webhook`,
        returnUrl: `${origin}/app`,
        orderId: `${decoded.uid}_${Date.now()}`
      })
    });
    const data = await r.json();
    if (!data.trackId && !data.track_id) return res.status(400).json({ error: data.message || "OxaPay failed" });

    const trackId = String(data.trackId || data.track_id);
    await adminDb.collection("deposits").doc(trackId).set({
      uid: decoded.uid,
      amount,
      status: "pending",
      createdAt: Date.now()
    });

    return res.status(200).json({ ok: true, trackId, payLink: data.payLink || data.pay_link });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
