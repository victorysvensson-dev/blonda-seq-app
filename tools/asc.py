"""App Store Connect API helper for CI (the key comes from the env: K = key id, I = issuer id, P = the .p8 text)."""
import os, sys, time, json, jwt, requests
def KEY():
    f = os.path.join(os.environ.get("RUNNER_TEMP", "/tmp"), "asc.p8")
    return open(f).read() if os.path.exists(f) else os.environ["P"]
def tok():
    return jwt.encode({"iss": os.environ["I"], "iat": int(time.time()), "exp": int(time.time()) + 1100, "aud": "appstoreconnect-v1"},
                      KEY(), algorithm="ES256", headers={"kid": os.environ["K"], "typ": "JWT"})
def api(method, path, body=None):
    r = requests.request(method, "https://api.appstoreconnect.apple.com" + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         data=json.dumps(body) if body else None)
    return r.status_code, (r.json() if r.content else {})
if sys.argv[1] == "check":
    for p in ["/v1/apps?fields[apps]=bundleId", "/v1/certificates?fields[certificates]=certificateType,displayName,expirationDate", "/v1/bundleIds?filter[identifier]=se.blonda.seq3", "/v1/profiles?fields[profiles]=name,profileType,profileState"]:
        s, j = api("GET", p)
        print(p, s, json.dumps([d.get("attributes") for d in j.get("data", [])]) if s == 200 else json.dumps(j.get("errors"))[:400])
if sys.argv[1] == "setup":
    # a fresh distribution certificate (key made here) and an App Store profile for se.blonda.seq3, for this run only
    import subprocess, base64
    out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    subprocess.run(f"openssl req -new -newkey rsa:2048 -nodes -keyout {out}/key.pem -out {out}/c.csr -subj '/CN=SEQ3 CI/C=SE' 2>/dev/null", shell=True, check=True)
    s, j = api("POST", "/v1/certificates", {"data": {"type": "certificates", "attributes": {"certificateType": "DISTRIBUTION", "csrContent": open(f"{out}/c.csr").read()}}})
    if s >= 300: sys.exit("certificate: %s %s" % (s, j.get("errors")))
    cid = j["data"]["id"]; open(f"{out}/cert.der", "wb").write(base64.b64decode(j["data"]["attributes"]["certificateContent"]))
    json.dump({"cert": cid}, open(f"{out}/ids.json", "w"))
    s, j = api("GET", "/v1/bundleIds?filter[identifier]=se.blonda.seq3")
    bid = next(d["id"] for d in j["data"] if d["attributes"]["identifier"] == "se.blonda.seq3")
    name = "SEQ3 CI %d" % int(time.time())
    s, j = api("POST", "/v1/profiles", {"data": {"type": "profiles", "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
               "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}, "certificates": {"data": [{"type": "certificates", "id": cid}]}}}})
    if s >= 300: sys.exit("profile: %s %s" % (s, j.get("errors")))
    open(f"{out}/app.mobileprovision", "wb").write(base64.b64decode(j["data"]["attributes"]["profileContent"]))
    json.dump({"cert": cid, "profile": j["data"]["id"], "name": name, "uuid": j["data"]["attributes"]["uuid"]}, open(f"{out}/ids.json", "w"))
    print("certificate", cid, "profile", name)
if sys.argv[1] == "cleanup":
    try: ids = json.load(open(sys.argv[2] + "/ids.json"))
    except Exception: sys.exit(0)
    if ids.get("profile"): print("delete profile", api("DELETE", "/v1/profiles/" + ids["profile"])[0])
    if ids.get("cert"): print("revoke certificate", api("DELETE", "/v1/certificates/" + ids["cert"])[0])
if sys.argv[1] == "builds":   # the latest SEQ.3 builds: processing state and TestFlight state (internal / external), groups
    s, apps = api("GET", "/v1/apps?filter[bundleId]=se.blonda.seq3")
    app = apps["data"][0]["id"]; print("app", app)
    s, j = api("GET", f"/v1/builds?filter[app]={app}&sort=-uploadedDate&limit=8&include=buildBetaDetail&fields[builds]=version,processingState,uploadedDate,expired,usesNonExemptEncryption,buildBetaDetail")
    det = {d["id"]: d["attributes"] for d in j.get("included", []) if d["type"] == "buildBetaDetails"}
    for b in j.get("data", []):
        a = b["attributes"]; bd = b.get("relationships", {}).get("buildBetaDetail", {}).get("data"); d = det.get(bd["id"], {}) if bd else {}
        print(a.get("version"), a.get("processingState"), a.get("uploadedDate"), "encryption:", a.get("usesNonExemptEncryption"), "internal:", d.get("internalBuildState"), "external:", d.get("externalBuildState"))
    s, g = api("GET", f"/v1/apps/{app}/betaGroups?fields[betaGroups]=name,isInternalGroup,hasAccessToAllBuilds")
    print("groups", json.dumps([x["attributes"] for x in g.get("data", [])]))
