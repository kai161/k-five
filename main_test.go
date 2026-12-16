package main

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/jackc/pgx/v5/pgxpool"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestNoGuestInProduction(t *testing.T) {
	if _, err := (app{}).login(context.Background(), ""); err == nil {
		t.Fatal("guest enabled")
	}
}
func TestTree(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set TEST_DATABASE_URL")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	name := "test_" + token()
	cfg.ConnConfig.RuntimeParams["search_path"] = name
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = db.Exec(ctx, "create schema "+name); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, "drop schema "+name+" cascade")
	if _, err = db.Exec(ctx, schema); err != nil {
		t.Fatal(err)
	}
	a := app{db: db, guest: true}
	request := func(key, path, body string) (int, string) {
		method := "POST"
		if body == "" {
			method = "GET"
		}
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+key)
		rec := httptest.NewRecorder()
		a.api(rec, req)
		return rec.Code, rec.Body.String()
	}
	login := func() string {
		_, body := request("", "login", "{}")
		var res map[string]string
		json.Unmarshal([]byte(body), &res)
		return res["token"]
	}
	alice, bob := login(), login()
	check := func(k, path, data string, want int) string {
		status, res := request(k, path, data)
		if status != want {
			t.Fatal(path, status, res)
		}
		return res
	}
	check("", "tree", "", 401)
	for _, v := range []string{`{}`, `{"slot":-1,"body":"a"}`, `{"slot":10000,"body":"b"}`, `{"slot":0,"body":" "}`, fmt.Sprintf(`{"slot":0,"body":"%s"}`, strings.Repeat("愿", 101))} {
		check(alice, "wish", v, 400)
	}
	var wg sync.WaitGroup
	results := make(chan int, 12)
	for range 12 {
		wg.Go(func() { code, _ := request(alice, "wish", `{"slot":0,"body":"机密"}`); results <- code })
	}
	wg.Wait()
	close(results)
	wins := 0
	for status := range results {
		if status == 200 {
			wins++
		} else if status != 409 {
			t.Fatal(status)
		}
	}
	if wins != 1 {
		t.Fatal(wins)
	}
	var state struct{ Mine []wish }
	readOwner := func() {
		if err := json.Unmarshal([]byte(check(alice, "tree", "", 200)), &state); err != nil || len(state.Mine) != 1 {
			t.Fatal("owner read", err)
		}
	}
	readOwner()
	version := state.Mine[0].Created.Format(time.RFC3339Nano)
	update := fmt.Sprintf(`{"slot":0,"created":"%s","enable":true}`, version)
	remove := fmt.Sprintf(`{"slot":0,"created":"%s"}`, version)
	for _, path := range []string{"remove", "share", "visibility"} {
		check(bob, path, update, 404)
		check(alice, path, `{"slot":0}`, 404)
	}
	check(alice, "share", update, 200)
	readOwner()
	share := *state.Mine[0].Share
	res := check(bob, "tree?s="+share, "", 200)
	if strings.Contains(res, "机密") || strings.Contains(res, share) || !strings.Contains(res, `"shared":0`) {
		t.Fatal(res)
	}
	check(bob, "read", `{"slot":0}`, 404)
	check(alice, "visibility", update, 200)
	check("", "read", `{"slot":0}`, 401)
	if got := check(bob, "read", `{"slot":0}`, 200); strings.TrimSpace(got) != `{"body":"机密"}` {
		t.Fatal(got)
	}
	if got := check(bob, "tree", "", 200); !strings.Contains(got, `"publicSlots":[0]`) || strings.Contains(got, "机密") || strings.Contains(got, share) {
		t.Fatal(got)
	}
	check(alice, "visibility", remove, 200)
	check(bob, "read", `{"slot":0}`, 404)
	if got := check(bob, "tree?s="+share, "", 200); !strings.Contains(got, `"shared":0`) || strings.Contains(got, "机密") {
		t.Fatal(got)
	}
	check(alice, "share", remove, 200)
	if !strings.Contains(check(bob, "tree?s="+share, "", 200), `"shared":null`) {
		t.Fatal("revocation")
	}
	check(alice, "remove", remove, 200)
	check(alice, "wish", `{"slot":0,"body":"second"}`, 200)
	check(alice, "remove", remove, 404)
	check(alice, "share", update, 404)
	check(alice, "visibility", update, 404)
	check(bob, "read", `{"slot":0}`, 404)
	readOwner()
	check(alice, "remove", fmt.Sprintf(`{"slot":0,"created":"%s"}`, state.Mine[0].Created.Format(time.RFC3339Nano)), 200)
	check(bob, "wish", `{"slot":0,"body":"ok","public":true}`, 200)
	check(alice, "read", `{"slot":0}`, 200)
	full := strings.Repeat("愿", 100)
	check(alice, "wish", fmt.Sprintf(`{"slot":1,"body":"%s","public":true}`, full), 200)
	if !strings.Contains(check(bob, "read", `{"slot":1}`, 200), full) {
		t.Fatal("100-character wish truncated")
	}
}

// Replace only the remote response. The real login path must keep account ownership stable.
type wechatStub func(*http.Request) (*http.Response, error)

func (f wechatStub) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestWeChatIdentity(t *testing.T) {
	previous := http.DefaultClient
	t.Cleanup(func() { http.DefaultClient = previous })
	http.DefaultClient = &http.Client{Transport: wechatStub(func(r *http.Request) (*http.Response, error) {
		q := r.URL.Query()
		if r.URL.Scheme != "https" || r.URL.Host != "api.weixin.qq.com" || r.URL.Path != "/sns/jscode2session" || q.Get("appid") != "test-app" || q.Get("secret") != "fake-secret" || q.Get("grant_type") != "authorization_code" {
			t.Fatal("wrong exchange request")
		}
		result := `{"errcode":40029}`
		switch q.Get("js_code") {
		case "phone-1", "phone-2":
			result = `{"openid":"same-user","session_key":"private"}`
		case "friend":
			result = `{"openid":"different"}`
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(result)), Header: http.Header{}}, nil
	})}
	a := app{id: "test-app", secret: "fake-secret"}
	login := func(code string) string {
		owner, err := a.login(context.Background(), code)
		if err != nil || owner == "" {
			t.Fatal("login failed")
		}
		return owner
	}
	first := login("phone-1")
	if first != login("phone-2") || first == login("friend") || strings.Contains(first, "same-user") {
		t.Fatal("identity binding mismatch")
	}
	if _, err := a.login(context.Background(), "expired"); err == nil {
		t.Fatal("expired code accepted")
	}
}
