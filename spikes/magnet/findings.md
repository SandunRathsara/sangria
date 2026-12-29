# T-05 — Spike E: Magnet probe and directory-change flow

Tested against real `aria2c 1.37.0` on 2026-12-29 with the official Ubuntu
24.04.5.1 desktop torrent magnet (infohash `43519d14444904f6015e1a0d92018068fb0a49fa`),
`follow-torrent=false` as required by `docs/api-contract.md` §9.1, and real
BitTorrent peers (no local seeder needed).

Script: `spikes/magnet/probe-magnet.sh` (POSIX `sh`, `set -eu`, `shellcheck`
clean, cleans up `aria2c` and temp directories via `trap cleanup EXIT`).

## Conclusions

1. **`follow-torrent=false` does NOT stop magnet metadata following.**
   `aria2.addUri` with `{"pause-metadata":"true","dir":dir_a}` creates metadata
   job M. While M is active, `tellStatus` reports `status=active`, `bittorrent`
   with `announceList`, a peer connection count, and the `[METADATA]...` file.
   When M completes, `followedBy[0]` contains the real job R. The §9.5 flow
   works unchanged with `follow-torrent=false`.
2. **R is created paused with no payload on disk.** `tellStatus(R)` reports
   `status=paused`, `bittorrent.info.name` and `following=M`. `getFiles(R)`
   reports the file list. `dir_a` was empty before start.
3. **Paused R reports `totalLength="0"`.** While R is paused,
   `tellStatus(R).totalLength` is `"0"` even though `getFiles(R)[0].length` is
   `"6250332160"`. After `unpause`, `tellStatus(R).totalLength` becomes
   `"6250332160"`. The probe should take `total_bytes` from the sum of
   `getFiles` lengths (or refresh `tellStatus` after start), not from paused
   `tellStatus.totalLength`.
4. **`changeOption(R, {"dir": dir_b})` is NOT effective for a paused torrent.**
   It returns `"OK"` and changes `tellStatus(R).dir` to `dir_b`, but
   `getFiles(R)[].path` still points into `dir_a`. After `unpause(R)` and 3 s,
   aria2 wrote the payload/control artifacts into `dir_a`
   (`ubuntu-...iso` + `.aria2`) and left `dir_b` empty. The §9.5 start flow
   cannot rely on `changeOption(dir)`.
5. **Fallback B works.** `forceRemove(R)` -> `removeDownloadResult(R)` ->
   `addUri([magnet], {"dir": dir_b})` creates M2, whose `followedBy[0]` is R2
   with all file paths under `dir_b`; after 3 s `dir_b` contains the file and
   control file while `dir_a` remains empty. Without `pause-metadata` on the
   fallback add, R2 started immediately (status `active`). This is the flow
   recorded for §9.5.
6. **JSON-RPC parameter shape:** `aria2.addUri` takes the token, then the URI
   as an array, then options:
   `["token:...", ["magnet:..."], {"pause-metadata":"true","dir":"..."}]`.

## Captured transcript

Lines longer than 110 characters are wrapped only for file width; all captured
requests and responses are present verbatim otherwise.

