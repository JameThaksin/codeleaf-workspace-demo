/*
 * CodeLeaf Workspace V1 — Tutor.
 * DemoProvider: deterministic scripted tutor (clearly labelled Demo Mode, not AI).
 * RemoteProvider: adapter shape for a future server-side endpoint (timeout + schema validation).
 *   It is NOT configured in V1: no API key, no learner data or source code leaves the browser.
 * The teaching state is derived by CLEngine from lesson progress; providers only produce wording.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLTutor = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DK = { value: 'dk', label: 'ยังไม่รู้' };

  /* Each node: state, say[], more (on request), options[] (value, label, correct?, feedback, next),
     keywords[] (free-text match -> value), complete[] (lesson steps marked when the node is reached). */
  var SCRIPTS = {
    'sec-1': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', say: ['สมมติร้านค้าต้องเก็บชื่อกับเบอร์โทรลูกค้า คุณจะเก็บไว้ที่ไหนครับ?'],
          more: 'ตอบจากประสบการณ์ของคุณได้เลย ไม่มีคำตอบผิดในข้อนี้',
          options: [
            { value: 'book', label: 'สมุด', feedback: 'ได้ครับ สมุดใช้ง่ายและเริ่มได้ทันที', next: 'n2' },
            { value: 'excel', label: 'Excel', feedback: 'ได้ครับ Excel จัดเป็นตารางได้ดี', next: 'n2' },
            { value: 'phone', label: 'ในโทรศัพท์', feedback: 'ได้ครับ สมุดโทรศัพท์ก็เป็นที่เก็บรายชื่อแบบหนึ่ง', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ไม่เป็นไรครับ ลองนึกถึงร้านใกล้บ้านที่จดชื่อลูกค้าไว้ในสมุด', next: 'n2' }
          ],
          keywords: [{ any: ['สมุด', 'กระดาษ', 'จด'], value: 'book' }, { any: ['excel', 'เอ็กเซล', 'sheet', 'ชีต', 'ตาราง'], value: 'excel' }, { any: ['โทรศัพท์', 'มือถือ', 'phone'], value: 'phone' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'DISCOVER', complete: ['scenario'], say: ['แล้วถ้ามีลูกค้า 100,000 คน คุณจะค้นหาชื่อคนหนึ่งอย่างไรดี?'],
          more: 'ลองนึกว่าถ้าไล่ดูทีละบรรทัด ต้องใช้เวลานานแค่ไหน',
          options: [
            { value: 'scan', label: 'ไล่ดูทีละแถว', feedback: 'ทำได้ครับ แต่ 100,000 แถวจะใช้เวลานานมาก', next: 'n3' },
            { value: 'search', label: 'ใช้ช่องค้นหา', feedback: 'ใช่ครับ เราต้องการเครื่องมือที่ค้นหาให้เราได้เร็ว', next: 'n3' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ไม่เป็นไรครับ สิ่งที่เราต้องการคือเครื่องมือที่ค้นหาให้เราได้เร็ว', next: 'n3' }
          ],
          keywords: [{ any: ['ไล่', 'ทีละ', 'อ่าน'], value: 'scan' }, { any: ['ค้นหา', 'search', 'ctrl', 'find', 'ค้น'], value: 'search' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n3: { state: 'EXPLAIN', complete: ['concept'], say: ['เครื่องมือที่เก็บข้อมูลจำนวนมากให้ค้นหาได้เร็ว เรียกว่า ฐานข้อมูล (Database) ครับ', 'ข้อมูลถูกเก็บเป็นตาราง หนึ่งแถวคือรายการหนึ่ง'],
          next: 'n4' },
        n4: { state: 'CHECK', say: ['ในตารางลูกค้า หนึ่งแถวน่าจะแทนอะไรครับ?'],
          more: 'นึกถึงตาราง Excel ที่มีคอลัมน์ชื่อกับเบอร์โทร แต่ละบรรทัดคือข้อมูลของใคร',
          options: [
            { value: 'a', label: 'ลูกค้า 1 คน', correct: true, feedback: 'ถูกครับ แต่ละแถวคือลูกค้าหนึ่งคน และแต่ละคอลัมน์คือเรื่องหนึ่ง เช่น ชื่อหรือเบอร์โทร', next: 'done' },
            { value: 'b', label: 'เบอร์โทรของลูกค้าทุกคน', correct: false, feedback: 'คุณนึกถึงข้อมูลเบอร์โทรถูกแล้ว แต่เบอร์ของทุกคนอยู่ในคอลัมน์ ส่วนแถวคือข้อมูลของคนเดียว ลองอีกครั้งครับ' },
            { value: 'c', label: 'ชื่อร้าน', correct: false, feedback: 'ตารางนี้เป็นของร้านก็จริง แต่สิ่งที่อยู่ในแต่ละแถวคือข้อมูลของคนหนึ่งคน ลองอีกครั้งครับ' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'ลองดูตัวอย่างนี้ครับ: แถวแรกคือ “Somchai, 081-000-0001” แถวที่สองคือ “Suda, 081-000-0002” แต่ละแถวเป็นของใคร?' }
          ],
          keywords: [{ any: ['คน', 'ลูกค้า 1', 'หนึ่งคน', '1 คน', 'ลูกค้าหนึ่ง'], value: 'a' }, { any: ['เบอร์'], value: 'b' }, { any: ['ร้าน'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'COMPLETE', say: ['ครบบทนี้แล้วครับ บทต่อไปเราจะดูว่าเราสั่งงานฐานข้อมูลด้วยภาษาอะไร'], end: true }
      }
    },
    'sec-2': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['เจ้าของร้านอยากรู้เบอร์โทรของ Somchai จากฐานข้อมูล คุณคิดว่าเขาต้องบอกฐานข้อมูลเรื่องอะไรบ้างครับ?'],
          options: [
            { value: 'a', label: 'อยากได้คอลัมน์ไหน และของใคร', feedback: 'ใช่ครับ ต้องบอกว่าอยากได้อะไร จากตารางไหน และของใคร', next: 'n2' },
            { value: 'b', label: 'บอกแค่ชื่อร้าน', feedback: 'ชื่อร้านยังไม่พอครับ ฐานข้อมูลต้องรู้ว่าเราอยากได้ข้อมูลอะไรของใคร', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ไม่เป็นไรครับ คิดง่าย ๆ ว่าต้องบอก “อยากได้อะไร” และ “ของใคร”', next: 'n2' }
          ],
          keywords: [{ any: ['คอลัมน์', 'เบอร์', 'ของใคร', 'ชื่อ'], value: 'a' }, { any: ['ร้าน'], value: 'b' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ['เราสั่งงานฐานข้อมูลด้วยภาษาที่เรียกว่า SQL ครับ', "เช่น SELECT phone FROM customers WHERE name = 'Somchai' คือ “ขอเบอร์โทร จากตารางลูกค้า ของคนชื่อ Somchai”"], next: 'n3' },
        n3: { state: 'CHECK', say: ['คำสั่ง SELECT name FROM customers WHERE id = 3 จะได้อะไรครับ? (แถว id 3 คือ Anan, 081-000-0003)'],
          options: [
            { value: 'a', label: 'Anan', correct: true, feedback: 'ถูกครับ SELECT name ขอเฉพาะชื่อ และ WHERE id = 3 เลือกแถวของ Anan', next: 'done' },
            { value: 'b', label: '081-000-0003', correct: false, feedback: 'คุณหาแถวได้ถูกแล้ว แต่ SELECT name ขอเฉพาะคอลัมน์ชื่อ ลองอีกครั้งครับ' },
            { value: 'c', label: 'ชื่อลูกค้าทุกคน', correct: false, feedback: 'คุณอ่าน SELECT name ถูกแล้ว แต่ WHERE id = 3 เลือกแค่แถวเดียว ลองอีกครั้งครับ' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'ลองแยกทีละส่วนครับ: SELECT name = ขอชื่อ, WHERE id = 3 = ของแถวที่ id เป็น 3 แถวนั้นชื่ออะไร?' }
          ],
          keywords: [{ any: ['anan', 'อนันต์'], value: 'a' }, { any: ['081', 'เบอร์'], value: 'b' }, { any: ['ทุกคน', 'ทั้งหมด'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'COMPLETE', say: ['ครบบทนี้แล้วครับ บทต่อไปเราจะดูว่าถ้าข้อความจากผู้ใช้เข้าไปอยู่ในคำสั่ง จะเกิดอะไรขึ้น'], end: true }
      }
    },
    'sec-3': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['เว็บร้านค้ามีช่องให้ลูกค้าพิมพ์ชื่อเพื่อค้นหา ถ้าโปรแกรมนำสิ่งที่พิมพ์ไปต่อท้ายคำสั่ง SQL ทันที คุณคิดว่าผู้ใช้ควบคุมอะไรได้บ้างครับ?'],
          options: [
            { value: 'a', label: 'แค่ชื่อที่ค้นหา', feedback: 'ตั้งใจไว้แบบนั้นครับ แต่ลองดูตัวอย่างถัดไป', next: 'n2' },
            { value: 'b', label: 'อาจเปลี่ยนคำสั่งได้ด้วย', feedback: 'คุณคิดถูกทางครับ ลองดูตัวอย่างถัดไป', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ไม่เป็นไรครับ ลองดูตัวอย่างถัดไป', next: 'n2' }
          ],
          keywords: [{ any: ['ชื่อ'], value: 'a' }, { any: ['คำสั่ง', 'เปลี่ยน', 'แทรก'], value: 'b' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ["ถ้าพิมพ์ ' OR '1'='1 คำสั่งจะกลายเป็น ... WHERE name = '' OR '1'='1' ซึ่งเป็นจริงทุกแถว ข้อมูลลูกค้าทุกคนจึงรั่วออกมา", 'การที่ข้อมูลผู้ใช้กลายเป็นคำสั่งแบบนี้ เรียกว่า SQL Injection ครับ'], next: 'n3' },
        n3: { state: 'CHECK', say: ['ต้นเหตุของปัญหานี้คืออะไรครับ?'],
          options: [
            { value: 'a', label: 'ฐานข้อมูลมีข้อมูลมากเกินไป', correct: false, feedback: 'ขนาดข้อมูลไม่ใช่ต้นเหตุครับ ลองดูว่าข้อความผู้ใช้ไปอยู่ตรงไหนในคำสั่ง' },
            { value: 'b', label: 'นำข้อความผู้ใช้ไปต่อเป็นส่วนหนึ่งของคำสั่ง', correct: true, feedback: 'ถูกครับ ทางแก้คือแยกคำสั่งกับข้อมูลออกจากกัน ซึ่งเราจะฝึกในบทถัดไป', next: 'done' },
            { value: 'c', label: 'ผู้ใช้พิมพ์ช้าเกินไป', correct: false, feedback: 'ความเร็วไม่เกี่ยวครับ ลองดูว่าข้อความที่พิมพ์ไปเปลี่ยนคำสั่งได้อย่างไร' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'ลองเทียบสองคำสั่งนี้ครับ: name = \'Somchai\' กับ name = \'\' OR \'1\'=\'1\' ส่วนที่เพิ่มเข้ามามาจากใคร?' }
          ],
          keywords: [{ any: ['ต่อ', 'ข้อความผู้ใช้', 'แทรก', 'ปน'], value: 'b' }, { any: ['เยอะ', 'มาก'], value: 'a' }, { any: ['ช้า'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'COMPLETE', say: ['ครบบทนี้แล้วครับ บทต่อไปเราจะฝึกเขียนคำสั่งแบบแยกข้อมูล'], end: true }
      }
    },
    'sec-4': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['ถ้าเราอยากให้ฐานข้อมูลมองสิ่งที่ผู้ใช้พิมพ์เป็น “ข้อมูล” เสมอ ไม่ใช่คำสั่ง คุณคิดว่าควรส่งข้อความนั้นอย่างไรครับ?'],
          options: [
            { value: 'a', label: 'ส่งแยกจากคำสั่ง', feedback: 'ใช่ครับ นี่คือแนวคิดหลักของบทนี้', next: 'n2' },
            { value: 'b', label: 'ต่อเข้าไปเหมือนเดิมแต่ระวัง', feedback: 'การระวังอย่างเดียวพลาดง่ายครับ วิธีที่มั่นคงกว่าคือส่งแยก', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ไม่เป็นไรครับ คำตอบคือส่งข้อความแยกจากคำสั่ง ลองดูวิธีเขียน', next: 'n2' }
          ],
          keywords: [{ any: ['แยก'], value: 'a' }, { any: ['ต่อ', 'ระวัง'], value: 'b' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ['ใน Python sqlite3 เราเขียนช่องไว้ด้วย ? แล้วส่งข้อมูลแยกเป็น tuple: cur.execute("SELECT * FROM customers WHERE name = ?", (name,))', 'วิธีนี้เรียกว่า parameterized query ครับ'], next: 'n3' },
        n3: { state: 'CHECK', say: ['ในตัวอย่างนี้ ค่าของ name ถูกส่งไปที่ไหนครับ?'],
          options: [
            { value: 'a', label: 'ต่อท้ายข้อความคำสั่ง', correct: false, feedback: 'ในข้อความคำสั่งมีแค่ ? ครับ ลองดูวงเล็บส่วนที่สองของ execute' },
            { value: 'b', label: 'ส่งแยกเป็น (name,) แล้วฐานข้อมูลใส่ในช่อง ?', correct: true, feedback: 'ถูกครับ ต่อไปลองฝึกแยกโค้ดปลอดภัยกับไม่ปลอดภัย', next: 'done' },
            { value: 'c', label: 'ไม่ได้ถูกส่ง', correct: false, feedback: 'name ถูกส่งครับ อยู่ในวงเล็บส่วนที่สอง ลองอีกครั้ง' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'execute มีสองส่วนครับ: ส่วนแรกคือคำสั่ง ส่วนที่สองคือ (name,) ค่า name อยู่ส่วนไหน?' }
          ],
          keywords: [{ any: ['แยก', 'tuple', 'ทูเพิล', '(name,)', 'ส่วนที่สอง'], value: 'b' }, { any: ['ต่อ'], value: 'a' }, { any: ['ไม่ได้'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'GUIDED_PRACTICE', say: ['ต่อไปเป็นแบบฝึก 3 ข้อครับ ถ้าตอบไม่ถูก ผมจะอธิบายแล้วให้ลองข้อใหม่'], end: true }
      }
    },
    'ds-1': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['ก่อนไปตลาด คุณจดของที่ต้องซื้อยังไงครับ?'],
          options: [
            { value: 'list', label: 'จดเรียงเป็นข้อ ๆ', feedback: 'ใช่ครับ ของแต่ละอย่างมีลำดับของมัน', next: 'n2' },
            { value: 'mind', label: 'จำเอา', feedback: 'ได้ครับ แต่ถ้าของเยอะ การจดเรียงกันจะช่วยไม่ให้ลืม', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ลองนึกว่าคุณจด ไข่ นม ขนมปัง ลงกระดาษเรียงกันครับ', next: 'n2' }
          ],
          keywords: [{ any: ['จด', 'เขียน', 'ข้อ', 'list'], value: 'list' }, { any: ['จำ'], value: 'mind' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ['ข้อมูลหลายชิ้นที่เก็บเรียงกันตามลำดับ เรียกว่า รายการ หรือ List ครับ', 'ใน Python เขียนว่า shopping = ["ไข่", "นม", "ขนมปัง"]'], next: 'n3' },
        n3: { state: 'CHECK', say: ['ในรายการนี้ ข้อมูลลำดับที่ 2 คืออะไรครับ?'],
          options: [
            { value: 'a', label: 'ไข่', correct: false, feedback: 'ไข่อยู่ลำดับแรกครับ ลองนับต่อไปอีกหนึ่งตัว' },
            { value: 'b', label: 'นม', correct: true, feedback: 'ถูกครับ นมอยู่ลำดับที่ 2', next: 'done' },
            { value: 'c', label: 'ขนมปัง', correct: false, feedback: 'ขนมปังอยู่ลำดับที่ 3 ครับ ลองนับจากซ้ายอีกครั้ง' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'นับจากซ้ายไปขวาครับ: 1 = ไข่ แล้ว 2 คืออะไร?' }
          ],
          keywords: [{ any: ['นม'], value: 'b' }, { any: ['ไข่'], value: 'a' }, { any: ['ขนมปัง'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'COMPLETE', say: ['ครบบทนี้แล้วครับ บทต่อไปเราจะดูรายการแบบพิเศษที่หยิบได้จากด้านบนเท่านั้น'], end: true }
      }
    },
    'ds-2': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['ในร้านอาหาร จานที่ล้างแล้วถูกวางซ้อนกัน เวลาจะใช้ พนักงานหยิบใบไหนครับ?'],
          options: [
            { value: 'top', label: 'ใบบนสุด', feedback: 'ใช่ครับ ใบบนสุดหยิบง่ายที่สุด', next: 'n2' },
            { value: 'bottom', label: 'ใบล่างสุด', feedback: 'ถ้าหยิบใบล่าง กองจะล้มได้ครับ ปกติจึงหยิบใบบนสุด', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ลองนึกภาพกองจานสูง ๆ ครับ ใบที่หยิบง่ายที่สุดคือใบบนสุด', next: 'n2' }
          ],
          keywords: [{ any: ['บน'], value: 'top' }, { any: ['ล่าง'], value: 'bottom' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ['ใบที่วางล่าสุดอยู่บนสุด จึงถูกหยิบก่อน การเก็บข้อมูลแบบนี้เรียกว่า Stack ครับ', 'หลักนี้เรียกว่า LIFO: เข้าทีหลัง ออกก่อน'], next: 'n3' },
        n3: { state: 'CHECK', say: ['วางจาน A, B, C ซ้อนกันตามลำดับ แล้วหยิบออก 1 ใบ จะเหลืออะไรครับ?'],
          options: [
            { value: 'a', label: 'A และ B', correct: true, feedback: 'ถูกครับ C วางล่าสุดจึงถูกหยิบออกก่อน', next: 'done' },
            { value: 'b', label: 'B และ C', correct: false, feedback: 'คุณรู้ว่าเหลือสองใบถูกแล้ว แต่ใบที่หยิบคือใบบนสุดซึ่งวางล่าสุด ลองอีกครั้งครับ' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'วาง A ก่อน แล้ว B ทับ แล้ว C ทับ ใบบนสุดคือใบไหนครับ?' }
          ],
          keywords: [{ any: ['a และ b', 'a,b', 'a b', 'ab'], value: 'a' }, { any: ['b และ c', 'b,c', 'bc'], value: 'b' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'COMPLETE', say: ['ครบบทนี้แล้วครับ บทต่อไปจะฝึกคำสั่ง push และ pop'], end: true }
      }
    },
    'ds-3': {
      start: 'n1',
      nodes: {
        n1: { state: 'DISCOVER', complete: ['scenario'], say: ['เวลาพิมพ์งานแล้วกด Undo โปรแกรมย้อนอะไรก่อนครับ?'],
          options: [
            { value: 'last', label: 'สิ่งที่ทำล่าสุด', feedback: 'ใช่ครับ โปรแกรมจำการกระทำไว้เป็นกองซ้อนกัน', next: 'n2' },
            { value: 'first', label: 'สิ่งที่ทำแรกสุด', feedback: 'ถ้าย้อนสิ่งแรกสุด งานที่ทำหลังจากนั้นจะเสียหมดครับ Undo จึงย้อนสิ่งล่าสุด', next: 'n2' },
            { value: 'dk', label: 'ยังไม่รู้', feedback: 'ลองนึกว่าพิมพ์ ก ข ค แล้วกด Undo ตัว ค จะหายก่อนครับ', next: 'n2' }
          ],
          keywords: [{ any: ['ล่าสุด', 'หลังสุด', 'สุดท้าย'], value: 'last' }, { any: ['แรก'], value: 'first' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }] },
        n2: { state: 'EXPLAIN', complete: ['concept'], say: ['การวางข้อมูลไว้บนสุดเรียกว่า push และการนำข้อมูลบนสุดออกเรียกว่า pop ครับ', 'ใน Python ใช้ list.append() เป็น push และ list.pop() เป็น pop'], next: 'n3' },
        n3: { state: 'CHECK', say: ['สั่ง push 1, push 2, pop แล้ว push 3 จะได้กองแบบไหนครับ?'],
          options: [
            { value: 'a', label: '[1, 3]', correct: true, feedback: 'ถูกครับ 2 ถูกนำออกก่อนที่ 3 จะถูกวาง', next: 'done' },
            { value: 'b', label: '[2, 3]', correct: false, feedback: 'คุณวาง 3 ไว้บนสุดถูกแล้ว แต่ pop นำตัวล่าสุดคือ 2 ออก ไม่ใช่ 1 ลองอีกครั้งครับ' },
            { value: 'c', label: '[1, 2, 3]', correct: false, feedback: 'คุณวางครบทุกตัวแล้ว แต่ยังไม่ได้นับ pop หนึ่งครั้ง ลองอีกครั้งครับ' },
            { value: 'dk', label: 'ยังไม่รู้', correct: false, feedback: 'ทำทีละขั้นครับ: push 1 → [1], push 2 → [1, 2], pop → ? แล้ว push 3' }
          ],
          keywords: [{ any: ['1, 3', '1,3', '13'], value: 'a' }, { any: ['2, 3', '2,3'], value: 'b' }, { any: ['1, 2, 3', '1,2,3'], value: 'c' }, { any: ['ไม่รู้', 'ไม่แน่ใจ'], value: 'dk' }],
          completeOnCorrect: ['check'] },
        done: { state: 'GUIDED_PRACTICE', say: ['ต่อไปเป็นแบบฝึก 3 ข้อครับ ถ้าตอบไม่ถูก ผมจะอธิบายแล้วให้ลองข้อใหม่'], end: true }
      }
    }
  };

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function matchText(node, text) {
    var t = norm(text);
    if (!t || !node.options) return null;
    var i, j;
    for (i = 0; i < node.options.length; i++) if (norm(node.options[i].label) === t) return node.options[i].value;
    var kws = node.keywords || [];
    for (i = 0; i < kws.length; i++) for (j = 0; j < kws[i].any.length; j++) if (t.indexOf(norm(kws[i].any[j])) >= 0) return kws[i].value;
    return null;
  }

  /* Deterministic turn: returns what to say and which lesson steps to complete. */
  function respond(lessonId, nodeId, input) {
    var script = SCRIPTS[lessonId];
    if (!script) throw new Error('no script');
    var node = script.nodes[nodeId];
    if (!node) throw new Error('no node');
    if (input.type === 'more') return { say: [node.more || 'ลองเลือกคำตอบด้านล่าง หรือพิมพ์ด้วยคำของคุณเองได้ครับ'], nextNodeId: nodeId, complete: [] };
    var value = input.type === 'option' ? input.value : matchText(node, input.text);
    if (value === null) {
      return { unmatched: true, say: ['Demo Mode ยังเข้าใจคำตอบนี้ไม่ได้ครับ ลองเลือกคำตอบด้านล่าง หรือพิมพ์ใหม่ด้วยคำสั้น ๆ'], nextNodeId: nodeId, complete: [] };
    }
    var opt = null;
    for (var i = 0; i < node.options.length; i++) if (node.options[i].value === value) opt = node.options[i];
    if (!opt) return { unmatched: true, say: ['ตัวเลือกนี้ไม่มีในขั้นนี้ครับ'], nextNodeId: nodeId, complete: [] };
    var complete = [];
    if (opt.correct === true && node.completeOnCorrect) complete = complete.concat(node.completeOnCorrect);
    var next = opt.next || nodeId;
    return { say: [opt.feedback], nextNodeId: next, complete: complete, correct: opt.correct === undefined ? null : opt.correct, chosen: opt.label };
  }

  /* Walk forward through nodes that need no answer (EXPLAIN nodes) collecting their text and steps. */
  function enter(lessonId, nodeId) {
    var script = SCRIPTS[lessonId];
    var out = { say: [], complete: [], nodeId: nodeId };
    var guard = 0;
    while (guard++ < 10) {
      var node = script.nodes[out.nodeId];
      out.say = out.say.concat(node.say);
      if (node.complete) out.complete = out.complete.concat(node.complete);
      if (node.next && !node.options) { out.nodeId = node.next; continue; }
      break;
    }
    return out;
  }

  function nodeOf(lessonId, nodeId) { return SCRIPTS[lessonId] && SCRIPTS[lessonId].nodes[nodeId]; }

  /* ---------- Providers ---------- */
  function DemoProvider(opts) {
    opts = opts || {};
    var failOnce = !!opts.failOnce;
    return {
      kind: 'demo',
      label: 'Demo Mode · บทสนทนาเตรียมไว้ล่วงหน้า (ไม่ใช่ AI)',
      turn: function (lessonId, nodeId, input) {
        return new Promise(function (resolve, reject) {
          if (failOnce) { failOnce = false; reject(new Error('จำลองการเชื่อมต่อขัดข้อง')); return; }
          resolve(respond(lessonId, nodeId, input));
        });
      }
    };
  }

  /* Adapter for a future server-side endpoint. Not configured in V1 (endpoint is null).
     Would send only {lessonId, state, message} — never source code, API keys or profile data. */
  function RemoteProvider(cfg) {
    var endpoint = cfg && cfg.endpoint;
    var timeoutMs = (cfg && cfg.timeoutMs) || 10000;
    function valid(r) { return r && Array.isArray(r.say) && r.say.every(function (x) { return typeof x === 'string' && x.length <= 600; }); }
    return {
      kind: 'remote',
      label: 'AI Tutor',
      configured: !!endpoint,
      turn: function (lessonId, nodeId, input) {
        if (!endpoint) return Promise.reject(new Error('ยังไม่ได้ตั้งค่า AI endpoint'));
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs);
        return fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', signal: ctrl && ctrl.signal,
          body: JSON.stringify({ lessonId: lessonId, nodeId: nodeId, input: input && input.type === 'text' ? { type: 'text', text: String(input.text).slice(0, 500) } : input }) })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (j) { if (!valid(j)) throw new Error('รูปแบบคำตอบไม่ถูกต้อง'); return { say: j.say, nextNodeId: nodeId, complete: [] }; })
          .finally(function () { clearTimeout(timer); });
      }
    };
  }

  return { SCRIPTS: SCRIPTS, respond: respond, enter: enter, nodeOf: nodeOf, matchText: matchText, DemoProvider: DemoProvider, RemoteProvider: RemoteProvider };
});
