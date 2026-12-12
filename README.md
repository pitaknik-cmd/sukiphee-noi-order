# สุกี้ผีน้อย — ระบบสั่งอาหารด้วย QR Code

โปรเจกต์ Next.js (App Router, JavaScript) เชื่อมต่อ Supabase และ deploy บน Vercel

## Environment Variables

ตั้งค่าใน Vercel (Settings → Environment Variables) ห้าม commit ลงโค้ด:

| Key | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL จาก Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key (หรือ publishable key) จาก Supabase |

## หมายเหตุสำคัญ

โปรเจกต์นี้ใช้ Next.js เวอร์ชันล่าสุด ซึ่ง `params` ของ Dynamic Route เป็น **Promise**
ต้อง unwrap ด้วย `use()` จาก React เสมอ เช่น `const { tableNumber } = use(params);`
(ดูรายละเอียดใน `CLAUDE.md`)

## รันในเครื่อง (ไม่บังคับ)

```bash
npm install
npm run dev
```
