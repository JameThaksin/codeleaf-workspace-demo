# CodeLeaf Workspace — Demo V1.6 (CL-WS-DEMO-1.6)

V1.6 เพิ่ม **Dual Scenario Learning** ให้ทุกบทในเส้นทางเรียน (Array, Stack, Queue, ตารางสมาชิก, SQL เบื้องต้น, แยกข้อมูลจากคำสั่ง):
ปุ่ม “ชีวิตประจำวัน | งานจริง” ใต้ชื่อบท และปุ่ม “ไทย | EN” ที่แถบด้านบน มุมมอง “สถานการณ์ / แผนภาพ / โค้ด”
สถานะการฝึกเก็บต่อโปรไฟล์ต่อบท (`js/ws16.js`) แยกจากการตั้งค่าการแสดงผล การสลับฉาก ภาษา หรือมุมมองจึงไม่เปลี่ยนคำตอบ
ประวัติย้อนกลับ เวลา หรือผลตรวจ ข้อความทั้งระบบอยู่ในตารางเดียว (`js/i18n16.js`) บทเรียนเต็มของ V1 ยังเป็นภาษาไทยเท่านั้น


หน้าแรกเป็นโปรไฟล์ทักษะตามต้นแบบ V1.3 (กราฟ 5 ด้าน, ประเมินพื้นฐาน 5 ข้อ) และ V1.4 เพิ่มเส้นทางเรียน:
Data Structure (Array → Stack → Queue) และ Secure Coding (ตารางสมาชิก → SQL เบื้องต้น → แยกข้อมูลจากคำสั่ง → Playground Tier 1 / Unit 1)
พร้อมการปลดล็อก จุดเรียนต่อ การบันทึกความก้าวหน้าแยกตามโปรไฟล์ และ Playground แบบจำลองในเบราว์เซอร์
(ไม่รันโค้ดบนเครื่องแม่ข่าย) บทเรียนเต็มของ V1 (Tutor, Playground เดิม, งาน, บันทึก, สลับโปรไฟล์) อยู่ในเมนูวงกลมมุมขวาบน

ตัวเลือกสำหรับทดสอบ V1.4: `?saveFail=1` จำลองบันทึกไม่สำเร็จ 1 ครั้ง, `?checkerFail=1` จำลองตัวตรวจ Playground ขัดข้อง 1 ครั้ง

## ประวัติ
- V1.6 (CL-WS-DEMO-1.6): สองสถานการณ์ต่อบท ภาษาไทย/อังกฤษ สถานะฝึกที่บันทึกต่อโปรไฟล์ (`js/ws16.js`, `js/i18n16.js`, `css/ws16.css`)
- V1.4 (CL-WS-DEMO-1.4): เส้นทางเรียน การปลดล็อก การเรียนต่อ และทางเข้า Playground (`js/path14.js`)
- V1.3 (CL-WS-DEMO-1.3): ปรับหน้าจอและปฏิสัมพันธ์ตาม `tests/fixtures/CodeLeaf_Workspace_UX_V1_3.html`
- V1.0 (CL-WS-V1): Adaptive Learning Workspace MVP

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
| `npm test` | Node.js 18+ | engine V1 (21) + Demo V1.3 (11) + Learning path V1.4 (14) + Dual scenario V1.6 (18) |
| `node tests/e2e16.js test-results-16 [baseUrl]` | Playwright | T01–T09 ของ V1.6 (ใส่ baseUrl เพื่อทดสอบเว็บที่ deploy แล้ว) |
| `node tests/e2e14.js test-results-14 [baseUrl]` | Playwright | A01–A10 + R14 (ใส่ baseUrl เพื่อทดสอบเว็บที่ deploy แล้ว) |
| `node tests/e2e.js test-results` | `npm i -D playwright` และ `npx playwright install chromium` (หรือกำหนด `CHROME_PATH`) | T01–T10 + R01, ภาพหน้าจอ และภาพเทียบต้นแบบใน `test-results/compare` |

## โครงสร้าง

```
index.html          หน้าเดียว (hash routing)
css/app.css         ธีมขาว เขียวเข้ม เทา
js/content.js       เนื้อหาแบบมี version และ schema (บทเรียน แบบประเมิน แบบฝึก playground)
js/engine.js        ตรรกะแบบ deterministic: diagnostic, skill profile, route, progress, mastery
js/practice.js      ตัวจำลอง Stack ทีละบรรทัด และตัวตรวจ parameterized query (ไม่มี eval/exec)
js/tutor.js         Tutor แบบสคริปต์ (Demo Mode) และ adapter สำหรับ provider จริงในอนาคต
js/storage.js       localStorage แยก namespace ต่อโปรไฟล์จำลอง
js/demo13.js        Demo V1.3: กราฟทักษะ แบบประเมิน 5 ข้อ บทฝึก และทดสอบเลื่อนระดับ
css/demo13.css      หน้าตาตามต้นแบบ V1.3
js/app.js           UI ทั้งหมด
tests/              unit test, e2e test, static server
```

## ข้อจำกัดที่ต้องรู้

- Playground **ไม่ได้รัน Python จริง**: Stack ใช้ตัวจำลองทีละบรรทัดที่รองรับเฉพาะคำสั่ง list พื้นฐาน
  ส่วน SQL ใช้การตรวจโครงสร้างโค้ดและจำลองพฤติกรรมกับข้อมูลตัวอย่าง 3 แถว โค้ดที่อยู่นอกขอบเขตจะแสดง “ยังไม่ได้รัน”
- Tutor เป็นบทสนทนาเตรียมไว้ล่วงหน้า (ไม่ใช่ AI) และแสดงป้าย Demo Mode เสมอ
- การแยกข้อมูลผู้เรียนเป็นแค่ namespace ในเบราว์เซอร์เดียว ไม่ใช่การยืนยันตัวตนหรือสิทธิ์ฝั่ง server
- ยังไม่ได้ทดสอบผู้ใช้พร้อมกัน 100 คน, AI จริง หรือฐานข้อมูล production
