// Pin TZ before Jest spawns workers so date/time assertions are deterministic.
module.exports = () => {
  process.env.TZ = 'UTC'
}
