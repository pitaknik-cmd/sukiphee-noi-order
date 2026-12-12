"use client";

import { use, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

const ADULT_PRICE = 289;
const CHILD_PRICE = 145;
const MAX_QTY_PER_ITEM = 5;
const MAX_ITEMS_PER_ORDER = 10;

export default function OrderPage({ params }) {
  // Next.js เวอร์ชันใหม่: params เป็น Promise ต้อง unwrap ด้วย use()
  const { tableNumber } = use(params);
  const table = Number(tableNumber);

  // phase: loading | notOpen | ready | thanks
  const [phase, setPhase] = useState("loading");
  const [session, setSession] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [activeCat, setActiveCat] = useState(null);

  // cart: { [itemId]: { name, quantity } }
  const [cart, setCart] = useState({});
  const [showCart, setShowCart] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [showMenuImg, setShowMenuImg] = useState(false);

  const [showBill, setShowBill] = useState(false);
  const [billing, setBilling] = useState(false);
  const [paidTotal, setPaidTotal] = useState(0);

  // ---------- โหลดข้อมูลตอนเข้าหน้า ----------
  useEffect(() => {
    async function load() {
      if (!Number.isInteger(table) || table <= 0) {
        setPhase("notOpen");
        return;
      }
      try {
        const { data: sessions, error: sErr } = await supabase
          .from("sessions")
          .select("id, table_number, adult_count, child_count, status")
          .eq("table_number", table)
          .eq("status", "open")
          .order("created_at", { ascending: false })
          .limit(1);
        if (sErr) throw sErr;

        if (!sessions || sessions.length === 0) {
          setPhase("notOpen");
          return;
        }
        setSession(sessions[0]);

        const [catRes, itemRes] = await Promise.all([
          supabase.from("menu_categories").select("id, name, sort_order").order("sort_order"),
          supabase.from("menu_items").select("id, category_id, name").order("id"),
        ]);
        if (catRes.error) throw catRes.error;
        if (itemRes.error) throw itemRes.error;

        setCategories(catRes.data || []);
        setItems(itemRes.data || []);
        if (catRes.data && catRes.data.length > 0) setActiveCat(catRes.data[0].id);
        setPhase("ready");
      } catch (err) {
        setError("โหลดข้อมูลไม่สำเร็จ: " + (err?.message || "ไม่ทราบสาเหตุ"));
        setPhase("notOpen");
      }
    }
    load();
  }, [table]);

  // ---------- ตะกร้า ----------
  const cartEntries = Object.entries(cart); // [[id, {name, quantity}]]
  const distinctCount = cartEntries.length;
  const totalQty = cartEntries.reduce((sum, [, v]) => sum + v.quantity, 0);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2500);
  }

  function addItem(item) {
    setError("");
    const current = cart[item.id];
    if (!current && distinctCount >= MAX_ITEMS_PER_ORDER) {
      flash(`เลือกได้สูงสุด ${MAX_ITEMS_PER_ORDER} รายการต่อการส่ง 1 ครั้ง`);
      return;
    }
    if (current && current.quantity >= MAX_QTY_PER_ITEM) {
      flash(`สั่งได้สูงสุด ${MAX_QTY_PER_ITEM} ต่อรายการ`);
      return;
    }
    setCart({
      ...cart,
      [item.id]: { name: item.name, quantity: (current ? current.quantity : 0) + 1 },
    });
  }

  function removeItem(item) {
    const current = cart[item.id];
    if (!current) return;
    const next = { ...cart };
    if (current.quantity <= 1) {
      delete next[item.id];
    } else {
      next[item.id] = { ...current, quantity: current.quantity - 1 };
    }
    setCart(next);
    if (Object.keys(next).length === 0) setShowCart(false);
  }

  // ---------- ส่งออเดอร์ ----------
  async function handleSend() {
    if (!session || distinctCount === 0) return;
    setSending(true);
    setError("");
    try {
      // กันกรณีโต๊ะถูกปิดไปแล้วระหว่างที่ลูกค้ากำลังเลือก
      const { data: check, error: cErr } = await supabase
        .from("sessions")
        .select("status")
        .eq("id", session.id)
        .single();
      if (cErr) throw cErr;
      if (check.status !== "open") {
        setPhase("notOpen");
        return;
      }

      const payload = cartEntries.map(([, v]) => ({ name: v.name, quantity: v.quantity }));
      const { error: iErr } = await supabase.from("orders").insert({
        session_id: session.id,
        table_number: table,
        items: payload,
        status: "received",
      });
      if (iErr) throw iErr;

      setCart({});
      setShowCart(false);
      flash("ส่งออเดอร์แล้ว ✓");
    } catch (err) {
      setError("ส่งออเดอร์ไม่สำเร็จ: " + (err?.message || "ไม่ทราบสาเหตุ"));
    } finally {
      setSending(false);
    }
  }

  // ---------- เรียกเก็บเงิน ----------
  const billTotal = session
    ? session.adult_count * ADULT_PRICE + session.child_count * CHILD_PRICE
    : 0;

  async function handleConfirmBill() {
    if (!session) return;
    setBilling(true);
    setError("");
    try {
      const { error: uErr } = await supabase
        .from("sessions")
        .update({ status: "closed" })
        .eq("id", session.id)
        .eq("status", "open");
      if (uErr) throw uErr;

      setPaidTotal(billTotal);
      setShowBill(false);
      setPhase("thanks");
    } catch (err) {
      setError("เรียกเก็บเงินไม่สำเร็จ: " + (err?.message || "ไม่ทราบสาเหตุ"));
      setShowBill(false);
    } finally {
      setBilling(false);
    }
  }

  // ---------- หน้าจอเต็ม ----------
  if (phase === "loading") {
    return <FullScreen text="กำลังโหลด..." />;
  }
  if (phase === "notOpen") {
    return (
      <FullScreen
        text="โต๊ะนี้ยังไม่เปิดใช้งาน กรุณาแจ้งพนักงาน"
        sub={error}
      />
    );
  }
  if (phase === "thanks") {
    return (
      <FullScreen
        emoji="🙏"
        text="ขอบคุณที่ใช้บริการ"
        sub={`โต๊ะ ${table} · ยอดที่ต้องชำระ ${paidTotal.toLocaleString()} บาท · กรุณาชำระเงินกับพนักงาน`}
      />
    );
  }

  // ---------- หน้าสั่งอาหาร ----------
  const visibleItems = items.filter((it) => it.category_id === activeCat);

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <div style={styles.shop}>🍲 สุกี้ผีน้อย</div>
          <div style={styles.tableLabel}>โต๊ะ {table}</div>
        </div>
        <button type="button" onClick={() => setShowBill(true)} style={styles.billBtn}>
          เรียกเก็บเงิน
        </button>
      </header>

      <img src="/cover.jpg" alt="สุกี้ผีน้อย" style={styles.banner} />

      <div style={{ padding: "10px 12px 0" }}>
        <button type="button" onClick={() => setShowMenuImg(true)} style={styles.menuImgBtn}>
          📖 ดูเมนูภาพทั้งหมด
        </button>
      </div>

      <nav style={styles.tabs}>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveCat(c.id)}
            style={c.id === activeCat ? styles.tabActive : styles.tab}
          >
            {c.name}
          </button>
        ))}
      </nav>

      {notice && <div style={styles.notice}>{notice}</div>}
      {error && <div style={styles.errorBox}>{error}</div>}

      <ul style={styles.list}>
        {visibleItems.map((it) => {
          const qty = cart[it.id] ? cart[it.id].quantity : 0;
          return (
            <li key={it.id} style={styles.row}>
              <span style={styles.itemName}>{it.name}</span>
              {qty === 0 ? (
                <button type="button" onClick={() => addItem(it)} style={styles.plusBtn}>
                  +
                </button>
              ) : (
                <div style={styles.stepper}>
                  <button type="button" onClick={() => removeItem(it)} style={styles.stepBtn}>
                    −
                  </button>
                  <span style={styles.qty}>{qty}</span>
                  <button type="button" onClick={() => addItem(it)} style={styles.stepBtn}>
                    +
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* ตะกร้าลอยด้านล่าง */}
      <div style={styles.cartBar}>
        <button
          type="button"
          onClick={() => distinctCount > 0 && setShowCart(true)}
          style={distinctCount > 0 ? styles.cartBtn : styles.cartBtnEmpty}
        >
          🛒 ตะกร้า · {distinctCount}/{MAX_ITEMS_PER_ORDER} รายการ ({totalQty} ชิ้น)
        </button>
      </div>

      {/* หน้าต่างตะกร้า */}
      {showCart && (
        <div style={styles.overlay} onClick={() => !sending && setShowCart(false)}>
          <div style={styles.sheet} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 12px" }}>รายการที่เลือก</h2>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {cartEntries.map(([id, v]) => (
                <li key={id} style={styles.cartRow}>
                  <span style={{ fontSize: 20 }}>{v.name}</span>
                  <div style={styles.stepper}>
                    <button
                      type="button"
                      onClick={() => removeItem({ id: Number(id) })}
                      style={styles.stepBtn}
                    >
                      −
                    </button>
                    <span style={styles.qty}>{v.quantity}</span>
                    <button
                      type="button"
                      onClick={() => addItem({ id: Number(id), name: v.name })}
                      style={styles.stepBtn}
                    >
                      +
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              style={styles.sendBtn}
            >
              {sending ? "กำลังส่ง..." : "ส่งออเดอร์"}
            </button>
            <button
              type="button"
              onClick={() => setShowCart(false)}
              disabled={sending}
              style={styles.closeBtn}
            >
              เลือกเมนูเพิ่ม
            </button>
          </div>
        </div>
      )}

      {/* ภาพเมนูทั้งหมด */}
      {showMenuImg && (
        <div style={styles.menuOverlay} onClick={() => setShowMenuImg(false)}>
          <div style={styles.menuBox} onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setShowMenuImg(false)} style={styles.menuCloseBtn}>
              ✕ ปิด
            </button>
            <img src="/menu.jpg" alt="เมนูสุกี้ผีน้อย" style={{ width: "100%", display: "block" }} />
          </div>
        </div>
      )}

      {/* หน้าต่างยืนยันเรียกเก็บเงิน */}
      {showBill && session && (
        <div style={styles.overlay}>
          <div style={styles.dialog}>
            <h2 style={{ margin: "0 0 12px" }}>เรียกเก็บเงิน</h2>
            <p style={styles.billLine}>
              ผู้ใหญ่ {session.adult_count} × {ADULT_PRICE} = {(session.adult_count * ADULT_PRICE).toLocaleString()} บาท
            </p>
            <p style={styles.billLine}>
              เด็ก {session.child_count} × {CHILD_PRICE} = {(session.child_count * CHILD_PRICE).toLocaleString()} บาท
            </p>
            <p style={styles.billTotal}>ยอดที่ต้องจ่าย {billTotal.toLocaleString()} บาท</p>
            <p style={{ fontSize: 16, color: "#666" }}>
              เมื่อยืนยันแล้วจะสั่งอาหารเพิ่มไม่ได้
            </p>
            <div style={styles.dialogActions}>
              <button
                type="button"
                onClick={() => setShowBill(false)}
                disabled={billing}
                style={styles.closeBtn}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmBill}
                disabled={billing}
                style={styles.sendBtn}
              >
                {billing ? "กำลังดำเนินการ..." : "ยืนยัน"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function FullScreen({ emoji, text, sub }) {
  return (
    <main style={styles.full}>
      {emoji && <div style={{ fontSize: 64 }}>{emoji}</div>}
      <h1 style={{ fontSize: 30, margin: "12px 0" }}>{text}</h1>
      {sub && <p style={{ fontSize: 20, color: "#555" }}>{sub}</p>}
    </main>
  );
}

const styles = {
  page: { minHeight: "100vh", background: "#fffaf5", paddingBottom: 100, fontFamily: "system-ui, sans-serif" },
  full: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 24,
    boxSizing: "border-box",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 16px",
    background: "#d9381e",
    color: "#fff",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  shop: { fontSize: 22, fontWeight: 700 },
  tableLabel: { fontSize: 16, opacity: 0.9 },
  billBtn: {
    fontSize: 16,
    fontWeight: 700,
    padding: "10px 14px",
    background: "#fff",
    color: "#d9381e",
    border: "none",
    borderRadius: 10,
    cursor: "pointer",
  },
  banner: { width: "100%", height: 140, objectFit: "cover", objectPosition: "left center", display: "block" },
  menuImgBtn: {
    width: "100%",
    fontSize: 18,
    fontWeight: 700,
    padding: 12,
    background: "#fff",
    color: "#d9381e",
    border: "2px solid #d9381e",
    borderRadius: 12,
    cursor: "pointer",
  },
  menuOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.75)",
    overflowY: "auto",
    zIndex: 200,
    display: "flex",
    justifyContent: "center",
    padding: 12,
  },
  menuBox: { width: "100%", maxWidth: 480, background: "#fff", borderRadius: 12, overflow: "hidden", height: "fit-content" },
  menuCloseBtn: {
    width: "100%",
    fontSize: 20,
    fontWeight: 700,
    padding: 14,
    background: "#d9381e",
    color: "#fff",
    border: "none",
    cursor: "pointer",
  },
  tabs: { display: "flex", gap: 8, overflowX: "auto", padding: "12px 12px 4px" },
  tab: {
    flex: "0 0 auto",
    fontSize: 18,
    padding: "10px 16px",
    borderRadius: 999,
    border: "2px solid #e5cfc4",
    background: "#fff",
    cursor: "pointer",
  },
  tabActive: {
    flex: "0 0 auto",
    fontSize: 18,
    fontWeight: 700,
    padding: "10px 16px",
    borderRadius: 999,
    border: "2px solid #d9381e",
    background: "#d9381e",
    color: "#fff",
    cursor: "pointer",
  },
  notice: {
    margin: "8px 16px",
    padding: 12,
    background: "#e6f4ea",
    color: "#1e6b3a",
    borderRadius: 10,
    fontSize: 18,
    textAlign: "center",
    fontWeight: 600,
  },
  errorBox: {
    margin: "8px 16px",
    padding: 12,
    background: "#fdeceb",
    color: "#b42318",
    borderRadius: 10,
    fontSize: 16,
  },
  list: { listStyle: "none", padding: "8px 12px", margin: 0 },
  row: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "#fff",
    borderRadius: 14,
    padding: "12px 16px",
    marginBottom: 10,
    boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
  },
  itemName: { fontSize: 22 },
  plusBtn: {
    width: 52,
    height: 52,
    fontSize: 30,
    fontWeight: 700,
    borderRadius: "50%",
    border: "none",
    background: "#d9381e",
    color: "#fff",
    cursor: "pointer",
  },
  stepper: { display: "flex", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 46,
    height: 46,
    fontSize: 26,
    fontWeight: 700,
    borderRadius: "50%",
    border: "2px solid #d9381e",
    background: "#fff",
    color: "#d9381e",
    cursor: "pointer",
  },
  qty: { fontSize: 24, fontWeight: 700, minWidth: 28, textAlign: "center" },
  cartBar: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 12,
    background: "#fff",
    boxShadow: "0 -2px 10px rgba(0,0,0,0.12)",
    zIndex: 20,
  },
  cartBtn: {
    width: "100%",
    fontSize: 20,
    fontWeight: 700,
    padding: 16,
    background: "#d9381e",
    color: "#fff",
    border: "none",
    borderRadius: 14,
    cursor: "pointer",
  },
  cartBtnEmpty: {
    width: "100%",
    fontSize: 20,
    padding: 16,
    background: "#eee",
    color: "#888",
    border: "none",
    borderRadius: 14,
  },
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.5)",
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
    zIndex: 100,
  },
  sheet: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "85vh",
    overflowY: "auto",
    background: "#fff",
    borderRadius: "20px 20px 0 0",
    padding: 20,
    boxSizing: "border-box",
  },
  cartRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 0",
    borderBottom: "1px solid #eee",
  },
  sendBtn: {
    width: "100%",
    marginTop: 16,
    fontSize: 22,
    fontWeight: 700,
    padding: 16,
    background: "#d9381e",
    color: "#fff",
    border: "none",
    borderRadius: 14,
    cursor: "pointer",
  },
  closeBtn: {
    width: "100%",
    marginTop: 10,
    fontSize: 20,
    padding: 14,
    background: "#eee",
    color: "#333",
    border: "none",
    borderRadius: 14,
    cursor: "pointer",
  },
  dialog: {
    width: "100%",
    maxWidth: 520,
    background: "#fff",
    borderRadius: "20px 20px 0 0",
    padding: 24,
    boxSizing: "border-box",
  },
  billLine: { fontSize: 20, margin: "6px 0" },
  billTotal: { fontSize: 28, fontWeight: 800, color: "#d9381e", margin: "14px 0" },
  dialogActions: { display: "flex", gap: 12 },
};
