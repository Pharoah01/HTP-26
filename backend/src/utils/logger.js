import winston from 'winston';

const { combine, timestamp, json, colorize, simple } = winston.format;

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(timestamp(), json()),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
});

// Separate loggers for role-specific activity
export const modsLogger = winston.createLogger({
  format: combine(timestamp(), json()),
  transports: [new winston.transports.File({ filename: 'logs/mods-activity.log' })],
});

export const superAdminLogger = winston.createLogger({
  format: combine(timestamp(), json()),
  transports: [new winston.transports.File({ filename: 'logs/superadmin-activity.log' })],
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: combine(colorize(), simple()),
  }));
}
