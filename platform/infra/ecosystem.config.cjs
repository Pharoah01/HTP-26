module.exports = {
  apps: [
    {
      name: 'cyberweek-api',
      script: 'src/server.js',
      cwd: '/app/backend',
      instances: 'max',
      exec_mode: 'cluster',
      node_args: '--max-old-space-size=512',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Logging
      out_file: '/app/logs/out.log',
      error_file: '/app/logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      // Restart policy
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 3000,
      // Zero-downtime deploy
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 5000,
    },
  ],
};
