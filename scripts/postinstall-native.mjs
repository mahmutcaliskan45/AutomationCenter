// better-sqlite3 13.x, N-API tabanlı ve platforma özel ön-derlenmiş ikiliyle (prebuilds/) gelir;
// bu ikili hem Node hem Electron çalışma zamanında ABI farkı olmadan yüklenir.
// electron-builder install-app-deps ise modülü @electron/rebuild -> node-gyp ile kaynaktan
// derlemeye çalışır (Python + MSVC gerekir) ve bu makinede başarısız olur.
// Bu yüzden önce paketlenmiş ikilinin Electron çalışma zamanında yüklendiğini doğrularız:
// yükleniyorsa gereksiz rebuild'i atlarız; yüklenmiyorsa electron-builder install-app-deps çalıştırırız.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electronPath = require('electron')

const probe = [
  "const Database = require('better-sqlite3');",
  "const db = new Database(':memory:');",
  "const row = db.prepare('SELECT 1 AS ok').get();",
  'db.close();',
  'if (!row || row.ok !== 1) process.exit(1);'
].join(' ')

const probeResult = spawnSync(electronPath, ['-e', probe], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
})

if (probeResult.status === 0) {
  console.log(
    '[postinstall] better-sqlite3 Electron çalışma zamanında hazır (N-API prebuild); rebuild atlandı.'
  )
  process.exit(0)
}

console.warn(
  '[postinstall] better-sqlite3 Electron çalışma zamanında yüklenemedi; electron-builder install-app-deps çalıştırılıyor...'
)
const installAppDeps = require.resolve('electron-builder/install-app-deps.js')
const result = spawnSync(process.execPath, [installAppDeps], { stdio: 'inherit' })
process.exit(result.status ?? 1)
