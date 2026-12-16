package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
	"unicode/utf8"
)

//go:embed web/* mini/grove.js mini/draw.js mini/tree.js mini/client.js mini/controller.js
var assets embed.FS

const schema = `
CREATE TABLE IF NOT EXISTS sessions(digest text primary key, owner text not null, expires timestamptz not null);
CREATE TABLE IF NOT EXISTS wishes(slot integer primary key check(slot>=0 and slot<10000),owner text not null, body text not null,created timestamptz not null default now(),share text unique);
ALTER TABLE wishes ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS wishes_owner ON wishes(owner);
`

type app struct {
	db         *pgxpool.Pool
	id, secret string
	guest      bool
}
type wish struct {
	Slot    int       `json:"slot"` // 固定挂点
	Body    string    `json:"body"` // 心愿正文
	Public  bool      `json:"public"`
	Created time.Time `json:"created"` // 挂牌时间
	Share   *string   `json:"share"`   // 可撤销定位凭证
}

func token() string                      { var b [24]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }
func hash(s string) string               { b := sha256.Sum256([]byte(s)); return hex.EncodeToString(b[:]) }
func reply(w http.ResponseWriter, v any) { json.NewEncoder(w).Encode(v) }
func fail(w http.ResponseWriter, status int, msg string) {
	w.WriteHeader(status)
	reply(w, map[string]string{"error": msg})
}
func (a app) login(ctx context.Context, code string) (string, error) {
	if code == "" && a.guest {
		return token(), nil
	}
	if a.id == "" || a.secret == "" || code == "" {
		return "", errors.New("login unavailable")
	}
	params := url.Values{"appid": {a.id}, "secret": {a.secret}, "js_code": {code}, "grant_type": {"authorization_code"}}
	req, _ := http.NewRequestWithContext(ctx, "GET", "https://api.weixin.qq.com/sns/jscode2session?"+params.Encode(), nil)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var info struct {
		OpenID string `json:"openid"`
	}
	if json.NewDecoder(res.Body).Decode(&info) != nil || info.OpenID == "" {
		return "", errors.New("invalid code")
	}
	return hash(a.id + ":" + info.OpenID), nil
}
func (a app) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	var input struct {
		Code    string
		Slot    *int
		Body    string
		Enable  bool
		Public  bool
		Created *time.Time
	}
	if r.Method == "POST" && json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&input) != nil {
		fail(w, 400, "请求格式错误")
		return
	}
	bad := func(err error) bool {
		if err == nil {
			return false
		}
		log.Printf("database error %T", err)
		fail(w, 500, "服务暂不可用")
		return true
	}
	action := r.Method + " " + r.URL.Path
	if action == "POST /api/login" {
		owner, err := a.login(ctx, input.Code)
		if err != nil {
			fail(w, 403, "请使用配置好的微信小程序登录")
			return
		}
		key := token()
		_, err = a.db.Exec(ctx, "insert into sessions values($1,$2,now()+interval '30 days')", hash(key), owner)
		if !bad(err) {
			reply(w, map[string]string{"token": key})
		}
		return
	}
	key, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	var owner string
	err := a.db.QueryRow(ctx, "select owner from sessions where digest=$1 and expires>now()", hash(key)).Scan(&owner)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		bad(err)
		return
	}
	if !ok || err != nil {
		fail(w, 401, "登录已失效")
		return
	}
	if action == "GET /api/tree" {
		slots := []int{}
		publicSlots := []int{}
		mine := []wish{}
		var shared *int
		rows, err := a.db.Query(ctx, `select slot,owner=$1,case when owner=$1 then body else '' end,created,case when owner=$1 then share end,coalesce(share=$2,false),is_public from wishes order by created desc`, owner, r.URL.Query().Get("s"))
		if bad(err) {
			return
		}
		defer rows.Close()
		for rows.Next() {
			var item wish
			var own, match bool
			if bad(rows.Scan(&item.Slot, &own, &item.Body, &item.Created, &item.Share, &match, &item.Public)) {
				return
			}
			slots = append(slots, item.Slot)
			if item.Public {
				publicSlots = append(publicSlots, item.Slot)
			}
			if own {
				mine = append(mine, item)
			}
			if match {
				shared = &item.Slot
			}
		}
		if !bad(rows.Err()) {
			reply(w, map[string]any{"slots": slots, "publicSlots": publicSlots, "mine": mine, "shared": shared})
		}
		return
	}
	if input.Slot == nil || *input.Slot < 0 || *input.Slot >= 10000 {
		fail(w, 400, "请选择树枝")
		return
	}
	slot := *input.Slot
	switch action {
	case "POST /api/wish":
		body := strings.TrimSpace(input.Body)
		if body == "" || utf8.RuneCountInString(body) > 100 {
			fail(w, 400, "请输入 1 至 100 字心愿")
			return
		}
		result, err := a.db.Exec(ctx, "insert into wishes(slot,owner,body,is_public) values($1,$2,$3,$4) on conflict do nothing", slot, owner, body, input.Public)
		if bad(err) {
			return
		}
		if result.RowsAffected() == 0 {
			fail(w, 409, "这里刚被选走，请换个位置")
			return
		}
	case "POST /api/read":
		var body string
		err := a.db.QueryRow(ctx, "select body from wishes where slot=$1 and is_public", slot).Scan(&body)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 404, "这份心愿未公开或已摘下")
			return
		}
		if !bad(err) {
			reply(w, map[string]string{"body": body})
		}
		return
	case "POST /api/visibility", "POST /api/share", "POST /api/remove":
		var err error
		var found int
		if action == "POST /api/visibility" {
			err = a.db.QueryRow(ctx, "update wishes set is_public=$4 where slot=$1 and owner=$2 and created=$3 returning slot", slot, owner, input.Created, input.Enable).Scan(&found)
		} else if action == "POST /api/remove" {
			err = a.db.QueryRow(ctx, "delete from wishes where slot=$1 and owner=$2 and created=$3 returning slot", slot, owner, input.Created).Scan(&found)
		} else {
			err = a.db.QueryRow(ctx, "update wishes set share=case when $3 then coalesce(share,$4) else null end where slot=$1 and owner=$2 and created=$5 returning slot", slot, owner, input.Enable, token(), input.Created).Scan(&found)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 404, "找不到这块牌")
			return
		}
		if bad(err) {
			return
		}
	default:
		fail(w, 404, "未知操作")
		return
	}
	reply(w, map[string]bool{"ok": true})
}
func main() {
	ctx := context.Background()
	db, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal("检查 DATABASE_URL")
	}
	defer db.Close()
	if _, err = db.Exec(ctx, schema); err != nil {
		log.Fatal(err)
	}
	a := app{db, os.Getenv("WX_APP_ID"), os.Getenv("WX_APP_SECRET"), os.Getenv("LOCAL_DEMO") == "1"}
	if !a.guest && (a.id == "" || a.secret == "") {
		log.Fatal("需配置 WX_APP_ID 和 WX_APP_SECRET")
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/", a.api)
	if a.guest {
		frontend, _ := fs.Sub(assets, "web")
		mux.Handle("/", http.FileServerFS(frontend))
		mux.Handle("/mini/", http.FileServerFS(assets))
	}
	addr := os.Getenv("ADDR")
	if addr == "" || a.guest {
		addr = "127.0.0.1:8787"
	}
	log.Print("listening ", addr)
	log.Fatal((&http.Server{Addr: addr, Handler: mux, ReadHeaderTimeout: 5 * time.Second, WriteTimeout: 15 * time.Second}).ListenAndServe())
}
