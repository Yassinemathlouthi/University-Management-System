const mysql = require('mysql2/promise');
(async () => {
  const conn = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'university'
  });
  console.log('\n=== ATTENDANCE TABLE ===');
  try {
    const [rows] = await conn.execute('DESCRIBE attendance');
    rows.forEach(r => console.log(r.Field + ' - ' + r.Type));
  } catch (err) {
    console.log(' Table does not exist or error:', err.message);
  }
  await conn.end();
})().catch(err => console.error('Error:', err.message));
