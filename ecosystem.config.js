module.exports = {
  apps: [
    {
      name: 'tcpa-web',
      script: './server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '250M',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
    },
  ],
};