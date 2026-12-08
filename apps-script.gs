/**
 * จับฉลาก ก.-ฮ. — ตัวเก็บข้อมูล (Google Apps Script Web App)
 * ใช้คู่กับหน้าเว็บ index.html
 *
 * วิธีติดตั้ง
 *  1. เปิด script.google.com → New project
 *  2. ลบโค้ดเดิมทิ้ง แล้ววางไฟล์นี้ลงไปทั้งหมด
 *  3. Deploy → New deployment → เลือก type เป็น Web app
 *       Execute as      : Me
 *       Who has access  : Anyone          ← สำคัญมาก ไม่งั้นเพื่อนต้องล็อกอิน
 *  4. กด Deploy แล้วอนุญาตสิทธิ์ (ถ้าขึ้นหน้าเตือน กด Advanced → Go to project)
 *  5. คัดลอก "Web app URL" (ลงท้ายด้วย /exec) ไปวางในหน้าเว็บ
 *
 * ข้อมูลเก็บใน Script Properties ของโปรเจกต์นี้ ไม่ต้องสร้างชีตหรือไฟล์อะไรเพิ่ม
 */

var LETTERS = [
  ['l01','ก',1],['l02','ข',1],['l03','ฃ',0],['l04','ค',1],['l05','ฅ',0],
  ['l06','ฆ',0],['l07','ง',1],['l08','จ',1],['l09','ฉ',1],['l10','ช',1],
  ['l11','ซ',1],['l12','ฌ',0],['l13','ญ',0],['l14','ฎ',0],['l15','ฏ',0],
  ['l16','ฐ',1],['l17','ฑ',0],['l18','ฒ',0],['l19','ณ',0],['l20','ด',1],
  ['l21','ต',1],['l22','ถ',1],['l23','ท',1],['l24','ธ',1],['l25','น',1],
  ['l26','บ',1],['l27','ป',1],['l28','ผ',1],['l29','ฝ',1],['l30','พ',1],
  ['l31','ฟ',1],['l32','ภ',1],['l33','ม',1],['l34','ย',1],['l35','ร',1],
  ['l36','ล',1],['l37','ว',1],['l38','ศ',0],['l39','ษ',0],['l40','ส',1],
  ['l41','ห',1],['l42','ฬ',0],['l43','อ',1],['l44','ฮ',1]
];

function props_() { return PropertiesService.getScriptProperties(); }
function key_(room) { return 'room_' + String(room || 'main').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }

function blank_() {
  return { v: 1, title: 'จับฉลากตัวอักษร ก.-ฮ.', budget: 200, pool: 'all',
           hostCode: '', picks: {}, created: Date.now() };
}

function load_(room) {
  var raw = props_().getProperty(key_(room));
  if (!raw) return blank_();
  try {
    var d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return blank_();
    if (!d.picks) d.picks = {};
    return d;
  } catch (err) { return blank_(); }
}

function save_(room, d) { props_().setProperty(key_(room), JSON.stringify(d)); }

function code_() {
  var s = 'abcdefghjkmnpqrstuvwxyz23456789', o = '';
  for (var i = 0; i < 6; i++) o += s.charAt(Math.floor(Math.random() * s.length));
  return o;
}

function pub_(d) {
  return { title: d.title, budget: d.budget, pool: d.pool,
           picks: d.picks, hasHost: !!d.hostCode };
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var room = (e && e.parameter && e.parameter.room) || 'main';
  return out_({ ok: true, state: pub_(load_(room)) });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); }
  catch (err) { return out_({ ok: false, reason: 'busy' }); }

  try {
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err2) { body = {}; }

    var room = body.room || 'main';
    var d = load_(room);
    var act = String(body.action || '');
    var res = { ok: true };

    if (act === 'init') {
      if (!d.hostCode) {
        d.hostCode = code_();
        if (body.title) d.title = String(body.title).slice(0, 60);
        if (body.budget) d.budget = Math.max(1, Math.min(1000000, parseInt(body.budget, 10) || 200));
        if (body.pool === 'easy' || body.pool === 'all') d.pool = body.pool;
        save_(room, d);
        res.created = true;
      } else {
        res.created = false;
      }
      res.hostCode = d.hostCode;

    } else if (act === 'draw') {
      var name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 28);
      if (!name) { res.ok = false; res.reason = 'noname'; }
      else {
        var dupId = null;
        for (var k in d.picks) {
          if (d.picks[k].name && d.picks[k].name.toLowerCase() === name.toLowerCase()) { dupId = k; break; }
        }
        if (dupId) { res.ok = false; res.reason = 'dup'; res.ch = d.picks[dupId].ch; }
        else {
          var free = [];
          for (var i = 0; i < LETTERS.length; i++) {
            var L = LETTERS[i];
            if (d.pool === 'easy' && !L[2]) continue;
            if (!d.picks[L[0]]) free.push(L);
          }
          if (!free.length) { res.ok = false; res.reason = 'full'; }
          else {
            var pick = free[Math.floor(Math.random() * free.length)];
            var tok = code_() + code_();
            d.picks[pick[0]] = { i: parseInt(pick[0].slice(1), 10) - 1, ch: pick[1],
                                 name: name, gift: '', ts: Date.now(), tok: tok };
            save_(room, d);
            res.id = pick[0]; res.ch = pick[1]; res.tok = tok;
          }
        }
      }

    } else if (act === 'gift') {
      var gid = String(body.id || '');
      var p = d.picks[gid];
      if (!p) { res.ok = false; res.reason = 'notfound'; }
      else if (body.tok !== p.tok && String(body.hostCode || '') !== d.hostCode) {
        res.ok = false; res.reason = 'denied';
      } else {
        p.gift = String(body.gift || '').slice(0, 60);
        save_(room, d);
      }

    } else if (act === 'config') {
      if (String(body.hostCode || '') !== d.hostCode) { res.ok = false; res.reason = 'denied'; }
      else {
        if (body.title) d.title = String(body.title).slice(0, 60);
        if (body.budget) d.budget = Math.max(1, Math.min(1000000, parseInt(body.budget, 10) || 200));
        if (body.pool === 'easy' || body.pool === 'all') d.pool = body.pool;
        save_(room, d);
      }

    } else if (act === 'reset') {
      if (String(body.hostCode || '') !== d.hostCode) { res.ok = false; res.reason = 'denied'; }
      else { d.picks = {}; save_(room, d); }

    } else if (act === 'remove') {
      if (String(body.hostCode || '') !== d.hostCode) { res.ok = false; res.reason = 'denied'; }
      else { delete d.picks[String(body.id || '')]; save_(room, d); }

    } else {
      res.ok = false; res.reason = 'unknown_action';
    }

    res.state = pub_(d);
    return out_(res);

  } catch (err3) {
    return out_({ ok: false, reason: 'error', message: String(err3) });
  } finally {
    lock.releaseLock();
  }
}
