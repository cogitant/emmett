const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);

// No shell is involved, so arguments can never be read as extra commands.
async function run(command, args) {
  const { stdout } = await exec(command, args, { windowsHide: true, timeout: 300000 });
  return stdout;
}
// Opens a program without waiting for it to close: it gets no output pipe that would keep us waiting.
run.start = (command, args) => new Promise((resolve, reject) => {
  spawn(command, args, { windowsHide: true, stdio: 'ignore' }).on('error', reject)
    .on('exit', (code) => { if (code) reject(new Error(`${command} answered ${code}`)); else resolve(); });
});
module.exports = run;