```text
=== T-05 magnet flow probe ===
aria2c: aria2 version 1.37.0
magnet: 
magnet:?xt=urn:btih:43519d14444904f6015e1a0d92018068fb0a49fa&dn=ubuntu-24.04.5.1-desktop-amd64.iso&tr=https%3A
%2F%2Ftorrent.ubuntu.com%2Fannounce&tr=https%3A%2F%2Fipv6.torrent.ubuntu.com%2Fannounce
dir_a=/tmp/tmp.4FtQf6R2AG
dir_b=/tmp/tmp.wu1P6Op9NQ
rpc_port=37789

=== aria2.getVersion ===
REQ {"jsonrpc":"2.0","id":"1","method":"aria2.getVersion","params":["token:REDACTED"]}
RESP {"id":"1","jsonrpc":"2.0","result":{"enabledFeatures":["Async DNS","BitTorrent","Firefox3 
Cookie","GZip","HTTPS","Message Digest","Metalink","XML-RPC","SFTP"],"version":"1.37.0"}}

=== a. aria2.addUri (magnet, pause-metadata=true) ===
REQ 
{"jsonrpc":"2.0","id":"2","method":"aria2.addUri","params":["token:REDACTED",["magnet:?xt=urn:btih:43519d14444
904f6015e1a0d92018068fb0a49fa&dn=ubuntu-24.04.5.1-desktop-amd64.iso&tr=https%3A%2F%2Ftorrent.ubuntu.com%2Fanno
unce&tr=https%3A%2F%2Fipv6.torrent.ubuntu.com%2Fannounce"],{"pause-metadata":"true","dir":"/tmp/tmp.4FtQf6R2AG
"}]}
RESP {"id":"2","jsonrpc":"2.0","result":"88bafd9c8522ec30"}
M=88bafd9c8522ec30

=== b. aria2.tellStatus(M) while active ===
poll t=0.0s status=active connections=0
REQ 
{"jsonrpc":"2.0","id":"poll","method":"aria2.tellStatus","params":["token:REDACTED","88bafd9c8522ec30",["gid",
"status","bittorrent","connections","files","followedBy","dir"]]}
RESP 
{"id":"poll","jsonrpc":"2.0","result":{"bittorrent":{"announceList":[["https:\/\/torrent.ubuntu.com\/announce"
],["https:\/\/ipv6.torrent.ubuntu.com\/announce"]]},"connections":"1","dir":"\/tmp\/tmp.4FtQf6R2AG","files":[{
"completedLength":"0","index":"1","length":"0","path":"[METADATA]ubuntu-24.04.5.1-desktop-amd64.iso","selected
":"true","uris":[]}],"gid":"88bafd9c8522ec30","status":"active"}}
poll t=26.0s status=complete connections=0
REQ 
{"jsonrpc":"2.0","id":"poll","method":"aria2.tellStatus","params":["token:REDACTED","88bafd9c8522ec30",["gid",
"status","bittorrent","connections","files","followedBy","dir"]]}
RESP 
{"id":"poll","jsonrpc":"2.0","result":{"bittorrent":{"announceList":[["https:\/\/torrent.ubuntu.com\/announce"
],["https:\/\/ipv6.torrent.ubuntu.com\/announce"]]},"connections":"0","dir":"\/tmp\/tmp.4FtQf6R2AG","files":[{
"completedLength":"476983","index":"1","length":"476983","path":"[METADATA]ubuntu-24.04.5.1-desktop-amd64.iso"
,"selected":"true","uris":[]}],"followedBy":["39f575c29ef05b4f"],"gid":"88bafd9c8522ec30","status":"complete"}
}

=== c. followedBy from M completion ===
followedBy=["39f575c29ef05b4f"]
R=39f575c29ef05b4f
VERDICT follow-torrent=false: magnet metadata still followed -> R=39f575c29ef05b4f

=== d. aria2.tellStatus(R) and aria2.getFiles(R) while paused ===
REQ 
{"jsonrpc":"2.0","id":"3","method":"aria2.tellStatus","params":["token:REDACTED","39f575c29ef05b4f",["gid","st
atus","bittorrent","totalLength","dir","followedBy","following"]]}
RESP 
{"id":"3","jsonrpc":"2.0","result":{"bittorrent":{"announceList":[["https:\/\/torrent.ubuntu.com\/announce"],[
"https:\/\/ipv6.torrent.ubuntu.com\/announce"]],"info":{"name":"ubuntu-24.04.5.1-desktop-amd64.iso"},"mode":"s
ingle"},"dir":"\/tmp\/tmp.4FtQf6R2AG","following":"88bafd9c8522ec30","gid":"39f575c29ef05b4f","status":"paused
","totalLength":"0"}}
R.status=paused info.name=ubuntu-24.04.5.1-desktop-amd64.iso totalLength=0
REQ {"jsonrpc":"2.0","id":"4","method":"aria2.getFiles","params":["token:REDACTED","39f575c29ef05b4f"]}
RESP 
{"id":"4","jsonrpc":"2.0","result":[{"completedLength":"0","index":"1","length":"6250332160","path":"\/tmp\/tm
p.4FtQf6R2AG\/ubuntu-24.04.5.1-desktop-amd64.iso","selected":"true","uris":[]}]}
getFiles count=1
dir_a listing before start:
total 0
drwx------  2 omega omega  40 Dec 29 22:46 .
drwxrwxrwt 30 root  root  880 Dec 29 22:46 ..
dir_a entries before start: 0

=== e. aria2.changeOption(R, {dir: dir_b}) while paused ===
REQ 
{"jsonrpc":"2.0","id":"5","method":"aria2.changeOption","params":["token:REDACTED","39f575c29ef05b4f",{"dir":"
/tmp/tmp.wu1P6Op9NQ"}]}
RESP {"id":"5","jsonrpc":"2.0","result":"OK"}
changeOption result=OK

=== f. tellStatus/getFiles after changeOption ===
REQ 
{"jsonrpc":"2.0","id":"6","method":"aria2.tellStatus","params":["token:REDACTED","39f575c29ef05b4f",["gid","st
atus","dir"]]}
RESP 
{"id":"6","jsonrpc":"2.0","result":{"dir":"\/tmp\/tmp.wu1P6Op9NQ","gid":"39f575c29ef05b4f","status":"paused"}}
REQ {"jsonrpc":"2.0","id":"7","method":"aria2.getFiles","params":["token:REDACTED","39f575c29ef05b4f"]}
RESP 
{"id":"7","jsonrpc":"2.0","result":[{"completedLength":"0","index":"1","length":"6250332160","path":"\/tmp\/tm
p.4FtQf6R2AG\/ubuntu-24.04.5.1-desktop-amd64.iso","selected":"true","uris":[]}]}
files paths after changeOption: /tmp/tmp.4FtQf6R2AG/ubuntu-24.04.5.1-desktop-amd64.iso
all files under dir_b after changeOption: false

=== f2. aria2.unpause(R), wait 3s ===
REQ {"jsonrpc":"2.0","id":"8","method":"aria2.unpause","params":["token:REDACTED","39f575c29ef05b4f"]}
RESP {"id":"8","jsonrpc":"2.0","result":"39f575c29ef05b4f"}
REQ 
{"jsonrpc":"2.0","id":"9","method":"aria2.tellStatus","params":["token:REDACTED","39f575c29ef05b4f",["gid","st
atus","dir","completedLength","totalLength","files"]]}
RESP 
{"id":"9","jsonrpc":"2.0","result":{"completedLength":"32768","dir":"\/tmp\/tmp.wu1P6Op9NQ","files":[{"complet
edLength":"0","index":"1","length":"6250332160","path":"\/tmp\/tmp.4FtQf6R2AG\/ubuntu-24.04.5.1-desktop-amd64.
iso","selected":"true","uris":[]}],"gid":"39f575c29ef05b4f","status":"active","totalLength":"6250332160"}}
REQ {"jsonrpc":"2.0","id":"10","method":"aria2.getFiles","params":["token:REDACTED","39f575c29ef05b4f"]}
RESP 
{"id":"10","jsonrpc":"2.0","result":[{"completedLength":"0","index":"1","length":"6250332160","path":"\/tmp\/t
mp.4FtQf6R2AG\/ubuntu-24.04.5.1-desktop-amd64.iso","selected":"true","uris":[]}]}
files paths after unpause: /tmp/tmp.4FtQf6R2AG/ubuntu-24.04.5.1-desktop-amd64.iso
all files under dir_b after unpause: false
dir_a listing after unpause:
total 4
drwx------  2 omega omega   80 Dec 29 22:47 .
drwxrwxrwt 30 root  root   880 Dec 29 22:47 ..
-rw-r--r--  1 omega omega    0 Dec 29 22:47 ubuntu-24.04.5.1-desktop-amd64.iso
-rw-r--r--  1 omega omega 3039 Dec 29 22:47 ubuntu-24.04.5.1-desktop-amd64.iso.aria2
dir_b listing after unpause:
total 0
drwx------  2 omega omega  40 Dec 29 22:46 .
drwxrwxrwt 30 root  root  880 Dec 29 22:47 ..
entries dir_a=2 dir_b=0
VERDICT changeOption(dir): NOT effective (result=OK, paths_under_dir_b=false, dir_a_entries=2, 
dir_b_entries=0); using Fallback B

=== g. Fallback B: forceRemove(R) + removeDownloadResult(R) + addUri(dir_b) ===
REQ {"jsonrpc":"2.0","id":"11","method":"aria2.forceRemove","params":["token:REDACTED","39f575c29ef05b4f"]}
RESP {"id":"11","jsonrpc":"2.0","result":"39f575c29ef05b4f"}
REQ 
{"jsonrpc":"2.0","id":"12","method":"aria2.removeDownloadResult","params":["token:REDACTED","39f575c29ef05b4f"
]}
RESP {"id":"12","jsonrpc":"2.0","result":"OK"}
cleared dir_a for clean fallback check
REQ 
{"jsonrpc":"2.0","id":"13","method":"aria2.addUri","params":["token:REDACTED",["magnet:?xt=urn:btih:43519d1444
4904f6015e1a0d92018068fb0a49fa&dn=ubuntu-24.04.5.1-desktop-amd64.iso&tr=https%3A%2F%2Ftorrent.ubuntu.com%2Fann
ounce&tr=https%3A%2F%2Fipv6.torrent.ubuntu.com%2Fannounce"],{"dir":"/tmp/tmp.wu1P6Op9NQ"}]}
RESP {"id":"13","jsonrpc":"2.0","result":"d1019149547073e8"}
M2=d1019149547073e8
fallback poll M2 t=0.0s status=active
fallback poll M2 t=25.5s status=complete
REQ 
{"jsonrpc":"2.0","id":"fb","method":"aria2.tellStatus","params":["token:REDACTED","d1019149547073e8",["gid","s
tatus","connections","followedBy","dir"]]}
RESP 
{"id":"fb","jsonrpc":"2.0","result":{"connections":"0","dir":"\/tmp\/tmp.wu1P6Op9NQ","followedBy":["27483fde63
ef63be"],"gid":"d1019149547073e8","status":"complete"}}
R2=27483fde63ef63be
REQ 
{"jsonrpc":"2.0","id":"14","method":"aria2.tellStatus","params":["token:REDACTED","27483fde63ef63be",["gid","s
tatus","dir","completedLength","totalLength","files"]]}
RESP 
{"id":"14","jsonrpc":"2.0","result":{"completedLength":"0","dir":"\/tmp\/tmp.wu1P6Op9NQ","files":[{"completedL
ength":"0","index":"1","length":"6250332160","path":"\/tmp\/tmp.wu1P6Op9NQ\/ubuntu-24.04.5.1-desktop-amd64.iso
","selected":"true","uris":[]}],"gid":"27483fde63ef63be","status":"active","totalLength":"6250332160"}}
REQ {"jsonrpc":"2.0","id":"15","method":"aria2.getFiles","params":["token:REDACTED","27483fde63ef63be"]}
RESP 
{"id":"15","jsonrpc":"2.0","result":[{"completedLength":"0","index":"1","length":"6250332160","path":"\/tmp\/t
mp.wu1P6Op9NQ\/ubuntu-24.04.5.1-desktop-amd64.iso","selected":"true","uris":[]}]}
fallback files paths: /tmp/tmp.wu1P6Op9NQ/ubuntu-24.04.5.1-desktop-amd64.iso
all fallback files under dir_b: true
dir_a listing after fallback:
total 0
drwxr-xr-x  2 omega omega  40 Dec 29 22:47 .
drwxrwxrwt 30 root  root  900 Dec 29 22:47 ..
dir_b listing after fallback:
total 4
drwx------  2 omega omega   80 Dec 29 22:47 .
drwxrwxrwt 30 root  root   900 Dec 29 22:47 ..
-rw-r--r--  1 omega omega    0 Dec 29 22:47 ubuntu-24.04.5.1-desktop-amd64.iso
-rw-r--r--  1 omega omega 3039 Dec 29 22:47 ubuntu-24.04.5.1-desktop-amd64.iso.aria2
entries dir_a=0 dir_b=2
VERDICT Fallback B: OK; data written under dir_b and dir_a stays empty
REQ {"jsonrpc":"2.0","id":"16","method":"aria2.forceRemove","params":["token:REDACTED","27483fde63ef63be"]}
RESP {"id":"16","jsonrpc":"2.0","result":"27483fde63ef63be"}
REQ 
{"jsonrpc":"2.0","id":"17","method":"aria2.removeDownloadResult","params":["token:REDACTED","27483fde63ef63be"
]}
RESP {"id":"17","jsonrpc":"2.0","result":"OK"}
REQ 
{"jsonrpc":"2.0","id":"18","method":"aria2.removeDownloadResult","params":["token:REDACTED","d1019149547073e8"
]}
RESP {"id":"18","jsonrpc":"2.0","result":"OK"}

=== h. cleanup and shutdown ===
REQ 
{"jsonrpc":"2.0","id":"19","method":"aria2.removeDownloadResult","params":["token:REDACTED","88bafd9c8522ec30"
]}
RESP {"id":"19","jsonrpc":"2.0","result":"OK"}
REQ {"jsonrpc":"2.0","id":"20","method":"aria2.shutdown","params":["token:REDACTED"]}
RESP {"id":"20","jsonrpc":"2.0","result":"OK"}
aria2c stopped; no aria2c process remains

=== DONE ===
```
