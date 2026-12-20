"""App Store Connect API helper for CI (the key comes from the env: K = key id, I = issuer id, P = the .p8 text)."""
import os, sys, time, json, jwt, requests
def KEY():
    f = os.path.join(os.environ.get("RUNNER_TEMP", "/tmp"), "asc.p8")
    return open(f).read() if os.path.exists(f) else os.environ["P"]
def tok():
    return jwt.encode({"iss": os.environ["I"], "iat": int(time.time()), "exp": int(time.time()) + 1100, "aud": "appstoreconnect-v1"},
                      KEY(), algorithm="ES256", headers={"kid": os.environ["K"], "typ": "JWT"})
BUNDLE = os.environ.get("ASC_BUNDLE", "se.blonda.seq3")   # (STUDIO) ASC_BUNDLE=se.blonda.studio ASC_MAC=1 for the Mac app
MAC = os.environ.get("ASC_MAC") == "1"
def api(method, path, body=None):
    r = requests.request(method, "https://api.appstoreconnect.apple.com" + path, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         data=json.dumps(body) if body else None)
    return r.status_code, (r.json() if r.content else {})
if sys.argv[1] == "check":
    for p in ["/v1/apps?fields[apps]=bundleId", "/v1/certificates?fields[certificates]=certificateType,displayName,expirationDate", "/v1/bundleIds?filter[identifier]=" + BUNDLE, "/v1/profiles?fields[profiles]=name,profileType,profileState"]:
        s, j = api("GET", p)
        print(p, s, json.dumps([d.get("attributes") for d in j.get("data", [])]) if s == 200 else json.dumps(j.get("errors"))[:400])
def prune(ctype):
    """Återkallar gamla engångscertifikat som CI själv skapat (namnet innehåller 'CI', äldre än 3 timmar) och som en
    avbruten körning lämnat kvar. Påverkar inga appar eller byggen i TestFlight/App Store (SEQ.3 och STUDIO ligger kvar);
    Xcodes egna certifikat och certifikat som en pågående körning kan använda rörs inte."""
    import datetime as dt
    s, j = api("GET", "/v1/certificates?limit=200&fields[certificates]=certificateType,displayName,expirationDate,name")
    now = dt.datetime.now(dt.timezone.utc)
    for d in j.get("data", []):
        a = d["attributes"]
        if a.get("certificateType") != ctype or "CI" not in (a.get("displayName") or a.get("name") or ""): continue
        exp = dt.datetime.fromisoformat(a["expirationDate"].replace("Z", "+00:00"))
        if now - (exp - dt.timedelta(days=365)) > dt.timedelta(hours=3):
            print("revoke stale CI certificate", d["id"], a.get("displayName"), api("DELETE", "/v1/certificates/" + d["id"])[0])
def newcert(ctype, csr):
    body = {"data": {"type": "certificates", "attributes": {"certificateType": ctype, "csrContent": csr}}}
    s, j = api("POST", "/v1/certificates", body)
    if s not in (200, 201):   # (409) gränsen för certifikat nådd: städa bort gamla CI-certifikat och försök en gång till
        prune(ctype)
        s, j = api("POST", "/v1/certificates", body)
    return s, j
