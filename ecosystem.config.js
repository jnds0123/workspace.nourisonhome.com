module.exports = {
  apps: [
    {
      name: 'helpdesk-api',
      script: './backend/server.js',
      cwd: '/home/jmallari/workspace',
      instances: 2,
      exec_mode: 'cluster',
      watch: false,
      max_memory_restart: '500M',

      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },

      // Log files
      out_file: '/home/jmallari/workspace/logs/api-out.log',
      error_file: '/home/jmallari/workspace/logs/api-error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,

      // Graceful shutdown
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    },
  ],
};
