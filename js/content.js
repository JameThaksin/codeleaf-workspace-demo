/*
 * CodeLeaf Workspace V1 — curriculum content (versioned, in-repo).
 * Schema per lesson: lesson_id, course_id, prerequisite_ids, objectives, stage, level,
 * examples, exercises (practice/assess with expected answers), hints, explanation,
 * plus skip_evidence (diagnostic confirmation items that must ALL be correct to skip).
 * Content only. No logic here. Thai first; English term after the explanation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLContent = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONTENT_VERSION = '1.0.0';

  var SKILLS = {
    programming: { label: 'การเขียนโปรแกรม', en: 'Programming' },
    data_structure: { label: 'โครงสร้างข้อมูล', en: 'Data Structure' },
    db_sql: { label: 'ฐานข้อมูลและ SQL', en: 'Database / SQL' },
    security: { label: 'ความปลอดภัยของโค้ด', en: 'Security' },
    architecture: { label: 'การออกแบบระบบ', en: 'Architecture' }
  };

  var LEVELS = {
    unknown: 'ยังไม่ได้ประเมิน',
    L0: 'ยังไม่มีพื้นฐาน',
    L1: 'เริ่มต้น',
    L2: 'พื้นฐาน',
    L3: 'ปานกลาง',
    L4: 'ขั้นสูง'
  };

  var DONT_KNOW = { value: 'dk', label: 'ยังไม่รู้' };

  /* ---------------- Diagnostic ----------------
   * kind: 'self' = self-report (stored as confidence only, never a score)
   *       'knowledge' = knowledge check (has a correct answer)
   *       'confirm' = follow-up asked only when its base item was answered correctly
   */
  var DIAGNOSTIC = [
    {
      id: 'q1', kind: 'self', skill: 'programming',
      prompt: 'คุณเคยเขียนโปรแกรมมาก่อนไหม',
      options: [
        { value: 'never', label: 'ไม่เคย', confidence: 0 },
        { value: 'tried', label: 'เคยลองนิดหน่อย', confidence: 1 },
        { value: 'fluent', label: 'เขียนได้เอง เช่น Python', confidence: 2 },
        { value: 'dk', label: 'ยังไม่รู้', confidence: null }
      ]
    },
    {
      id: 'q2', kind: 'self', skill: 'db_sql',
      prompt: 'คุณเคยได้ยินคำว่า “ฐานข้อมูล” ไหม',
      options: [
        { value: 'never', label: 'ไม่เคย', confidence: 0 },
        { value: 'heard', label: 'เคยได้ยิน', confidence: 1 },
        { value: 'used', label: 'เคยใช้งาน', confidence: 2 },
        { value: 'dk', label: 'ยังไม่รู้', confidence: null }
      ]
    },
    {
      id: 'q3', kind: 'knowledge', skill: 'programming',
      prompt: 'ในโปรแกรม “ตัวแปร” ใช้ทำอะไร',
      options: [
        { value: 'a', label: 'ตั้งชื่อเพื่อเก็บค่าไว้ใช้ภายหลัง' },
        { value: 'b', label: 'ทำให้คอมพิวเตอร์ทำงานเร็วขึ้น' },
        { value: 'c', label: 'ใช้ตกแต่งหน้าจอ' },
        DONT_KNOW
      ],
      answer: 'a'
    },
    {
      id: 'q4', kind: 'knowledge', skill: 'data_structure',
      prompt: 'ถ้าหยิบจานจากกองจาน จานใบบนสุดจะถูกหยิบออกก่อนหรือหลัง',
      options: [
        { value: 'a', label: 'ก่อน' },
        { value: 'b', label: 'หลัง' },
        DONT_KNOW
      ],
      answer: 'a'
    },
    {
      id: 'q5', kind: 'knowledge', skill: 'db_sql',
      prompt: 'ถ้าต้องเก็บข้อมูลสมาชิกจำนวนมากและค้นหาได้เร็ว ควรใช้เครื่องมืออะไร',
      options: [
        { value: 'a', label: 'จดในกระดาษ' },
        { value: 'b', label: 'ฐานข้อมูล' },
        { value: 'c', label: 'ส่งเป็นข้อความแชต' },
        DONT_KNOW
      ],
      answer: 'b'
    },
    {
      id: 'q6', kind: 'knowledge', skill: 'security',
      prompt: 'ข้อมูลที่ผู้ใช้กรอกเข้ามา ควรตรวจสอบก่อนนำไปใช้หรือไม่',
      options: [
        { value: 'a', label: 'ไม่ต้อง เพราะผู้ใช้กรอกถูกเสมอ' },
        { value: 'b', label: 'ควรตรวจ เพราะอาจผิดรูปแบบหรือแอบใส่คำสั่งมาได้' },
        { value: 'c', label: 'ตรวจเฉพาะตอนที่ระบบช้า' },
        DONT_KNOW
      ],
      answer: 'b'
    },
    /* confirmation items (asked one at a time, only when the base item was correct) */
    {
      id: 'c_prog', kind: 'confirm', skill: 'programming', after: 'q3',
      prompt: 'ถ้า x = 5 แล้วสั่ง x = x + 2 ตอนนี้ x มีค่าเท่าไร',
      options: [
        { value: 'a', label: '5' }, { value: 'b', label: '7' }, { value: 'c', label: '52' }, DONT_KNOW
      ],
      answer: 'b'
    },
    {
      id: 'c_ds', kind: 'confirm', skill: 'data_structure', after: 'q4',
      prompt: 'วางจาน A, B, C ซ้อนกันตามลำดับ แล้วหยิบออก 1 ใบ จะเหลือจานใดบ้าง',
      options: [
        { value: 'a', label: 'A และ B' }, { value: 'b', label: 'B และ C' }, { value: 'c', label: 'A และ C' }, DONT_KNOW
      ],
      answer: 'a'
    },
    {
      id: 'c_db', kind: 'confirm', skill: 'db_sql', after: 'q5',
      prompt: 'ในตารางลูกค้าของร้าน หนึ่งแถวน่าจะแทนอะไร',
      options: [
        { value: 'a', label: 'ลูกค้า 1 คน' }, { value: 'b', label: 'เบอร์โทรของลูกค้าทุกคน' }, { value: 'c', label: 'ชื่อร้าน' }, DONT_KNOW
      ],
      answer: 'a'
    },
    {
      id: 'c_sql', kind: 'confirm', skill: 'db_sql', after: 'c_db',
      prompt: 'คำสั่ง SQL ข้อใดใช้ “ดึงข้อมูล” ออกมาจากตาราง',
      options: [
        { value: 'a', label: 'SELECT' }, { value: 'b', label: 'DELETE' }, { value: 'c', label: 'PRINT' }, DONT_KNOW
      ],
      answer: 'a'
    },
    {
      id: 'c_sec', kind: 'confirm', skill: 'security', after: 'q6',
      prompt: 'ถ้าโปรแกรมนำข้อความที่ผู้ใช้พิมพ์ ไปต่อเป็นคำสั่งฐานข้อมูลตรง ๆ จะเสี่ยงอะไร',
      options: [
        { value: 'a', label: 'ไม่มีความเสี่ยง' },
        { value: 'b', label: 'ผู้ใช้อาจแทรกคำสั่งของตัวเองเข้าไปได้' },
        { value: 'c', label: 'หน้าจอจะเปลี่ยนสี' },
        DONT_KNOW
      ],
      answer: 'b'
    }
  ];
  var DIAGNOSTIC_MAX = 10;

  /* ---------------- Exercise banks ---------------- */
  var NOT_SURE = { value: 'ns', label: 'ยังไม่แน่ใจ' };

  var STACK_PRACTICE = [
    {
      id: 'stk-p1', prompt: 'กองข้อมูล [A, B, C] โดย C อยู่บนสุด ถ้าสั่ง pop 1 ครั้ง ข้อมูลใดถูกนำออก',
      options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }, NOT_SURE],
      answer: 'c', hint: 'pop หยิบจากด้านบนเสมอ',
      explain: 'C อยู่บนสุดและถูกใส่ล่าสุด จึงถูกนำออกก่อน',
      wrong: 'ข้อนี้คุณมองว่ามีข้อมูลถูกนำออกหนึ่งตัวถูกแล้ว แต่ Stack หยิบจากด้านบน ไม่ใช่ด้านล่าง'
    },
    {
      id: 'stk-p2', prompt: 'เริ่มจากกองว่าง สั่ง push 1, push 2 แล้ว pop 1 ครั้ง ในกองเหลืออะไร',
      options: [{ value: 'a', label: '[1]' }, { value: 'b', label: '[2]' }, { value: 'c', label: '[1, 2]' }, NOT_SURE],
      answer: 'a', hint: 'ลองวาดกองทีละขั้น: ใส่ 1 แล้วใส่ 2 ทับ',
      explain: '2 ถูกใส่ทีหลังจึงอยู่บน และถูก pop ออก เหลือ 1',
      wrong: 'คุณนับจำนวนครั้งที่ใส่ได้ถูก แต่ตัวที่ถูกนำออกคือตัวที่ใส่ล่าสุด'
    },
    {
      id: 'stk-p3', prompt: 'พิมพ์ตัวอักษร ก, ข, ค ตามลำดับ แล้วกด Undo 1 ครั้ง ตัวอักษรใดหายไป',
      options: [{ value: 'a', label: 'ก' }, { value: 'b', label: 'ข' }, { value: 'c', label: 'ค' }, NOT_SURE],
      answer: 'c', hint: 'Undo ย้อนสิ่งที่ทำล่าสุด',
      explain: 'Undo ทำงานแบบ Stack: การกระทำล่าสุด (พิมพ์ ค) ถูกย้อนก่อน',
      wrong: 'คุณรู้ว่า Undo ลบตัวอักษรหนึ่งตัวถูกแล้ว แต่จะลบตัวที่พิมพ์ล่าสุด'
    },
    {
      id: 'stk-p4', prompt: 'สั่ง push X, push Y, pop, push Z ข้อมูลบนสุดตอนนี้คืออะไร',
      options: [{ value: 'a', label: 'X' }, { value: 'b', label: 'Y' }, { value: 'c', label: 'Z' }, NOT_SURE],
      answer: 'c', hint: 'Y ถูกนำออกไปแล้ว แล้วมีอะไรใส่ทับ X',
      explain: 'Y ถูก pop ออก แล้ว Z ถูกใส่ทับ X จึงอยู่บนสุด',
      wrong: 'คุณติดตามลำดับได้บางส่วน ลองดูอีกครั้งว่าหลัง pop แล้วมีอะไรถูกใส่ทับ'
    },
    {
      id: 'stk-p5', prompt: 'กอง [10, 20, 30] (30 อยู่บนสุด) สั่ง pop 2 ครั้ง เหลืออะไร',
      options: [{ value: 'a', label: '[30]' }, { value: 'b', label: '[10]' }, { value: 'c', label: '[10, 20]' }, NOT_SURE],
      answer: 'b', hint: 'pop ครั้งแรกได้ 30 ครั้งที่สองได้อะไร',
      explain: 'pop ครั้งแรกนำ 30 ออก ครั้งที่สองนำ 20 ออก เหลือ 10',
      wrong: 'คุณเข้าใจว่าต้องนำออกสองตัวถูกแล้ว แต่ต้องนำจากด้านบนลงมา'
    }
  ];
  var STACK_ASSESS = [
    [
      {
        id: 'stk-a1', prompt: 'สั่ง push A, push B, push C แล้ว pop 2 ครั้ง เหลืออะไรในกอง',
        options: [{ value: 'a', label: '[A]' }, { value: 'b', label: '[C]' }, { value: 'c', label: '[A, B]' }, NOT_SURE],
        answer: 'a', explain: 'C และ B ถูกนำออกตามลำดับ เหลือ A'
      },
      {
        id: 'stk-a2', prompt: 'เปิดเว็บ หน้า 1 → หน้า 2 → หน้า 3 แล้วกดปุ่มย้อนกลับ 1 ครั้ง จะอยู่ที่หน้าใด',
        options: [{ value: 'a', label: 'หน้า 1' }, { value: 'b', label: 'หน้า 2' }, { value: 'c', label: 'หน้า 3' }, NOT_SURE],
        answer: 'b', explain: 'ประวัติการเปิดหน้าเก็บแบบ Stack หน้า 3 ถูกนำออก จึงกลับไปหน้า 2'
      }
    ],
    [
      {
        id: 'stk-b1', prompt: 'กอง [5, 6, 7] (7 อยู่บนสุด) สั่ง push 8 แล้ว pop 2 ครั้ง ข้อมูลบนสุดคืออะไร',
        options: [{ value: 'a', label: '5' }, { value: 'b', label: '6' }, { value: 'c', label: '8' }, NOT_SURE],
        answer: 'b', explain: '8 และ 7 ถูกนำออก เหลือ [5, 6] โดย 6 อยู่บนสุด'
      },
      {
        id: 'stk-b2', prompt: 'คำสั่งใดใช้ “เพิ่ม” ข้อมูลไว้บนสุดของ Stack',
        options: [{ value: 'a', label: 'push' }, { value: 'b', label: 'pop' }, { value: 'c', label: 'sort' }, NOT_SURE],
        answer: 'a', explain: 'push คือวางข้อมูลใหม่ไว้บนสุด ส่วน pop คือนำข้อมูลบนสุดออก'
      }
    ]
  ];

  var SQL_PRACTICE = [
    {
      id: 'sql-p1', prompt: 'โค้ดใดส่งชื่อที่ผู้ใช้พิมพ์ (name) ไปค้นหาอย่างปลอดภัย',
      code: true,
      options: [
        { value: 'a', label: 'cur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")' },
        { value: 'b', label: 'cur.execute(f"SELECT * FROM customers WHERE name = \'{name}\'")' },
        { value: 'c', label: 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))' },
        NOT_SURE
      ],
      answer: 'c', hint: 'มองหาข้อที่ “ไม่เอาข้อความผู้ใช้มาต่อ” เข้ากับคำสั่ง',
      explain: 'ข้อ c ใช้ ? เป็นช่องว่างสำหรับข้อมูล และส่ง name แยกไปอีกส่วน ฐานข้อมูลจึงไม่ตีความ name เป็นคำสั่ง',
      wrong: 'คุณเลือกโค้ดที่ค้นหาได้จริง แต่ข้อนี้นำข้อความผู้ใช้ไปต่อเข้ากับคำสั่ง ผู้ใช้จึงแทรกคำสั่งได้'
    },
    {
      id: 'sql-p2', prompt: 'ใน cur.execute("SELECT * FROM products WHERE id = ?", (pid,)) เครื่องหมาย ? หมายถึงอะไร',
      options: [
        { value: 'a', label: 'ช่องสำหรับข้อมูล ที่ระบบจะส่งค่า pid แยกจากคำสั่ง' },
        { value: 'b', label: 'คำถามที่ฐานข้อมูลถามผู้ใช้' },
        { value: 'c', label: 'ค้นหาทุกแถว' },
        NOT_SURE
      ],
      answer: 'a', hint: 'ดูว่า pid ถูกส่งไว้ตรงไหน',
      explain: '? คือ placeholder (ช่องสำหรับข้อมูล) ค่า pid ถูกส่งเป็นข้อมูลล้วน ๆ',
      wrong: 'คุณสังเกตได้ว่า ? มีความหมายพิเศษ แต่มันไม่ใช่คำถามหรือการค้นทั้งหมด มันคือช่องสำหรับใส่ข้อมูล'
    },
    {
      id: 'sql-p3', prompt: 'ถ้าโค้ดต่อข้อความผู้ใช้เข้ากับคำสั่ง แล้วผู้ใช้พิมพ์ \' OR \'1\'=\'1 จะเกิดอะไร',
      options: [
        { value: 'a', label: 'ไม่พบข้อมูลใด ๆ' },
        { value: 'b', label: 'เงื่อนไขกลายเป็นจริงเสมอ จึงได้ข้อมูลทุกแถว' },
        { value: 'c', label: 'ฐานข้อมูลปฏิเสธทันที' },
        NOT_SURE
      ],
      answer: 'b', hint: 'ลองต่อข้อความนี้เข้าไปในคำสั่ง แล้วอ่านเงื่อนไขที่ได้',
      explain: 'คำสั่งกลายเป็น ... WHERE name = \'\' OR \'1\'=\'1\' ซึ่ง 1=1 เป็นจริงเสมอ จึงได้ทุกแถว',
      wrong: 'คุณระวังผลลัพธ์ถูกแล้ว แต่ข้อความนี้ไม่ได้ทำให้ค้นไม่เจอ มันเปลี่ยนเงื่อนไขให้เป็นจริงทุกแถว'
    },
    {
      id: 'sql-p4', prompt: 'โค้ดใด “ไม่ปลอดภัย”',
      code: true,
      options: [
        { value: 'a', label: 'cur.execute("SELECT * FROM users WHERE email = ?", (email,))' },
        { value: 'b', label: 'cur.execute("SELECT * FROM users WHERE email = \'%s\'" % email)' },
        { value: 'c', label: 'cur.execute("SELECT * FROM users WHERE id = ?", (uid,))' },
        NOT_SURE
      ],
      answer: 'b', hint: '% ในข้อความ Python คือการต่อข้อความอีกแบบหนึ่ง',
      explain: 'ข้อ b ใช้ % ต่อ email เข้าไปในคำสั่ง ผลเหมือนการต่อข้อความ จึงเสี่ยงถูกแทรกคำสั่ง',
      wrong: 'ข้อที่คุณเลือกใช้ ? และส่งค่าแยกแล้ว จึงปลอดภัย ลองหาข้อที่ต่อข้อความ'
    },
    {
      id: 'sql-p5', prompt: 'เติมช่องว่าง: cur.execute("SELECT * FROM users WHERE name = ?", ____ )',
      code: true,
      options: [
        { value: 'a', label: '(name,)' }, { value: 'b', label: '"name"' }, { value: 'c', label: '+ name' }, NOT_SURE
      ],
      answer: 'a', hint: 'sqlite3 รับค่าเป็น tuple แม้มีค่าเดียว',
      explain: '(name,) คือ tuple ที่มีค่าเดียว sqlite3 จะนำค่าไปใส่ในช่อง ? ให้',
      wrong: 'คุณรู้ว่าต้องส่งค่าเพิ่มอีกส่วนถูกแล้ว แต่ต้องส่งเป็น tuple ของตัวแปร ไม่ใช่ข้อความหรือการต่อ'
    }
  ];
  var SQL_ASSESS = [
    [
      {
        id: 'sql-a1', prompt: 'ต้องอัปเดตเบอร์โทรของลูกค้าตาม id โค้ดใดปลอดภัย', code: true,
        options: [
          { value: 'a', label: 'cur.execute("UPDATE customers SET phone = ? WHERE id = ?", (phone, cid))' },
          { value: 'b', label: 'cur.execute("UPDATE customers SET phone = \'" + phone + "\' WHERE id = " + cid)' },
          { value: 'c', label: 'cur.execute(f"UPDATE customers SET phone = \'{phone}\' WHERE id = {cid}")' },
          NOT_SURE
        ],
        answer: 'a', explain: 'ข้อ a ใช้ ? สองช่อง และส่งค่าตามลำดับใน tuple'
      },
      {
        id: 'sql-a2', prompt: 'ทำไม parameterized query จึงกันการแทรกคำสั่งได้',
        options: [
          { value: 'a', label: 'เพราะลบตัวอักษรพิเศษทั้งหมด' },
          { value: 'b', label: 'เพราะข้อมูลถูกส่งแยกเป็นค่า ไม่ถูกตีความเป็นส่วนของคำสั่ง' },
          { value: 'c', label: 'เพราะฐานข้อมูลเข้ารหัสคำสั่ง' },
          NOT_SURE
        ],
        answer: 'b', explain: 'คำสั่งและข้อมูลเดินทางแยกกัน ข้อมูลจึงเป็นได้แค่ค่า ไม่ใช่คำสั่ง'
      }
    ],
    [
      {
        id: 'sql-b1', prompt: 'ต้องลบสินค้าตาม id ที่ผู้ใช้เลือก โค้ดใดปลอดภัย', code: true,
        options: [
          { value: 'a', label: 'cur.execute("DELETE FROM products WHERE id = " + pid)' },
          { value: 'b', label: 'cur.execute("DELETE FROM products WHERE id = ?", (pid,))' },
          { value: 'c', label: 'cur.execute("DELETE FROM products WHERE id = %s" % pid)' },
          NOT_SURE
        ],
        answer: 'b', explain: 'ข้อ b ส่ง pid เป็นค่าแยกผ่าน ?'
      },
      {
        id: 'sql-b2', prompt: 'โค้ดใช้ ? อย่างถูกต้อง แล้วผู้ใช้พิมพ์ Somchai\'; DROP TABLE customers;-- จะเกิดอะไร',
        options: [
          { value: 'a', label: 'ตารางลูกค้าถูกลบ' },
          { value: 'b', label: 'ระบบค้นหาลูกค้าชื่อตามข้อความนั้นทั้งก้อน ซึ่งไม่พบ ตารางไม่ถูกลบ' },
          { value: 'c', label: 'ได้ข้อมูลทุกแถว' },
          NOT_SURE
        ],
        answer: 'b', explain: 'ข้อความทั้งหมดถูกมองเป็นชื่อหนึ่งชื่อ ไม่ถูกตีความเป็นคำสั่ง'
      }
    ]
  ];

  /* ---------------- Courses & lessons ---------------- */
  var COURSES = [
    { id: 'ds', title: 'Data Structure', titleTh: 'โครงสร้างข้อมูล', desc: 'เข้าใจวิธีเก็บและจัดลำดับข้อมูล', trial: 'บทเรียนทดลอง: Stack' },
    { id: 'sec', title: 'Secure Coding', titleTh: 'เขียนโค้ดอย่างปลอดภัย', desc: 'เข้าใจการจัดการข้อมูลอย่างปลอดภัย', trial: 'บทเรียนทดลอง: ฐานข้อมูลจนถึงการป้องกัน SQL Injection' }
  ];

  var LESSONS = [
    {
      lesson_id: 'ds-1', course_id: 'ds', title: 'ข้อมูลและรายการ', skill: 'data_structure', level: 'L0', stage: 'foundation',
      prerequisite_ids: [], skip_evidence: ['c_prog'],
      objectives: ['บอกได้ว่ารายการ (List) คือข้อมูลที่เรียงลำดับ', 'ระบุตำแหน่งของข้อมูลในรายการได้'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['ก่อนไปตลาด คุณจดของที่ต้องซื้อเรียงกัน: ไข่ นม ขนมปัง', 'ของแต่ละอย่างมีลำดับของมัน อันไหนจดก่อนก็อยู่ก่อน'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['ข้อมูลหลายชิ้นที่เก็บเรียงกันตามลำดับ เรียกว่า รายการ หรือ List', 'ใน Python เขียนแบบนี้:'], example: 'shopping = ["ไข่", "นม", "ขนมปัง"]' },
        { id: 'check', type: 'quiz', title: 'ตรวจความเข้าใจ', item: {
          id: 'ds1-c', prompt: 'ในรายการ ["ไข่", "นม", "ขนมปัง"] ข้อมูลลำดับที่ 2 คืออะไร',
          options: [{ value: 'a', label: 'ไข่' }, { value: 'b', label: 'นม' }, { value: 'c', label: 'ขนมปัง' }, NOT_SURE],
          answer: 'b', hint: 'นับจากซ้ายไปขวา', explain: 'นมอยู่ลำดับที่ 2 ต่อจากไข่',
          wrong: 'คุณเข้าใจว่ารายการมีลำดับแล้ว ลองนับจากซ้ายไปขวาอีกครั้ง' } }
      ],
      explanation: 'List เป็นพื้นฐานของโครงสร้างข้อมูลอื่น เช่น Stack'
    },
    {
      lesson_id: 'ds-2', course_id: 'ds', title: 'Stack คืออะไร', skill: 'data_structure', level: 'L1', stage: 'concept',
      prerequisite_ids: ['ds-1'], skip_evidence: ['c_ds'],
      objectives: ['อธิบายหลัก “เข้าทีหลัง ออกก่อน” ได้', 'เชื่อมกองจานกับคำว่า Stack ได้'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['ในร้านอาหาร พนักงานล้างจานแล้ววางซ้อนกันเป็นกอง', 'เวลาจะใช้ เขาหยิบใบบนสุดเสมอ'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['ใบที่วางล่าสุดอยู่บนสุด จึงถูกหยิบก่อน', 'การเก็บข้อมูลแบบนี้เรียกว่า Stack และหลักนี้เรียกว่า LIFO (Last In, First Out: เข้าทีหลัง ออกก่อน)'] },
        { id: 'check', type: 'stackviz', title: 'ลองด้วยภาพ', task: {
          prompt: 'วางจาน A, B, C ตามลำดับ แล้วหยิบออก 1 ใบ', available: ['A', 'B', 'C'], target: ['A', 'B'],
          hint: 'กด “วาง” ตามลำดับ A → B → C แล้วกด “หยิบออก” 1 ครั้ง',
          explain: 'จาน C ถูกวางล่าสุด จึงถูกหยิบออกก่อน เหลือ A และ B' } }
      ],
      explanation: 'Stack ใช้ในปุ่ม Undo ประวัติหน้าเว็บ และการเรียกฟังก์ชัน'
    },
    {
      lesson_id: 'ds-3', course_id: 'ds', title: 'การเพิ่มและนำข้อมูลออก (push / pop)', skill: 'data_structure', level: 'L2', stage: 'mastery',
      prerequisite_ids: ['ds-2'], skip_evidence: [], mastery: true,
      objectives: ['ใช้ push / pop ทำนายสถานะของ Stack ได้', 'เขียน Python ใช้ list.append() และ list.pop() เป็น Stack ได้'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['เวลาพิมพ์งานแล้วกด Undo โปรแกรมจะย้อนสิ่งที่ทำล่าสุดก่อน', 'โปรแกรมจำการกระทำไว้เป็นกองซ้อนกัน'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['วางข้อมูลไว้บนสุด เรียกว่า push', 'นำข้อมูลบนสุดออก เรียกว่า pop', 'ใน Python ใช้ list เป็น Stack ได้: append() คือ push และ pop() คือ pop'], example: 'stack = []\nstack.append("พิมพ์ ก")   # push\nstack.append("พิมพ์ ข")   # push\nlast = stack.pop()        # pop ได้ "พิมพ์ ข"' },
        { id: 'check', type: 'stackviz', title: 'ลองด้วยภาพ', task: {
          prompt: 'ทำให้กองเหลือ [1, 3] โดยใช้ข้อมูล 1, 2, 3', available: ['1', '2', '3'], target: ['1', '3'],
          hint: 'วาง 1 และ 2 แล้วหยิบ 2 ออกก่อน จากนั้นจึงวาง 3',
          explain: 'push 1, push 2, pop (นำ 2 ออก), push 3 จะได้ [1, 3]' } },
        { id: 'practice', type: 'practice', title: 'แบบฝึก 3 ข้อ', bank: 'STACK_PRACTICE', required: 3 },
        { id: 'playground', type: 'playground', title: 'ภารกิจอิสระ: ฝึกเขียนโค้ด', playground: 'stack-pop' },
        { id: 'assess', type: 'assess', title: 'ประเมินความเข้าใจ (ไม่มีคำใบ้)', bank: 'STACK_ASSESS' }
      ],
      explanation: 'ผ่านบทนี้เมื่อตอบโจทย์ใหม่ 2 ข้อถูกทั้งสองข้อ โดยไม่เปิดคำใบ้'
    },
    {
      lesson_id: 'sec-1', course_id: 'sec', title: 'ฐานข้อมูลคืออะไร', skill: 'db_sql', level: 'L0', stage: 'foundation',
      prerequisite_ids: [], skip_evidence: ['c_db'],
      objectives: ['บอกได้ว่าฐานข้อมูลช่วยเก็บและค้นข้อมูลจำนวนมาก', 'รู้จักตาราง แถว และคอลัมน์'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['ร้านค้าเล็ก ๆ จดชื่อและเบอร์โทรลูกค้าไว้ในสมุด', 'วันหนึ่งมีลูกค้า 100,000 คน การหาเบอร์ของคนหนึ่งในสมุดใช้เวลานานมาก'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['เครื่องมือที่เก็บข้อมูลจำนวนมากให้ค้นหาได้เร็ว เรียกว่า ฐานข้อมูล (Database)', 'ข้อมูลถูกเก็บเป็นตาราง แต่ละแถวคือรายการหนึ่ง เช่น ลูกค้า 1 คน แต่ละคอลัมน์คือเรื่องหนึ่ง เช่น ชื่อ หรือเบอร์โทร'], table: { columns: ['id', 'name', 'phone'], rows: [['1', 'Somchai', '081-000-0001'], ['2', 'Suda', '081-000-0002'], ['3', 'Anan', '081-000-0003']] } },
        { id: 'check', type: 'quiz', title: 'ตรวจความเข้าใจ', item: {
          id: 'sec1-c', prompt: 'จากตารางลูกค้า แถวที่ 2 คือข้อมูลของใคร',
          options: [{ value: 'a', label: 'Somchai' }, { value: 'b', label: 'Suda' }, { value: 'c', label: 'ทุกคน' }, NOT_SURE],
          answer: 'b', hint: 'แต่ละแถวคือลูกค้า 1 คน', explain: 'แถวที่ 2 มี id = 2 ชื่อ Suda',
          wrong: 'คุณอ่านตารางได้แล้ว ลองนึกว่าหนึ่งแถวแทนลูกค้าหนึ่งคน' } }
      ],
      explanation: 'ฐานข้อมูลเป็นที่เก็บข้อมูลหลักของเว็บไซต์และแอปส่วนใหญ่'
    },
    {
      lesson_id: 'sec-2', course_id: 'sec', title: 'SQL: ภาษาที่ใช้คุยกับฐานข้อมูล', skill: 'db_sql', level: 'L1', stage: 'concept',
      prerequisite_ids: ['sec-1'], skip_evidence: ['c_sql'],
      objectives: ['อ่านคำสั่ง SELECT ง่าย ๆ ได้', 'บอกได้ว่าเงื่อนไข WHERE ใช้เลือกแถว'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['เจ้าของร้านอยากรู้เบอร์โทรของ Somchai', 'เขาต้อง “บอก” ฐานข้อมูลว่าอยากได้อะไร'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['เราสั่งงานฐานข้อมูลด้วยภาษาที่เรียกว่า SQL', 'SELECT คือเลือกคอลัมน์ที่ต้องการ FROM คือจากตารางไหน WHERE คือเงื่อนไขเลือกแถว'], example: "SELECT phone FROM customers WHERE name = 'Somchai'" },
        { id: 'check', type: 'quiz', title: 'ตรวจความเข้าใจ', item: {
          id: 'sec2-c', prompt: "คำสั่ง SELECT name FROM customers WHERE id = 3 จะได้ผลลัพธ์อะไร (ดูตารางบทก่อน)",
          options: [{ value: 'a', label: 'Anan' }, { value: 'b', label: '081-000-0003' }, { value: 'c', label: 'ชื่อลูกค้าทุกคน' }, NOT_SURE],
          answer: 'a', hint: 'SELECT name คือขอเฉพาะคอลัมน์ชื่อ และ WHERE id = 3 คือแถวไหน',
          explain: 'เลือกคอลัมน์ name ของแถวที่ id = 3 คือ Anan',
          wrong: 'คุณหาแถวได้แล้ว ลองดูว่า SELECT ขอคอลัมน์ไหน' } }
      ],
      explanation: 'โปรแกรมของเรามักสร้างคำสั่ง SQL แล้วส่งให้ฐานข้อมูล'
    },
    {
      lesson_id: 'sec-3', course_id: 'sec', title: 'แยกคำสั่งออกจากข้อมูลผู้ใช้', skill: 'security', level: 'L1', stage: 'concept',
      prerequisite_ids: ['sec-2'], skip_evidence: ['c_sec'],
      objectives: ['อธิบายได้ว่าทำไมไม่ควรนำข้อความผู้ใช้ไปต่อเป็นคำสั่ง', 'รู้จักชื่อ SQL Injection หลังเข้าใจกลไก'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['เว็บร้านค้ามีช่องให้ลูกค้าพิมพ์ชื่อเพื่อค้นหา', 'โปรแกรมนำสิ่งที่พิมพ์ไปต่อท้ายคำสั่ง SQL ทันที'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['ถ้าผู้ใช้พิมพ์ชื่อปกติ คำสั่งก็ปกติ', "แต่ถ้าพิมพ์ ' OR '1'='1 ข้อความนั้นจะกลายเป็นส่วนหนึ่งของคำสั่ง และเงื่อนไขเป็นจริงทุกแถว", 'การที่ข้อมูลผู้ใช้กลายเป็นคำสั่งแบบนี้ เรียกว่า SQL Injection วิธีป้องกันคือแยกคำสั่งกับข้อมูลออกจากกัน'], compare: [
          { label: 'พิมพ์: Somchai', sql: "SELECT * FROM customers WHERE name = 'Somchai'", result: 'ได้ 1 แถว' },
          { label: "พิมพ์: ' OR '1'='1", sql: "SELECT * FROM customers WHERE name = '' OR '1'='1'", result: 'ได้ทุกแถว (ข้อมูลรั่ว)' }
        ] },
        { id: 'check', type: 'quiz', title: 'ตรวจความเข้าใจ', item: {
          id: 'sec3-c', prompt: 'ต้นเหตุของปัญหาในตัวอย่างนี้คืออะไร',
          options: [
            { value: 'a', label: 'ฐานข้อมูลมีข้อมูลมากเกินไป' },
            { value: 'b', label: 'โปรแกรมนำข้อความผู้ใช้ไปต่อเป็นส่วนหนึ่งของคำสั่ง' },
            { value: 'c', label: 'ผู้ใช้พิมพ์ช้าเกินไป' }, NOT_SURE],
          answer: 'b', hint: 'ดูว่าข้อความที่ผู้ใช้พิมพ์ไปอยู่ตรงไหนในคำสั่ง',
          explain: 'ข้อความผู้ใช้ถูกต่อเข้าไปในคำสั่ง จึงเปลี่ยนความหมายของคำสั่งได้',
          wrong: 'คุณสังเกตว่ามีปัญหาเกิดขึ้นถูกแล้ว แต่ต้นเหตุอยู่ที่วิธีสร้างคำสั่ง' } }
      ],
      explanation: 'บทนี้สอนเชิงป้องกันเท่านั้น ใช้ข้อมูลจำลอง ไม่มีการโจมตีระบบจริง'
    },
    {
      lesson_id: 'sec-4', course_id: 'sec', title: 'Parameterized query: ส่งข้อมูลแยกจากคำสั่ง', skill: 'security', level: 'L2', stage: 'mastery',
      prerequisite_ids: ['sec-3'], skip_evidence: [], mastery: true,
      objectives: ['เขียนคำสั่ง SQL ใน Python sqlite3 แบบใช้ ? ได้', 'แยกโค้ดปลอดภัยกับไม่ปลอดภัยได้'],
      steps: [
        { id: 'scenario', type: 'read', title: 'สถานการณ์', body: ['ทีมของคุณต้องแก้ช่องค้นหาลูกค้าให้ปลอดภัย', 'เป้าหมายคือ ไม่ว่าผู้ใช้จะพิมพ์อะไร ระบบต้องมองเป็น “ข้อมูล” เท่านั้น'] },
        { id: 'concept', type: 'read', title: 'หลักการ', body: ['เขียนคำสั่งโดยเว้นช่องไว้ด้วย ? แล้วส่งข้อมูลแยกเป็น tuple', 'ฐานข้อมูลจะนำข้อมูลไปใส่ในช่องเองโดยไม่ตีความเป็นคำสั่ง วิธีนี้เรียกว่า parameterized query'], example: 'import sqlite3\nconn = sqlite3.connect("shop.db")\ncur = conn.cursor()\nname = input("ชื่อลูกค้า: ")\ncur.execute("SELECT * FROM customers WHERE name = ?", (name,))\nrows = cur.fetchall()' },
        { id: 'check', type: 'quiz', title: 'ตรวจความเข้าใจ', item: {
          id: 'sec4-c', prompt: 'ในตัวอย่าง ค่าของ name ถูกส่งไปที่ไหน',
          options: [
            { value: 'a', label: 'ต่อท้ายข้อความคำสั่ง' },
            { value: 'b', label: 'ส่งแยกเป็น tuple (name,) แล้วฐานข้อมูลนำไปใส่ในช่อง ?' },
            { value: 'c', label: 'ไม่ได้ถูกส่ง' }, NOT_SURE],
          answer: 'b', hint: 'ดูอาร์กิวเมนต์ตัวที่สองของ execute', explain: 'name ถูกส่งเป็นอาร์กิวเมนต์แยก ไม่ได้อยู่ในข้อความคำสั่ง',
          wrong: 'คุณเห็นว่า name ถูกใช้ในคำสั่งถูกแล้ว ลองดูว่ามันอยู่ในวงเล็บส่วนที่สองของ execute' } },
        { id: 'practice', type: 'practice', title: 'แบบฝึก 3 ข้อ', bank: 'SQL_PRACTICE', required: 3 },
        { id: 'playground', type: 'playground', title: 'ภารกิจอิสระ: แก้โค้ดให้ปลอดภัย', playground: 'sql-param' },
        { id: 'assess', type: 'assess', title: 'ประเมินความเข้าใจ (ไม่มีคำใบ้)', bank: 'SQL_ASSESS' }
      ],
      explanation: 'ผ่านบทนี้เมื่อตอบโจทย์ใหม่ 2 ข้อถูกทั้งสองข้อ โดยไม่เปิดคำใบ้'
    }
  ];

  /* ---------------- Playground tasks ---------------- */
  var PLAYGROUNDS = {
    'stack-pop': {
      id: 'stack-pop', language: 'Python', title: 'ฝึกนำข้อมูลออกจาก Stack',
      task: 'มี stack = [10, 20, 30] ให้นำข้อมูลตัวล่าสุดออกด้วย pop() เก็บไว้ในตัวแปร last แล้วแสดงค่า last',
      expected: ['ค่าที่แสดง (print) คือ 30', 'ข้อมูลที่เหลือใน stack คือ [10, 20]'],
      starter: 'stack = [10, 20, 30]\n\n# เขียนโค้ดต่อจากบรรทัดนี้\n',
      hints: ['ใช้ stack.pop() เพื่อนำข้อมูลบนสุดออก', 'เขียน last = stack.pop() แล้วตามด้วย print(last)'],
      observe: {
        fail: { code: 'stack = [10, 20, 30]\nlast = stack.pop(0)\nprint(last)', note: 'pop(0) นำตัวแรกออก (10) ไม่ใช่ตัวล่าสุด จึงไม่ผ่าน' },
        pass: { code: 'stack = [10, 20, 30]\nlast = stack.pop()\nprint(last)', note: 'pop() ไม่ใส่ตำแหน่ง จะนำตัวล่าสุด (30) ออก จึงผ่าน' }
      }
    },
    'sql-param': {
      id: 'sql-param', language: 'Python', title: 'แก้คำสั่งค้นหาลูกค้าให้ปลอดภัย',
      task: 'โค้ดด้านล่างต่อข้อความผู้ใช้เข้ากับคำสั่ง ให้แก้บรรทัด cur.execute(...) ให้ใช้ ? และส่ง name แยกเป็น tuple',
      expected: ['ค้นหา “Somchai” แล้วได้ 1 แถว', "ค้นหา ' OR '1'='1 แล้วไม่ได้ข้อมูลรั่ว (0 แถว)"],
      starter: 'import sqlite3\nconn = sqlite3.connect("shop.db")\ncur = conn.cursor()\nname = input("ชื่อลูกค้า: ")\ncur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")\nrows = cur.fetchall()\n',
      hints: ['เปลี่ยนส่วนที่ต่อข้อความ ให้เหลือแค่ name = ?', 'บรรทัดที่ถูกต้อง: cur.execute("SELECT * FROM customers WHERE name = ?", (name,))'],
      observe: {
        fail: { code: 'cur.execute(f"SELECT * FROM customers WHERE name = \'{name}\'")', note: 'f-string ยังเป็นการต่อข้อความ ผู้ใช้จึงแทรกคำสั่งได้' },
        pass: { code: 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))', note: 'ใช้ ? และส่ง name แยก ข้อมูลจึงไม่ถูกตีความเป็นคำสั่ง' }
      },
      demoDb: [
        { id: 1, name: 'Somchai', phone: '081-000-0001' },
        { id: 2, name: 'Suda', phone: '081-000-0002' },
        { id: 3, name: 'Anan', phone: '081-000-0003' }
      ]
    }
  };

  var BANKS = { STACK_PRACTICE: STACK_PRACTICE, STACK_ASSESS: STACK_ASSESS, SQL_PRACTICE: SQL_PRACTICE, SQL_ASSESS: SQL_ASSESS };

  return {
    CONTENT_VERSION: CONTENT_VERSION,
    SKILLS: SKILLS, LEVELS: LEVELS,
    DIAGNOSTIC: DIAGNOSTIC, DIAGNOSTIC_MAX: DIAGNOSTIC_MAX,
    COURSES: COURSES, LESSONS: LESSONS, BANKS: BANKS, PLAYGROUNDS: PLAYGROUNDS
  };
});
