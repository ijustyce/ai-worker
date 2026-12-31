package gorm

import (
	"path/filepath"
	"strings"
	"testing"

	gormlogger "gorm.io/gorm/logger"
)

func TestOpenDriverDispatch(t *testing.T) {
	// 空 driver 报错
	if _, err := Open(Config{}); err == nil || !strings.Contains(err.Error(), "driver is required") {
		t.Fatalf("expected driver required error, got %v", err)
	}
	// 未知 driver 报错
	if _, err := Open(Config{Driver: "sqlite3"}); err == nil || !strings.Contains(err.Error(), "unsupported driver") {
		t.Fatalf("expected unsupported driver error, got %v", err)
	}
	// 所有支持的驱动都会尝试建立连接（错误来自 ping，而不是未知驱动）
	for _, d := range []string{DriverMySQL, DriverPostgres, DriverSQLite} {
		if _, err := Open(Config{Driver: d}); err != nil && strings.Contains(err.Error(), "unsupported driver") {
			t.Fatalf("driver %q unexpectedly unsupported", d)
		}
	}
}

func TestConfigFromEnvDefaults(t *testing.T) {
	cfg := ConfigFromEnv()
	if cfg.Driver != DriverMySQL {
		t.Fatalf("default driver = %q", cfg.Driver)
	}
	if !strings.Contains(cfg.DSN, "utf8mb4") {
		t.Fatalf("mysql default dsn = %q", cfg.DSN)
	}
	if got := defaultDSN(DriverSQLite); !strings.HasSuffix(got, ".db") {
		t.Fatalf("sqlite default dsn = %q", got)
	}
	if parseLogLevel("") != gormlogger.Warn {
		t.Fatalf("default log level should be warn")
	}
}

// 真实连接 SQLite：建表、插入、查询全链路。
func TestOpenSQLiteEndToEnd(t *testing.T) {
	db, err := Open(Config{
		Driver:   DriverSQLite,
		DSN:      filepath.Join(t.TempDir(), "test.db"),
		LogLevel: "silent",
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}

	type user struct {
		ID   uint
		Name string
	}
	if err := db.AutoMigrate(&user{}); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	u := user{Name: "alice"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create: %v", err)
	}
	var got user
	if err := db.First(&got, u.ID).Error; err != nil {
		t.Fatalf("query: %v", err)
	}
	if got.Name != "alice" {
		t.Fatalf("unexpected row: %+v", got)
	}
}
