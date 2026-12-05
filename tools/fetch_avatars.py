#!/usr/bin/env python3
"""
Profile pictures for the influencers, through Meta's official Instagram Graph API (Business Discovery).

Runs on YOUR computer, with YOUR access token. Writes avatars.json next to feed.html:
    { "cristiano": { "src": "https://...", "verified_username": "cristiano", "source": "business_discovery", "fetched_at": "..." } }

Rules it follows:
  - It only keeps a picture when the API answers for exactly the username that was asked for (case-insensitive).
  - It never invents a URL. No picture → the username is listed under "missing" with the reason, and the site shows the icon.
  - It does not change accounts.json or anything else.

Requirements (Meta):
  - Your own Instagram Business or Creator account, connected to a Facebook Page.
  - A Meta app with Facebook Login for Business and the permissions instagram_basic,
    instagram_manage_insights and pages_read_engagement (plus ads_management or ads_read
    if your Page role comes from Business Manager). For accounts you don't own, Advanced Access
    may need App Review and Business Verification.
  - Only Business/Creator target accounts can be read. Personal accounts and age-gated accounts are not returned.
  - profile_picture_url is not documented as a "public" field, so Business Discovery may not return it for every
    account. The script records that case as missing (reason: "no profile_picture_url").
  - The URLs are signed CDN links that expire after some days: run the script again to refresh them.

Usage:
  export IG_USER_ID=1784...        # the Instagram user id of YOUR business/creator account
  export IG_TOKEN=EAAG...          # a (long-lived) user access token with the permissions above
  python3 tools/fetch_avatars.py --only cristiano,leomessi,natgeo     # first test: 3 accounts
  python3 tools/fetch_avatars.py --limit 200                          # then more (by rank)
  python3 tools/fetch_avatars.py --all                                # everything (slow: rate limits)

Options:
  --download   also save each picture to avatars/<username>.jpg and point avatars.json at the local file
               (use only if you have the right to store copies of these images).
"""
import argparse, json, os, sys, time, urllib.parse, urllib.request, urllib.error, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
GRAPH = 'https://graph.facebook.com/' + os.environ.get('GRAPH_VERSION', 'v27.0')


def call(ig_user_id, token, username):
    fields = 'business_discovery.username({}){{username,name,profile_picture_url,followers_count}}'.format(username)
    url = GRAPH + '/' + urllib.parse.quote(ig_user_id) + '?' + urllib.parse.urlencode({'fields': fields, 'access_token': token})
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e).get('error', {})
            return None, '{} ({})'.format(err.get('message', 'HTTP error'), err.get('code', e.code))
        except Exception:
            return None, 'HTTP {}'.format(e.code)
    except Exception as e:
        return None, str(e)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--only', help='comma-separated usernames')
    g.add_argument('--limit', type=int, help='first N accounts by rank')
    g.add_argument('--all', action='store_true')
    ap.add_argument('--download', action='store_true', help='save copies to avatars/ (see note)')
    ap.add_argument('--pause', type=float, default=4.0, help='seconds between calls (rate limits)')
    a = ap.parse_args()

    ig, token = os.environ.get('IG_USER_ID'), os.environ.get('IG_TOKEN')
    if not ig or not token:
        sys.exit('Set IG_USER_ID and IG_TOKEN first (see the top of this file).')

    accounts = json.load(open(ROOT / 'accounts.json', encoding='utf8'))   # [username, name, followers, rank, cat, country, person]
    known = {row[0].lower() for row in accounts}
    if a.only:
        users = [u.strip().lstrip('@') for u in a.only.split(',') if u.strip()]
        unknown = [u for u in users if u.lower() not in known]
        if unknown:
            print('Not in accounts.json (skipped):', ', '.join(unknown))
        users = [u for u in users if u.lower() in known]
    else:
        users = [row[0] for row in sorted(accounts, key=lambda r: r[3])]
        if a.limit:
            users = users[:a.limit]

    out_path = ROOT / 'avatars.json'
    out = json.load(open(out_path, encoding='utf8')) if out_path.exists() else {}
    missing = out.pop('_missing', {})

    for i, u in enumerate(users, 1):
        data, err = call(ig, token, u)
        now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
        bd = (data or {}).get('business_discovery') or {}
        got = (bd.get('username') or '')
        pic = bd.get('profile_picture_url')
        if err:
            missing[u] = {'reason': err, 'checked_at': now}
            status = 'MISSING  ' + err
        elif got.lower() != u.lower():
            missing[u] = {'reason': 'username mismatch: API returned "{}"'.format(got), 'checked_at': now}
            status = 'REJECTED username mismatch ({})'.format(got)
        elif not pic or not pic.startswith('https://'):
            missing[u] = {'reason': 'no profile_picture_url', 'checked_at': now}
            status = 'MISSING  no profile_picture_url'
        else:
            src = pic
            if a.download:
                (ROOT / 'avatars').mkdir(exist_ok=True)
                dest = ROOT / 'avatars' / (u.lower() + '.jpg')
                try:
                    with urllib.request.urlopen(pic, timeout=20) as r, open(dest, 'wb') as f:
                        f.write(r.read())
                    src = 'avatars/' + dest.name
                except Exception as e:
                    status = 'MISSING  download failed: ' + str(e)
                    missing[u] = {'reason': 'download failed', 'checked_at': now}
                    print('{:>4}/{}  @{:<28} {}'.format(i, len(users), u, status)); time.sleep(a.pause); continue
            out[u] = {'src': src, 'verified_username': got, 'name': bd.get('name'), 'followers_api': bd.get('followers_count'),
                      'source': 'business_discovery', 'fetched_at': now}
            missing.pop(u, None)
            status = 'OK       verified @' + got
        print('{:>4}/{}  @{:<28} {}'.format(i, len(users), u, status))
        time.sleep(a.pause)

    out['_missing'] = missing
    json.dump(out, open(out_path, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    ok = len([k for k in out if not k.startswith('_')])
    print('\nSaved {} — {} with pictures, {} missing.'.format(out_path.name, ok, len(missing)))


if __name__ == '__main__':
    main()
