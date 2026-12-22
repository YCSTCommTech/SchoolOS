// Fails if any interface text lacks a Spanish translation in src/lib/es.ts.
// Run: node scripts/check-i18n.mjs   (also runs before every build)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const files = []
const walk = d => readdirSync(d).forEach(f => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && f !== 'es.ts' && files.push(p) })
walk('src')
const skip = f => /[\\/]data[\\/]/.test(f)   // sample data and storage, not interface text
const keys = new Set()
const str = `'((?:[^'\\\\]|\\\\.)*)'`
const pats = [
  new RegExp(`\\btn?\\(\\s*${str}`, 'g'),                                        // t('x'), tn(... is handled below
  new RegExp(`\\btn\\([^,]+,\\s*${str},\\s*${str}`, 'g'),                         // tn(n, 'one', 'many')
  new RegExp(`\\b(?:label|help|what|submit|close)=["']([^"']+)["']`, 'g'),        // JSX props that go through t()
  new RegExp(`\\blabel: ${str}`, 'g'),                                            // page labels
  new RegExp(`\\bt\\([^'()]*\\?\\s*${str}\\s*:\\s*${str}`, 'g'),                      // t(cond ? 'a' : 'b')
  new RegExp(`\\btoggle\\(${str},\\s*${str},\\s*${str}`, 'g'),                          // classroom settings toggles
  new RegExp(`\\[${str},\\s*${str}\\]`, 'g'),                                       // [key, label] pairs
]
// Data values that are shown through t(): destinations, statuses, reasons, schedules, days, roles
const extra = ['Restroom', 'Nurse', 'Main office', 'Counselor', 'Library', 'Tool room', 'Not started', 'Working', 'Paused', 'Submitted', 'Done',
  'Class schedule', 'College or career plans', 'Grades and classes', 'Something personal', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday',
  'Regular', 'Spartan Intervisory', 'Early Dismissal', 'Two-Hour Delay', 'Virtual Learning Day', 'Modified Virtual Learning Day', 'Pep Rally', 'Two-Hour Delay and Pep Rally', 'Adjusted Lunches',
  'Intervisory', 'Office hours', 'Lunch', 'Student', 'Teacher', 'Counselor', 'Administrator', 'IT', 'Parent or guardian', 'Door kiosk', 'Assistant principal', 'Systems administrator', 'Guardian',
  'Own device', 'Kiosk', 'Students', 'Teachers', 'Counselors', 'Parents', 'Close', 'Cancel']
for (const f of files) {
  if (skip(f)) continue
  const s = readFileSync(f, 'utf8')
  for (const p of pats) for (const m of s.matchAll(p)) m.slice(1).forEach(x => x && keys.add(x.replace(/\\'/g, "'")))
  // arrays of strings passed straight into t(): ['a', 'b'].map(x => ... t(x) ...)
  for (const m of s.matchAll(/\[((?:\s*(?:'[^']*'|\[[^\]]*\])\s*,?)+)\]\s*\.map\(\s*\(?\[?([a-z, ]+)\]?\)?\s*=>[^\n]*\bt\(/g)) for (const x of m[1].matchAll(/'([^']*)'/g)) keys.add(x[1])
}
for (const x of extra) keys.add(x)
const ES = readFileSync('src/lib/es.ts', 'utf8')
const have = new Set([...ES.matchAll(/^\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*:/gm)].map(m => (m[1] ?? m[2]).replace(/\\(['"])/g, '$1')))
const missing = [...keys].filter(k => !have.has(k) && /[A-Z ]/.test(k) && !/^[a-z0-9_-]+$/.test(k) && !['SchoolOS', 'Español', 'English', 'PM', 'en', 'es'].includes(k))
if (process.argv.includes('--list')) { console.log(missing.join('\n')); process.exit(0) }
if (missing.length) { console.error(`Missing Spanish for ${missing.length} strings:\n` + missing.map(x => '  ' + x).join('\n')); process.exit(1) }
console.log(`Spanish: all ${keys.size} strings translated.`)
