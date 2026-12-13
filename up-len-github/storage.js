// Lưu dữ liệu của bot (số lần vi phạm, từ cấm thêm, whitelist...)
// - Nếu có biến môi trường MONGODB_URI -> lưu vĩnh viễn trên MongoDB (khuyên dùng khi chạy Render)
// - Nếu không có -> lưu vào file data.json (trên Render sẽ mất khi bot khởi động lại)
const fs = require('fs');
const path = require('path');

const FILE_PATH = path.join(__dirname, 'data.json');
let data = {};
let mongoClient = null;
let collection = null;
let saveTimer = null;
let mode = 'file';

async function init() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    try {
      const { MongoClient } = require('mongodb');
      mongoClient = new MongoClient(uri);
      await mongoClient.connect();
      collection = mongoClient.db('steelwarrior').collection('botdata');
      const doc = await collection.findOne({ _id: 'main' });
      data = (doc && doc.data) || {};
      mode = 'mongo';
      console.log('[Lưu trữ] Đã kết nối MongoDB.');
      return mode;
    } catch (err) {
      console.error('[Lưu trữ] Không kết nối được MongoDB, chuyển sang lưu file:', err.message);
    }
  }

  try {
    if (fs.existsSync(FILE_PATH)) {
      data = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8')) || {};
    }
  } catch (err) {
    console.error('[Lưu trữ] Lỗi đọc data.json, dùng dữ liệu trống:', err.message);
    data = {};
  }
  mode = 'file';
  console.log('[Lưu trữ] Đang lưu dữ liệu vào file data.json.');
  return mode;
}

function get(key, defaultValue) {
  if (data[key] === undefined) {
    data[key] = defaultValue;
  }
  return data[key];
}

function set(key, value) {
  data[key] = value;
  scheduleSave();
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow().catch((err) => console.error('[Lưu trữ] Lỗi lưu dữ liệu:', err.message));
  }, 2000);
}

async function saveNow() {
  if (mode === 'mongo' && collection) {
    await collection.updateOne({ _id: 'main' }, { $set: { data } }, { upsert: true });
  } else {
    fs.writeFileSync(FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
  }
}

function getMode() {
  return mode;
}

module.exports = { init, get, set, scheduleSave, saveNow, getMode };
