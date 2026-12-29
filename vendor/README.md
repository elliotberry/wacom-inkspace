# vendor/

Dependencies that cannot be fetched from the npm registry (or that we patched),
kept in-tree so the app installs and builds without access to private repos.
They are referenced from `package.json` as `file:vendor/<name>`; `.npmrc` sets
`install-links=true` so npm installs real copies into `node_modules` (not
symlinks), which keeps webpack/babel behaviour identical to a registry package.

| Package | Origin | Notes |
| --- | --- | --- |
| `cloud-js` 2.3.4 | Private: `bitbucket.org/wacompa/cloud-js` @ `cc19302e` | Recovered from the shipped app's `node_modules`. Only npm metadata (`_*` fields) was stripped; no source changes. No longer fetchable from upstream. |
| `headless-gl` (`gl` 4.9.0) | npm `gl@4.9.0` | Only change vs. upstream: `binding.gyp` uses `c++17` (the prototype's local `../headless-gl` fork did this), and `package.json` bumps `node-gyp` to `^10.3.1` so it builds with current Python. Unit-test sources dropped. |
| `noble-mac` 0.0.4 | `github.com/Timeular/noble-mac` @ `b446a668` | Pristine copy of the pinned commit (optional dependency, macOS BLE). |
| `xpc-connection` 0.1.5 | `github.com/sandeepmistry/node-xpc-connection` PR #26 head @ `a5f8d2c7` | Pristine copy; PR refs are not guaranteed to live forever. |

## Building

The toolchain is pinned with Volta in `package.json` (Node 16.20.2, npm 9.8.0).
Electron 12 is old; `npm ci` also runs `electron-rebuild` (postinstall) to
compile `gl`, `leveldown`, `usb`, `serialport`, `noble-mac` and
`xpc-connection` against Electron's ABI. Requires Xcode command line tools.

```
npm ci            # installs + rebuilds native modules for Electron 12
npm run build     # webpack production build -> dist/
npm run rebuild-native   # re-run the Electron native rebuild if needed
```
