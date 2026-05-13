package config

import "testing"

func TestIsAllowedRedirectURI(t *testing.T) {
	cfg := &Config{
		OIDCRedirectURI: "https://app.example.com/callback",
		OIDCRedirectURIs: []string{
			"https://app.example.com/callback",
			"http://localhost:3000/api/auth/callback",
		},
	}

	cases := []struct {
		name string
		uri  string
		ok   bool
	}{
		{"primary exact", "https://app.example.com/callback", true},
		{"localhost dev", "http://localhost:3000/api/auth/callback", true},
		{"trailing slash differs", "https://app.example.com/callback/", false},
		{"different host", "https://evil.example.com/callback", false},
		{"empty", "", false},
		{"open redirect attempt", "https://app.example.com/callback?next=https://evil", false},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := cfg.IsAllowedRedirectURI(c.uri); got != c.ok {
				t.Fatalf("IsAllowedRedirectURI(%q) = %v, want %v", c.uri, got, c.ok)
			}
		})
	}
}

func TestIsAllowedRedirectURI_EmptyAllowlistRejectsAll(t *testing.T) {
	cfg := &Config{
		OIDCRedirectURI:  "https://app.example.com/callback",
		OIDCRedirectURIs: nil, // Load() always populates this; bare struct should reject everything.
	}
	if cfg.IsAllowedRedirectURI("https://app.example.com/callback") {
		t.Fatal("nil allowlist must reject every URI; Load() is responsible for populating it")
	}
}
