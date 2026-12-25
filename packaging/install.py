#!/usr/bin/env python3
"""Installs (or uninstalls) a BaseMyTV app on an LG webOS TV over SSH + Luna.

    python packaging/install.py <TV_IP>            # install out/ipk/<PackageName>.ipk and open it
    python packaging/install.py <TV_IP> --uninstall

First time needs the TV's Developer Mode passphrase (typed at the prompt — it is
never stored in this repo). Afterwards the unlocked key lives in
~/.ssh/basetv_webos_<IP>. Needs Python 3, ssh and ssh-keygen. Adapted from
free-my-tv-upstream's webos/install.py (MIT).
"""
import getpass
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_CFG = json.load(open(os.path.join(ROOT, 'packaging', 'app.config.json'), encoding='utf-8'))
APP_ID = APP_CFG['id']
IPK = os.path.join(ROOT, 'out', 'ipk', APP_CFG.get('packageName', 'BaseMyTV') + '.ipk')
TEMP = '/media/developer/temp/basetv.ipk'
SSH_OPTS = ['-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'LogLevel=ERROR',
            '-o', 'ConnectTimeout=8']


def fetch_key(ip):
    home = os.path.expanduser('~')
    path = os.path.join(home, '.ssh', 'basetv_webos_' + ip.replace('.', '_'))
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    url = 'http://%s:9991/webos_rsa' % ip
    blob = subprocess.run(['ssh-keygen', '-y', '-f', '/dev/stdin'], input=b'', capture_output=True)
    # The key server wants the TV's passphrase; fetch the RSA blob and unlock it.
    try:
        import urllib.request
        data = urllib.request.urlopen(url, timeout=10).read()
    except Exception as e:
        sys.exit('Couldn\'t reach the key server at %s. Is Developer Mode on and Key Server enabled? (%s)' % (url, e))
    tmp = tempfile.NamedTemporaryFile(delete=False, dir=os.path.dirname(path))
    tmp.write(data)
    tmp.close()
    passphrase = getpass.getpass('TV passphrase (from the Developer Mode app on the TV): ')
    r = subprocess.run(['ssh-keygen', '-y', '-f', tmp.name, '-P', passphrase], capture_output=True)
    os.unlink(tmp.name)
    if r.returncode != 0:
        sys.exit('That passphrase didn\'t unlock the key. Check it on the TV (Developer Mode) and try again.')
    # ssh-keygen -y prints the public key; the private key is what the server gave us.
    with open(path, 'wb') as f:
        f.write(data)
    os.chmod(path, 0o600)
    return path


def ssh(ip, key, command, stdin=None, tty=False):
    args = ['ssh'] + (['-tt'] if tty else []) + SSH_OPTS + ['-i', key, 'prisoner@' + ip, command]
    return subprocess.run(args, stdin=stdin, capture_output=True, text=stdin is None)


def luna(ip, key, uri, payload, replies=1, wait=20):
    timeout = "if timeout -t 1 true 2>/dev/null; then T='timeout -t %d'; else T='timeout %d'; fi; " % (wait, wait)
    message = "%s '%s'" % (uri, json.dumps(payload, separators=(',', ':')))
    out = ssh(ip, key, timeout + '$T luna-send-pub -n %d %s' % (replies, message), tty=True).stdout or ''
    if not out.strip():
        out = ssh(ip, key, timeout + '$T luna-send-pub -i %s </dev/null' % message).stdout or ''
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args or not re.match(r'^\d{1,3}(\.\d{1,3}){3}$', args[0]):
        sys.exit(__doc__)
    ip = args[0]
    if not shutil.which('ssh') or not shutil.which('ssh-keygen'):
        sys.exit('OpenSSH (ssh and ssh-keygen) is needed.')
    key = fetch_key(ip)

    if '--uninstall' in sys.argv:
        out = luna(ip, key, 'luna://com.webos.appInstallService/dev/remove', {'id': APP_ID}, replies=3, wait=30)
        print('Removed.' if '"returnValue":true' in out else 'The TV said: ' + out.strip())
        return

    if not os.path.exists(IPK):
        sys.exit('No %s yet — run: python packaging/build_ipk.py' % IPK)
    print('Copying the app to the TV ...')
    ssh(ip, key, 'mkdir -p /media/developer/temp')
    scp_opts = [o if o != '-p' else '-P' for o in SSH_OPTS]
    copy = subprocess.run(['scp'] + scp_opts + ['-i', key, IPK, 'prisoner@%s:%s' % (ip, TEMP)], capture_output=True, text=True)
    if copy.returncode != 0:
        err = copy.stderr.decode('utf-8', 'replace') if isinstance(copy.stderr, bytes) else copy.stderr
        sys.exit('Couldn\'t copy it: %s\nIs Developer Mode still on? If the key changed, delete %s and try again.' % (err.strip(), key))
    print('Installing ...')
    out = luna(ip, key, 'luna://com.webos.appInstallService/dev/install', {'id': APP_ID, 'ipkUrl': TEMP, 'subscribe': True},
               replies=30, wait=60)
    if '"state":"installed"' not in out:
        sys.exit('The TV didn\'t finish installing. It said:\n' + out.strip())
    ssh(ip, key, 'rm -f ' + TEMP)
    luna(ip, key, 'luna://com.webos.applicationManager/launch', {'id': APP_ID})
    print('Installed and open on the TV.')
    print('Developer Mode lasts about 40 days: open the Developer Mode app on the TV and press EXTEND.')


if __name__ == '__main__':
    main()
