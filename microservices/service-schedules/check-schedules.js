// Check schedules in database
const { query } = require('./db');

async function checkSchedules() {
  try {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const today = days[new Date().getDay()];
    
    console.log(`Today is: ${today}\n`);
    
    // Check all schedules
    const allSchedules = await query('SELECT COUNT(*) as count FROM schedules');
    console.log(`Total schedules in database: ${allSchedules[0].count}`);
    
    // Check schedules by day
    const byDay = await query(`
      SELECT day_of_week, COUNT(*) as count 
      FROM schedules 
      GROUP BY day_of_week
    `);
    console.log('\nSchedules by day:');
    byDay.forEach(row => console.log(`  ${row.day_of_week}: ${row.count}`));
    
    // Check today's schedules
    const todaySchedules = await query(`
      SELECT s.*, c.name as course_name 
      FROM schedules s
      JOIN courses c ON s.course_id = c.id
      WHERE s.day_of_week = ?
      LIMIT 5
    `, [today]);
    console.log(`\n${today}'s schedules (first 5):`);
    todaySchedules.forEach(s => {
      console.log(`  ${s.start_time}-${s.end_time}: ${s.course_name}`);
    });
    
    // Check user_roles table
    const studentId = '8f957e25-4126-40db-8ef9-ef282d396bc6';
    const userRoles = await query(`
      SELECT r.code FROM user_roles ur
      JOIN roles r ON ur.role_id = r.id
      WHERE ur.user_id = ?
    `, [studentId]);
    console.log(`\nStudent roles:`, userRoles.map(r => r.code));
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkSchedules();
