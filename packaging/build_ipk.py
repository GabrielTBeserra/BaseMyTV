#!/usr/bin/env python3
"""Builds the BaseMyTV app for LG webOS: <PackageName>.ipk, what Developer Mode installs.

    python packaging/build_ipk.py              # npm run build (if needed) → BaseMyTV.ipk
    python packaging/build_ipk.py --generic    # release build without config.properties
    python packaging/build_ipk.py --config other.properties
    python packaging/build_ipk.py --no-build   # pack whatever is already in dist/

Reads packaging/app.config.json (app id, version, title, icons) and config.properties
(optional settings baked into window.CONFIG). Packs dist/ the way LG's ares-package
does — an ar archive with control.tar.gz and data.tar.gz — so no LG tools are needed.
Python 3 only. Based on free-my-tv-upstream's webos/build.py (MIT).
"""
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
PACKAGING = os.path.join(ROOT, 'packaging')
OUT_DIR = os.path.join(ROOT, 'out', 'ipk')


def load_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def read_config(path):
    """config.properties → dict for window.CONFIG. Missing file → generic defaults."""
    generic = {'tmdbKey': '', 'tmdbRegion': 'US', 'latitude': '', 'longitude': '', 'city': '',
               'language': 'auto', 'currency': 'USD', 'temperature': 'auto'}
    if not os.path.exists(path):
        return generic
    values = {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('"')
    generic.update({
        'tmdbKey': values.get('tmdb_key', ''),
        'tmdbRegion': values.get('tmdb_region', 'US') or 'US',
        'latitude': values.get('latitude', ''),
        'longitude': values.get('longitude', ''),
        'city': values.get('city', ''),
        'currency': values.get('currency', 'USD') or 'USD',
        'temperature': values.get('temperature', 'auto') or 'auto',
    })
    return generic


def config_from_args(args):
    if '--generic' in args:
        return read_config(os.path.join(ROOT, 'does-not-exist.properties'))
    path = os.path.join(ROOT, 'config.properties')
    if '--config' in args:
        path = os.path.abspath(args[args.index('--config') + 1])
    if not os.path.exists(path):
        shutil.copy(os.path.join(ROOT, 'config.properties.example'), path)
        print('Created config.properties from the example — edit it (optional), then build again.')
    return read_config(path)


def tar_gz(entries):
    """A .tar.gz from [(name, bytes or None for a directory)], owned by root, as ares-package makes them."""
    buf = io.BytesIO()
    now = int(time.time())
    with tarfile.open(fileobj=buf, mode='w:gz', format=tarfile.PAX_FORMAT) as tar:
        for name, data in entries:
            info = tarfile.TarInfo(name)
            info.mtime = now
            info.uid = info.gid = 0
            if data is None:
                info.type = tarfile.DIRTYPE
                info.mode = 0o755
                tar.addfile(info)
            else:
                info.size = len(data)
                info.mode = 0o644
                tar.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def ar(members):
    out = io.BytesIO()
    out.write(b'!<arch>\n')
    now = int(time.time())
    for name, data in members:
        out.write(('%-16s%-12d%-6d%-6d%-8s%-10d`\n' % (name, now, 0, 0, '100644', len(data))).encode('ascii'))
        out.write(data)
        if len(data) % 2:
            out.write(b'\n')
    return out.getvalue()


def ensure_dist(args):
    if '--no-build' in args or os.path.exists(os.path.join(DIST, 'index.html')):
        return
    print('Building the web app (npm run build) ...')
    npm = 'npm.cmd' if os.name == 'nt' else 'npm'
    run = subprocess.run([npm, 'run', 'build'], cwd=ROOT)
    if run.returncode != 0 or not os.path.exists(os.path.join(DIST, 'index.html')):
        sys.exit('The web build failed — fix it, or pass --no-build to pack an existing dist/.')


def collect_app(cfg):
    """{path inside the ipk: bytes} — the Vite build, window.CONFIG, and packaging assets."""
    app = {}
    for dirpath, _dirs, files in os.walk(DIST):
        for name in files:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, DIST).replace(os.sep, '/')
            with open(full, 'rb') as f:
                app[rel] = f.read()

    assets = os.path.join(ROOT, cfg.get('assetsDir', 'packaging/assets'))
    if os.path.isdir(assets):
        for name in sorted(os.listdir(assets)):
            full = os.path.join(assets, name)
            if os.path.isfile(full):
                with open(full, 'rb') as f:
                    app[name] = f.read()
    return app


