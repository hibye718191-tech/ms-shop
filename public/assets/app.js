import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, query, where, getDocs, updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { MAIL_TEMPLATES, sendEmailJsTemplate, generateOtpCode } from "/mail.js";

const firebaseConfig = {
  apiKey: "<YOUR_WEB_API_KEY>",
  authDomain: "ms-shop-3d279.firebaseapp.com",
  projectId: "ms-shop-3d279",
  storageBucket: "ms-shop-3d279.appspot.com",
  messagingSenderId: "<YOUR_SENDER_ID>",
  appId: "<YOUR_WEB_APP_ID>"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const TOGGLE_KEY = "ms_shop_toggle_v1";
const USER_ID_KEY = "ms_shop_uid20_v1";
const USER_ID_LOCK_KEY = "ms_shop_uid20_locked_v1";

function toast(msg) {
  const el = document.getElementById("toast");
  if (!el) return alert(msg);
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add("hidden"), 3200);
}

function getOrCreate20DigitUserId() {
  const locked = localStorage.getItem(USER_ID_LOCK_KEY) === "1";
  let id = localStorage.getItem(USER_ID_KEY);
  if (!id || (!locked && !/^\d{20}$/.test(id))) {
    const digits = Array.from({ length: 20 }, () => Math.floor(Math.random() * 10)).join("");
    id = digits.startsWith("0") ? "1" + digits.slice(1) : digits;
    localStorage.setItem(USER_ID_KEY, id);
  }
  return id;
}

function getToggleState() {
  const saved = localStorage.getItem(TOGGLE_KEY);
  if (saved === null) {
    localStorage.setItem(TOGGLE_KEY, "on");
    return "on";
  }
  return saved === "off" ? "off" : "on";
}

async function apiFetch(path, body, adminToken) {
  const headers = { "Content-Type": "application/json" };
  if (auth.currentUser) {
    headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  }
  if (adminToken) headers["x-admin-token"] = adminToken;
  const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body || {}) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// ---------------- index.html ----------------
if (document.getElementById("loginBtn")) {
  let pendingOtp = null;
  let pendingResetOtp = null;

  const showView = (v) => {
    ["login", "signup", "reset"].forEach((k) => {
      document.getElementById("view" + k[0].toUpperCase() + k.slice(1)).classList.toggle("hidden", k !== v);
      document.getElementById("tab" + k[0].toUpperCase() + k.slice(1)).classList.toggle("active", k === v);
    });
  };
  document.getElementById("tabLogin").onclick = () => showView("login");
  document.getElementById("tabSignup").onclick = () => showView("signup");
  document.getElementById("tabReset").onclick = () => showView("reset");

  document.getElementById("loginBtn").onclick = async () => {
    try {
      await signInWithEmailAndPassword(auth, loginEmail.value.trim(), loginPass.value);
      location.href = "/app";
    } catch (e) { toast(e.message); }
  };

  const sendOtp = async (email, purpose) => {
    const code = generateOtpCode();
    const payload = { code, email, expiresAt: Date.now() + 10 * 60 * 1000 };
    if (purpose === "signup") pendingOtp = payload;
    else pendingResetOtp = payload;

    await sendEmailJsTemplate(
      purpose === "signup" ? MAIL_TEMPLATES.OTP : MAIL_TEMPLATES.RESET,
      { to_email: email, email, username: email.split("@")[0], otp_code: code }
    );
    toast("OTP sent to email");
  };

  document.getElementById("sendRegOtpBtn").onclick = () => sendOtp(regEmail.value.trim(), "signup").catch((e) => toast(e.message));
  document.getElementById("sendResetOtpBtn").onclick = () => sendOtp(resetEmail.value.trim(), "reset").catch((e) => toast(e.message));

  document.getElementById("verifySignupBtn").onclick = async () => {
    try {
      const email = regEmail.value.trim();
      const pass = regPass.value;
      const code = regOtp.value.trim();
      if (!pendingOtp || pendingOtp.email !== email || pendingOtp.code !== code || Date.now() > pendingOtp.expiresAt) {
        return toast("Invalid or expired OTP");
      }
      await apiFetch("/api/purchase", { action: "register_user", email, password: pass, clientId20: getOrCreate20DigitUserId() });
      await signInWithEmailAndPassword(auth, email, pass);
      location.href = "/app";
    } catch (e) { toast(e.message); }
  };

  document.getElementById("confirmResetBtn").onclick = async () => {
    try {
      const email = resetEmail.value.trim();
      const code = resetOtp.value.trim();
      const newPassword = resetNewPass.value;
      if (!pendingResetOtp || pendingResetOtp.email !== email || pendingResetOtp.code !== code || Date.now() > pendingResetOtp.expiresAt) {
        return toast("Invalid or expired OTP");
      }
      await apiFetch("/api/purchase", { action: "reset_password", email, newPassword });
      toast("Password updated. Login now.");
      showView("login");
    } catch (e) { toast(e.message); }
  };
}

