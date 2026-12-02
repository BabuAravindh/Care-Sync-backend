const HOUR = 60 * 60 * 1000;
const hoursUntil = (date) => (new Date(date).getTime() - Date.now()) / HOUR;

module.exports = { HOUR, hoursUntil };