def build(args):
    cfg = load_json(os.path.join(PACKAGING, 'app.config.json'))
    config = config_from_args(args)
    ensure_dist(args)

    app_id = cfg['id']
    version = cfg['version']
    app = collect_app(cfg)

    # window.CONFIG for the app's runtime (weather coords, TMDB key...).
    app['config.js'] = ('window.CONFIG = %s;\n' % json.dumps(config, ensure_ascii=False)).encode('utf-8')

    # appinfo.json is generated so version/title stay in one place.
    appinfo = {
        'id': app_id,
        'version': version,
        'vendor': cfg.get('vendor', cfg['title']),
        'type': 'web',
        'main': 'index.html',
        'title': cfg['title'],
        'icon': cfg.get('icon', 'icon.png'),
        'largeIcon': cfg.get('largeIcon', 'largeIcon.png'),
        'iconColor': cfg.get('iconColor', '#0a84ff'),
        'resolution': cfg.get('resolution', '1920x1080'),
        'handlesRelaunch': cfg.get('handlesRelaunch', False),
        'supportQuickStart': cfg.get('supportsQuickStart', True),
        'requiredPermissions': cfg.get('permissions', ['applications', 'applications.launcher']),
    }
    app['appinfo.json'] = json.dumps(appinfo, indent=2).encode('utf-8')

    # Default icons if the assets dir didn't provide them.
    icon_png = os.path.join(PACKAGING, 'assets', 'icon.png')
    if 'icon.png' not in app and os.path.exists(icon_png):
        with open(icon_png, 'rb') as f:
            app['icon.png'] = f.read()

    base = 'usr/palm/applications/' + app_id
    entries = [('usr', None), ('usr/palm', None), ('usr/palm/applications', None), (base, None)]
    dirs = set()
    for path in sorted(app):
        parent = os.path.dirname(path)
        if parent and parent not in dirs:
            dirs.add(parent)
            entries.append((base + '/' + parent, None))
        entries.append((base + '/' + path, app[path]))
    package = json.dumps({'id': app_id, 'version': version, 'app': app_id}, indent=2).encode('utf-8')
    entries += [('usr/palm/packages', None), ('usr/palm/packages/' + app_id, None),
                ('usr/palm/packages/' + app_id + '/packageinfo.json', package)]

    size = sum(len(d) for d in app.values()) + len(package)
    control = ('Package: %s\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\nInstalled-Size: %d\n'
               'Maintainer: %s\nDescription: %s.\n'
               'webOS-Package-Format-Version: 2\nwebOS-Packager-Version: 1.0.0\n'
               % (app_id, version, size, cfg.get('vendor', 'BaseMyTV'), cfg['title']))
    data = ar([('debian-binary', b'2.0\n'), ('control.tar.gz', tar_gz([('control', control.encode('utf-8'))])),
               ('data.tar.gz', tar_gz(entries))])

    os.makedirs(OUT_DIR, exist_ok=True)
    ipk = os.path.join(OUT_DIR, cfg.get('packageName', 'BaseMyTV') + '.ipk')
    with open(ipk, 'wb') as f:
        f.write(data)

    print('Built %s (%s %s, %d KB)' % (os.path.basename(ipk), app_id, version, len(data) // 1024))
    if not config.get('tmdbKey'):
        print('No TMDB key: picks stay off (everything else works).')


if __name__ == '__main__':
    build(sys.argv[1:])
