"""App Store Connect API helper for CI (the key comes from the env: K = key id, I = issuer id, P = the .p8 text)."""
import os, sys, time, json, jwt, requests
def tok():
    return jwt.encode({"iss": os.environ["I"], "iat": int(time.time()), "exp": int(time.time()) + 1100, "aud": "appstoreconnect-v1"},
                      os.environ["P"], algorithm="ES256", headers={"kid": os.environ["K"], "typ": "JWT"})
def api(method, path, body=None):
    r = requests.request(method, "https://api.appstoreconnect.apple.com" + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         data=json.dumps(body) if body else None)
    return r.status_code, (r.json() if r.content else {})
if sys.argv[1] == "check":
    for p in ["/v1/apps?fields[apps]=bundleId", "/v1/certificates?fields[certificates]=certificateType,displayName,expirationDate", "/v1/bundleIds?filter[identifier]=se.blonda.seq3", "/v1/profiles?fields[profiles]=name,profileType,profileState"]:
        s, j = api("GET", p)
        print(p, s, json.dumps([d.get("attributes") for d in j.get("data", [])]) if s == 200 else json.dumps(j.get("errors"))[:400])
