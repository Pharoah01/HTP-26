module.exports = {
  apps: [{
    name: 'htp-api',
    script: 'src/server.js',
    cwd: '/app/backend',
    instances: 2,
    exec_mode: 'cluster',
    node_args: '--max-old-space-size=512 --env-file=/app/backend/.env',
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    // Restart policies
    max_memory_restart: '400M',
    restart_delay: 1000,
    max_restarts: 10,
    // Logging
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    error_file: '/app/backend/logs/pm2-error.log',
    out_file: '/app/backend/logs/pm2-out.log',
    merge_logs: true,
    // Graceful shutdown
    kill_timeout: 5000,
    listen_timeout: 8000,
  }],
};
