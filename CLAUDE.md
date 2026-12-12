# สุกี้ผีน้อย — ระบบสั่งอาหารบุฟเฟต์ QR Code + จอครัว

Next.js (App Router, JavaScript) + Supabase, deploy บน Vercel

## กฎสำคัญของโปรเจกต์นี้

- ใช้ Next.js เวอร์ชันล่าสุด (15 ขึ้นไป): `params` ของ Dynamic Route เป็น **Promise** เสมอ
  ต้อง unwrap ด้วย `use()` จาก React ก่อนใช้งาน

  ```js
  import { use } from "react";

  export default function Page({ params }) {
    const { tableNumber } = use(params); // ห้ามเขียน const { tableNumber } = params
  }
  ```

- ใช้เฉพาะ anon/publishable key ฝั่งเว็บ ห้ามใช้ service_role / secret key
- Environment variables (ตั้งใน Vercel ไม่ใส่ในโค้ด):
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- ราคา: ผู้ใหญ่ 289 บาท, เด็ก 145 บาท

## โครงสร้างตารางฐานข้อมูล (มีอยู่แล้วใน Supabase ไม่ต้องสร้างใหม่)

- `sessions` (id, table_number, adult_count, child_count, status [open | closed], created_at)
- `menu_categories` (id, name, sort_order)
- `menu_items` (id, category_id, name)
- `orders` (id, session_id, table_number, items [jsonb: [{name, quantity}]], status [received | cooking | served], created_at)

## หน้าที่จะสร้างต่อ

- `app/generate-qr/page.js` — พนักงานเปิดโต๊ะ + QR + ปุ่มปิดออเดอร์เดิม
- `app/order/[tableNumber]/page.js` — ลูกค้าสั่งอาหาร + เรียกเก็บเงิน
- `app/kitchen/page.js` — จอครัว (Realtime)
