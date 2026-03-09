const os = require('os');
const { execSync } = require('child_process');
const { query } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler');

const dashboard = asyncHandler(async (req, res) => {
  const isSuperAdmin = req.agent.role === 'super_admin';
  const deptId = req.agent.department_id || null;
  // Department filter: non-super_admin only sees their department's tickets
  const deptFilter = (!isSuperAdmin && deptId) ? 'AND t.department_id = ' + parseInt(deptId) : '';

  const [
    statusCounts,
    urgencyCounts,
    onlineAgents,
    todayStats,
    recentTickets,
  ] = await Promise.all([
    // Ticket counts by status
    query(`
      SELECT ts.id, ts.name, ts.color, ts.is_resolved, COUNT(t.id) as count
      FROM ticket_statuses ts
      LEFT JOIN tickets t ON t.status_id = ts.id ${deptFilter}
      GROUP BY ts.id
      ORDER BY ts.sort_order
    `),

    // Open ticket counts by urgency
    query(`
      SELECT ul.id, ul.name, ul.color, COUNT(t.id) as count
      FROM urgency_levels ul
      LEFT JOIN tickets t ON t.urgency_id = ul.id
        AND t.status_id IN (SELECT id FROM ticket_statuses WHERE is_resolved = FALSE)
        ${deptFilter}
      GROUP BY ul.id
      ORDER BY ul.sort_order
    `),

    // Department agents with login status
    query(`
      SELECT id, display_name, email, presence, last_seen_at
      FROM agents
      WHERE is_active = TRUE AND is_hidden = FALSE
        AND ($1::int IS NULL OR department_id = $1)
      ORDER BY
        CASE presence WHEN 'online' THEN 0 WHEN 'away' THEN 1 ELSE 2 END,
        display_name ASC
    `, [deptId]),

    // Today's stats
    query(`
      SELECT
        COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE) as created_today,
        COUNT(*) FILTER (WHERE resolved_at >= CURRENT_DATE) as resolved_today,
        COUNT(*) FILTER (WHERE status_id IN (SELECT id FROM ticket_statuses WHERE is_resolved = FALSE)) as open_total,
        COUNT(*) FILTER (WHERE assigned_agent_id IS NULL AND status_id IN (
          SELECT id FROM ticket_statuses WHERE is_resolved = FALSE
        )) as unassigned_count
      FROM tickets t
      WHERE 1=1 ${deptFilter}
    `),

    // Recent 10 tickets
    query(`
      SELECT t.id, t.ticket_number, t.subject, t.created_at, t.updated_at,
             ts.name as status_name, ts.color as status_color,
             ul.name as urgency_name, ul.color as urgency_color,
             a.display_name as assigned_agent_name,
             t.requester_name
      FROM tickets t
      JOIN ticket_statuses ts ON ts.id = t.status_id
      JOIN urgency_levels ul ON ul.id = t.urgency_id
      LEFT JOIN agents a ON a.id = t.assigned_agent_id
      WHERE 1=1 ${deptFilter}
      ORDER BY t.updated_at DESC
      LIMIT 10
    `),
  ]);

  res.json({
    statusCounts: statusCounts.rows,
    urgencyCounts: urgencyCounts.rows,
    onlineAgents: onlineAgents.rows,
    today: todayStats.rows[0],
    recentTickets: recentTickets.rows,
  });
});

const systemHealth = asyncHandler(async (req, res) => {
  const startTime = Date.now();

  // DB ping
  let dbStatus = 'connected';
  let dbResponseMs = 0;
  try {
    const dbStart = Date.now();
    await query('SELECT 1');
    dbResponseMs = Date.now() - dbStart;
  } catch (e) {
    dbStatus = 'disconnected';
  }

  // DB pool stats
  const { pool } = require('../config/database');

  // Disk usage
  let disk = {};
  try {
    const dfOutput = execSync("df -B1 / | tail -1").toString().trim();
    const parts = dfOutput.split(/\s+/);
    disk = {
      total_gb: (parseInt(parts[1]) / 1073741824).toFixed(1),
      used_gb: (parseInt(parts[2]) / 1073741824).toFixed(1),
      free_gb: (parseInt(parts[3]) / 1073741824).toFixed(1),
      percent: parseInt(parts[4]),
    };
  } catch (e) {
    disk = { error: 'Unable to read disk stats' };
  }

  // IO stats
  let io = {};
  try {
    const iostatOutput = execSync("cat /proc/diskstats | head -5").toString();
    // Simplified - just show disk reads/writes
    io = { available: true };
  } catch (e) {
    io = { available: false };
  }

  // PM2 processes
  let pm2Processes = [];
  try {
    const pm2Output = execSync("pm2 jlist 2>/dev/null").toString();
    const processes = JSON.parse(pm2Output);
    pm2Processes = processes.map(p => ({
      name: p.name,
      pid: p.pid,
      status: p.pm2_env?.status || 'unknown',
      cpu: p.monit?.cpu || 0,
      memory_mb: Math.round((p.monit?.memory || 0) / 1048576),
      restarts: p.pm2_env?.restart_time || 0,
      uptime_ms: p.pm2_env?.pm_uptime ? Date.now() - p.pm2_env.pm_uptime : 0,
    }));
  } catch (e) {
    pm2Processes = [{ error: 'Unable to read PM2 status' }];
  }

  // Services status
  let services = {};
  try {
    const checkService = (name) => {
      try {
        const output = execSync(`systemctl is-active ${name} 2>/dev/null`).toString().trim();
        return output === 'active' ? 'running' : output;
      } catch {
        return 'stopped';
      }
    };
    services = {
      nginx: checkService('nginx'),
      redis: checkService('redis-server'),
      postgresql: checkService('postgresql'),
      fail2ban: checkService('fail2ban'),
    };
  } catch (e) {}

  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  res.json({
    server: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      uptime_seconds: os.uptime(),
      cpu: {
        model: cpus[0]?.model || 'Unknown',
        count: cpus.length,
        load_avg: os.loadavg(),
      },
      memory: {
        total_mb: Math.round(totalMem / 1048576),
        used_mb: Math.round(usedMem / 1048576),
        free_mb: Math.round(freeMem / 1048576),
        percent: Math.round((usedMem / totalMem) * 100),
      },
      disk,
    },
    database: {
      status: dbStatus,
      pool: {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      },
      response_ms: dbResponseMs,
    },
    pm2: pm2Processes,
    services,
  });
});

module.exports = { dashboard, systemHealth };
