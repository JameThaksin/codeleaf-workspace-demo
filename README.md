# CodeLeaf Workspace V1 — Local Demo (CL-WS-V1)

ต้นแบบ Adaptive Learning Workspace สำหรับผู้เรียนที่ยังไม่มีพื้นฐาน ทำงานในเบราว์เซอร์อย่างเดียว
ไม่เชื่อมฐานข้อมูล ไม่เรียก AI ภายนอก และไม่แตะไฟล์ของ CodeLeaf เดิม

> **สถานะ:** Local Demo เพื่อทบทวนแนวทางเท่านั้น ไม่ใช่ production ห้ามนำผู้เรียนจริงหรือเด็กเข้าใช้
> ก่อนปิดความเสี่ยงจาก CL-R1 ข้อมูลทั้งหมดเก็บใน `localStorage` ของเบราว์เซอร์นี้ ใช้ชื่อสมมติเท่านั้น

## วิธีเปิด

ไม่ต้องติดตั้งอะไร เลือกอย่างใดอย่างหนึ่ง

1. ดับเบิลคลิก `index.html` (เปิดผ่าน `file://` ได้)
2. หรือเปิดผ่าน server ภายในเครื่อง (ต้องมี Node.js 18+):
   ```
   node tests/serve.js 8080
   ```
   แล้วเปิด http://127.0.0.1:8080/

ตัวเลือกสำหรับทดสอบ: เปิด `index.html?tutorError=1` เพื่อจำลองว่า Tutor ส่งคำตอบไม่สำเร็จครั้งแรก (ดูหน้าจอ error + ลองใหม่)

## การทดสอบ

| คำสั่ง | สิ่งที่ต้องมี | ทดสอบอะไร |
|---|---|---|
| `node --test tests/unit.test.js` | Node.js 18+ | engine, ตัวตรวจ playground, tutor, storage (21 tests) |
| `node tests/e2e.js test-results/screenshots` | `npm i -D playwright` และ `npx playwright install chromium` (หรือกำหนด `CHROME_PATH`) | E2E 17 checks ทั้งสอง track + ภาพหน้าจอ |

## โครงสร้าง

```
index.html          หน้าเดียว (hash routing)
css/app.css         ธีมขาว เขียวเข้ม เทา
js/content.js       เนื้อหาแบบมี version และ schema (บทเรียน แบบประเมิน แบบฝึก playground)
js/engine.js        ตรรกะแบบ deterministic: diagnostic, skill profile, route, progress, mastery
js/practice.js      ตัวจำลอง Stack ทีละบรรทัด และตัวตรวจ parameterized query (ไม่มี eval/exec)
js/tutor.js         Tutor แบบสคริปต์ (Demo Mode) และ adapter สำหรับ provider จริงในอนาคต
js/storage.js       localStorage แยก namespace ต่อโปรไฟล์จำลอง
js/app.js           UI ทั้งหมด
tests/              unit test, e2e test, static server
```

## ข้อจำกัดที่ต้องรู้

- Playground **ไม่ได้รัน Python จริง**: Stack ใช้ตัวจำลองทีละบรรทัดที่รองรับเฉพาะคำสั่ง list พื้นฐาน
  ส่วน SQL ใช้การตรวจโครงสร้างโค้ดและจำลองพฤติกรรมกับข้อมูลตัวอย่าง 3 แถว โค้ดที่อยู่นอกขอบเขตจะแสดง “ยังไม่ได้รัน”
- Tutor เป็นบทสนทนาเตรียมไว้ล่วงหน้า (ไม่ใช่ AI) และแสดงป้าย Demo Mode เสมอ
- การแยกข้อมูลผู้เรียนเป็นแค่ namespace ในเบราว์เซอร์เดียว ไม่ใช่การยืนยันตัวตนหรือสิทธิ์ฝั่ง server
- ยังไม่ได้ทดสอบผู้ใช้พร้อมกัน 100 คน, AI จริง หรือฐานข้อมูล production