if sys.argv[1] == "setup":
    # a fresh distribution certificate (key made here) and an App Store profile for se.blonda.seq3, for this run only
    import subprocess, base64
    out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    subprocess.run(f"openssl req -new -newkey rsa:2048 -nodes -keyout {out}/key.pem -out {out}/c.csr -subj '/CN=SEQ3 CI/C=SE' 2>/dev/null", shell=True, check=True)
    s, j = newcert("DISTRIBUTION", open(f"{out}/c.csr").read())
    if s >= 300: sys.exit("certificate: %s %s" % (s, j.get("errors")))
    cid = j["data"]["id"]; open(f"{out}/cert.der", "wb").write(base64.b64decode(j["data"]["attributes"]["certificateContent"]))
    json.dump({"cert": cid}, open(f"{out}/ids.json", "w"))
    ids = {"cert": cid}
    if MAC:   # the Mac App Store also wants the .pkg signed: an installer certificate (same key)
        s, j = newcert("MAC_INSTALLER_DISTRIBUTION", open(f"{out}/c.csr").read())
        if s >= 300: sys.exit("installer certificate: %s %s" % (s, j.get("errors")))
        ids["icert"] = j["data"]["id"]; open(f"{out}/icert.der", "wb").write(base64.b64decode(j["data"]["attributes"]["certificateContent"]))
        json.dump(ids, open(f"{out}/ids.json", "w"))
    s, j = api("GET", "/v1/bundleIds?filter[identifier]=" + BUNDLE)
    match = [d["id"] for d in j.get("data", []) if d["attributes"]["identifier"] == BUNDLE]
    if not match:   # register the bundle id once (the app record itself is made on the App Store Connect website)
        s, j = api("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {"identifier": BUNDLE, "name": "BLONDA STUDIO" if MAC else BUNDLE, "platform": "MAC_OS" if MAC else "IOS"}}})
        if s >= 300: sys.exit("bundle id: %s %s" % (s, j.get("errors")))
        match = [j["data"]["id"]]
    bid = match[0]
    name = ("STUDIO CI %d" if MAC else "SEQ3 CI %d") % int(time.time())
    s, j = api("POST", "/v1/profiles", {"data": {"type": "profiles", "attributes": {"name": name, "profileType": "MAC_APP_STORE" if MAC else "IOS_APP_STORE"},
               "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}, "certificates": {"data": [{"type": "certificates", "id": cid}]}}}})
    if s >= 300: sys.exit("profile: %s %s" % (s, j.get("errors")))
    open(f"{out}/app.mobileprovision" if not MAC else f"{out}/app.provisionprofile", "wb").write(base64.b64decode(j["data"]["attributes"]["profileContent"]))
    ids.update({"profile": j["data"]["id"], "name": name, "uuid": j["data"]["attributes"]["uuid"]})
    json.dump(ids, open(f"{out}/ids.json", "w"))
    print("certificate", cid, "profile", name)
if sys.argv[1] == "cleanup":
    try: ids = json.load(open(sys.argv[2] + "/ids.json"))
    except Exception: sys.exit(0)
    if ids.get("profile"): print("delete profile", api("DELETE", "/v1/profiles/" + ids["profile"])[0])
    if ids.get("cert"): print("revoke certificate", api("DELETE", "/v1/certificates/" + ids["cert"])[0])
    if ids.get("icert"): print("revoke installer certificate", api("DELETE", "/v1/certificates/" + ids["icert"])[0])
if sys.argv[1] == "register":   # make sure the bundle id exists (so the app can be created on the website with it)
    s, j = api("GET", "/v1/bundleIds?filter[identifier]=" + BUNDLE)
    if any(d["attributes"]["identifier"] == BUNDLE for d in j.get("data", [])): print("bundle id exists:", BUNDLE)
    else:
        s, j = api("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {"identifier": BUNDLE, "name": "BLONDA STUDIO" if MAC else BUNDLE, "platform": "MAC_OS" if MAC else "IOS"}}})
        print("registered", BUNDLE, s, "" if s < 300 else j.get("errors"))
if sys.argv[1] == "hasapp":   # exit 0 if the app record for BUNDLE exists in App Store Connect
    s, apps = api("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)
    sys.exit(0 if s == 200 and apps.get("data") else 3)
if sys.argv[1] == "builds":   # the latest SEQ.3 builds: processing state and TestFlight state (internal / external), groups
    s, apps = api("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)
    if not apps.get("data"): sys.exit("no app record for " + BUNDLE)
    app = apps["data"][0]["id"]; print("app", app)
    s, j = api("GET", f"/v1/builds?filter[app]={app}&sort=-uploadedDate&limit=8&include=buildBetaDetail&fields[builds]=version,processingState,uploadedDate,expired,usesNonExemptEncryption,buildBetaDetail,minOsVersion,computedMinMacOsVersion,lsMinimumSystemVersion,buildAudienceType")
    det = {d["id"]: d["attributes"] for d in j.get("included", []) if d["type"] == "buildBetaDetails"}
    for b in j.get("data", []):
        a = b["attributes"]; bd = b.get("relationships", {}).get("buildBetaDetail", {}).get("data"); d = det.get(bd["id"], {}) if bd else {}
        print(a.get("version"), a.get("processingState"), a.get("uploadedDate"), "encryption:", a.get("usesNonExemptEncryption"), "internal:", d.get("internalBuildState"), "external:", d.get("externalBuildState"), "minOS:", a.get("minOsVersion"), "mac (iPad app on Apple silicon) from:", a.get("computedMinMacOsVersion"), "audience:", a.get("buildAudienceType"))
    s, g = api("GET", f"/v1/apps/{app}/betaGroups?fields[betaGroups]=name,isInternalGroup,hasAccessToAllBuilds")
    print("groups", json.dumps([x["attributes"] for x in g.get("data", [])]))