// ---------------- app.html ----------------
if (document.getElementById("balVal")) {
  const uid20 = getOrCreate20DigitUserId();
  document.getElementById("userUniqueId").textContent = uid20;

  const toggleBtn = document.getElementById("masterToggleBtn");
  const syncToggleBtn = () => {
    const state = getToggleState();
    toggleBtn.textContent = state.toUpperCase();
  };
  syncToggleBtn();
  toggleBtn.onclick = () => {
    const next = getToggleState() === "on" ? "off" : "on";
    localStorage.setItem(TOGGLE_KEY, next);
    syncToggleBtn();
    toast(`Toggle set to ${next.toUpperCase()}`);
  };

  document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".nav-btn[data-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      ["dashboard", "products", "wallet", "orders"].forEach((t) => {
        document.getElementById("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
    };
  });

  document.getElementById("logoutBtn").onclick = async () => {
    await signOut(auth);
    location.href = "/";
  };

  let currentUser = null;
  async function refreshAll() {
    if (!currentUser) return;
    document.getElementById("userEmail").textContent = currentUser.email;

    const uSnap = await getDoc(doc(db, "users", currentUser.uid));
    const uData = uSnap.data() || {};
    document.getElementById("balVal").textContent = `$${Number(uData.balance || 0).toFixed(2)}`;

    // In-app 2-day expiry / expired alert
    const nSnap = await getDocs(
      query(collection(db, "notifications"), where("uid", "==", currentUser.uid), where("read", "==", false))
    );
    const alertDoc = nSnap.docs.find((d) => d.data().type === "expiry_2d" || d.data().type === "expired");
    const alertBox = document.getElementById("expiryAlertBox");
    if (alertDoc) {
      const n = alertDoc.data();
      alertBox.classList.remove("hidden");
      document.getElementById("expiryAlertTitle").textContent = n.title;
      document.getElementById("expiryAlertMsg").textContent = n.message;
      document.getElementById("renewNowBtn").onclick = async () => {
        await updateDoc(doc(db, "notifications", alertDoc.id), { read: true });
        alertBox.classList.add("hidden");
        document.querySelector('.nav-btn[data-tab="products"]').click();
      };
    } else {
      alertBox.classList.add("hidden");
    }

    // Catalog
    const catalogRes = await apiFetch("/api/purchase", { action: "list_catalog" });
    const catEl = document.getElementById("catalogList");
    catEl.innerHTML = "";
    for (const p of catalogRes.plans || []) {
      const div = document.createElement("div");
      div.className = "card";
      div.innerHTML = `<strong>${p.title}</strong><div>$${Number(p.price || 0).toFixed(2)} • ${p.days || 30} days</div><br><button class="btn">Buy Plan</button>`;
      div.querySelector("button").onclick = async () => {
        try {
          await apiFetch("/api/purchase", { action: "buy_plan", planId: p.id });
          toast("Plan purchased!");
          refreshAll();
        } catch (e) { toast(e.message); }
      };
      catEl.appendChild(div);
    }

    // Orders
    const oSnap = await getDocs(query(collection(db, "orders"), where("uid", "==", currentUser.uid)));
    document.getElementById("activeOrdersVal").textContent = String(oSnap.docs.filter((d) => d.data().status === "active").length);
    const oEl = document.getElementById("ordersList");
    oEl.innerHTML = "";
    for (const d of oSnap.docs) {
      const o = d.data();
      const box = document.createElement("div");
      box.className = "receipt";
      box.innerHTML = `
        <strong>${o.title}</strong> — Status: <b>${o.status}</b><br/>
        Order ID: <code>${d.id}</code><br/>
        <input placeholder="Quotex (20-digit)" data-q />
        <input placeholder="Feedback/Mail (20-digit)" data-f />
        <input placeholder="Auto Feedback (9-13 digit)" data-a />
        <button class="btn">Activate Keys</button>
      `;
      box.querySelector("button").onclick = async () => {
        try {
          const out = await apiFetch("/api/activate-keys", {
            orderId: d.id,
            quotexKey: box.querySelector("[data-q]").value.trim(),
            feedbackKey: box.querySelector("[data-f]").value.trim(),
            autoFeedbackKey: box.querySelector("[data-a]").value.trim()
          });
          toast(`Activated: ${JSON.stringify(out.results)}`);
        } catch (e) { toast(e.message); }
      };
      oEl.appendChild(box);
    }
  }

  onAuthStateChanged(auth, (u) => {
    if (!u) return (location.href = "/");
    currentUser = u;
    refreshAll();
  });

  document.getElementById("createDepositBtn").onclick = async () => {
    try {
      const amount = Number(depositAmount.value);
      const out = await apiFetch("/api/oxapay-create", { amount });
      document.getElementById("depositLinkBox").innerHTML = `<a href="${out.payLink}" target="_blank" style="color:#60a5fa">Open OxaPay Invoice (${out.trackId})</a>`;
    } catch (e) { toast(e.message); }
  };

  document.getElementById("requestWithdrawBtn").onclick = async () => {
    try {
      await apiFetch("/api/oxapay-payout", { amount: Number(withdrawAmount.value), address: withdrawAddress.value.trim() });
      toast("Withdrawal queued for admin approval");
      refreshAll();
    } catch (e) { toast(e.message); }
  };
}

