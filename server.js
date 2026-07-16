const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const { initDb, run, get, all } = require('./db');

// ── 全局异常捕获 ──
process.on('uncaughtException', err => {
  const msg = new Date().toISOString() + ' UNCAUGHT: ' + (err.stack || err);
  console.error(msg);
  fs.appendFileSync('/tmp/photo-recorder-panic.log', msg + '\n');
});
process.on('unhandledRejection', (reason, promise) => {
  const msg = new Date().toISOString() + ' UNHANDLED REJECTION: ' + (reason?.stack || reason);
  console.error(msg);
  fs.appendFileSync('/tmp/photo-recorder-panic.log', msg + '\n');
});

const app = express();
const PORT = process.env.PORT || 3456;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ── 代理配置 ──
app.set('trust proxy', 1);

// ── 异步错误处理 ──
function asyncWrap(fn) {
  return (req, res, next) => {
    fn(req, res, next).catch(err => {
      console.error('[ERROR]', err.stack || err);
      fs.appendFileSync('/tmp/photo-recorder-error.log', new Date().toISOString() + ' ' + (err.stack || err) + '\n');
      res.status(500).send('服务器内部错误，请稍后重试');
    });
  };
}

// ── 看板页：所有拍摄单 ──
app.get('/', asyncWrap(async (req, res) => {
  await initDb();
  const orders = all('SELECT * FROM orders ORDER BY created_at DESC');
  const submissions = all(`
    SELECT s.*, o.title AS order_title
    FROM submissions s
    JOIN orders o ON o.id = s.order_id
    ORDER BY s.submitted_at DESC
  `);
  res.render('index', { orders, submissions, host: `${req.protocol}://${req.get('host')}` });
}));

// ── 创建拍摄单 ──
app.post('/orders', asyncWrap(async (req, res) => {
  await initDb();
  const { title, description, requirements } = req.body;
  const id = uuidv4().slice(0, 8);
  run('INSERT INTO orders (id, title, description, requirements) VALUES (?, ?, ?, ?)',
    [id, title || '新拍摄单', description || '', requirements || '']);
  res.redirect('/');
}));

// ── 删除拍摄单 ──
app.post('/orders/:id/delete', asyncWrap(async (req, res) => {
  await initDb();
  run('DELETE FROM submissions WHERE order_id = ?', [req.params.id]);
  run('DELETE FROM orders WHERE id = ?', [req.params.id]);
  res.redirect('/');
}));

// ── 公开表单页：新人通过链接打开 ──
app.get('/form/:orderId', asyncWrap(async (req, res) => {
  await initDb();
  const order = get('SELECT * FROM orders WHERE id = ?', [req.params.orderId]);
  if (!order) return res.status(404).send('拍摄单不存在');
  res.render('form', { order });
}));

// ── 提交表单 ──
app.post('/form/:orderId', asyncWrap(async (req, res) => {
  await initDb();
  const order = get('SELECT * FROM orders WHERE id = ?', [req.params.orderId]);
  if (!order) return res.status(404).send('拍摄单不存在');

  const id = uuidv4().slice(0, 12);
  const {
    name, phone, wechat, shoot_type, shoot_date,
    location, costume, makeup, special_requests, reference_photos, other_info
  } = req.body;

  run(`
    INSERT INTO submissions (id, order_id, name, phone, wechat, shoot_type, shoot_date,
      location, costume, makeup, special_requests, reference_photos, other_info)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, order.id, name || '', phone || '', wechat || '',
    shoot_type || '', shoot_date || '', location || '',
    costume || '', makeup || '', special_requests || '',
    reference_photos || '', other_info || '']);

  res.render('thankyou', { order, name: name || '未填写' });
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`📸 摄影记档工具已启动: http://localhost:${PORT}`);
});
