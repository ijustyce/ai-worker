// Package gorm 提供 GORM 数据库连接，支持 MySQL 与 PostgreSQL。
package gorm

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

// 支持的数据库驱动。
const (
	DriverMySQL    = "mysql"
	DriverPostgres = "postgres"
	DriverSQLite   = "sqlite"
)

// defaultDBName 默认数据库名。
const defaultDBName = "ai_notes"

// Config 数据库连接配置。
type Config struct {
	// Driver 数据库驱动：mysql 或 postgres。
	Driver string
	// DSN 连接串，留空时使用 defaultDSN 生成的本地开发默认值。
	DSN string
	// 连接池参数，零值使用默认：MaxOpenConns=50，MaxIdleConns=10。
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
	// SlowThreshold 慢查询阈值，默认 200ms。
	SlowThreshold time.Duration
	// LogLevel 日志级别：silent / error / warn（默认）/ info。
	LogLevel string
}

// Open 按配置建立 GORM 连接（支持 mysql、postgres、sqlite），
// 设置连接池并 Ping 验证连通性。
func Open(cfg Config) (*gorm.DB, error) {
	if cfg.Driver == "" {
		return nil, fmt.Errorf("gorm: driver is required (%s or %s)", DriverMySQL, DriverPostgres)
	}

	var dialector gorm.Dialector
	switch cfg.Driver {
	case DriverMySQL:
		dialector = mysql.Open(cfg.DSN)
	case DriverPostgres:
		dialector = postgres.Open(cfg.DSN)
	case DriverSQLite:
		dialector = sqlite.Open(cfg.DSN)
	default:
		return nil, fmt.Errorf("gorm: unsupported driver %q (supported: %s, %s, %s)", cfg.Driver, DriverMySQL, DriverPostgres, DriverSQLite)
	}

	slow := cfg.SlowThreshold
	if slow <= 0 {
		slow = 200 * time.Millisecond
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger: gormlogger.New(log.New(os.Stdout, "\r\n", log.LstdFlags), gormlogger.Config{
			SlowThreshold:             slow,
			LogLevel:                  parseLogLevel(cfg.LogLevel),
			IgnoreRecordNotFoundError: true,
		}),
	})
	if err != nil {
		return nil, fmt.Errorf("gorm: open %s: %w", cfg.Driver, err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("gorm: get sql.DB: %w", err)
	}

	maxOpen, maxIdle := cfg.MaxOpenConns, cfg.MaxIdleConns
	if maxOpen <= 0 {
		maxOpen = 50
	}
	if maxIdle <= 0 || maxIdle > maxOpen {
		maxIdle = 10
		if maxIdle > maxOpen {
			maxIdle = maxOpen
		}
	}
	sqlDB.SetMaxOpenConns(maxOpen)
	sqlDB.SetMaxIdleConns(maxIdle)
	if cfg.ConnMaxLifetime > 0 {
		sqlDB.SetConnMaxLifetime(cfg.ConnMaxLifetime)
	}

	if err := sqlDB.Ping(); err != nil {
		return nil, fmt.Errorf("gorm: ping %s: %w", cfg.Driver, err)
	}
	return db, nil
}

// ConfigFromEnv 从环境变量读取数据库配置：
// DB_DRIVER、DB_DSN、GORM_LOG_LEVEL、DB_MAX_OPEN_CONNS、DB_MAX_IDLE_CONNS、
// DB_CONN_MAX_LIFETIME_SECONDS。SQLite 时 DB_DSN 为数据库文件路径。
func ConfigFromEnv() Config {
	cfg := Config{
		Driver:   os.Getenv("DB_DRIVER"),
		DSN:      os.Getenv("DB_DSN"),
		LogLevel: os.Getenv("GORM_LOG_LEVEL"),
	}
	if cfg.Driver == "" {
		cfg.Driver = DriverSQLite
	}
	if cfg.DSN == "" {
		cfg.DSN = defaultDSN(cfg.Driver)
	}
	cfg.MaxOpenConns = envInt("DB_MAX_OPEN_CONNS", 0)
	cfg.MaxIdleConns = envInt("DB_MAX_IDLE_CONNS", 0)
	if v := envInt("DB_CONN_MAX_LIFETIME_SECONDS", 0); v > 0 {
		cfg.ConnMaxLifetime = time.Duration(v) * time.Second
	}
	return cfg
}

// OpenFromEnv 使用环境变量中的配置建立连接。
func OpenFromEnv() (*gorm.DB, error) {
	return Open(ConfigFromEnv())
}

// defaultDSN 生成本地开发用的默认连接串。
func defaultDSN(driver string) string {
	switch driver {
	case DriverPostgres:
		return fmt.Sprintf("host=127.0.0.1 port=5432 user=postgres password=postgres dbname=%s sslmode=disable TimeZone=Asia/Shanghai", defaultDBName)
	case DriverSQLite:
		return fmt.Sprintf("%s.db", defaultDBName)
	default:
		return fmt.Sprintf("root:root@tcp(127.0.0.1:3306)/%s?charset=utf8mb4&parseTime=True&loc=Local", defaultDBName)
	}
}

func parseLogLevel(s string) gormlogger.LogLevel {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "silent":
		return gormlogger.Silent
	case "error":
		return gormlogger.Error
	case "info":
		return gormlogger.Info
	default: // 空值或未知值统一为 warn
		return gormlogger.Warn
	}
}

func envInt(key string, def int) int {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 0 {
		return def
	}
	return n
}