// ---------------- admin.html ----------------
if (document.getElementById("adminLoginBtn")) {
  let adminToken = sessionStorage.getItem("ms_admin_token") || "";

  const loadAdminData = async () => {
    adminLoginCard.classList.add("hidden");
    adminPanel.classList.remove("hidden");
    const data = await apiFetch("/api/admin", { action: "dashboard" }, adminToken);

    adminPlans.innerHTML = (data.plans || []).map((p) =>
      `<div class="row"><span><b>${p.id}</b> — ${p.title} ($${p.price || 0}, ${p.days || 30}d)</span></div>`
    ).join("");

    adminWithdrawals.innerHTML = (data.withdrawals || []).map((w) =>
      `<div class="row">
        <span>${w.id} — $${w.amount} — ${w.address} — <b>${w.status}</b></span>
        ${w.status === "pending" ? `<button class="btn" data-approve="${w.id}">Approve</button>` : ""}
      </div>`
    ).join("");

    adminWithdrawals.querySelectorAll("[data-approve]").forEach((btn) => {
      btn.onclick = async () => {
        await apiFetch("/api/admin", { action: "approve_withdrawal", withdrawalId: btn.dataset.approve }, adminToken);
        loadAdminData();
      };
    });
  };

  if (adminToken) loadAdminData().catch(() => sessionStorage.removeItem("ms_admin_token"));

  adminLoginBtn.onclick = async () => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", password: adminPass.value })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      adminToken = data.token;
      sessionStorage.setItem("ms_admin_token", adminToken);
      loadAdminData();
    } catch (e) { alert(e.message); }
  };

  savePlanBtn.onclick = async () => {
    await apiFetch("/api/admin", {
      action: "upsert_plan",
      plan: {
        id: planId.value.trim(),
        title: planTitle.value.trim(),
        price: Number(planPrice.value || 0),
        days: Number(planDays.value || 30)
      }
    }, adminToken);
    loadAdminData();
  };

  changePassBtn.onclick = async () => {
    await apiFetch("/api/admin", { action: "change_password", newPassword: newAdminPass.value }, adminToken);
    alert("Admin password updated");
  };
}
