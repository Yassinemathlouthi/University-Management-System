// Service Dept Analytics - Controller
const { query } = require('./db');

// Get department summary dashboard
async function getDepartmentSummary(req, res) {
  try {
    const { departmentId } = req.params;
    const { from, to } = req.query;
    
    const fromDate = from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const toDate = to || new Date().toISOString().split('T')[0];
    
    // Absence rate calculation
    const absenceData = await query(`
      SELECT 
        COUNT(*) as total_sessions,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as total_absences,
        (SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) / COUNT(*) * 100) as absence_rate
      FROM attendance a
      JOIN enrollments e ON a.enrollment_id = e.id
      JOIN courses c ON e.course_id = c.id
      WHERE c.department_id = ?
      AND a.date BETWEEN ? AND ?
    `, [departmentId, fromDate, toDate]);
    
    // Room occupancy (schedules with rooms)
    const roomData = await query(`
      SELECT 
        COUNT(DISTINCT s.room_id) as total_rooms,
        COUNT(s.id) as total_bookings,
        AVG(TIMESTAMPDIFF(HOUR, s.start_time, s.end_time)) as avg_hours_per_booking
      FROM schedules s
      JOIN groups_tbl g ON s.group_id = g.id
      WHERE g.department_id = ?
      AND s.date BETWEEN ? AND ?
      AND s.room_id IS NOT NULL
    `, [departmentId, fromDate, toDate]);
    
    // Student GPA distribution
    const gpaDistribution = await query(`
      SELECT 
        CASE 
          WHEN avg_gpa >= 16 THEN '16-20'
          WHEN avg_gpa >= 14 THEN '14-16'
          WHEN avg_gpa >= 12 THEN '12-14'
          WHEN avg_gpa >= 10 THEN '10-12'
          ELSE '0-10'
        END as gpa_range,
        COUNT(*) as student_count
      FROM (
        SELECT e.student_id, AVG((g.score / g.max_score) * 20) as avg_gpa
        FROM grades g
        JOIN enrollments e ON g.enrollment_id = e.id
        JOIN courses c ON e.course_id = c.id
        WHERE c.department_id = ?
        GROUP BY e.student_id
      ) as student_gpas
      GROUP BY gpa_range
      ORDER BY gpa_range DESC
    `, [departmentId]);
    
    // Conflict hotspots (schedules with overlaps - simplified)
    const conflicts = await query(`
      SELECT 
        s1.date,
        COUNT(*) as conflict_count
      FROM schedules s1
      JOIN schedules s2 ON s1.date = s2.date 
        AND s1.id != s2.id
        AND s1.room_id = s2.room_id
        AND s1.start_time < s2.end_time 
        AND s1.end_time > s2.start_time
      JOIN groups_tbl g ON s1.group_id = g.id
      WHERE g.department_id = ?
      AND s1.date BETWEEN ? AND ?
      GROUP BY s1.date
      ORDER BY conflict_count DESC
      LIMIT 5
    `, [departmentId, fromDate, toDate]);
    
    res.json({
      absences: {
        totalSessions: absenceData[0]?.total_sessions || 0,
        totalAbsences: absenceData[0]?.total_absences || 0,
        absenceRate: parseFloat(absenceData[0]?.absence_rate || 0).toFixed(2)
      },
      rooms: {
        totalRooms: roomData[0]?.total_rooms || 0,
        totalBookings: roomData[0]?.total_bookings || 0,
        avgHoursPerBooking: parseFloat(roomData[0]?.avg_hours_per_booking || 0).toFixed(2),
        occupancyRate: roomData[0]?.total_rooms > 0 
          ? ((roomData[0]?.total_bookings / (roomData[0]?.total_rooms * 40)) * 100).toFixed(2)
          : 0
      },
      gpaDistribution: gpaDistribution,
      conflicts: conflicts.map(c => ({
        date: c.date,
        count: c.conflict_count
      }))
    });
  } catch (error) {
    console.error('Get department summary error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch summary' });
  }
}

module.exports = {
  getDepartmentSummary
};

